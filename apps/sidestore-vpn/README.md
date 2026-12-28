# SideStore over Tailscale

SideStore refreshes apps by having iOS connect back to the phone itself.
LocalDevVPN normally provides that loop, but iOS runs only one VPN app at a
time, so it cannot run alongside Tailscale. This pod is a tailnet device,
`sidestore-vpn`, that sends each packet back to the phone that sent it.

It runs [jayjxon/sidestore-vpn-tailscale](https://github.com/jayjxon/sidestore-vpn-tailscale)
(SideStore 0.6.3 or later).

## Setup

1. In the Tailscale admin console, add this to the tailnet policy.
   `100.125.100.82` is the iPhone, `diogenes`. The second grant is needed
   because returned packets reach the phone as new connections.

   ```json
   "tagOwners": {"tag:sidestore": ["autogroup:admin"]},
   "grants": [
     {"src": ["100.125.100.82"], "dst": ["tag:sidestore"], "ip": ["tcp:*", "icmp:*"]},
     {"src": ["tag:sidestore"], "dst": ["100.125.100.82"], "ip": ["tcp:*", "icmp:*"]}
   ]
   ```

2. Generate an auth key: one-off, not ephemeral, tagged `tag:sidestore`. Store
   it in the cluster, with the key in a file that you delete afterwards:

   ```sh
   kubectl -n sidestore-vpn create secret generic sidestore-vpn --from-file=TS_AUTHKEY=<file>
   kubectl -n sidestore-vpn rollout restart deployment/sidestore-vpn
   ```

   The key is only used for the first login, so it is not in Git. Delete the
   secret once the pod is ready. The `tailscale-state` volume keeps the
   identity; if it is lost, repeat this step.

3. Get the address:

   ```sh
   kubectl -n sidestore-vpn exec deploy/sidestore-vpn -- tailscale --socket=/tmp/tailscaled.sock ip -4
   ```

4. In SideStore, under Settings → Connection Config, turn **Use Local VPN**
   off, set **Device IP** to that address and leave the RemotePair port empty.
   With Wi-Fi and Tailscale on, Health Check should show Device Reachability
   in green. iOS does not accept these connections on cellular alone.

## Image audit

Audited on 2026-12-28 at commit `d365277`, amd64 image:

- The source only swaps the source and destination of packets addressed to
  `10.7.0.1`. It opens no other connection and never reads the auth key.
- The five base layers are identical to the official Tailscale image. The two
  added layers hold only the reflector and the entrypoint, which matches the
  repository.
- The reflector binary was inspected, not rebuilt and compared: the build is
  not reproducible.
- The dependencies have 12 RustSec advisories, all marked unsound or
  unmaintained; none has a severity score.

The digest is pinned and left out of the image updater, so the bundled
Tailscale (1.104.7) does not update by itself. Audit again before bumping it.
