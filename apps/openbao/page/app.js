"use strict";
// Shows a request, asks for the owner's passkey and hands its answer to the approver service.
const $ = (id) => document.getElementById(id);
const encode = (buffer) => btoa(String.fromCharCode(...new Uint8Array(buffer))).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
const decode = (text) => Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));

async function post(path, body = {}, token) {
  const response = await fetch(path, {
    method: "POST", body: JSON.stringify(body),
    headers: { "Content-Type": "application/json", ...(token && { "X-Vault-Token": token }) },
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error ?? result.errors?.[0] ?? `The server answered ${response.status}.`);
  return result;
}
const approver = (name, body, token) => post(`/approver/${name}`, body, token);

/** Shows one state of the page. `actions` are [label, function] pairs; the first is the main one. */
function show(title, status, { rows = [], actions = [], code = false } = {}) {
  $("title").textContent = title;
  $("status").textContent = status;
  $("details").replaceChildren(...rows.filter(([, value]) => value).map(([name, value, isCode]) => {
    const row = document.createElement("div"), term = document.createElement("dt"), text = document.createElement("dd");
    term.textContent = name; text.textContent = value; text.className = isCode ? "code" : "";
    row.append(term, text);
    return row;
  }));
  $("details").hidden = $("note").hidden = !rows.length;
  $("code").hidden = !code;
  $("actions").replaceChildren(...actions.map(([label, action], index) => {
    const button = document.createElement("button");
    button.textContent = label; button.className = index ? "secondary" : "";
    button.onclick = async () => {
      const all = [...$("actions").children];
      for (const each of all) each.disabled = true;
      try { await action(); } catch (error) {
        $("status").textContent = error.name === "NotAllowedError" ? "Cancelled. Nothing was changed." : error.message;
      }
      for (const each of all) each.disabled = false;
    };
    return button;
  }));
}

async function answer({ challenge, passkeys }) {
  if (!passkeys.length) throw new Error("No passkey is set up yet.");
  const { id, response } = await navigator.credentials.get({ publicKey: {
    challenge: decode(challenge), userVerification: "required", allowCredentials: passkeys.map((id) => ({ type: "public-key", id: decode(id) })),
  } });
  return { id, clientDataJSON: encode(response.clientDataJSON), authenticatorData: encode(response.authenticatorData), signature: encode(response.signature) };
}

const ACCESS = { git: () => "Sign Git commits as you", ssh: () => "Log in to your servers", root: (machine) => `Run anything as root on ${machine}` };
function duration(text) {
  const [, count, unit] = /^(\d+)([smh])$/.exec(text) ?? [];
  return count ? `${count} ${{ s: "second", m: "minute", h: "hour" }[unit]}${count === "1" ? "" : "s"}` : "As long as allowed";
}

async function review(accessor) {
  show("Loading the request", "");
  let current = await approver("request", { accessor });
  const { machine, kind, ttl, reason, command, approved } = current.request;
  const rows = [["Access", ACCESS[kind](machine)], ["For", duration(ttl)], ["Reason", reason], ["Command", command, true]];
  if (approved) return show(`${machine} asks for access`, "Already approved.", { rows });
  show(`${machine} asks for access`, "", { rows, actions: [["Approve", async () => {
    try {
      await approver("approve", { accessor, answer: await answer(current) });
      show("Approved", `${machine} can continue.`, { actions: [["Done", home]] });
    } finally {
      // Each challenge works once. A new one now, because iOS shows Face ID only right after a tap.
      approver("request", { accessor }).then((next) => { current = next; }, () => {});
    }
  }], ["Not now", home]] });
}

async function signIn() {
  const nonce = crypto.randomUUID();
  sessionStorage.setItem("nonce", nonce);
  const { data } = await post("/v1/auth/oidc/oidc/auth_url", { role: "owner", redirect_uri: location.origin + "/", client_nonce: nonce });
  location.assign(data.auth_url);
}

/** Two taps, because iOS asks for a passkey and for notifications only right after one. */
function setUp(code, { pushKey, user, known }) {
  const alerts = () => show("Turn on alerts", "Your passkey is saved. Alerts tell you when an agent is waiting.", { actions: [["Turn on alerts", async () => {
    if (!window.pushManager) throw new Error("Alerts need this page on the Home Screen, and iOS 18.4 or later.");
    if (await Notification.requestPermission() !== "granted") throw new Error("Notifications are off. Allow them for Approvals in Settings.");
    await (await window.pushManager.getSubscription())?.unsubscribe();
    const device = await window.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: decode(pushKey) });
    const { devices } = await approver("device", { code, device: { endpoint: device.endpoint, p256dh: encode(device.getKey("p256dh")), auth: encode(device.getKey("auth")) } });
    show("All set", devices ? "A test alert is on its way." : "The test alert could not be sent.", { actions: [["Done", home]] });
  }], ["Skip", home]] });
  const passkey = async () => {
    const { id, response } = await navigator.credentials.create({ publicKey: {
      rp: { name: "Approvals" }, user: { id: decode(user), name: "owner", displayName: "Agent approvals" },
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      // Only ES256, which every passkey provider supports.
      pubKeyCredParams: [{ type: "public-key", alg: -7 }],
      authenticatorSelection: { residentKey: "preferred", userVerification: "required" },
      excludeCredentials: known.map((id) => ({ type: "public-key", id: decode(id) })),
    } });
    await approver("device", { code, passkey: { id, publicKey: encode(response.getPublicKey()) } });
    alerts();
  };
  show("Set up this device", known.length ? "A passkey that syncs works here already." : "First, a passkey for approving.",
    { actions: known.length ? [["Continue to alerts", alerts], ["Add another passkey", passkey]] : [["Create a passkey", passkey]] });
}

