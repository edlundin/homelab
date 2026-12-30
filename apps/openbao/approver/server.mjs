// Rings the owner's devices about a request, and passes an approval to OpenBao after checking the
// owner's passkey. Uses only what Node has built in, so there is nothing to install or build.
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";

const b64 = (data) => Buffer.from(data).toString("base64url");
const raw = (text) => Buffer.from(String(text ?? ""), "base64url");
const sha256 = (data) => crypto.createHash("sha256").update(data).digest();

/** Checks a passkey's answer (WebAuthn level 2, section 7.2). Throws if anything is off. */
export function verifyAssertion({ answer, passkey, challenge, origin }) {
  const client = JSON.parse(raw(answer.clientDataJSON).toString());
  const data = raw(answer.authenticatorData);
  if (client.type !== "webauthn.get") throw new Error("wrong type");
  if (client.challenge !== challenge) throw new Error("wrong challenge");
  if (client.origin !== origin || client.crossOrigin) throw new Error("wrong origin");
  if (data.length < 37 || !data.subarray(0, 32).equals(sha256(new URL(origin).hostname))) throw new Error("wrong site");
  // Bit 0: someone was there. Bit 2: Face ID, Touch ID or the passcode confirmed who.
  if ((data[32] & 5) !== 5) throw new Error("the owner was not verified");
  const key = crypto.createPublicKey({ key: raw(passkey.publicKey), format: "der", type: "spki" });
  const signed = Buffer.concat([data, sha256(raw(answer.clientDataJSON))]);
  if (!crypto.verify(key.asymmetricKeyType === "ed25519" ? null : "sha256", signed, key, raw(answer.signature))) {
    throw new Error("wrong signature");
  }
}

/** Checks the answer of a Mac's key, which its Secure Enclave uses only after Touch ID. Throws if anything is off. */
export function verifyMac({ mac, macs, purpose }) {
  const known = macs.find(({ publicPoint }) => publicPoint === mac.key);
  if (!known) throw new Error("unknown Mac");
  const point = Buffer.from(known.publicPoint, "base64");
  const key = crypto.createPublicKey({ format: "jwk", key: { kty: "EC", crv: "P-256", x: b64(point.subarray(0, 32)), y: b64(point.subarray(32)) } });
  const signed = Buffer.from(`openbao-approver\n${purpose}\n${mac.challenge}`);
  if (!crypto.verify("sha256", signed, key, Buffer.from(String(mac.signature), "base64"))) throw new Error("wrong signature");
}

/** Encrypts a push message so that only the subscribed device can read it (RFC 8291). */
export function encryptPush(text, { p256dh, auth }, { privateKey, salt = crypto.randomBytes(16) } = {}) {
  const local = crypto.createECDH("prime256v1");
  if (privateKey) local.setPrivateKey(privateKey); else local.generateKeys();
  const device = raw(p256dh), own = local.getPublicKey();
  const derive = (secret, salted, info, size) => Buffer.from(crypto.hkdfSync("sha256", secret, salted, info, size));
  const secret = derive(local.computeSecret(device), raw(auth), Buffer.concat([Buffer.from("WebPush: info\0"), device, own]), 32);
  const cipher = crypto.createCipheriv("aes-128-gcm", derive(secret, salt, "Content-Encoding: aes128gcm\0", 16),
    derive(secret, salt, "Content-Encoding: nonce\0", 12));
  const size = Buffer.alloc(4);
  size.writeUInt32BE(4096);
  return Buffer.concat([salt, size, Buffer.from([own.length]), own, cipher.update(Buffer.concat([Buffer.from(text), Buffer.from([2])])),
    cipher.final(), cipher.getAuthTag()]);
}

/** What a request is for, from the path that OpenBao recorded. */
export function describe(request) {
  const [, machine, kind] = /^auth\/token\/create\/([a-z0-9]+)-(git|ssh|root)$/.exec(request.request_path) ?? [];
  if (!machine) return null;
  const { ttl, meta = {} } = request.request_data ?? {};
  const text = (value) => String(value ?? "").slice(0, 500);
  return { machine, kind, ttl: text(ttl), reason: text(meta.reason), command: text(meta.command), approved: request.approved === true };
}

