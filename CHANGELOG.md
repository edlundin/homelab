# Changelog

## 2026-12-30

- **feat**: Let T3 Code on heraclitus and seneca use the simulators on the Mac, with an SSH key for that alone. ([pending])
- **feat**: Log in to servers with Touch ID keys that macOS keeps in the Secure Enclave, with the YubiKey as the fallback, and give hypatia, heraclitus and seneca Git keys of their own. ([pending])
- **chore**: Remove OpenBao, Pocket ID and the Tandem Alerts page. Agents that work unattended cannot wait for approvals. ([pending])
- **feat**: Replace Tandem's SSH keys with the Mac's key in OpenBao on every host, and let Ansible and Terraform use it. ([pending])
- **feat**: Approve agent requests with a Touch ID prompt on the Mac; the iPhone rings only when nobody answers there. ([pending])
- **feat**: Give heraclitus and the Mac personal and work keys in OpenBao, for commits and logins. ([pending])
- **feat**: Ring the iPhone for agent requests and approve them with one Face ID check, without Signal. ([pending])
- **feat**: Keep OpenBao and Pocket ID up to date with Argo CD Image Updater. ([pending])
- **feat**: Let heraclitus's coding agents log in to peirce after an approval. ([pending])
- **fix**: Close the LAN ports through which Traefik served every `oisd.dev` app outside the tailnet. ([pending])
- **feat**: Let coding agents on heraclitus use plain `git` and `ssh` with keys that stay in OpenBao. ([pending])
- **feat**: Add OpenBao at `bao.oisd.dev`, which lets coding agents sign commits, log in to servers and use sudo only after an approval with a passkey, and Pocket ID at `id.oisd.dev` for that sign-in. ([pending])

## 2026-12-29

- **feat**: Name the SSH keys after the device that holds them, with `+macbook` or `+iphone` in the address. ([pending])
- **feat**: Replace the Secretive SSH key with Tandem's Mac and iPhone keys on every host, and let Ansible and Terraform use Tandem directly. ([pending])
- **feat**: Trust the iPhone's terminal key on heraclitus too, and keep Proxmox's root key off it. ([pending])
- **fix**: Prove that a new key logs in before the authorized-keys playbook removes the old ones, and keep Proxmox's link into `/etc/pve`. ([pending])

## 2026-12-28

- **fix**: Stop Argo CD from re-syncing the CLIProxyAPI application in a loop over an empty setting it never stores. ([pending])
- **fix**: Show an error on the Tandem Alerts page when Apple's push service does not answer, instead of waiting forever. ([pending])
- **feat**: Serve the Tandem Alerts page at tandem.oisd.dev, so the Mac's SSH agent can alert the iPhone without a push server or a paid Apple account. ([pending])
- **docs**: Record the least-privilege tailnet policy, under which every new service, port or machine needs its own grant. ([pending])
- **feat**: Add a SideStore reflector on the tailnet, so the iPhone can refresh apps without leaving Tailscale for LocalDevVPN. ([pending])
- **fix**: Stop K3s on sarasate from exiting, several times a day, when its SSD stalls for more than 10 seconds, and renew its leases every 10 seconds instead of 2 to save writes. ([pending])
- **chore**: Remove the Atuin AI gateway, its route, credentials and image updates; Atuin's history sync stays. ([pending])
- **fix**: Create the k3s node's and the S3 container's disks directly on the ZFS storage `services` with 16 KB blocks; as image files with 128 KB blocks they multiplied SSD writes. ([pending])
- **chore**: Store the nightly Proxmox backups on the RAID on sarasate instead of nietzsche's worn SSDs, and record that manual setup. ([pending])

## 2026-12-26

- **fix**: Grow SoulSync's data volume from 3 GiB to 8 GiB; database backups had filled it to 90%, and the 2026-12-24 backup failed for lack of space. ([pending])

## 2026-12-25

- **fix**: Let mise install Ansible again, after it began rejecting the old `uvx = false` setting. ([pending])
- **feat**: Replace the `homelab_oisd` SSH key with a Secure Enclave key, which Ansible and Terraform now use through the SSH agent. ([pending])
- **feat**: Serve Hindsight's dashboard at `hindsight.oisd.dev`, next to its API and MCP, through seneca's Tailscale Serve on 18889. ([pending])
- **fix**: Record the S3 container's disk as 60 GB; at 15 GB it had filled up, and backups to Garage had failed since 2026-12-06. ([pending])
- **feat**: Back up Hindsight's database to Garage every night, keeping 14 days, and document the restore. ([pending])
- **feat**: Run Hindsight, the coding agents' shared memory, on seneca with Docker Compose and serve it at `hindsight.oisd.dev` over verified HTTPS through seneca's Tailscale Serve on 18888, with `gpt-6-luna` through CLIProxyAPI as its model. ([pending])

