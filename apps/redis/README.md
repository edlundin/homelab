# Redis Deployment (Helm + ArgoCD)

This folder manages the deployment of Redis in the homelab Kubernetes cluster using the Bitnami Redis Helm chart, orchestrated by ArgoCD.

## How it works
- **Deployment:** Managed by the Bitnami Redis Helm chart (see `application.yaml`).
- **Configuration:** All custom settings are in `values.yaml`.
- **ArgoCD:** The `application.yaml` defines a multi-source ArgoCD Application, syncing the Helm chart and any additional manifests if needed.

## Files
- `application.yaml` — ArgoCD Application definition for Redis (uses Bitnami Helm chart)
- `values.yaml` — Custom values for the Helm chart (persistence, auth, metrics, etc.)

## Not used
- `redis.yaml` and `redis-service.yaml` are deprecated and should be deleted. All resources are now managed by the Helm chart.

## Usage
- To update configuration, edit `values.yaml` and sync the ArgoCD application.
- Passwords/secrets should be managed via Kubernetes secrets referenced in `values.yaml`.

The master's chart-managed PodDisruptionBudget preserves one replica during voluntary
evictions. As Redis is standalone, node drains require a planned interruption and an
explicit temporary budget adjustment. Node failures and workload updates remain possible.

## WireBOS access

Clients outside the cluster connect over TLS to `rediss://redis.oisd.dev:443`
(an `IngressRouteTCP` in `apps/traefik-extras/app-routes.yaml`). Traefik
terminates TLS with the public wildcard certificate, so clients need no custom
CA but must send SNI `redis.oisd.dev`; the hop to the master runs over the
mesh. Authentication still uses `redis-password`. The former plain-TCP
`wirebos-redis` Tailscale Service was removed on 2026-12-03; at that time
WireBOS used its own local Redis. WireBOS keeps
PostgreSQL on its own host. Its current release uses Redis database 0 and fixed
`bull:bull.job-worker.*` / `bull:bull.scenario.*` queue keys, not a configurable
Redis database or ACL user. Reserve those names for this single WireBOS instance;
other applications must not reuse them. Keep the shared Redis eviction policy
at `noeviction` for BullMQ. Never flush this shared database during WireBOS work.

## References
- [Bitnami Redis Helm Chart](https://artifacthub.io/packages/helm/bitnami/redis)
- [ArgoCD Documentation](https://argo-cd.readthedocs.io/)
