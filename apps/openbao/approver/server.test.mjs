// Run with: node --test apps/openbao/approver/
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { createApp, encryptPush, verifyAssertion } from "./server.mjs";

const origin = "https://bao.oisd.dev", accessor = "accessor-1";
const b64 = (data) => Buffer.from(data).toString("base64url");
const sha256 = (data) => crypto.createHash("sha256").update(data).digest();
const owner = crypto.generateKeyPairSync("ec", { namedCurve: "P-256" });
const passkey = { id: "owner-passkey-0001", publicKey: b64(owner.publicKey.export({ format: "der", type: "spki" })) };

function sign(challenge, { key = owner.privateKey, type = "webauthn.get", from = origin, site = "bao.oisd.dev", flags = 5, id = passkey.id } = {}) {
  const client = Buffer.from(JSON.stringify({ type, challenge, origin: from }));
  const data = Buffer.concat([sha256(site), Buffer.from([flags, 0, 0, 0, 0])]);
  return { id, clientDataJSON: b64(client), authenticatorData: b64(data), signature: b64(crypto.sign("sha256", Buffer.concat([data, sha256(client)]), key)) };
}

test("accepts only the owner's own answer to this challenge", () => {
  const check = (answer) => verifyAssertion({ answer, passkey, challenge: "abc", origin });
  check(sign("abc"));
  const stranger = crypto.generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey;
  for (const [challenge, options] of [["abd", {}], ["abc", { key: stranger }], ["abc", { type: "webauthn.create" }],
    ["abc", { from: "https://evil.example" }], ["abc", { site: "id.oisd.dev" }], ["abc", { flags: 1 }], ["abc", { flags: 4 }]]) {
    assert.throws(() => check(sign(challenge, options)), JSON.stringify(options));
  }
});

test("encrypts as in RFC 8291, appendix A", () => {
  const sent = encryptPush("When I grow up, I want to be a watermelon", {
    p256dh: "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4", auth: "BTBZMqHH6r4Tts7J_aSIgg", // The standard's public example. gitleaks:allow
  }, { privateKey: Buffer.from("yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw", "base64url"), salt: Buffer.from("DGv6ra1nlYgDCS1FRnbzlw", "base64url") });
  assert.equal(b64(sent), "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN");
});

const mac = crypto.generateKeyPairSync("ec", { namedCurve: "P-256" });
const macKey = (({ x, y }) => Buffer.concat([Buffer.from(x, "base64url"), Buffer.from(y, "base64url")]).toString("base64"))(mac.publicKey.export({ format: "jwk" }));
const macSign = (challenge, purpose, key = mac.privateKey) => ({
  key: macKey, challenge, signature: crypto.sign("sha256", Buffer.from(`openbao-approver\n${purpose}\n${challenge}`), key).toString("base64"),
});

let base, bao, app, approvals, revoked, sent, clock = 0;
before(async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "approver-"));
  fs.writeFileSync(path.join(directory, "credentials"), JSON.stringify({ role_id: "r", secret_id: "s" }));
  approvals = []; revoked = 0; sent = [];
  bao = http.createServer(async (request, response) => {
    let text = "";
    for await (const chunk of request) text += chunk;
    const body = JSON.parse(text || "{}"), token = request.headers["x-vault-token"];
    const answers = {
      "/v1/auth/approle/login": () => ({ auth: { client_token: "own" } }),
      "/v1/sys/control-group/request": () => token === "own" && body.accessor === accessor && {
        data: { approved: false, request_path: "auth/token/create/heraclitus-git", request_data: { ttl: "8h", meta: { reason: "Commit" } } } },
      "/v1/sys/control-group/authorize": () => { approvals.push(body.accessor); return { data: { approved: true } }; },
      "/v1/sys/leases/revoke-prefix/auth/token/create": () => { revoked++; return {}; },
      "/v1/auth/token/lookup-self": () => token === "owner" ? { data: { path: "auth/oidc/oidc/callback", policies: ["owner"] } }
        : token === "agent" && { data: { path: "auth/approle/login", policies: ["ask-heraclitus"] } },
    };
    const answer = answers[request.url]?.();
    response.writeHead(answer ? 200 : 400).end(JSON.stringify(answer || { errors: [] }));
  }).listen(0, "127.0.0.1");
  await new Promise((done) => bao.once("listening", done));
  app = createApp({
    origin, bao: `http://127.0.0.1:${bao.address().port}`, statePath: path.join(directory, "state"), credentials: path.join(directory, "credentials"),
    pushFetch: async (url, options) => { sent.push({ url, options }); return { ok: true, status: 201 }; }, now: () => Date.now() + clock, macs: [{ name: "mac", publicPoint: macKey }], patience: 60,
  }).listen(0, "127.0.0.1");
  await new Promise((done) => app.once("listening", done));
  base = `http://127.0.0.1:${app.address().port}/approver/`;
});
after(() => { app.close(); app.closeAllConnections(); bao.close(); bao.closeAllConnections(); });

