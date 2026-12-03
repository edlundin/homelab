# Istio (ambient)

Istio 1.32 in ambient mode encrypts and authenticates traffic between meshed
pods with mTLS, without sidecars. `ztunnel` (a DaemonSet) carries pod traffic
over HBONE on port 15008; `istio-cni` sets up the redirection inside each
pod's network namespace. Charts come from `oci://ghcr.io/istio/release/charts`.

## Node requirements

- The running kernel's netfilter modules must be loadable, in particular
  `xt_socket` and `xt_owner`. After an Arch kernel upgrade without a reboot
  they are gone, and istio-cni fails with `unknown option "--socket-exists"`.
- `fs.inotify.max_user_instances` must be well above Debian's default of 128,
  or istio-cni fails with `couldn't initialize inotify: too many open files`.
  Spinoza has `1024` in `/etc/sysctl.d/90-inotify.conf`, set by hand on
  2026-12-03; the Terraform cloud-init does not include it, so re-apply it
  after rebuilding the VM.

While istio-cni is unhealthy on a node, pods outside the mesh still start there
(checked on both nodes), but meshed pods cannot. Do not join a namespace until
`istio-cni-node` and `ztunnel` are ready on every node.

## Joining a namespace

Label the namespace `istio.io/dataplane-mode: ambient` (in its
`namespace.yaml`, or through the Application's
`syncPolicy.managedNamespaceMetadata`). Running pods join in place, without a
restart. Before joining, every NetworkPolicy in the namespace must allow:

- port 15008 wherever it allows an app port from or to other pods, on both
  ingress and egress;
- ingress from `169.254.7.127/32`, the address ambient SNATs kubelet probes to.

To leave the mesh, remove the label; pods fall back to plain traffic, again
without a restart.

## Not meshed

`kube-system`, `longhorn-system`, `tailscale-system`, `cert-manager`,
`external-secrets`, `istio-system` and `system-upgrade` stay out: they hold
API-server webhooks, host-level agents or the Tailscale proxies, which cannot
join.

## STRICT mTLS

`peer-authentication.yaml` makes mTLS mandatory mesh-wide: a meshed pod
refuses plain TCP from anything outside the mesh. Kubelet probes still work.
The only plain-TCP exceptions, each one port of one workload:

| Workload | Port | Client outside the mesh |
| --- | --- | --- |
| Traefik | 443 | Tailscale VIP proxies, forwarding the client's TLS |
| Redis master | 6379 | `wirebos-redis` Tailscale Service |
| qBittorrent | 6881 | BitTorrent peers through the hostPort |

A new client outside the mesh fails with a connection reset; ztunnel logs it
as an inbound connection rejected by policy. Add a port-level exception only
for a client that cannot join the mesh.

A namespace joining the mesh affects new connections only. Long-lived
connections opened before (database pools, keep-alives) stay outside the
tunnel until they reconnect; restart the client to force it.

## Checks

```sh
kubectl -n istio-system get pods
# Workloads ztunnel captures, with their protocol (HBONE = meshed).
kubectl -n istio-system exec ds/ztunnel -- curl -s localhost:15000/config_dump | jq '.workloads[] | {name, namespace, protocol}'
```
