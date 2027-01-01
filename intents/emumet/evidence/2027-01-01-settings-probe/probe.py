"""Only report status, metadata and comparisons, never raw responses."""
import json
import base64
import hmac
import queue
import secrets
import threading
import time
import uuid
import hashlib
from pathlib import Path
from datetime import datetime, timezone
from http.client import HTTPConnection
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, HTTPServer

mail = queue.Queue()
session = "ory_kratos_session"
points = json.loads(Path("/config/points").read_text())
authorization = Path("/config/authorization").read_text()
events = []


class Sink(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def do_POST(self):
        data = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        if self.path == "/courier/messages":
            mail.put(data)
        elif self.path in ('/auth-settings/hook', '/post'):
            reply = receive(self, data)
            self.send_response(reply)
            self.send_header('Content-Type', 'application/json')
            self.end_headers()
            if reply == 403:
                self.wfile.write(json.dumps({'messages': [{'instance_ptr': '#/', 'messages': [
                    {'id': 4000101, 'text': 'reauth', 'type': 'error'}]}]}).encode())
            return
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
    conn = HTTPConnection(host, 4434 if admin else 4433, timeout=5)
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
    return res.status, data, {k: c.value for k, c in jar.items()}


class Flow:
    def __init__(self, kind, current=None, query=""):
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
        return status, data, jar


def register():
    flow = Flow("registration")
    email = host + "@example.org"
    fields = dict(method="code", traits={"email": email})
    _, data, _ = flow.post(**fields, transient_payload={"permit_id": str(uuid.uuid4())})
    assert data["state"] == "sent_email"
    msg = mail.get(timeout=30)
    assert msg["recipient"] == email
    status, data, jar = flow.post(**fields, code=msg["code"],
                                  transient_payload={"bot_token": secrets.token_hex()})
    assert status == 200
    return jar[session], data["session"]["identity"]["id"], data["session"]["id"]


def b64(value):
    return base64.urlsafe_b64encode(value).decode().rstrip("=")


def decode(value):
    return base64.b64decode(value + "=" * (-len(value) % 4), altchars=b"-_", validate=True)


def create(options):
    # D15 passkey.rs: ES256, UP | UV | AT, CBOR none attestation.
    opts = json.loads(options)
    challenge = opts.get("credentialOptions", opts)["publicKey"]["challenge"]
    client = json.dumps(dict(type="webauthn.create", challenge=challenge,
                             origin="http://localhost:3000", crossOrigin=False)).encode()
    point = points.pop()
    cose = (bytes.fromhex("a5010203262001215820") + decode(point["x"]) +
            bytes.fromhex("225820") + decode(point["y"]))
    # Force both alphabet differences and padding for encoding comparisons.
    raw = b"\xfb\xff" + secrets.token_bytes(14)
    auth = (hashlib.sha256(b"localhost").digest() + b"\x45" + bytes(20) +
            len(raw).to_bytes(2, "big") + raw + cose)
    att = b"\xa3\x63fmt\x64none\x67attStmt\xa0\x68authData\x58" + bytes([len(auth)]) + auth
    value = dict(id=b64(raw), rawId=b64(raw), type="public-key",
                 response=dict(attestationObject=b64(att), clientDataJSON=b64(client)))
    return value["rawId"], json.dumps(value)


def keys():
    status, row, _ = request("/admin/identities/" + identity + "?include_credential=passkey",
                             admin=True)
    assert status == 200 and row["id"] == identity
    creds = row.get("credentials", {}).get("passkey", {}).get("config", {}).get("credentials")
    return [(r["id"], r.get("added_at")) for r in creds or []]


def receive(handler, data):
    if handler.headers.get_all("Authorization") != [authorization]:
        return 401
    post = handler.path == "/post"
    reply = post_status if post else pre_status
    cookie = data.get("session_cookie")
    status, who, _ = request("/sessions/whoami", cookies={session: cookie} if cookie else {})
    same = who.get("identity", {}).get("id") == identity == data.get("identity_id")
    same_session = who.get("id") == session_id
    count = len(keys())
    print(" hook", handler.path, sorted(data), "reply", reply, "admin_count", count,
          "passkey", data.get("method") == "passkey", "cookie", bool(cookie),
          "whoami", status, "same_identity", same, "same_session", same_session)
    if host == "observe":
        print(" ctx.request_cookies", data.get("request_cookies_present"),
              "flow.id present/match", bool(data.get("flow_id")), data.get("flow_id") == flow.id,
              "session.id present/match", bool(data.get("session_id")),
              data.get("session_id") == session_id)
    valid = (set(data) == {"method", "identity_id", "session_cookie"} and
             data.get("method") == "passkey" and cookie and status == 200 and same)
    events.append((handler.path, reply, count, bool(valid)))
    return reply


def submit(op, pre=204, post=204):
    global flow, pre_status, post_status, current
    pre_status, post_status = pre, post
    events.clear()
    before = keys()
    flow = Flow("settings", current)
    attrs = [n["attributes"] for n in nodes(flow.data) if n["group"] == "passkey"]
    print(host, op, "nodes", [a.get("name", a.get("id")) for a in attrs])
    values = {a.get("name"): a.get("value") for a in attrs}
    if op == "add":
        raw_id, value = create(values["passkey_create_data"])
        print(" rawId", raw_id)
        body = dict(passkey_settings_register=value)
    else:
        value = values["passkey_remove"]
        print(" remove", value, "hex_match", value == decode(before[0][0]).hex())
        body = dict(passkey_remove=value)
    if host == "short":
        status, who, _ = request("/sessions/whoami", cookies={session: current})
        assert status == 200
        stamp = datetime.fromisoformat(who["authenticated_at"])
        time.sleep(max(0, 63 - (datetime.now(timezone.utc) - stamp).total_seconds()))
        print(" elapsed_seconds", (datetime.now(timezone.utc) - stamp).total_seconds())
    status, data, jar = flow.post(method="passkey", **body)
    current = jar.get(session, current)
    msgs = [m["id"] for n in [data, data.get("ui", {}), *nodes(data)]
            for m in n.get("messages", [])]
    after = keys()
    print(" Kratos", status, "messages", msgs, "error", data.get("error", {}).get("id"),
          "hooks", len(events), "count", len(before), "->", len(after), "id/added_at", after)
    if host != "kratos":
        return
    checks["1J"].append(bool(events) and all(e[3] for e in events))
    reached = bool(events) and all(e[:3] == ("/auth-settings/hook", pre, len(before)) for e in events)
    if pre == 204:
        saved = len(after) == len(before) + (1 if op == "add" else -1)
        ok = status == 200 and saved
        if op == "add":
            normalized = b64(decode(after[0][0])) if len(after) == 1 else None
            print(" normalized", normalized, "matches rawId", normalized == raw_id)
            checks["5"].append(normalized == raw_id)
    elif pre == 403:
        ok = before == after and 400 <= status < 500 and 4000101 in msgs
    else:
        ok = before == after and status >= 400
    checks["1P"].append(reached and ok)


server = HTTPServer(("", 8080), Sink)
threading.Thread(target=server.serve_forever, daemon=True).start()
checks = {"1P": [], "1J": [], "5": []}
for host in ["kratos", "observe", "short"]:
    for _ in range(60):
        try:
            if request("/admin/health/ready", admin=True)[0] == 200:
                break
        except OSError:
            pass
        time.sleep(1)
    else:
        raise RuntimeError("not ready")
    current, identity, session_id = register()
    if host == "kratos":
        for operation in ["add", "remove"]:
            for response in [403, 401, 404, 204]:
                submit(operation, response)
        for name, results in checks.items():
            print("S0-" + name, results, "PASS" if all(results) else "FAIL")
    elif host == "observe":
        submit("add")
        submit("add", post=500)
    else:
        submit("add")
assert all(all(items) for items in checks.values())
