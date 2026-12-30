#!/usr/bin/env python3
"""Sets up OpenBao and Pocket ID. Run it through setup.sh; safe to run again.

The root token exists only while this runs.
"""
import base64
import json
import os
import pathlib
import sys
import time
import urllib.error
import urllib.request

HERE = pathlib.Path(__file__).resolve().parent
# What must survive between runs. setup.sh keeps it in a Secret.
STATE = pathlib.Path(os.environ["STATE"])
BAO = "http://127.0.0.1:18200/v1/"
POCKET = "http://127.0.0.1:11411/api/admin/"
RECOVERY = STATE / "recovery.json"
settings = json.loads((HERE / "settings.json").read_text())


def call(url, body=None, headers=None, method=None):
    data = None if body is None else json.dumps(body).encode()
    request = urllib.request.Request(url, data, {"Content-Type": "application/json", **(headers or {})},
                                     method=method or ("POST" if data else "GET"))
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            raw = response.read()
            return json.loads(raw) if raw else {}
    except urllib.error.HTTPError as error:
        # The body names the problem, never a secret.
        raise SystemExit(f"{request.method} {url}: {error.code} {error.read().decode()[:300]}")


def bao(path, body=None, token=None, method=None):
    return call(BAO + path, body, {"X-Vault-Token": token} if token else None, method)