async function withCode() {
  if (!$("code").reportValidity()) return;
  const code = $("digits").value;
  setUp(code, await approver("device", { code }));
}

/** Shows the request that waits, if there is one. */
async function waiting() {
  const { accessor } = await approver("pending");
  if (accessor) return review(accessor);
  home();
}

function home() {
  history.replaceState(null, "", "/");
  show("Approvals", "Nothing to approve. Requests arrive as notifications.", { actions: [
    ["Set up this device", () => show("Set up this device", "Sign in here, or enter a code from a device where you are signed in.",
      { code: true, actions: [["Sign in", signIn], ["Use the code", withCode], ["Back", home]] })],
    ["End all access now", async () => {
      await approver("end", { answer: await answer(await approver("end-challenge")) });
      show("All access ended", "Every agent has to ask again.", { actions: [["Done", home]] });
    }],
  ] });
}

async function main() {
  const query = new URLSearchParams(location.search);
  const accessor = /^\/r\/([\w.-]+)$/.exec(location.pathname)?.[1];
  if (accessor) return review(accessor);
  if (!query.has("code")) return waiting();
  history.replaceState(null, "", "/");
  show("Signing in", "");
  const callback = new URLSearchParams({ state: query.get("state") ?? "", code: query.get("code"), client_nonce: sessionStorage.getItem("nonce") ?? "" });
  sessionStorage.removeItem("nonce");
  const response = await fetch("/v1/auth/oidc/oidc/callback?" + callback);
  if (!response.ok) throw new Error("The sign-in did not work. Try again.");
  const { code } = await approver("code", {}, (await response.json()).auth.client_token);
  const here = async () => setUp(code, await approver("device", { code }));
  show("Signed in", `To set up another device instead, enter this code there within 10 minutes: ${code}`, { actions: [["Set up this device", here], ["Done", home]] });
}
const start = () => main().catch((error) => show("That did not work", error.message, { actions: [["Back", home]] }));
// iOS keeps the page open in the background, so coming back to it does not load it again.
let left = false;
document.addEventListener("visibilitychange", () => {
  if (document.hidden) left = true;
  else if (left && $("title").textContent === "Approvals") waiting().catch(() => {});
});
start();