## 2026-12-21

- **fix**: Bring SUB/WAVE back by moving its analyzer to port 8090, since Caddy's tunnel listener holds 8080 in the shared pod. ([pending])
- **revert**: Remove CLIProxyAPI's `claude-opus-5-6` model catalog overlay; the official catalog applies again. ([pending])
- **feat**: Offer `claude-opus-5-6` through CLIProxyAPI's Claude OAuth credentials with a temporary model catalog overlay, built at pod start from the official catalog, once `models.catalog` points at it. ([pending])

## 2026-12-12

- **feat**: Add `t3.heraclitus.oisd.dev` for T3 Code on heraclitus, with its own wildcard certificate, verified TLS to its Tailscale Serve on 18443, and the Serve listener in the Ansible inventory. ([pending])

## 2026-12-03

- **feat**: Add `t3.tour.oisd.dev` for T3 Code on tour, with its own wildcard certificate and verified TLS to tour's Tailscale Serve. ([pending])
- **docs**: List every setting outside Argo CD, how it is applied, and which clients used the removed Tailscale names. ([pending])
- **fix**: Reach T3 Code on sarasate over verified HTTPS through a Tailscale egress proxy. ([pending])
- **feat**: Bind Garage's ports to loopback behind Tailscale Serve, and manage Serve listeners and the k3s nodes' inotify limit with Ansible. ([pending])
- **feat**: Resolve external names over verified DNS-over-TLS (sarasate's AdGuard, then peirce and soteria) instead of plain DNS to `192.168.2.1`, and add `scripts/guarded-push.sh` and `docs/recovery.md` to revert changes that cut off `ai.oisd.dev`. ([pending])
- **docs**: Document the Tailscale Serve listeners behind each tailnet route and Longhorn's HTTPS backup endpoint. ([pending])
- **fix**: Send Longhorn backups to Garage over HTTPS (`https://nietzsche-s3.ison-mirfak.ts.net`) instead of plain HTTP on port 3900. ([pending])
- **fix**: Reach Proxmox, Garage (S3 API and web UI), WireBOS and T3 Code over HTTPS with verified `ts.net` certificates through each host's Tailscale Serve, and remove the `insecureSkipVerify` transport. ([pending])
- **fix**: Remove the plain-TCP `wirebos-redis` Tailscale Service, its LAN NodePort and its mTLS exception; Redis is reachable from outside only over TLS. ([pending])
- **feat**: Serve Redis over TLS at `redis.oisd.dev:443` through Traefik for clients outside the cluster. ([pending])
- **feat**: Require mTLS between all meshed pods, with plain TCP allowed only on Traefik's 443 (Tailscale VIP), Redis's 6379 (WireBOS) and qBittorrent's peer port. ([pending])
- **feat**: Join Argo CD to the Istio ambient mesh, so its Redis and repo-server traffic uses mTLS. ([pending])
- **chore**: Admit Istio ambient's HBONE port and probe address to Argo CD's pods. ([pending])
- **feat**: Join CLIProxyAPI and Oh My CPA to the Istio ambient mesh. ([pending])
- **feat**: Join Traefik to the Istio ambient mesh, so its connections to meshed backends use mTLS. ([pending])
- **fix**: Roll Sure's web pod with a surge, so restarts no longer take it offline. ([pending])
- **feat**: Join actual-budget, atuin, sure, postgres and redis to the Istio ambient mesh. ([pending])
- **feat**: Join chatterbox, qdrant, searxng, music, subwave, qbittorrent, pulse, gatus and tuff to the Istio ambient mesh. ([pending])
- **feat**: Remove the per-app Tailscale Ingresses, whose proxies forwarded plain HTTP; every app is now served only at its `oisd.dev` name through Traefik, and the NetworkPolicies no longer admit the Tailscale proxies. ([pending])
- **docs**: Document Istio's node requirements (loadable `xt_socket`/`xt_owner`, inotify instances) and spinoza's hand-set inotify limit. ([pending])
- **fix**: Stop exposing plain HTTP (port 80) on the `k3s-cluster-ha` and legacy `k3s-cluster` Tailscale endpoints. ([pending])
- **feat**: Install Istio 1.32.1 in ambient mode (istiod, istio-cni for k3s, ztunnel), with no namespace in the mesh yet. ([pending])
- **chore**: Allow Istio ambient's HBONE port (15008) and probe address (169.254.7.127) in every NetworkPolicy, including Postgres and Redis, ahead of joining namespaces to the mesh. ([pending])
- **feat**: Add `cpa`, `navidrome`, `slskd`, `soulsync` and `wave` routes under `oisd.dev` alongside their Tailscale Ingress names. ([pending])
- **feat**: Serve the AdGuard Home dashboards of peirce, soteria and sarasate at `dns.<host>.oisd.dev`, proxied through Traefik with verified TLS to each host's Tailscale certificate. ([pending])
- **docs**: Document the systemd drop-in that re-adds the DoH ingress reply route whenever `tailscaled` restarts. ([pending])
- **feat**: Back up the CLIProxyAPI and Oh My CPA volumes to S3 daily at 02:30, keeping seven, in addition to the weekly backup. ([pending])
- **fix**: Run Oh My CPA as its own deployment with its own volume and roll CLIProxyAPI without downtime, so dashboard crashes, migrations or upgrades no longer interrupt inference. ([pending])
- **fix**: Declare the CLIProxyAPI volume at 4 Gi and pin it to its existing Longhorn volume, so ArgoCD stops failing to shrink it and a recreated claim keeps the data. ([pending])

## 2026-11-29

- **feat**: Add Tuff 1.3.0 at tuff.oisd.dev, with its worker in the same pod, a dedicated Postgres 17, sealed secrets and Longhorn volumes for the database, uploads and pre-migration backups. ([pending])

## 2026-11-27

- **chore**: Uninstall Plane and It's a Plan, including their database bootstraps, sealed secrets and Longhorn volumes. ([pending])
- **fix**: Stop anonymous listing of Plane's uploads bucket through plane.oisd.dev while keeping object downloads and browser uploads. ([pending])
- **feat**: Add Plane Community Edition v1.5.1 at plane.oisd.dev, with a dedicated database on the shared PostgreSQL, sealed secrets, and Valkey, RabbitMQ and MinIO uploads on Longhorn. ([pending])

## 2026-11-26

- **feat**: Add It's a Plan 1.13.0 at plan.oisd.dev, with its api under /api on the same host, a dedicated database on the shared PostgreSQL, sealed secrets and RustFS attachments on Longhorn. ([pending])

## 2026-11-13

- **fix**: Stop routing the Rex servers through Traefik, so Rex access depends only on the Tailscale `tag:rex-client` rule; the matching Gatus checks go away with the routes. ([pending])
- **feat**: Monitor the public DoH endpoint doh.oisd.dev in Gatus (expected 404 without a ClientID, certificate valid for more than 7 days). ([pending])
- **docs**: Document the public DoH fallback at doh.oisd.dev: OCI Network Load Balancer over peirce and soteria, Caddy ClientID allow list, certbot DNS-01 certificates, adguardhome-sync, exit-node reply routing and Apple DNS profiles. ([pending])
- **feat**: Describe the doh.oisd.dev OCI Network Load Balancer, its backends, DNS health check and NSG in a separate `terraform/oci` module, with one-time imports of the console-created resources. ([pending])
- **fix**: Point Terraform-managed VMs and containers at Sarasate's AdGuard, with soteria and peirce over Tailscale as fallbacks, instead of the Oracle public IPs that do not accept plain DNS. ([pending])

## 2026-11-12

- **fix**: Serve SearXNG searches with the GET method so browsers import search.oisd.dev and its autocomplete suggestions through OpenSearch. ([pending])

## 2026-11-11

- **chore**: Remove the unused Serena project configuration. ([pending])

## 2026-11-10

- **feat**: Route T3 Code at t3.<host>.oisd.dev and Rex at rex.<host>.oisd.dev for hypatia, sarasate and seneca through Traefik, with per-host wildcard certificates. ([pending])

## 2026-11-03

- **fix**: Add a connection-scoped historical PEA event filter to Sure so reviewed executions do not replay into ordinary Trade Republic Portfolio and Cash ledgers. ([pending])
- **fix**: Disable shared Traefik request rate limits while retaining security headers, and remove Sure's static-asset exception. ([pending])
- **fix**: Exempt Sure's public static assets from rate limiting to prevent broken images and JavaScript-driven dialogs, while retaining security headers and dynamic-route limits. ([695d330](https://github.com/edlundin/homelab/commit/695d33097c75f8973fde618aa1134f9171060bf2))
- **fix**: Restore Argo CD's required ConfigMap labels so its API and web UI remain accessible with Helm rendering enabled. ([ef8bf28](https://github.com/edlundin/homelab/commit/ef8bf28603529051f47f56a1fa69daa9956deff0))

## 2026-11-02

- **feat**: Add Sure with invite-only signup, shared PostgreSQL and Redis, persistent attachments, and HTTPS access at sure.oisd.dev and sure.ison-mirfak.ts.net. ([0e3c8d0](https://github.com/edlundin/homelab/commit/0e3c8d05b5aadef6b6b5e84ba2a74f0555a25130))
- **feat**: Expose Redis to WireBOS over Tailscale and route the `wirebos-core` S3 bucket to Garage while preserving its web UI. ([pending])

## 2026-11-01

- **fix**: Forward cluster external DNS to AdGuard at `192.168.2.1` while retaining Tailscale resolution for tailnet names. ([pending])
- **fix**: Configure Oh My CPA's `/omc` base path so dashboard assets and API requests use the routed prefix. ([pending])

## 2026-10-30

- **chore**: Uninstall n8n and remove its image updates and database bootstrap; remove Headroom, AdGuard Home, and Clawdbot routes. ([pending])
- **feat**: Group known Gatus apps, use explicit health paths, and check expected HTTP 401 responses for Atuin AI and Traefik authentication endpoints. ([pending])
- **feat**: Automatically discover Traefik IngressRoutes in Gatus while keeping Services and standard Ingresses opt-in. ([pending])
- **fix**: Delay Gatus startup briefly so initial discovery is loaded rather than missed by its second-resolution configuration watcher. ([pending])
- **fix**: Use sibling read-only Gatus configuration mounts so the container runtime can start the status page. ([pending])
- **feat**: Keep Gatus and its discovery sidecar on stable releases through Argo CD Image Updater Git write-back. ([pending])
- **feat**: Add Gatus with annotation-based service discovery, persistent status history, Pulse health monitoring, and HTTPS access through gatus.oisd.dev and Tailscale. ([pending])

## 2026-10-23

- **fix**: Allow authenticated CLIProxyAPI management routes on both AI ingresses. ([pending])

## 2026-10-22

- **fix**: Use Tailscale DNS through the K3s resolver file to restore external DNS resolution for cluster workloads. ([pending])
- **fix**: Raise Oh My CPA's memory limit from 512 MiB to 1 GiB to address startup OOM kills. ([pending])

## 2026-10-16

- **revert**: Restore the redirect from headroom.oisd.dev to headroom.ison-mirfak.ts.net. ([pending])

- **fix**: Remove the ai.oisd.dev root redirect while preserving dashboard, inference, and Tailscale routes. ([pending])

- **feat**: Redirect headroom.oisd.dev to its Tailscale hostname while preserving paths and query strings. ([pending])
- **fix**: Restore the GET-only AI root dashboard redirect and remove the unused cpa.oisd.dev hostname. ([a5f5983](https://github.com/edlundin/homelab/commit/a5f5983))

## 2026-10-15

- **fix**: Preserve PostgreSQL, Redis, Navidrome, slskd, Actual Budget, and one shared Tailscale ingress proxy during voluntary evictions. ([pending])
- **fix**: Protect CLIProxyAPI's healthy replica from voluntary eviction and document planned node maintenance. ([pending])
- **fix**: Disable the ai.oisd.dev root redirect while preserving dashboard, inference, and other hostname routes. ([pending])

- **chore**: Remove Digarr and 9router applications and their automatic image updates; Atuin AI requires a replacement backend. ([pending])

- **fix**: Restrict CLIProxyAPI root dashboard redirects to GET requests; return 404 for other methods. ([pending])
- **fix**: Route Pi CLIProxyAPI inference through the public and tailnet AI ingresses. ([pending])

## 2026-10-14

- **fix**: Redirect AI hostname roots to Oh My CPA, serve the dashboard under /omc, and route /v1 and /v1beta to CLIProxyAPI on public and tailnet endpoints. ([pending])

- **feat**: Add persistent CLIProxyAPI and Oh My CPA with protected dashboard access, inference endpoints at ai.oisd.dev and ai.ison-mirfak.ts.net, and automatic image updates. ([pending])

- **fix**: Render 9router with Kustomize so Argo CD consumes Image Updater's image pins, and update the pin to 0.5.99. ([pending])

## 2026-10-06

- **revert**: Remove the CLIProxyAPI gateway and Oh My CPA dashboard deployment and routes. ([pending](https://github.com/edlundin/homelab/commit/pending))
- **feat**: Add a persistent CLIProxyAPI gateway and Oh My CPA dashboard at the ai.oisd.dev and ai.ison-mirfak.ts.net routes alongside the existing 9router service. ([85d4122](https://github.com/edlundin/homelab/commit/85d4122f0dc2cbe0ff4214b253552cc5c04c0f68))

## 2026-10-04

- **fix**: Use the supported `gh/gpt-4.1` Copilot model with matching `gpt-4.1` Atuin AI client ID. ([pending](https://github.com/edlundin/homelab/commit/pending))
- **fix**: Rename Atuin AI's model alias to `gpt-5.4-mini` to match its configured GitHub Copilot upstream. ([pending](https://github.com/edlundin/homelab/commit/pending))
- **feat**: Deploy Atuin sync and Luna-backed AI through public and tailnet routes on shared PostgreSQL 18, with Argo CD image updates. ([pending](https://github.com/edlundin/homelab/commit/pending))
- **feat**: Configure 9router web search to use the SearXNG instance and allow the required network access; upstream issue #3756 currently blocks private endpoints. ([#3756](https://github.com/decolua/9router/issues/3756), [pending](https://github.com/edlundin/homelab/commit/pending))

## 2026-10-03
- **fix**: Preserve replica placement across rollouts, document host-specific Tailscale ingress names, and switch the shared Cloudflare entry point to the verified redundant VIP. ([pending](https://github.com/edlundin/homelab/commit/pending))
- **feat**: Configure SearXNG replicas with host spreading per rollout, protect SearXNG and Traefik during drains, and add a two-host Tailscale ingress endpoint with a staged DNS cutover. ([a62ba3a](https://github.com/edlundin/homelab/commit/a62ba3a7526e652582d0e912e94f8222e5b77614))

- **feat**: Model Spinoza as the sole Terraform-managed K3s VM with separate GPU settings, remove retired infrastructure resources, and update node identity references for the Kubernetes migration. ([pending](https://github.com/edlundin/homelab/commit/pending))

## 2026-10-02

- **feat**: Switch K3s operations to a two-node active topology with a direct server endpoint, and increase Longhorn's default replica count to two. ([pending](https://github.com/edlundin/homelab/commit/pending))
- **feat**: Retain two weekly Longhorn backups and add daily Actual Budget backups with three retained copies. ([pending](https://github.com/edlundin/homelab/commit/pending))
- **feat**: Migrate Actual Budget to k3s from the saved full-server archive and route the tailnet and public budget hosts to the restored service. ([bd16749](https://github.com/edlundin/homelab/commit/bd16749c4e03931e2fb0a4c72445650ef625e045))
- **feat**: Enable Argo CD Image Updater for Actual Budget, qBittorrent, and 9router with write-back to their image pins. ([dc6020a](https://github.com/edlundin/homelab/commit/dc6020a14ac9a0f9b94ecb037a857f26ae5cf3bf))
- **feat**: Run qBittorrent on Sarasate in K3s using RAID5 NFS storage with peer traffic on port 6881, verify the VueTorrent v2.36.1 release checksum, and serve the UI over HTTPS at torrent.ison-mirfak.ts.net and torrent.oisd.dev. ([pending](https://github.com/edlundin/homelab/commit/pending))
- **feat**: Deploy 9router with persistent storage, public and tailnet HTTPS access, and instructions for importing Seneca's backup. ([pending](https://github.com/edlundin/homelab/commit/pending))

## 2026-09-03

- **fix**: Use the valid TrueCharts scalar syntax for the SearXNG limiter environment variable so Argo CD can render and deploy the limiter-backed configuration. ([pending](https://github.com/edlundin/homelab/commit/pending))

## 2026-09-01

- **fix**: Migrate homelab service hosts, wildcard certificates, and DNS configuration to `oisd.dev`. ([pending](https://github.com/edlundin/homelab/commit/pending))

## 2026-08-29

- **fix**: Reduce Longhorn weekly-backup retention from 7 to 4 snapshots to limit backup storage growth while retaining four weekly recovery points. ([pending](https://github.com/edlundin/homelab/commit/pending))
- **fix**: Migrate Navidrome, SUB/WAVE, Pulse, and Chatterbox to measured smaller Longhorn PVCs with new v2 claim names, reducing overprovisioned storage while preserving workload data. ([753f515](https://github.com/edlundin/homelab/commit/753f515))
- **fix**: Rename the K3s worker identity from `610n1r0` to `sarasate` across CoreDNS, Digarr node selection, descheduler documentation, and Terraform topology labeling. ([437f78a](https://github.com/edlundin/homelab/commit/437f78a))
- **fix**: Use the official Pulse Helm chart and its stable-release channel so Argo CD tracks the latest v6 release while excluding `-rc` prereleases. ([d52a123](https://github.com/edlundin/homelab/commit/d52a123))
- **fix**: Upgrade Longhorn as one coordinated chart release, remove unsafe manager/UI image overrides, and preserve Pulse's recovered Longhorn PV binding. ([41ae5be](https://github.com/edlundin/homelab/commit/41ae5be))
- **fix**: Complete the staged Longhorn upgrade on the 1.12 line and track coordinated patch releases without allowing automatic minor-version jumps. ([9e40d07](https://github.com/edlundin/homelab/commit/9e40d07))
- **fix**: Exclude SUB/WAVE from GPU descheduler LowNodeUtilization eviction so long-running audio fingerprint backfills survive the analyzer's high CPU use. ([76db769](https://github.com/edlundin/homelab/commit/76db769))

## 2026-08-27

- **fix**: Raise the SUB/WAVE controller upstream timeout from 600s to 3 hours (10,800,000 ms) after the 600-second deadline still interrupted heavy audio fingerprinting, and raise analyzer CPU request/limit from 100m/1 core to 1/4 cores after 999m saturation and 75% throttled periods. ([1f7cd48](https://github.com/edlundin/homelab/commit/1f7cd48))
- **feat**: Make SUB/WAVE use the heavy CLAP/Demucs analyzer, track its releases with Argo CD Image Updater, and set a 1Gi memory request with a 6Gi memory limit. ([0548ebc](https://github.com/edlundin/homelab/commit/0548ebc))

## 2026-08-22

- **fix**: Raise the SoulSync Kubernetes memory limit from 2Gi to 5Gi after measured OOM kills, restoring headroom for the music workload. ([0b21c5f](https://github.com/edlundin/homelab/commit/0b21c5f))

## 2026-08-21

- **feat**: Track the Longhorn manager and UI images with Argo CD Image Updater so stable semantic-version releases write back into the chart values and drive automatic Longhorn upgrades. ([385bdb5](https://github.com/edlundin/homelab/commit/385bdb5))
- **chore**: Remove MusicGrabber, Lidarr, Soularr, Prowlarr, FlareSolverr, and qBittorrent with their dedicated services, storage, access, and network resources, leaving SoulSync, slskd, and Navidrome as the music stack. ([ede6263](https://github.com/edlundin/homelab/commit/ede6263))
- **feat**: Add SoulSync as a parallel Spotify-to-Soulseek/Navidrome trial with private Tailscale access, persistent configuration, NFS storage, and isolated network access. ([fc68448](https://github.com/edlundin/homelab/commit/fc68448))
- **fix**: Label `k3s-agent-1` and `k3s-agent-2` as topology zone `nietzsche`, label node `610n1r0` as zone `sarasate` through Terraform, and require two Traefik replicas to spread across those physical failure domains. ([997ae32](https://github.com/edlundin/homelab/commit/997ae32))
- **fix**: Preserve the GPU ROM BAR and ignore managed cloud-init SSH user-data drift so Terraform does not replace K3s VMs and LXC containers. ([0ef6219](https://github.com/edlundin/homelab/commit/0ef6219))
- **fix**: Add the Rootshell FIDO2 public SSH key to Terraform-managed VM and container access. ([cd3b600](https://github.com/edlundin/homelab/commit/cd3b600))
- **fix**: Use the dedicated `homelab_oisd` SSH key for Ansible and Terraform, add account-scoped authorized-key bootstrapping, silence Python interpreter discovery warnings, and persist the updated Terraform state. ([bc0d870](https://github.com/edlundin/homelab/commit/bc0d870))
- **perf**: Set MusicGrabber `SEARCH_CONCURRENCY=5` for the measured 1,599-track bulk import and document its background progress endpoints and queue behavior. ([e4f9251](https://github.com/edlundin/homelab/commit/e4f9251))
- **fix**: Improve worker scheduling with preempting GPU workload priority, measured LowNodeUtilization rebalancing, and scheduler-visible resource requests. ([37dae51](https://github.com/edlundin/homelab/commit/37dae51))

## 2026-08-20

- **feat**: Let SUB/WAVE use the existing GPU-backed Chatterbox server through its OpenAI-compatible TTS API. ([b27b4ca](https://github.com/edlundin/homelab/commit/b27b4ca))
- **fix**: Configure the NVIDIA CUDA library path for Chatterbox so the GPU-backed TTS service can load its runtime libraries. ([411ee27](https://github.com/edlundin/homelab/commit/411ee27))
- **fix**: Allow the NVIDIA device plugin to run on the dedicated GPU node without Node Feature Discovery labels. ([d1b423b](https://github.com/edlundin/homelab/commit/d1b423b))
- **feat**: Provision `k3s-agent-2` with GTX 1070 passthrough and NVIDIA driver sources/packages, deploy the NVIDIA device plugin, and expose a GPU-backed Chatterbox Turbo TTS service. ([0a130a8](https://github.com/edlundin/homelab/commit/0a130a8))
- **fix**: Ensure Terraform-managed VMs and containers receive the managed SSH public key alongside configured keys for account access. ([1323836](https://github.com/edlundin/homelab/commit/1323836))
- **chore**: Remove the unused Pocket TTS sidecar, persistent model cache, and image-update tracking after returning SUB/WAVE to Piper. ([03a4de1](https://github.com/edlundin/homelab/commit/03a4de15d02b20e0d2e97fbfd320181899ef8922))
- **fix**: Expand the Lidarr PVC from 2Gi to 6Gi and the MusicGrabber PVC from 1Gi to 3Gi based on measured full-volume usage, restoring storage headroom for music acquisition. ([f8f1b3c](https://github.com/edlundin/homelab/commit/f8f1b3c))

## 2026-08-19

- **fix**: Let the pod `fsGroup` grant Pocket TTS cache access instead of running a `chown` after the init container drops the required capability. ([c20e96b](https://github.com/edlundin/homelab/commit/c20e96b))
- **feat**: Add the CPU-only Pocket TTS sidecar to SUB/WAVE with persistent model caching and automated image updates. ([f25f1db](https://github.com/edlundin/homelab/commit/f25f1db))
- **fix**: Remove MusicGrabber API-key authentication because its v4.0.2 browser client does not send the required header, which restores settings load and save through the private Tailscale route. ([5a516a7](https://github.com/edlundin/homelab/commit/5a516a7))
- **feat**: Add MusicGrabber for lossless-first Spotify exact-track acquisition through existing slskd/Soulseek and Monochrome/Qobuz, with lossy fallback, CSV conversion, private Tailscale access with a sealed API key, NFS music/staging mounts, and Argo CD Image Updater tracking. ([5831ddb](https://github.com/edlundin/homelab/commit/5831ddb9a6d2c2fdef5092907379fdf4585d4689))
- **fix**: Expose the SUB/WAVE Liquidsoap TCP 1234 control endpoint through the Service and NetworkPolicy so the controller can manage the mixer. ([aa8916a](https://github.com/edlundin/homelab/commit/aa8916a0764bf20e76fef1cb5a42aeaca580794c))
- **feat**: Add Soularr to bridge Lidarr wanted albums to slskd, with sealed configuration, a shared NFS path, and Argo CD Image Updater tracking. ([15a9953](https://github.com/edlundin/homelab/commit/15a99537239fc303e04162f05a0ca2b6800da0e))
- **feat**: Add slskd as a Soulseek download target for Digarr and Lidarr, with NAS storage, Tailscale access, sealed credentials, and automated image updates. ([c631838](https://github.com/edlundin/homelab/commit/c63183851035fc585a87ca9d5fc45c730cf1e98c))
- **fix**: Enable Digarr field encryption with a persistent sealed key so saved API and OAuth credentials are not stored as plaintext. ([695f90b](https://github.com/edlundin/homelab/commit/695f90b9bf33d3725b648c95a27c599a0350d50d))
- **feat**: Add an internal FlareSolverr proxy for Prowlarr, automate all 13 radio-stack images through Argo CD Image Updater, and repair Pulse image write-back. ([200ec0f](https://github.com/edlundin/homelab/commit/200ec0f0ad149b4dc1d8e84a01fd2450face18b4))
- **fix**: Expose host CPU features, including SSE4.2, to both K3s agent VMs so Bun-based workloads can run without the `qemu64` CPU incompatibility. ([88cbbef](https://github.com/edlundin/homelab/commit/88cbbef184c7e247f9109ab9e3df457f6fecd435))

## 2026-08-18

- **fix**: Schedule Digarr on the node where its runtime is stable and use a recreate rollout for its single-writer backup volume. ([b412ca7](https://github.com/edlundin/homelab/commit/b412ca7a256142d755d07d44b70c995c49606032))
- **fix**: Run Digarr's Debian image to avoid the Alpine runtime OOM and set its HTTPS origin for browser authentication. ([dce5900](https://github.com/edlundin/homelab/commit/dce5900c5c6fffc0e96bbddfa72bf5ab2b091e6c))
- **fix**: Reuse the existing PostgreSQL service for Digarr, with an idempotent database bootstrap, sealed credentials, and restricted cross-namespace access. ([6a57459](https://github.com/edlundin/homelab/commit/6a574590d87098d7840814dbb61b3cd75e8f3e5b))
- **fix**: Replace Digarr's failing embedded PGlite startup with its supported bundled PostgreSQL backend and a sealed database credential. ([eccbb8f](https://github.com/edlundin/homelab/commit/eccbb8fd0499eec3100c3a2985e88b24245c8baa))
- **chore**: Remove Picsou and Tandoor from Argo CD and infrastructure-as-code definitions to retire their deployments. ([f821de0](https://github.com/edlundin/homelab/commit/f821de0445f5ed8c3cf31fbb00463ada1fc61a58))
- **fix**: Remove the remaining radio rollout blockers by breaking the SUB/WAVE readiness deadlock and raising Digarr's memory tripwire after a confirmed 1Gi OOM. ([dc7e479](https://github.com/edlundin/homelab/commit/dc7e479cac3017b218c4e3ea3ac580d92770106b))
- **fix**: Repair the first Spotify music radio rollout by routing NFS over the NAS LAN address, allowing LinuxServer root initialization before the PUID/PGID drop, fixing SUB/WAVE web and broadcast startup permissions, and raising Digarr memory after a 512Mi OOM. ([5b38b43](https://github.com/edlundin/homelab/commit/5b38b43232206d5e3bf1f6efba250fa287475085))
- **feat**: Add the Spotify-to-Digarr-to-Lidarr/Prowlarr/qBittorrent-to-NFS-to-Navidrome-to-SUB/WAVE stack with private Tailscale ingress at https://wave.ison-mirfak.ts.net. ([9477a45](https://github.com/edlundin/homelab/commit/9477a45f3cbe9a6ad443677c957fd20b2649571b))
- **feat**: Upgrade the Tailscale Kubernetes operator and proxy images from 1.98.9 to 1.102.2 and configure Argo CD Image Updater to track and write back future stable semantic-version releases. ([82f223d](https://github.com/edlundin/homelab/commit/82f223dd4983ae7b383181335e10d935522073e6))

## 2026-08-09

- **fix**: Set Tandoor's `TANDOOR_PORT` to `80` so its container listens on the port used by the Kubernetes Service and ingress. ([818109e](https://github.com/edlundin/homelab/commit/818109e))
- **fix**: Send `Host: tandoor.oisd.dev` on Tandoor HTTP health probes so Django accepts them. ([5724305](https://github.com/edlundin/homelab/commit/5724305))
- **fix**: Allow Tandoor ingress from the actual `tailscale-system` namespace in its NetworkPolicy, restoring the tailnet route. ([eea6f5c](https://github.com/edlundin/homelab/commit/eea6f5c))

## 2026-08-08

- **fix**: Configure Argo CD to ignore the K3s-owned CoreDNS `/data/NodeHosts` field, stopping the repeated OutOfSync/self-heal loop while preserving other drift detection. ([07b67f0](https://github.com/edlundin/homelab/commit/07b67f0))
- **fix**: Upgrade the Tailscale Kubernetes operator and proxies from 1.96.5 to 1.98.9 to fix the TS-2026-008 denial-of-service exposure for Serve/Funnel, including the public n8n Funnel. ([d8d07c8](https://github.com/edlundin/homelab/commit/d8d07c8))
- **feat**: Make Pulse available privately over HTTPS at https://pulse.ison-mirfak.ts.net through the Tailscale ingress/operator. ([cd4c23a](https://github.com/edlundin/homelab/commit/cd4c23a))
- **fix**: Constrain Pulse image automation to v6 so it cannot downgrade the v6 deployment to v5. ([43ed2b0](https://github.com/edlundin/homelab/commit/43ed2b0))
- **feat**: Add Tandoor Recipes through Argo CD with persistent media, a dedicated PostgreSQL database, and public and tailnet routes. ([35c4538](https://github.com/edlundin/homelab/commit/35c4538))

## 2026-08-05

- **fix**: Use server-side apply for Traefik so Argo CD updates large CRDs and restores `IngressRoute` routing. ([e3e1650](https://github.com/edlundin/homelab/commit/e3e1650))
- **feat**: Upgrade Pulse from v5.1.30 to v6.1.2, retain the existing data volume, and use the v6 `FRONTEND_PORT` setting. ([99136f7](https://github.com/edlundin/homelab/commit/99136f7de314c0c3ffa3c4d7fedb648f34e3c2fb))
- **chore**: Ignore local subagent and graph output so generated tool data does not enter commits. ([8222e42](https://github.com/edlundin/homelab/commit/8222e42))
- **fix**: Keep plaintext secret and Helm values files out of Argo CD directory deployments, and deploy the sealed Picsou secret. ([d6c6715](https://github.com/edlundin/homelab/commit/d6c6715))
- **fix**: Restrict K3s kubeconfig and agent credential files to their owner on provisioned nodes. ([23b23ee](https://github.com/edlundin/homelab/commit/23b23ee083548b6dc4958b902cffd61c74b8adca))
