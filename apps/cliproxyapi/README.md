# CLIProxyAPI and Oh My CPA

CLIProxyAPI `v8.0.28` provides the inference gateway; [Oh My CPA](https://github.com/WizisCool/oh-my-cpa)
`0.2.9` provides its dashboard, configuration editor and usage collector.
The ArgoCD root application discovers `application.yaml` automatically.

## Access

- Dashboard: `https://ai.oisd.dev/omc/` and `https://ai.ison-mirfak.ts.net/omc/`.
  `OMCPA_BASE_PATH=/omc` mounts the dashboard and its assets and API under this
  prefix. `OMCPA_PUBLIC_URL` alone does not configure the mount path.
- `ai.oisd.dev/` has no root redirect and returns 404. On the Tailscale AI hostname
  and the `cpa.ison-mirfak.ts.net` dashboard alias, only `GET /` redirects to
  `/omc/`; other methods return 404.
- The existing `cpa.ison-mirfak.ts.net` dashboard alias remains available.
- OpenAI-compatible API bases: `https://ai.oisd.dev/v1` and
  `https://ai.ison-mirfak.ts.net/v1`
- Management API routes: `/v0/management` and `/v8/management` on either AI
  hostname, authenticated with the management key. For T3's CLIProxyAPI hub, use
  the AI hostname's base URL without `/v1` and the management key. Endpoint
  availability and T3 compatibility depend on the deployed CPA version.
- Gemini-compatible routes: `/v1beta/…` on either AI hostname.
- Pi's CLIProxyAPI extension uses `/backend-api/codex/responses` on either AI
  hostname. Configure its base URL as `https://ai.oisd.dev` (or
  `https://ai.ison-mirfak.ts.net`) and authenticate with a client API key.

The Traefik hostnames need the same DNS routing as other `*.oisd.dev` applications.
The `ai` Tailscale ingress routes `/omc` to the dashboard, `/v0/management` and
`/v8/management` to CPA management, and `/v1`, `/v1beta` and
`/backend-api/codex/responses` to inference. A small non-root nginx sidecar redirects only exact `GET /` requests to `/omc/`
and returns 404 for unmatched paths, never forwarding them to CPA.
Sign in with the management key, then configure providers and OAuth in Oh My CPA.
No upstream provider credentials are preconfigured.

Retrieve the initial credentials after synchronization (these commands display secrets;
run them privately and do not paste their output into logs or chat):

```bash
kubie exec OISD cliproxyapi kubectl get secret cliproxyapi-credentials -o jsonpath='{.data.management-key}' | base64 -d
kubie exec OISD cliproxyapi kubectl get secret cliproxyapi-credentials -o jsonpath='{.data.client-api-key}' | base64 -d
```

The second key is the initial inference client key. Manage client keys in the dashboard
after initialization; changing the bootstrap Secret does not rotate keys in an existing
configuration. Back up the management key and master key securely. The master key is
required to decrypt Oh My CPA's database; do not regenerate it on upgrades.

## Persistence and security

The gateway and root-redirect containers share the `cliproxyapi` pod and a 4 Gi
Longhorn PVC pinned to its existing `Retain` PV. Oh My CPA runs as a separate
`oh-my-cpa` Deployment with its own 5 Gi PVC (`Recreate` rollouts), so dashboard
crashes, migrations, upgrades or a full dashboard volume do not remove CPA from its
Service. Both run as UID/GID 10001 without a Kubernetes service-account token.

CPA uses `RollingUpdate` (`maxSurge: 1`, `maxUnavailable: 0`): the new pod must be
Ready before the old one stops, and a 120 s `preStop` sleep lets in-flight
requests finish while endpoints drop the old pod. The RWO volume can be mounted by
both pods only on the same node, so the pod strongly prefers its predecessor's node;
if scheduled elsewhere, the new pod stays unready, the old pod keeps serving, and
the rollout needs manual attention. Both CPA processes briefly share `auths/`
during a rollout. Usage records produced while Oh My CPA is down expire from
CPA's queue after 60 s.

The PodDisruptionBudget preserves one healthy CPA pod during voluntary evictions,
including descheduler balancing. With one replica, draining its node requires a
planned interruption and an explicit temporary adjustment of the budget. Unhealthy
pods may still be evicted. The budget does not prevent node failures.
The CPA PVC contains mutable `config.yaml`, OAuth credentials in `auths/`, logs and
the plugin directory. The `oh-my-cpa-data` PVC holds Oh My CPA's SQLite data and
the newest pre-migration backup (older ones are pruned at pod start).
Both PVCs are labelled for Longhorn's `cliproxyapi-daily-backup` (02:30, seven
retained) and `weekly-backup` (`default` group) recurring jobs, defined in
`apps/longhorn-extras`, which back them up to S3. Keep the sealed
credentials and the cluster's Sealed Secrets recovery keys alongside those backups. No PVC deletion or migration of 9router is included.

The init container copies `config-map.yaml` and inserts a randomly generated client
key **only when no persisted configuration exists**. Subsequent changes belong in
the dashboard; modifying the bootstrap ConfigMap does not overwrite live configuration.

Oh My CPA reaches CPA through the `cliproxyapi` Service on port 8317, allowed by
NetworkPolicy. Upstream `MANAGEMENT_PASSWORD` enables remote
management regardless of `management.allow-remote`; that flag is not a security
boundary in this deployment. Both AI ingresses expose the dashboard, explicit inference
paths, and CPA's `/v0/management` and `/v8/management` routes. Management access
requires the management key; the Traefik route does not itself enforce tailnet-only
access, so its reachability depends on the surrounding network configuration.
NetworkPolicy limits inbound traffic to Traefik and Tailscale proxies. Unmatched tailnet paths reach
only the redirect sidecar, which returns 404. Do not add a catch-all route to CPA
or expose port 8317 directly. Oh My CPA authenticates its dashboard with the
management key and uses secure cookies for its configured HTTPS public URL.

Only Oh My CPA should consume this CPA instance's destructive usage queue. Do not
attach a second usage collector. Container health probes check CPA's TCP listener and
Oh My CPA's `/omc/api/healthz`; they do not establish provider authentication or
successful inference. CPU/memory settings are initial scheduling budgets, not measured
capacity guarantees.

## Validation and deployment

```bash
kustomize build apps/cliproxyapi
kubie exec OISD cliproxyapi kubectl apply --dry-run=client -k apps/cliproxyapi
```

Commit and push through the normal authorized Git workflow to let ArgoCD deploy.
Then verify pod readiness, dashboard login, provider configuration and an authenticated
inference request on both AI hostnames. Image versions are pinned in
`kustomization.yaml`. ArgoCD Image Updater tracks stable CPA `8.x` and Oh My CPA
`0.x` releases with semver and writes updates back to this Kustomization. Major
version upgrades require an explicit compatibility review (Oh My CPA requires CPA v8+).
