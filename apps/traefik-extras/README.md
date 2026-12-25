# Traefik Extras

This application contains additional Traefik resources that are not part of the Helm chart:

- `dashboard-ingress.yaml` - Ingress for Traefik dashboard at proxy.oisd.dev
- `garage-webui-endpoint.yml` - IngressRoute for S3 service at s3.oisd.dev
- `middlewares.yaml` - Security headers and transport settings; the shared
  `default-chain` has no request rate limiter
- `traefik-secrets-sealed.yaml` - Sealed secrets for authentication

These are deployed as a separate application to avoid conflicts with the multi-source Helm deployment.

`external-endpoints/wirebos-s3.yaml` routes only `/wirebos-core` and its child
paths on `https://s3.oisd.dev` to Garage's S3 API. WireBOS uses path-style
signing, bucket `wirebos-core`, and region `garage`. The Garage web UI serves
every other path.

## Tailnet backends

Backends outside the cluster are reached over HTTPS through each host's
Tailscale Serve, which terminates TLS with the host's
`<host>.ison-mirfak.ts.net` certificate and proxies to the service on loopback.
`external-endpoints/tailnet-transports.yaml` holds one `ServersTransport` per
host that verifies that name. Nothing uses `insecureSkipVerify`.

| Route | Backend (Serve port → local service) |
| --- | --- |
| `nietzsche.oisd.dev` | `nietzsche:18006` → Proxmox `https+insecure://127.0.0.1:8006` |
| `s3.oisd.dev` (`/wirebos-core`) | `nietzsche-s3:443` → Garage S3 `127.0.0.1:3900` |
| `s3.oisd.dev` (other paths) | `nietzsche-s3:13909` → Garage web UI `127.0.0.1:3909` |
| `api.bos.oisd.dev` | `wirebos:443` → WireBOS API `127.0.0.1:4000` |
| `t3.{hypatia,seneca,sarasate,heraclitus,tour}.oisd.dev` | `<host>:18443` → T3 Code `127.0.0.1:3773` (tour: Windows, Serve set up by hand) |
| `hindsight.oisd.dev` | `seneca:18888` → Hindsight `127.0.0.1:8888` |
| `dns.<host>.oisd.dev` | AdGuard's own TLS on `<host>:4043` |

Sarasate is a cluster node: the Traefik pod running on it reaches the node's
own tailnet IP without crossing `tailscale0`, so Tailscale Serve never sees the
connection. `t3.sarasate.oisd.dev` therefore goes through a Tailscale egress
proxy (`t3code-sarasate-egress.yaml`), which dials sarasate over the tailnet
from either node. Use the same pattern for any other Serve listener on a
cluster node.

The Serve listeners are declared in `ansible/inventory/host_vars/<host>.yml`
and applied by `ansible/playbooks/configure-tailscale-serve.yml`, which touches
only the declared ports. Bucket credentials
must stay in private operational configuration, never in these manifests.

## Cluster DNS

CoreDNS forwards external queries to AdGuard over DNS-over-TLS (port 853),
avoiding intermittent `SERVFAIL` responses from the node's Tailscale resolver.
It tries sarasate (`192.168.2.1`) first, then peirce and soteria over the
tailnet, and verifies each AdGuard's `<host>.ison-mirfak.ts.net` certificate
(`tls://IP%servername`, supported since CoreDNS 1.14 here). CoreDNS cannot
forward over DNS-over-HTTPS. CLIProxyAPI needs this to reach its providers, so
push CoreDNS changes with `scripts/guarded-push.sh`. The
`ison-mirfak.ts.net` zone still uses `100.100.100.100` through
`coredns-custom.yaml`. No public DNS resolver is configured in CoreDNS.

Apply `coredns.yaml` directly with Kubie if DNS failure prevents ArgoCD from
resolving GitHub. CoreDNS reloads the mounted ConfigMap automatically; check
resolution through both replicas after applying. Commit and push the same change
when authorized so ArgoCD's desired configuration matches the live fix.
