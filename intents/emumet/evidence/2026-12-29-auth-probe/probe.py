"""Only report status, metadata and comparisons, never raw responses."""
import json
import base64
import hmac
import queue
import secrets
import threading
import time
import uuid
from urllib.parse import urlencode
from datetime import datetime
from http.client import HTTPConnection
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, HTTPServer

mail = queue.Queue()
email = "probe@example.org"
session = "ory_kratos_session"


class Sink(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def do_POST(self):
        data = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        if self.path == "/courier/messages":
            mail.put(data)
        else:
            assert self.path == "/registration/pre-persist"
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(b"{}")


def nodes(data):
    return data.get("ui", {}).get("nodes", [])


def token(data):
    return next((n["attributes"]["value"] for n in nodes(data)
                 if n["attributes"].get("name") == "csrf_token"), None)


def request(path, body=None, cookies=None, admin=False):
    headers = {"Accept": "application/json", "Content-Type": "application/json"}
    headers["Host"] = "localhost:4434" if admin else "localhost:4433"
    if cookies:
        headers["Cookie"] = "; ".join(f"{k}={v}" for k, v in cookies.items())
    conn = HTTPConnection("kratos", 4434 if admin else 4433, timeout=5)
    method = "POST" if body else "GET"
    conn.request(method, path, json.dumps(body) if body else None, headers)
    res = conn.getresponse()
    raw = res.read()
    if raw and "json" not in res.headers.get("Content-Type", ""):
        print("non-JSON", res.status, res.headers.get("Content-Type"))
        raw = None
    data = json.loads(raw or b"{}")
    conn.close()
    jar = SimpleCookie()
    for line in res.headers.get_all("Set-Cookie", []):
        jar.load(line)
    attrs = {("csrf" if k.startswith("csrf") else k):
             {a: v for a, v in c.items() if v} for k, c in jar.items()}
    route = "/admin/identities/{id}" if path.startswith("/admin/identities/") else path.split("?")[0]
    print(method, route, res.status, "Set-Cookie", attrs)
    if isinstance(data, dict):
        msgs = [m["id"] for n in [data.get("ui", {}), *nodes(data)]
                for m in n.get("messages", [])]
        print(" state", data.get("state"), "error", data.get("error", {}).get("id"),
              "messages", msgs, "session", "session" in data)
    return res.status, data, {k: c.value for k, c in jar.items()}


class Flow:
    def __init__(self, kind, current=None, query=""):
        print("begin", kind, query, "with session:", bool(current))
        self.path = "/self-service/" + kind
        self.cookies = {session: current} if current else {}
        status, data, jar = request(self.path + "/browser" + query, cookies=self.cookies)
        assert status == 200
        self.cookies.update({k: v for k, v in jar.items() if k.startswith("csrf")})
        self.csrf = token(data)
        assert self.csrf and len(self.cookies) == 1 + bool(current)
        self.id = data["id"]
        self.data = data

    def post(self, **body):
        status, data, jar = request(self.path + "?flow=" + self.id,
                                    dict(body, csrf_token=self.csrf), self.cookies)
        new = {k: v for k, v in jar.items() if k.startswith("csrf")}
        print(" csrf cookie reissued:", bool(new), "changed:",
              any(self.cookies.get(k) != v for k, v in new.items()),
              "body token:", ("same" if token(data) == self.csrf else "changed")
              if token(data) else "absent")
        return status, data, jar


def start(kind, current=None, unknown=False):
    flow = Flow(kind, current, "?refresh=true" if current else "")
    fields = {"traits": {"email": email}} if kind == "registration" else {"identifier": email}
    print("send unregistered" if unknown else "send")
    status, data, jar = flow.post(method="code", transient_payload={"permit_id": str(uuid.uuid4())},
                                  **fields)
    if unknown:
        assert 400 <= status < 500 and session not in jar and data.get("state") != "sent_email"
        return
    assert data.get("state") == "sent_email"
    status, data, _ = request(flow.path + "/flows?id=" + flow.id, cookies=flow.cookies)
    assert status == 200 and data["state"] == "sent_email"
    message = mail.get(timeout=30)
    assert message["recipient"] == email and message["code"]
    return flow, dict(method="code", code=message["code"], **fields)


def check(kind, current=None):
    flow, body = start(kind, current)
    if kind == "registration":
        body["transient_payload"] = {"bot_token": secrets.token_hex()}
    print("wrong")
    wrong = str((int(body["code"]) + 1) % 1000000).zfill(6)
    status, _, jar = flow.post(**dict(body, code=wrong))
    assert status == 400 and session not in jar
    print("correct, original csrf")
    status, data, jar = flow.post(**body)
    assert status == 200 and data.get("session")
    print("used, original csrf")
    status, replay, out = flow.post(**body)
    assert 400 <= status < 500 and session not in out and not replay.get("session")
    return jar.get(session, current), data["session"]["identity"]["id"]


def find(expected):
    query = urlencode({"credentials_identifier": email.strip().lower()})
    status, rows, _ = request("/admin/identities?" + query, admin=True)
    assert status == 200
    print(" credentials_identifier count", len(rows), "same identity:",
          bool(rows and rows[0]["id"] == expected))
    assert [r["id"] for r in rows] == ([expected] if expected else [])


def race():
    global email
    previous = email
    email = "race@example.org"
    find(None)
    pending, original = start("registration")
    winner, other = start("registration")
    status, data, _ = winner.post(**other, transient_payload={"bot_token": secrets.token_hex()})
    assert status == 200
    find(data["session"]["identity"]["id"])
    print("submit pending after winner")
    status, data, jar = pending.post(**original, transient_payload={"bot_token": secrets.token_hex()})
    assert 400 <= status < 500 and session not in jar and not data.get("session")
    email = previous


def context(data, name):
    for node in nodes(data):
        attr = node["attributes"]
        if attr.get("id") == name:
            return attr["text"]["context"]
    raise ValueError("missing settings node")


def totp(key):
    counter = int(time.time() // 30).to_bytes(8, "big")
    digest = hmac.digest(base64.b32decode(key), counter, "sha1")
    offset = digest[-1] & 15
    number = int.from_bytes(digest[offset:offset + 4], "big") & 0x7fffffff
    return str(number % 1000000).zfill(6)


def setup(current):
    flow = Flow("settings", current)
    key = context(flow.data, "totp_secret_key")["secret"]
    status, data, jar = flow.post(method="totp", totp_code=totp(key))
    assert status == 200 and data["state"] == "success"
    current = jar.get(session, current)
    flow = Flow("settings", current)
    status, data, _ = flow.post(method="lookup_secret", lookup_secret_regenerate=True)
    assert status == 200
    codes = context(data, "lookup_secret_codes")["secrets"]
    status, data, jar = flow.post(method="lookup_secret", lookup_secret_confirm=True)
    assert status == 200 and data["state"] == "success"
    return jar.get(session, current), key, codes


def credentials(current, with_totp, used):
    path = "/admin/identities/" + identity + "?include_credential=lookup_secret"
    status, data, _ = request(path, admin=True)
    assert status == 200
    creds = data["credentials"]
    print(" admin credentials", sorted(creds))
    rows = creds["lookup_secret"]["config"]["recovery_codes"]
    count = sum(bool(r.get("used_at")) for r in rows)
    print(" lookup total", len(rows), "with used_at", count)
    assert count == used and ("totp" in creds) == with_totp
    status, who, _ = request("/sessions/whoami", cookies={session: current})
    assert status == 200 and who["identity"]["id"] == identity
    types = sorted(who["identity"].get("credentials", {}))
    print(" same identity; credentials field present:", "credentials" in who["identity"],
          "types:", types, "authentication_methods:",
          [m["method"] for m in who["authentication_methods"]])
    assert who["authentication_methods"]


def history(current, last=None, expected=None):
    status, who, _ = request("/sessions/whoami", cookies={session: current})
    assert status == 200 and who["active"] and who["identity"]["id"] == identity
    records = [(m["method"], m["completed_at"]) for m in who["authentication_methods"]]
    stamp = who["authenticated_at"]
    print(" aal", who["authenticator_assurance_level"], "authenticated_at", stamp,
          "methods", records)
    if last:
        print(" same session", last["id"] == who["id"], "advanced", stamp != last["authenticated_at"])
        assert last["id"] == who["id"]
        if not expected:
            assert stamp == last["authenticated_at"] and who["authentication_methods"] == last["authentication_methods"]
        else:
            assert datetime.fromisoformat(stamp) > datetime.fromisoformat(last["authenticated_at"])
    if expected:
        eligible = sorted((datetime.fromisoformat(t), method) for method, t in records
                          if datetime.fromisoformat(t) <= datetime.fromisoformat(stamp))
        assert eligible and eligible[-1][1] == expected
        assert (datetime.fromisoformat(stamp) - eligible[-1][0]).total_seconds() <= 1
        if expected != "code":
            code = max(t for t, method in eligible if method == "code")
            assert (eligible[-1][0] - code).total_seconds() <= 900
    return who


def second(current, method, answer, refresh=False):
    flow = Flow("login", current, "?refresh=true&aal=aal2" if refresh else "?aal=aal2")
    field = "totp_code" if method == "totp" else "lookup_secret"
    status, data, jar = flow.post(method=method, **{field: answer})
    assert status == 200 and data.get("session")
    return jar.get(session, current)


def login():
    flow, body = start("login")
    status, _, jar = flow.post(**body)
    assert status == 200
    return jar[session]


server = HTTPServer(("", 8080), Sink)
threading.Thread(target=server.serve_forever, daemon=True).start()
for _ in range(60):
    try:
        if request("/admin/health/ready", admin=True)[0] == 200:
            break
    except OSError:
        pass
    time.sleep(1)
else:
    raise RuntimeError("not ready")

start("login", unknown=True)
registered, identity = check("registration")
logged, _ = check("login")
check("login", logged)
find(identity)
settings = Flow("settings", registered)
assert any(n["group"] == "passkey" for n in nodes(settings.data))
print("abandon settings before passkey submit")
find(identity)
race()
latest, key, codes = setup(registered)
credentials(latest, True, 0)
current = login()
first = history(current, expected="code")
current = second(current, "totp", totp(key))
strong = history(current, first, "totp")
print("remove TOTP")
status, data, jar = Flow("settings", latest).post(method="totp", totp_unlink=True)
assert status == 200 and data["state"] == "success"
latest = jar.get(session, latest)
credentials(latest, False, 0)
current = login()
first = history(current, expected="code")
current = second(current, "lookup_secret", codes[0]["text"])
strong = history(current, first, "lookup_secret")
credentials(current, False, 1)
print("aal2 refresh without new code")
current = second(current, "lookup_secret", codes[1]["text"], True)
again = history(current, strong, "lookup_secret")
print("interrupt after code send")
flow, body = start("login", current)
history(current, again)
status, _, jar = flow.post(**body)
assert status == 200
current = jar.get(session, current)
refreshed = history(current, again, "code")
print("interrupt after aal2 init")
Flow("login", current, "?refresh=true&aal=aal2")
history(current, refreshed)
current = second(current, "lookup_secret", codes[2]["text"], True)
history(current, refreshed, "lookup_secret")
credentials(current, False, 3)
