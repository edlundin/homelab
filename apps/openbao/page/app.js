"use strict";
// Talks to OpenBao only. OpenBao decides: this page shows a request and passes the answer on.
const $ = (id) => document.getElementById(id);
const redirect = location.origin + "/";
const store = sessionStorage;

async function api(path, { token, body } = {}) {
  const response = await fetch("/v1/" + path, {
    method: body ? "POST" : "GET",
    headers: token ? { "X-Vault-Token": token } : {},
    body: body && JSON.stringify(body),
  });
  const result = response.status === 204 ? {} : await response.json().catch(() => ({}));
  if (!response.ok) throw new Error((result.errors || [])[0] || "OpenBao answered " + response.status);
  return result;
}

function say(title, text) { $("title").textContent = title; $("status").textContent = text; }
function button(label, action) {
  const b = $("primary");
  b.textContent = label; b.hidden = !label; b.disabled = false;
  b.onclick = async () => { b.disabled = true; try { await action(); } catch (e) { say("That did not work", e.message); b.disabled = false; } };
}

async function signIn() {
  const nonce = crypto.randomUUID();
  store.setItem("nonce", nonce);
  const { data } = await api("auth/oidc/oidc/auth_url", { body: { role: "owner", redirect_uri: redirect, client_nonce: nonce } });
  if (!data.auth_url) throw new Error("OpenBao offers no sign-in. Is Pocket ID set up?");
  location.assign(data.auth_url);
}

function duration(text) {
  const match = /^(\d+)([smh])$/.exec(text || "");
  return match ? `${match[1]} ${{ s: "second", m: "minute", h: "hour" }[match[2]]}${match[1] === "1" ? "" : "s"}` : "the longest time allowed";
}

function describe(path) {
  const name = path.replace(/^auth\/token\/create\//, "");
  const [, machine, kind] = /^([a-z0-9]+)-(git|ssh|root)$/.exec(name) || [];
  return {
    machine: machine || "unknown",
    access: { git: "Sign Git commits as you", ssh: "Log in to your servers", root: `Run anything as root on ${machine}` }[kind] || path,
  };
}

function show(rows) {
  $("details").replaceChildren(...rows.filter(([, value]) => value).map(([name, value, code]) => {
    const row = document.createElement("div"), dt = document.createElement("dt"), dd = document.createElement("dd");
    dt.textContent = name; dd.textContent = value; if (code) dd.className = "code";
    row.append(dt, dd); return row;
  }));
  $("details").hidden = $("note").hidden = false;
}

async function review(token, accessor) {
  const { data } = await api("sys/control-group/request", { token, body: { accessor } });
  const { machine, access } = describe(data.request_path), meta = (data.request_data || {}).meta || {};
  const known = (data.request_entity?.aliases || []).map((a) => a.metadata?.role_name).filter(Boolean).join(", ");
  say(`${machine} asks for access`, data.approved ? "Already approved." : "");
  show([["Access", access], ["For", duration((data.request_data || {}).ttl)], ["Machine, as OpenBao knows it", known],
    ["Reason", meta.reason], ["Command", meta.command, true]]);
  if (data.approved) return button("");
  button("Approve", async () => {
    const result = await api("sys/control-group/authorize", { token, body: { accessor } });
    if (!result.data?.approved) throw new Error("OpenBao did not accept your approval.");
    button(""); $("note").hidden = true;
    say("Approved", `${machine} can continue. You can close this page.`);
  });
}

async function main() {
  const query = new URLSearchParams(location.search), accessor = location.hash.slice(1);
  if (/^[\w.-]{8,128}$/.test(accessor)) store.setItem("accessor", accessor);
  if (!query.has("code")) {
    say(store.getItem("accessor") ? "An agent asks for access" : "Agent access", "Sign in to see the details.");
    return button("Continue with passkey", signIn);
  }
  history.replaceState(null, "", "/");
  say("Signing in", "");
  const answer = new URLSearchParams({ state: query.get("state") || "", code: query.get("code"), client_nonce: store.getItem("nonce") || "" });
  const token = (await api("auth/oidc/oidc/callback?" + answer)).auth.client_token;
  const pending = store.getItem("accessor");
  store.clear();
  $("lock").hidden = false;
  $("lock").onclick = async () => {
    try {
      await api("sys/leases/revoke-prefix/auth/token/create", { token, body: {} });
      say("All access ended", "Every agent has to ask again."); button(""); $("details").hidden = $("note").hidden = true;
    } catch (e) { say("That did not work", e.message); }
  };
  if (pending) return review(token, pending);
  say("Nothing to approve", "Open the link from a notification to review a request.");
}
main().catch((e) => { say("That did not work", /not valid|does not exist|expired/.test(e.message) ? "This request has expired or was already used." : e.message); button("Try again", signIn); });