const post = async (name, body = {}, token) => {
  const response = await fetch(base + name, { method: "POST", body: JSON.stringify(body), headers: token ? { "X-Vault-Token": token } : {} });
  return { status: response.status, ...await response.json() };
};
const device = (endpoint) => {
  const key = crypto.createECDH("prime256v1");
  return { endpoint, p256dh: b64(key.generateKeys()), auth: b64(crypto.randomBytes(16)) };
};

test("adds devices only with a code from the signed-in owner", async () => {
  assert.equal((await post("device", { code: "00000000", passkey })).status, 403);
  assert.equal((await post("code")).status, 404);
  assert.equal((await post("code", {}, "agent")).status, 403);
  const { code } = await post("code", {}, "owner");
  const wrong = code === "12345678" ? "87654321" : "12345678";
  assert.equal((await post("device", { code: wrong, passkey })).status, 403);
  for (const endpoint of ["https://evil.example/x", "http://web.push.apple.com/x", "https://push.apple.com.evil.example/x"]) {
    assert.equal((await post("device", { code, device: device(endpoint) })).status, 400);
  }
  // That was four of the five tries.
  assert.equal((await post("device", { code, passkey })).status, 200);
  assert.equal((await post("device", { code, passkey })).status, 200);
  assert.equal((await post("device", { code, passkey })).status, 403);

  const next = (await post("code", {}, "owner")).code;
  assert.equal((await post("device", { code: next, device: device("https://web.push.apple.com/x") })).devices, 1);
  clock = 11 * 60_000;
  assert.equal((await post("device", { code: next, passkey })).status, 403);
  clock = 0;
});

test("rings for real requests only", async () => {
  sent.length = 0;
  assert.equal((await post("pending")).accessor, null);
  assert.equal((await post("alert", { accessor: "made-up-accessor" })).status, 404);
  assert.equal(sent.length, 0);
  assert.equal((await post("alert", { accessor })).devices, 1);
  assert.equal(sent[0].url, "https://web.push.apple.com/x");
  assert.equal((await post("pending")).accessor, accessor);
  clock = 6 * 60_000;
  assert.equal((await post("pending")).accessor, null);
  clock = 0;
});

test("approves once per passkey answer, and only the request it was for", async () => {
  const { challenge, request } = await post("request", { accessor });
  assert.deepEqual([request.machine, request.kind, request.ttl], ["heraclitus", "git", "8h"]);
  assert.equal((await post("approve", { accessor })).status, 403);
  assert.equal((await post("approve", { accessor, answer: sign("made-up") })).status, 403);
  assert.equal((await post("approve", { accessor: "another-request", answer: sign(challenge) })).status, 403);
  assert.equal((await post("end", { answer: sign((await post("request", { accessor })).challenge) })).status, 403);
  assert.deepEqual([approvals.length, revoked], [0, 0]);

  const answer = sign((await post("request", { accessor })).challenge);
  assert.equal((await post("approve", { accessor, answer })).approved, true);
  assert.equal((await post("approve", { accessor, answer })).status, 403);
  assert.deepEqual(approvals, [accessor]);

  const late = sign((await post("request", { accessor })).challenge);
  clock = 6 * 60_000;
  assert.equal((await post("approve", { accessor, answer: late })).status, 403);
  clock = 0;
  assert.equal((await post("end", { answer: sign((await post("end-challenge")).challenge) })).status, 200);
  assert.equal(revoked, 1);
});

test("asks at the Mac first, and rings the phone only without an answer there", async () => {
  const pause = (time) => new Promise((done) => setTimeout(done, time));
  // Forgets the request from the tests above.
  clock += 6 * 60_000;
  const waiting = post("wait", { away: false, seen: [] });
  await pause(30);
  sent.length = 0;
  await post("alert", { accessor });
  const { request, challenge } = await waiting;
  assert.equal(request.machine, "heraclitus");
  assert.equal(sent.length, 0);
  await pause(100);
  assert.equal(sent.length, 1);

  approvals.length = 0;
  const stranger = crypto.generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey;
  const again = async () => (await post("wait", { away: false, seen: [] })).challenge;
  assert.equal((await post("approve", { accessor, mac: macSign(challenge, `approve ${accessor}`, stranger) })).status, 403);
  assert.equal((await post("approve", { accessor, mac: macSign(await again(), "approve another") })).status, 403);
  assert.equal((await post("approve", { accessor, mac: { ...macSign(await again(), `approve ${accessor}`), key: "AAAA" } })).status, 403);
  assert.equal((await post("approve", { accessor, mac: macSign("made-up", `approve ${accessor}`) })).status, 403);
  assert.equal(approvals.length, 0);
  const good = macSign(await again(), `approve ${accessor}`);
  assert.equal((await post("approve", { accessor, mac: good })).approved, true);
  assert.equal((await post("approve", { accessor, mac: good })).status, 403);

  // Refused at the Mac: the phone stays quiet.
  clock += 6 * 60_000;
  await Promise.race([post("wait", { away: false, seen: [] }), pause(30)]);
  sent.length = 0;
  await post("alert", { accessor });
  await post("dismiss", { accessor });
  await pause(100);
  assert.equal(sent.length, 0);

  // Nobody at the Mac: the phone rings at once.
  clock += 6 * 60_000;
  await post("alert", { accessor });
  assert.equal(sent.length, 1);
});
