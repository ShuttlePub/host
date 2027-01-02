"""S0b probe. Every identity and secret here is disposable, so values are printed as observed."""
import base64
import hashlib
import hmac
import json
import queue
import secrets
import sys
import threading
import time
import uuid
from datetime import datetime, timezone
from http.client import HTTPConnection
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

HOST = "kratos"
PRE = "/auth-settings/hook"
POST = "/auth-settings/hook/persisted"
MESSAGE_IDS = {"reauth": 4000101, "other": 4000199}
REPLIES = ["reauth", "other", 401, 404, 204]
mail = queue.Queue()
session = "ory_kratos_session"
authorization = Path("/config/authorization").read_text()
events = []
pre_reply = 204
identity = session_id = current = flow_id = None


def dump(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True)


class Sink(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def do_POST(self):
        data = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        if self.path == "/courier/messages":
            mail.put(data)
        elif self.path in (PRE, POST):
            reply = receive(self, data)
            self.send_response(403 if reply in MESSAGE_IDS else reply)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            if reply in MESSAGE_IDS:
                self.wfile.write(json.dumps({"messages": [{"instance_ptr": "#/", "messages": [
                    {"id": MESSAGE_IDS[reply], "text": reply, "type": "error"}]}]}).encode())
            return
        else:
            assert self.path == "/registration/pre-persist"
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(b"{}")


def nodes(data):
    return data.get("ui", {}).get("nodes", [])


def node_name(node):
    return node["attributes"].get("name", node["attributes"].get("id"))


def group_names(data, group):
    return [node_name(n) for n in nodes(data) if n["group"] == group]


def find_node(data, name):
    return next((n for n in nodes(data) if node_name(n) == name), None)


def token(data):
    return next((n["attributes"]["value"] for n in nodes(data)
                 if n["attributes"].get("name") == "csrf_token"), None)


def messages(data):
    return [m["id"] for obj in [data, data.get("ui", {}), *nodes(data)]
            for m in obj.get("messages", [])]


def raw_request(method, path, body=None, cookies=None, admin=False):
    headers = {"Accept": "application/json", "Content-Type": "application/json"}
    headers["Host"] = "localhost:4434" if admin else "localhost:4433"
    if cookies:
        headers["Cookie"] = "; ".join(f"{k}={v}" for k, v in cookies.items())
    conn = HTTPConnection(HOST, 4434 if admin else 4433, timeout=15)
    conn.request(method, path, json.dumps(body) if body else None, headers)
    res = conn.getresponse()
    raw = res.read()
    conn.close()
    jar = SimpleCookie()
    for line in res.headers.get_all("Set-Cookie", []):
        jar.load(line)
    return res.status, res.headers.get("Content-Type", ""), raw, {k: c.value for k, c in jar.items()}


def request(path, body=None, cookies=None, admin=False):
    status, kind, raw, jar = raw_request("POST" if body else "GET", path, body, cookies, admin)
    if raw and "json" not in kind:
        print("non-JSON", status, kind)
        raw = None
    return status, json.loads(raw or b"{}"), jar


class Flow:
    def __init__(self, kind, cookie=None):
        self.path = "/self-service/" + kind
        self.cookies = {session: cookie} if cookie else {}
        status, data, jar = request(self.path + "/browser", cookies=self.cookies)
        assert status == 200, (status, data)
        self.cookies.update({k: v for k, v in jar.items() if k.startswith("csrf")})
        self.csrf = token(data)
        assert self.csrf
        self.id = data["id"]
        self.data = data

    def post(self, **body):
        return request(self.path + "?flow=" + self.id,
                       dict(body, csrf_token=self.csrf), self.cookies)


def take_code(email):
    message = mail.get(timeout=30)
    assert message["recipient"] == email and message["code"], message
    return message["code"]


def sign_in():
    """A code-only identity: registered by code, then logged in again by code."""
    email = "s0b-" + secrets.token_hex(4) + "@example.org"
    flow = Flow("registration")
    fields = dict(method="code", traits={"email": email})
    _, data, _ = flow.post(**fields, transient_payload={"permit_id": str(uuid.uuid4())})
    assert data["state"] == "sent_email", data
    status, data, _ = flow.post(**fields, code=take_code(email),
                                transient_payload={"bot_token": secrets.token_hex()})
    assert status == 200, (status, data)
    emails.append(email)
    return login(email)


def login(email):
    flow = Flow("login")
    _, data, _ = flow.post(method="code", identifier=email)
    assert data["state"] == "sent_email", data
    status, data, jar = flow.post(method="code", identifier=email, code=take_code(email))
    assert status == 200, (status, data)
    who = data["session"]
    print("signed in by code", email, "identity", who["identity"]["id"], "session", who["id"],
          "methods", [m["method"] for m in who["authentication_methods"]],
          "credential types", sorted(admin_identity(who["identity"]["id"], "")["credentials"]))
    return jar[session], who["identity"]["id"], who["id"]


def admin_identity(who, query="?include_credential=totp&include_credential=lookup_secret"):
    status, row, _ = request("/admin/identities/" + who + query, admin=True)
    assert status == 200 and row["id"] == who, (status, row)
    return row


def credentials():
    found = admin_identity(identity)["credentials"]
    return {k: v for k, v in found.items() if k in ("totp", "lookup_secret")}


def brief(creds):
    parts = []
    if "totp" in creds:
        parts.append("totp")
    if "lookup_secret" in creds:
        codes = creds["lookup_secret"]["config"]["recovery_codes"]
        used = sum(1 for c in codes if c.get("used_at"))
        parts.append(f"lookup_secret({len(codes)} codes, {used} used)")
    return "+".join(parts) or "none"


def receive(handler, data):
    if handler.headers.get_all("Authorization") != [authorization]:
        print(" hook", handler.path, "BAD AUTHORIZATION")
        return 401
    reply = pre_reply if handler.path == PRE else 204
    cookie = data.get("session_cookie")
    status, who, _ = request("/sessions/whoami", cookies={session: cookie} if cookie else {})
    creds = credentials()
    event = dict(path=handler.path, body=data, reply=reply, whoami=status,
                 who_identity=who.get("identity", {}).get("id"), who_session=who.get("id"),
                 credentials=creds)
    events.append(event)
    print(" hook", handler.path, "method", data.get("method"), "keys", sorted(data),
          "reply", reply, "admin", brief(creds), "whoami", status,
          "identity_match", event["who_identity"] == identity == data.get("identity_id"),
          "session_match", event["who_session"] == session_id,
          "flow_match", data.get("flow_id") == flow_id)
    return reply


def settings_flow(label):
    flow = Flow("settings", current)
    print(label, "flow", flow.id, "nodes totp", group_names(flow.data, "totp"),
          "lookup_secret", group_names(flow.data, "lookup_secret"))
    return flow


def submit(flow, reply=204, **body):
    global pre_reply, current, flow_id
    pre_reply, flow_id = reply, flow.id
    events.clear()
    status, data, jar = flow.post(**body)
    current = jar.get(session, current)
    print(" submit", sorted(body), "-> Kratos", status, "state", data.get("state"),
          "messages", messages(data), "error", data.get("error", {}).get("id"),
          "hooks", [e["path"] for e in events])
    if sys.argv[1:]:
        whoami(" after submit:")
    return status, data


def totp(secret, offset=0):
    key = base64.b32decode(secret + "=" * (-len(secret) % 8))
    counter = int(time.time() // 30) + offset
    mac = hmac.new(key, counter.to_bytes(8, "big"), hashlib.sha1).digest()
    start = mac[-1] & 15
    return f"{(int.from_bytes(mac[start:start + 4], 'big') & 0x7fffffff) % 1000000:06d}"


def totp_secret(data):
    attributes = find_node(data, "totp_secret_key")["attributes"]
    return attributes["text"]["context"]["secret"]


def lookup_codes(data):
    attributes = find_node(data, "lookup_secret_codes")["attributes"]
    return [item["context"]["secret"] for item in attributes["text"]["context"]["secrets"]]


def unused_codes():
    codes = credentials().get("lookup_secret", {}).get("config", {}).get("recovery_codes", [])
    return sorted(c["code"] for c in codes if not c.get("used_at"))


def hook_ok(method, reply):
    pre = [e for e in events if e["path"] == PRE]
    return len(pre) == 1 and pre[0]["body"].get("method") == method and pre[0]["reply"] == reply


def judge_1t(operation, method, reply, before, status, data):
    after = credentials()
    unchanged = before == after
    msgs = messages(data)
    reached = hook_ok(method, reply)
    detail = dict(reached=reached, status=status, messages=msgs, unchanged=unchanged,
                  admin=f"{brief(before)} -> {brief(after)}")
    if reply in MESSAGE_IDS:
        ok = unchanged and 400 <= status < 500 and MESSAGE_IDS[reply] in msgs
    elif reply in (401, 404):
        ok = unchanged and status >= 400
    else:
        kind = "totp" if method == "totp" else "lookup_secret"
        saved = (kind in after) != (operation == "unlink")
        ok = status == 200 and saved and not unchanged
        detail["saved"] = saved
    checks_1t.append((operation, reply, bool(reached and ok)))
    print(" judge", operation, reply, dump(detail), "PASS" if reached and ok else "FAIL")


def link_once(label, reply):
    flow = settings_flow(label)
    before = credentials()
    secret = totp_secret(flow.data)
    status, data = submit(flow, reply, method="totp", totp_code=totp(secret))
    return before, status, data


def s0_1t():
    print("\n=== S0-1T: totp link / unlink, lookup confirm ===")
    for reply in REPLIES:
        before, status, data = link_once(f"link reply={reply}", reply)
        judge_1t("link", "totp", reply, before, status, data)
        if reply != 204:
            rejected_without_persisted.append(all(e["path"] == PRE for e in events)
                                              and "totp" not in credentials())
    for reply in REPLIES:
        flow = settings_flow(f"unlink reply={reply}")
        before = credentials()
        status, data = submit(flow, reply, method="totp", totp_unlink=True)
        judge_1t("unlink", "totp", reply, before, status, data)
    for reply in REPLIES:
        flow = settings_flow(f"confirm reply={reply}")
        status, data = submit(flow, reply, method="lookup_secret", lookup_secret_regenerate=True)
        regenerate_silent.append(not events and status == 200)
        codes = lookup_codes(data)
        print(" codes", len(codes), codes,
              "nodes after regenerate", group_names(data, "lookup_secret"))
        before = credentials()
        status, data = submit(flow, reply, method="lookup_secret", lookup_secret_confirm=True)
        judge_1t("confirm", "lookup_secret", reply, before, status, data)
        confirm_pre_only.append([e["path"] for e in events] == [PRE])
        if reply == 204:
            print(" saved codes equal the shown codes", unused_codes() == sorted(codes))


def s0_2():
    print("\n=== S0-2: lookup_secret_disable (record only) ===")
    for reply in ["reauth", 204]:
        flow = settings_flow(f"disable reply={reply}")
        node = find_node(flow.data, "lookup_secret_disable")
        print(" disable node", dump(node) if node else None)
        before = credentials()
        status, data = submit(flow, reply, method="lookup_secret", lookup_secret_disable=True)
        print(" hook methods", [e["body"].get("method") for e in events],
              "admin", brief(before), "->", brief(credentials()))


def s0_6():
    print("\n=== S0-6 / S0-4T: product jsonnet, one identity ===")
    flow = settings_flow("fresh identity")
    print(" totp nodes", dump([n for n in nodes(flow.data) if n["group"] == "totp"]))
    secret = totp_secret(flow.data)
    valid = {totp(secret, offset) for offset in range(-2, 3)}
    wrong = next(c for c in ("000000", "111111", "222222", "333333", "444444", "555555")
                 if c not in valid)

    print("-- wrong code")
    status, data = submit(flow, 204, method="totp", totp_code=wrong)
    print(" wrong-code response shape", dump(dict(
        status=status, keys=sorted(data), state=data.get("state"),
        ui_messages=data.get("ui", {}).get("messages"),
        node_messages={node_name(n): n["messages"] for n in nodes(data) if n["messages"]},
        totp_nodes=group_names(data, "totp"),
        same_flow=data.get("id") == flow.id,
        same_secret=bool(find_node(data, "totp_secret_key")) and totp_secret(data) == secret)))
    wrong_ok = POST not in [e["path"] for e in events] and "totp" not in credentials()
    print(" admin", brief(credentials()))

    print("-- rejected by the pre-persist hook")
    flow = settings_flow("rejected")
    status, data = submit(flow, "reauth", method="totp", totp_code=totp(totp_secret(flow.data)))
    rejected_ok = hook_ok("totp", "reauth") and POST not in [e["path"] for e in events] \
        and "totp" not in credentials()
    print(" admin", brief(credentials()))

    print("-- link")
    flow = settings_flow("link")
    status, data = submit(flow, 204, method="totp", totp_code=totp(totp_secret(flow.data)))
    linked_at_value.append(datetime.now(timezone.utc).isoformat())
    linked = list(events)
    for event in linked:
        print(" body", event["path"], dump(event["body"]))
    two = [e["path"] for e in linked] == [PRE, POST]
    check_1 = two and all(
        set(e["body"]) == {"method", "identity_id", "session_cookie", "flow_id"}
        and e["body"]["method"] == "totp" and e["body"]["identity_id"] == identity
        and e["body"]["flow_id"] == flow.id for e in linked)
    check_2 = two and all(e["whoami"] == 200 and e["who_identity"] == identity
                          and e["who_session"] == session_id for e in linked)
    check_3 = two and "totp" in linked[1]["credentials"]
    if two:
        print(" same cookie in both bodies",
              linked[0]["body"]["session_cookie"] == linked[1]["body"]["session_cookie"])

    print("-- lookup regenerate and confirm")
    flow = settings_flow("regenerate")
    print(" lookup nodes", dump([n for n in nodes(flow.data) if n["group"] == "lookup_secret"]))
    status, data = submit(flow, 204, method="lookup_secret", lookup_secret_regenerate=True)
    regenerate_silent.append(not events and status == 200)
    codes = lookup_codes(data)
    print(" lookup nodes after regenerate",
          dump([n for n in nodes(data) if n["group"] == "lookup_secret"]))
    status, data = submit(flow, 204, method="lookup_secret", lookup_secret_confirm=True)
    confirm_pre_only.append([e["path"] for e in events] == [PRE])
    for event in events:
        print(" body", event["path"], dump(event["body"]))
    print(" confirm status", status, "saved codes equal the shown codes",
          unused_codes() == sorted(codes))
    saved = status == 200 and unused_codes() == sorted(codes)
    settings_flow("configured")

    checks_6["1 bodies match (identity, flow_id, method)"] = check_1
    checks_6["2 both cookies: same identity and session"] = check_2
    checks_6["3 admin API has totp at the persisted hook"] = check_3
    checks_6["4 wrong code / rejected: no persisted hook, no totp"] = (
        wrong_ok and rejected_ok and len(rejected_without_persisted) == 4
        and all(rejected_without_persisted))
    checks_6["5 regenerate: no hook; confirm: pre-persist only"] = (
        all(regenerate_silent) and all(confirm_pre_only) and saved)


def delete(who, kind):
    status, content_type, raw, _ = raw_request(
        "DELETE", f"/admin/identities/{who}/credentials/{kind}", admin=True)
    print(" DELETE", kind, "->", status, content_type or "(no content type)",
          raw.decode() or "(empty body)")
    return status, json.loads(raw) if raw else None


def types():
    return sorted(admin_identity(identity)["credentials"])


def s0_10():
    print("\n=== S0-10: admin API DELETE, lookup then totp ===")
    plain = admin_identity(identity, "")["credentials"]["totp"]
    included = admin_identity(identity)["credentials"]["totp"]
    print(" linked at (probe clock)", linked_at_value[0])
    print(" totp without include_credential", dump(plain))
    print(" totp with include_credential", dump(included))
    print(" lookup_secret", dump(admin_identity(identity)["credentials"]["lookup_secret"]))
    print("-- present")
    print(" credential types", types())
    existing = []
    for kind in ["lookup_secret", "totp"]:
        status, _ = delete(identity, kind)
        left = types()
        print(" credential types", left)
        existing.append(200 <= status < 300 and kind not in left)
    print("-- absent")
    absent = {kind: delete(identity, kind) for kind in ["lookup_secret", "totp"]}
    print(" credential types", types())
    print("-- unknown identity")
    unknown_id = str(uuid.uuid4())
    unknown = {kind: delete(unknown_id, kind) for kind in ["lookup_secret", "totp"]}
    for kind in absent:
        a, u = absent[kind], unknown[kind]

        def reason(answer):
            error = (answer[1] or {}).get("error", {})
            return answer[0], error.get("message"), error.get("reason")

        print(" ", kind, "absent", reason(a), "| unknown identity", reason(u),
              "| distinguishable", reason(a) != reason(u))
    checks_10.extend(existing)


def lookup_nodes(label, data):
    found = [n for n in nodes(data) if n["group"] == "lookup_secret"]
    print(label, "lookup_secret nodes", group_names(data, "lookup_secret"))
    print(label, "nodes json", dump(found))


def shown(label):
    print(label, "admin", brief(credentials()), "unused", unused_codes())


def whoami(label):
    status, who, _ = request("/sessions/whoami", cookies={session: current})
    if status != 200:
        print(label, "whoami", status, dump(who.get("error")))
        return
    print(label, "session", who["id"], "aal", who["authenticator_assurance_level"],
          "authenticated_at", who["authenticated_at"], "authentication_methods",
          [(m["method"], m.get("aal"), m.get("completed_at")) for m in who["authentication_methods"]])


def replace(flow, label):
    """Send regenerate and confirm on the given flow, whatever nodes it shows."""
    old = unused_codes()
    status, data = submit(flow, 204, method="lookup_secret", lookup_secret_regenerate=True)
    lookup_nodes(label + " regenerate response:", data)
    if status != 200 or not find_node(data, "lookup_secret_codes"):
        print(label, "regenerate gave no codes", dump(data))
        return
    codes = sorted(lookup_codes(data))
    print(label, "shown codes", codes, "none of them among the old ones", not set(codes) & set(old))
    print(label, "admin unchanged before confirm", unused_codes() == old)
    status, data = submit(flow, 204, method="lookup_secret", lookup_secret_confirm=True)
    shown(label + " after confirm:")
    saved = unused_codes()
    print(label, "confirm status", status, "saved equals shown", saved == codes,
          "old unused codes left", sorted(set(saved) & set(old)))


def reissue():
    global current, session_id
    print("\n=== reissue setup: register lookup (no totp) ===")
    whoami("setup:")
    replace(settings_flow("setup"), "setup")

    print("\n=== (a) new flow, lookup_secret_reveal, then regenerate and confirm ===")
    flow = settings_flow("a")
    lookup_nodes("a fresh:", flow.data)
    status, data = submit(flow, 204, method="lookup_secret", lookup_secret_reveal=True)
    lookup_nodes("a after reveal:", data)
    replace(flow, "a")

    print("\n=== (b) new flow, regenerate without reveal (no regenerate node), confirm ===")
    flow = settings_flow("b")
    lookup_nodes("b fresh:", flow.data)
    replace(flow, "b")

    print("\n=== (d) lookup_secret_disable, then a new flow ===")
    whoami("d:")
    flow = settings_flow("d")
    status, data = submit(flow, 204, method="lookup_secret", lookup_secret_disable=True)
    shown("d after disable:")
    lookup_nodes("d disable response:", data)
    flow = settings_flow("d new")
    lookup_nodes("d new flow:", flow.data)
    replace(flow, "d new")

    print("\n=== (c) signed in again by code, then second step ===")
    first = session_id
    current, who, session_id = login(emails[-1])
    assert who == identity and session_id != first
    whoami("c code only:")
    lookup_nodes("c code only:", settings_flow("c code only").data)
    status, data, jar = request("/self-service/login/browser?aal=aal2", cookies={session: current})
    assert status == 200, (status, data)
    cookies = {session: current, **{k: v for k, v in jar.items() if k.startswith("csrf")}}
    code = unused_codes()[0]
    status, data, jar = request("/self-service/login?flow=" + data["id"],
                                dict(method="lookup_secret", lookup_secret=code,
                                     csrf_token=token(data)), cookies)
    assert status == 200, (status, data)
    current = jar.get(session, current)
    print("c second step by recovery code", code, "->", status)
    whoami("c after second step:")
    shown("c after second step:")
    flow = settings_flow("c after second step")
    lookup_nodes("c after second step:", flow.data)


def login_flow(label, query):
    status, data, jar = request("/self-service/login/browser" + query, cookies={session: current})
    if status != 200:
        print(label, "GET /self-service/login/browser" + query, "->", status, dump(data))
        return None, None
    print(label, "GET /self-service/login/browser" + query, "->", status,
          "requested_aal", data.get("requested_aal"), "refresh", data.get("refresh"),
          "node groups", sorted({n["group"] for n in nodes(data)}))
    cookies = {session: current, **{k: v for k, v in jar.items() if k.startswith("csrf")}}
    return data, cookies


def login_submit(label, flow, cookies, **body):
    global current
    status, data, jar = request("/self-service/login?flow=" + flow["id"],
                                dict(body, csrf_token=token(flow)), cookies)
    current = jar.get(session, current)
    print(label, "submit", sorted(body), "->", status, "state", data.get("state"),
          "messages", messages(data), "error", dump(data.get("error")))
    return status, data


def second_step():
    print("\n=== setup: code session registers lookup (the confirm makes it aal2) ===")
    whoami("setup:")
    replace(settings_flow("setup"), "setup")

    print("\n=== (1) ?aal=aal2 without refresh ===")
    login_flow("1", "?aal=aal2")
    whoami("1 after:")

    print("\n=== (2) refresh=true by mailed code, then ?aal=aal2 with a recovery code ===")
    flow, cookies = login_flow("2 refresh", "?refresh=true")
    fields = dict(method="code", identifier=emails[-1])
    status, data = login_submit("2 refresh", flow, cookies, **fields)
    assert data.get("state") == "sent_email", (status, data)
    status, data = login_submit("2 refresh", flow, cookies, code=take_code(emails[-1]), **fields)
    assert status == 200, (status, data)
    whoami("2 after refresh:")
    flow, cookies = login_flow("2 second", "?aal=aal2")
    if flow:
        code = unused_codes()[0]
        print("2 second recovery code", code)
        login_submit("2 second", flow, cookies, method="lookup_secret", lookup_secret=code)
        whoami("2 after second step:")
        shown("2 after second step:")


server = HTTPServer(("", 8080), Sink)
threading.Thread(target=server.serve_forever, daemon=True).start()
checks_1t, checks_6, checks_10 = [], {}, []
rejected_without_persisted, regenerate_silent, confirm_pre_only = [], [], []
linked_at_value = []
emails = []

for _ in range(60):
    try:
        if request("/admin/health/ready", admin=True)[0] == 200:
            break
    except OSError:
        pass
    time.sleep(1)
else:
    raise RuntimeError("not ready")
print("Kratos", request("/admin/version", admin=True)[1])

if sys.argv[1:] == ["reissue"]:
    current, identity, session_id = sign_in()
    reissue()
    sys.exit()

if sys.argv[1:] == ["second-step"]:
    current, identity, session_id = sign_in()
    second_step()
    sys.exit()

current, identity, session_id = sign_in()
s0_1t()
s0_2()

current, identity, session_id = sign_in()
s0_6()
s0_10()

print("\n=== summary ===")
for operation in ["link", "unlink", "confirm"]:
    rows = [(reply, ok) for op, reply, ok in checks_1t if op == operation]
    print("S0-1T", operation, rows,
          "PASS" if len(rows) == 5 and all(ok for _, ok in rows) else "FAIL")
for name, ok in checks_6.items():
    print("S0-6", name, "PASS" if ok else "FAIL")
print("S0-10 (1) present: 2xx and the type is gone (lookup_secret, totp)", checks_10,
      "PASS" if len(checks_10) == 2 and all(checks_10) else "FAIL")
assert len(checks_1t) == 15 and all(ok for *_, ok in checks_1t)
assert all(checks_6.values()) and all(checks_10)
