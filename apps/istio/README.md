# Istio (ambient)

Istio 1.32 in ambient mode encrypts and authenticates traffic between meshed
pods with mTLS, without sidecars. `ztunnel` (a DaemonSet) carries pod traffic
over HBONE on port 15008; `istio-cni` sets up the redirection inside each
pod's network namespace. Charts come from `oci://ghcr.io/istio/release/charts`.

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
join. Pods outside the mesh still reach meshed pods over plain TCP unless the
destination's `PeerAuthentication` is `STRICT`.

## Checks

```sh
kubectl -n istio-system get pods
# Workloads ztunnel captures, with their protocol (HBONE = meshed).
kubectl -n istio-system exec ds/ztunnel -- curl -s localhost:15000/config_dump | jq '.workloads[] | {name, namespace, protocol}'
```