export function createApp({ origin, bao, statePath, credentials, macs = [], pushFetch = fetch, now = Date.now, patience = 15_000 }) {
  const MINUTES = 60_000;
  let state = { passkeys: [], devices: [] };
  try { state = JSON.parse(fs.readFileSync(statePath, "utf8")); } catch (error) { if (error.code !== "ENOENT") throw error; }
  const save = () => {
    fs.writeFileSync(statePath + ".new", JSON.stringify(state), { mode: 0o600 });
    fs.renameSync(statePath + ".new", statePath);
  };
  if (!state.pushKey) {
    state.pushKey = crypto.generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey.export({ format: "jwk" });
    save();
  }
  // Both live for minutes only, so a restart may forget them.
  const challenges = new Map(), codes = new Map(), rung = new Map();
  // Macs that are waiting for a request, and until when one counts as present.
  const listeners = new Set();
  let macPresentUntil = 0;
  const remember = (map, key, value, life) => {
    for (const [old, { until }] of map) if (until < now()) map.delete(old);
    if (map.size >= 1000) throw new Fail(429, "Too many open requests. Try again in a few minutes.");
    map.set(key, { value, until: now() + life });
  };
  const take = (map, key) => {
    const found = map.get(key);
    map.delete(key);
    return found && found.until >= now() ? found.value : null;
  };

  async function openbao(path, { token, body } = {}) {
    const response = await fetch(`${bao}/v1/${path}`, {
      method: body ? "POST" : "GET", headers: token ? { "X-Vault-Token": token } : {},
      body: body && JSON.stringify(body), signal: AbortSignal.timeout(10_000),
    });
    const result = response.status === 204 ? {} : await response.json();
    if (!response.ok) throw new Fail(response.status === 403 ? 403 : 404, "This request has expired or was already used.");
    return result;
  }
  async function ownToken() {
    const { role_id, secret_id } = JSON.parse(fs.readFileSync(credentials, "utf8"));
    return (await openbao("auth/approle/login", { body: { role_id, secret_id } })).auth.client_token;
  }
  async function lookUp(accessor) {
    if (!/^[\w.-]{8,128}$/.test(accessor ?? "")) throw new Fail(400, "That is not a valid link.");
    const token = await ownToken();
    const request = describe((await openbao("sys/control-group/request", { token, body: { accessor } })).data);
    if (!request) throw new Fail(404, "This is not a request from an agent.");
    return { token, request };
  }

  async function push(device, text) {
    const { x, y } = state.pushKey, seconds = Math.floor(now() / 1000);
    const claims = [{ typ: "JWT", alg: "ES256" }, { aud: new URL(device.endpoint).origin, exp: seconds + 3600, sub: origin }]
      .map((part) => b64(JSON.stringify(part))).join(".");
    const key = crypto.createPrivateKey({ key: state.pushKey, format: "jwk" });
    const signature = b64(crypto.sign("sha256", Buffer.from(claims), { key, dsaEncoding: "ieee-p1363" }));
    const response = await pushFetch(device.endpoint, {
      method: "POST", body: encryptPush(text, device), signal: AbortSignal.timeout(10_000),
      headers: {
        Authorization: `vapid t=${claims}.${signature}, k=${b64(Buffer.concat([Buffer.from([4]), raw(x), raw(y)]))}`,
        // The request is gone after 5 minutes, and so should its alert be.
        "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: "300", Urgency: "high",
      },
    });
    // The device removed the page, or turned notifications off.
    if (response.status === 404 || response.status === 410) {
      state.devices = state.devices.filter(({ endpoint }) => endpoint !== device.endpoint);
      save();
    }
    if (!response.ok) throw new Error(`push service answered ${response.status}`);
  }
  async function ring(title, body, navigate) {
    const text = JSON.stringify({ web_push: 8030, notification: { title, body, navigate, silent: false } });
    const results = await Promise.allSettled(state.devices.map((device) => push(device, text)));
    for (const { reason } of results) if (reason) console.error(`could not ring a device: ${reason.message}`);
    return results.filter(({ status }) => status === "fulfilled").length;
  }

  function challengeFor(purpose) {
    const challenge = b64(crypto.randomBytes(32));
    remember(challenges, challenge, purpose, 5 * MINUTES);
    return { challenge, passkeys: state.passkeys.map(({ id }) => id) };
  }
  /** Throws unless the owner's passkey signed a challenge made for exactly this purpose. */
  function checkMac(mac, purpose) {
    if (take(challenges, String(mac.challenge)) !== purpose) throw new Fail(403, "That took too long. Try again.");
    try { verifyMac({ mac, macs, purpose }); } catch (error) {
      console.error(`refused a Mac: ${error.message}`);
      throw new Fail(403, "This Mac was not accepted.");
    }
  }
  function checkOwner(answer, purpose) {
    const challenge = JSON.parse(raw(answer?.clientDataJSON).toString() || "{}").challenge;
    if (!challenge || take(challenges, challenge) !== purpose) throw new Fail(403, "That took too long. Try again.");
    const passkey = state.passkeys.find(({ id }) => id === answer.id);
    if (!passkey) throw new Fail(403, "This passkey is not set up here.");
    try { verifyAssertion({ answer, passkey, challenge, origin }); } catch (error) {
      console.error(`refused a passkey: ${error.message}`);
      throw new Fail(403, "The passkey was not accepted.");
    }
  }

  const routes = {
    /** From an agent's machine. The text comes from OpenBao, so nobody can ring with a made-up request. */
    "POST /approver/alert": async ({ accessor }) => {
      const { request } = await lookUp(accessor);
      if (rung.get(accessor)?.until >= now()) return { devices: 1 };
      const entry = { dismissed: false };
      remember(rung, accessor, entry, 5 * MINUTES);
      const what = { git: "sign commits", ssh: "log in to servers", root: "use sudo" }[request.kind];
      const phone = () => ring(`${request.machine} wants to ${what}`, request.command || request.reason, `${origin}/r/${accessor}`);
      for (const wake of listeners) wake();
      if (macPresentUntil < now()) return { devices: await phone() };
      // The Mac shows a prompt. The phone rings only if nobody answers there.
      setTimeout(async () => {
        try {
          if (!entry.dismissed && !(await lookUp(accessor)).request.approved) await phone();
        } catch (error) {
          if (!(error instanceof Fail)) console.error(error);
        }
      }, patience).unref();
      return { devices: 1 };
    },
    /** Answers with the next request that a Mac has not shown yet, or with nothing after 25 seconds. */
    "POST /approver/wait": async ({ away, seen }) => {
      const next = async () => {
        if (away) return null;
        for (const [accessor, { value, until }] of rung) {
          if (until < now() || value.dismissed || (Array.isArray(seen) && seen.includes(accessor))) continue;
          try {
            const { request } = await lookUp(accessor);
            if (!request.approved) return { accessor, request, challenge: challengeFor(`approve ${accessor}`).challenge };
          } catch (error) {
            if (!(error instanceof Fail)) throw error;
          }
        }
        return null;
      };
      // Longer than a wait, to cover the moment between two.
      if (!away) macPresentUntil = now() + 40_000;
      const found = await next();
      if (found) return found;
      let wake;
      const timer = new Promise((done) => { wake = done; setTimeout(done, 25_000).unref(); });
      listeners.add(wake);
      await timer;
      listeners.delete(wake);
      return await next() ?? {};
    },
    "POST /approver/status": async ({ accessor }) => {
      try { return { open: !(await lookUp(accessor)).request.approved }; } catch (error) {
        if (error instanceof Fail) return { open: false };
        throw error;
      }
    },
    /** Someone said no at the Mac. Grants nothing, so it needs no proof. */
    "POST /approver/dismiss": async ({ accessor }) => {
      const entry = rung.get(accessor);
      if (entry) entry.value.dismissed = true;
      return { dismissed: true };
    },
    /** For opening the page without a notification: the newest request that still waits. */
    "POST /approver/pending": async () => {
      for (const [accessor, { value, until }] of [...rung].reverse()) {
        if (until < now() || value.dismissed) continue;
        try {
          if (!(await lookUp(accessor)).request.approved) return { accessor };
        } catch (error) {
          if (!(error instanceof Fail)) throw error;
        }
        rung.delete(accessor);
      }
      return { accessor: null };
    },
    "POST /approver/request": async ({ accessor }) => {
      const { request } = await lookUp(accessor);
      return { request, ...challengeFor(`approve ${accessor}`) };
    },
    "POST /approver/approve": async ({ accessor, answer, mac }) => {
      if (mac) checkMac(mac, `approve ${accessor}`); else checkOwner(answer, `approve ${accessor}`);
      const { token, request } = await lookUp(accessor);
      const { data } = await openbao("sys/control-group/authorize", { token, body: { accessor } });
      if (!data?.approved) throw new Fail(502, "OpenBao did not accept the approval.");
      console.log(`approved ${request.machine} ${request.kind} with ${mac ? "a Mac" : "a passkey"}`);
      return { approved: true };
    },
    "POST /approver/end-challenge": async () => challengeFor("end"),
    "POST /approver/end": async ({ answer }) => {
      checkOwner(answer, "end");
      await openbao("sys/leases/revoke-prefix/auth/token/create", { token: await ownToken(), body: {} });
      console.log("ended all access");
      return {};
    },
    /** Adding a device starts from a browser that is signed in through Pocket ID. */
    "POST /approver/code": async (_, token) => {
      const { data } = await openbao("auth/token/lookup-self", { token });
      if (data.path !== "auth/oidc/oidc/callback" || !data.policies.includes("owner")) throw new Fail(403, "Sign in first.");
      const code = String(crypto.randomInt(1e8)).padStart(8, "0");
      codes.clear();
      remember(codes, "code", { code, tries: 0 }, 10 * MINUTES);
      return { code };
    },
    "POST /approver/device": async ({ code, passkey, device }) => {
      const open = codes.get("code");
      if (!open || open.until < now()) throw new Fail(403, "That code has expired. Make a new one.");
      // Five tries at a hundred million codes.
      if (++open.value.tries > 5) codes.clear();
      const given = sha256(String(code)), wanted = sha256(open.value.code);
      if (!crypto.timingSafeEqual(given, wanted)) throw new Fail(403, "That code is not right.");
      if (!passkey && !device) return { pushKey: b64(Buffer.concat([Buffer.from([4]), raw(state.pushKey.x), raw(state.pushKey.y)])), user: "b3duZXI", known: state.passkeys.map(({ id }) => id) };
      if (device) {
        const { hostname, protocol } = new URL(device.endpoint);
        // Otherwise this could be used to send requests to other machines.
        if (protocol !== "https:" || !hostname.endsWith(".push.apple.com")) throw new Fail(400, "Only Apple devices can get alerts.");
        if (raw(device.p256dh).length !== 65 || raw(device.auth).length !== 16) throw new Fail(400, "Those alert settings are not valid.");
        const entry = { endpoint: String(device.endpoint), p256dh: b64(raw(device.p256dh)), auth: b64(raw(device.auth)) };
        state.devices = [...state.devices.filter(({ endpoint }) => endpoint !== entry.endpoint), entry];
        save();
        return { devices: await ring("Alerts are on", "Requests from your agents will arrive here.", `${origin}/`) };
      }
      crypto.createPublicKey({ key: raw(passkey.publicKey), format: "der", type: "spki" });
      if (!/^[\w-]{16,1400}$/.test(passkey.id)) throw new Fail(400, "That passkey is not valid.");
      state.passkeys = [...state.passkeys.filter(({ id }) => id !== passkey.id), { id: passkey.id, publicKey: passkey.publicKey }];
      save();
      console.log("added a passkey");
      return {};
    },
  };

  return http.createServer(async (request, response) => {
    const reply = (status, body) => {
      response.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      response.end(JSON.stringify(body));
    };
    try {
      const route = routes[`${request.method} ${request.url}`];
      if (!route) throw new Fail(404, "Not found.");
      let text = "";
      for await (const chunk of request) if ((text += chunk).length > 32_768) throw new Fail(413, "Too much data.");
      let body;
      try { body = JSON.parse(text || "{}"); } catch { throw new Fail(400, "Not valid JSON."); }
      reply(200, await route(body ?? {}, request.headers["x-vault-token"]));
    } catch (error) {
      if (!(error instanceof Fail)) console.error(error);
      reply(error instanceof Fail ? error.status : 500, { error: error instanceof Fail ? error.message : "Something went wrong. Try again." });
    }
  });
}

class Fail extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

if (process.env.ORIGIN) {
  createApp({ origin: process.env.ORIGIN, bao: process.env.BAO_ADDR, statePath: process.env.STATE, credentials: process.env.CREDENTIALS,
    macs: JSON.parse(fs.readFileSync(new URL("macs.json", import.meta.url), "utf8")) })
    .listen(3000, "127.0.0.1", () => console.log("listening"));
  process.on("SIGTERM", () => process.exit(0));
}