def private(path, text):
    with open(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w") as file:
        file.write(text)


def wait(what, check):
    for _ in range(60):
        try:
            if check():
                return
        except (OSError, SystemExit):
            pass
        time.sleep(1)
    raise SystemExit(f"{what} did not start")


def root_token():
    if not bao("sys/init")["initialized"]:
        made = bao("sys/init", {"recovery_shares": 1, "recovery_threshold": 1})
        private(RECOVERY, json.dumps({"recovery_key": made["recovery_keys_base64"][0]}))
        wait("OpenBao", lambda: not bao("sys/seal-status")["sealed"])
        time.sleep(3)
        return made["root_token"]
    bao("sys/generate-root/attempt", method="DELETE")
    attempt = bao("sys/generate-root/attempt", {})
    done = bao("sys/generate-root/update",
               {"nonce": attempt["nonce"], "key": json.loads(RECOVERY.read_text())["recovery_key"]})
    encoded = done["encoded_token"]
    raw = base64.b64decode(encoded + "=" * (-len(encoded) % 4))
    return bytes(a ^ b for a, b in zip(raw, attempt["otp"].encode())).decode()


def gated(path):
    return f'''path "{path}" {{
  capabilities = ["create", "update"]
  control_group {{
    ttl = "5m"
    factor "owner" {{
      identity {{
        group_names = ["approvers"]
        approvals   = 1
      }}
    }}
  }}
}}
'''


def allowed(path):
    return f'path "{path}" {{\n  capabilities = ["create", "update"]\n}}\n'


def pocket(path, body=None):
    return call(POCKET + path, body, {"X-API-Key": os.environ["POCKET_ID_KEY"]})


def find_owner():
    users = {user["username"]: user for user in pocket("users?pagination[limit]=100")["data"]}
    return users.get(settings["owner"])


def pocket_client():
    """Creates the owner's account and OpenBao's sign-in client. Returns the client's id and secret."""
    # An email address is required, but nothing is ever sent.
    owner = find_owner() or pocket("users", {
        "username": settings["owner"], "firstName": settings["owner"], "lastName": "", "displayName": settings["owner"],
        "email": settings["owner"] + "@homelab.invalid", "emailVerified": True, "isAdmin": True, "disabled": False})
    saved = STATE / "client.json"
    if saved.exists() and saved.stat().st_size:
        client = json.loads(saved.read_text())
        if client.get("page") == settings["page"]:
            return client, owner
    client = pocket("clients", {
        "name": "Agent access", "callbackURLs": [settings["page"] + "/"], "logoutCallbackURLs": [],
        "isPublic": False, "pkceEnabled": True, "requiresReauthentication": True, "isGroupRestricted": False})
    secret = pocket(f"clients/{client['id']}/secrets", {})["secret"]
    private(saved, json.dumps({"id": client["id"], "secret": secret, "page": settings["page"]}))
    return json.loads(saved.read_text()), owner


def main():
    wait("OpenBao", lambda: "initialized" in bao("sys/init"))
    wait("Pocket ID", lambda: urllib.request.urlopen("http://127.0.0.1:11411/healthz", timeout=5).status < 300)
    token = root_token()
    put = lambda path, body: bao(path, body, token)
    try:
        mounts, auths = bao("sys/mounts", token=token)["data"], bao("sys/auth", token=token)["data"]
        if "transit/" not in mounts:
            put("sys/mounts/transit", {"type": "transit"})
        for name in ("approle", "oidc"):
            if name + "/" not in auths:
                put(f"sys/auth/{name}", {"type": name})

        for machine, access in settings["machines"].items():
            names = {kind: key_names(kind, machine) for kind in ("git", "ssh")}
            for name in names["git"] + names["ssh"]:
                put(f"transit/keys/{name}", {"type": "ed25519"})
            # Each entry is a pass the owner can hand out: what it may do, and for how long at most.
            passes = {kind: ("".join(allowed(f"transit/sign/{name}") for name in names[kind]), "8h") for kind in names}
            if "root" in access:
                # sudo only checks that the pass is valid.
                passes["root"] = ("", access["root"])
            for kind, (policy, longest) in passes.items():
                name = f"{machine}-{kind}"
                # An empty policy is refused, so sudo's pass names a path that does not exist.
                put(f"sys/policies/acl/{name}", {"policy": policy or 'path "none" {\n  capabilities = ["deny"]\n}\n'})
                put(f"auth/token/roles/{name}", {
                    "allowed_policies": [name], "orphan": True, "renewable": False,
                    "token_explicit_max_ttl": longest, "token_no_default_policy": False})
            # The agent's account may ask for all but root, which only the machine's own root asks for.
            for asker, kinds in askers(machine).items():
                policy = "".join(gated(f"auth/token/create/{machine}-{kind}") for kind in kinds)
                put(f"sys/policies/acl/ask-{asker}", {"policy": policy})
                put(f"auth/approle/role/{asker}", {
                    "token_policies": [f"ask-{asker}"], "token_ttl": "10m", "token_max_ttl": "10m",
                    "secret_id_num_uses": 0, "secret_id_ttl": 0})

        client, owner = pocket_client()
        put("auth/oidc/config", {"oidc_discovery_url": settings["pocket_id"], "oidc_client_id": client["id"],
                                 "oidc_client_secret": client["secret"], "default_role": "owner"})
        # Signing in only proves who the owner is, for setting up a device. It approves nothing by itself.
        put("sys/policies/acl/owner", {"policy": 'path "auth/token/lookup-self" {\n  capabilities = ["read"]\n}\n'})
        put("auth/oidc/role/owner", {
            "user_claim": "sub", "bound_subject": owner["id"], "allowed_redirect_uris": [settings["page"] + "/"],
            "oidc_scopes": ["openid", "profile"], "token_policies": ["owner"],
            "token_ttl": "10m", "token_max_ttl": "10m"})

        # The approver service (approver/server.mjs) approves after checking the owner's passkey.
        put("sys/policies/acl/approver", {"policy":
            allowed("sys/control-group/authorize") + allowed("sys/control-group/request")
            + 'path "sys/leases/revoke-prefix/auth/token/create" {\n  capabilities = ["update", "sudo"]\n}\n'})
        put("auth/approle/role/approver", {
            "token_policies": ["approver"], "token_ttl": "5m", "token_max_ttl": "5m", "secret_id_num_uses": 0, "secret_id_ttl": 0})
        role = bao("auth/approle/role/approver/role-id", token=token)["data"]["role_id"]
        saved = STATE / "approver.json"
        if not saved.exists() or not saved.stat().st_size:
            private(saved, json.dumps({"role_id": role, "secret_id": put("auth/approle/role/approver/secret-id", {})["data"]["secret_id"]}))
        # Its identity exists only after its first login, and the group needs it.
        login = bao("auth/approle/login", json.loads(saved.read_text()))["auth"]
        put("identity/group/name/approvers", {"member_entity_ids": [login["entity_id"]]})
        bao("auth/token/revoke-self", {}, login["client_token"])
    finally:
        bao("auth/token/revoke-self", {}, token)
    print("configured")


def key_names(kind, machine):
    """The keys of a machine, one per profile. The personal one has no suffix."""
    return [f"{kind}-{machine}" + ("" if profile == "personal" else f"-{profile}")
            for profile in settings["machines"][machine]["profiles"]]


def askers(machine):
    """Who may ask for what. Only the machine's own root may ask for root."""
    return {machine: ("git", "ssh"), **({f"{machine}-sudo": ("root",)} if "root" in settings["machines"][machine] else {})}


def enroll(machine):
    """Prints new credentials for a machine, as JSON, and cancels its old ones."""
    if machine not in settings["machines"]:
        raise SystemExit(f"{machine} is not in settings.json")
    token = root_token()
    try:
        made = {}
        for asker in askers(machine):
            path = f"auth/approle/role/{asker}/"
            old = call(BAO + path + "secret-id", None, {"X-Vault-Token": token}, "LIST") if has_secrets(path, token) else {}
            for accessor in old.get("data", {}).get("keys", []):
                bao(path + "secret-id-accessor/destroy", {"secret_id_accessor": accessor}, token)
            made[asker] = {"url": settings["page"], "machine": machine,
                           "role_id": bao(path + "role-id", token=token)["data"]["role_id"],
                           "secret_id": bao(path + "secret-id", {}, token)["data"]["secret_id"]}
        public = {}
        for name in key_names("git", machine) + key_names("ssh", machine):
            keys = bao(f"transit/keys/{name}", token=token)["data"]
            raw = base64.b64decode(keys["keys"][str(keys["latest_version"])]["public_key"])
            blob = b"\0\0\0\x0bssh-ed25519\0\0\0\x20" + raw
            # On the machine: git, git-work, ssh and ssh-work.
            public[name.replace(f"-{machine}", "")] = f"ssh-ed25519 {base64.b64encode(blob).decode()} openbao-{name}"
        print(json.dumps({"agent": made[machine], "sudo": made.get(f"{machine}-sudo"), "public": public}))
    finally:
        bao("auth/token/revoke-self", {}, token)


def has_secrets(path, token):
    request = urllib.request.Request(BAO + path + "secret-id", headers={"X-Vault-Token": token}, method="LIST")
    try:
        with urllib.request.urlopen(request, timeout=30):
            return True
    except urllib.error.HTTPError as error:
        if error.code == 404:
            return False
        raise


if sys.argv[1:] == ["passkey-link"]:
    # Works once and for 15 minutes. Whoever opens it can add a passkey, so it is for the owner only.
    code = pocket(f"users/{find_owner()['id']}/one-time-access-token", {"ttl": "15m"})["token"]
    print(f"{settings['pocket_id']}/lc/{code}")
elif sys.argv[1:2] == ["enroll"]:
    enroll(sys.argv[2])
else:
    main()
