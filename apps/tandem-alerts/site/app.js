// Creates a push subscription and hands it to Tandem. Nothing is sent to the server hosting this page.
"use strict";

const element = (id) => document.getElementById(id);
const base64 = (buffer) => btoa(String.fromCharCode(...new Uint8Array(buffer)));
const toBase64URL = (text) => text.replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
const fromBase64URL = (text) => text.replaceAll("-", "+").replaceAll("_", "/").padEnd(Math.ceil(text.length / 4) * 4, "=");

function show() {
  // Alerts open this page with #requests.
  const requests = location.hash === "#requests";
  const installed = matchMedia("(display-mode: standalone)").matches;
  element("requests").hidden = !requests;
  element("setup").hidden = requests || !installed;
  element("install").hidden = requests || installed;
  if (requests) location.href = "tandem://requests";
}

// Subscribing normally takes a second or two, but iOS may never answer if its push service is down.
const giveUp = () => new Promise((_, reject) => {
  setTimeout(() => reject(new Error("Apple's push service did not answer. Check the connection, then try again.")), 20_000);
});

async function subscribe() {
  if (!window.pushManager) throw new Error("Alerts need iOS 18.4 or later.");
  // First, because iOS shows this prompt only right after a tap.
  if (await Notification.requestPermission() !== "granted") {
    throw new Error("Notifications are off. Allow them for Tandem Alerts in Settings, then try again.");
  }
  // The Mac signs its alerts with this key. Making a new one each time means the page never has to store it.
  const keys = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const applicationServerKey = await crypto.subtle.exportKey("raw", keys.publicKey);
  const replace = async () => {
    await (await window.pushManager.getSubscription())?.unsubscribe();
    return window.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });
  };
  const subscription = await Promise.race([replace(), giveUp()]);
  const settings = {
    page: location.origin + location.pathname,
    endpoint: subscription.endpoint,
    p256dh: base64(subscription.getKey("p256dh")),
    auth: base64(subscription.getKey("auth")),
    senderKey: fromBase64URL((await crypto.subtle.exportKey("jwk", keys.privateKey)).d),
  };
  return "tandem://alerts#" + toBase64URL(btoa(JSON.stringify(settings)));
}

element("enable").addEventListener("click", async ({ target }) => {
  target.disabled = true;
  try {
    element("send").href = await subscribe();
    element("send").hidden = false;
    target.hidden = true;
    element("status").textContent = "Almost done. Send the settings to Tandem, with your Mac running.";
  } catch (error) {
    element("status").textContent = error.message;
  }
  target.disabled = false;
});
// iOS keeps the page open in the background, so an alert or a return visit does not reload it.
addEventListener("hashchange", show);
show();
