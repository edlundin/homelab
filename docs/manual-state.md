# State outside Argo CD

Argo CD reconciles everything under `apps/`. This page lists what it does not,
where each piece is declared, and how to reapply it. Recovering the AI path is
covered in [recovery.md](recovery.md).

## Automated with Ansible

Run from `ansible/` (the pipx install is broken; `uvx` works):

```sh
uvx --from ansible-core ansible-playbook -i inventory/inventory.ini playbooks/<playbook>.yml
```

| What | Declared in | Playbook |
| --- | --- | --- |
| Tailscale Serve HTTPS listeners on nietzsche (Proxmox), nietzsche-s3 (Garage S3 and web UI), wirebos (API), hypatia, seneca, sarasate and heraclitus (T3 Code), seneca (Hindsight) | `inventory/host_vars/<host>.yml` | `configure-tailscale-serve.yml` (touches only the declared ports) |
| Hindsight (coding agents' memory) and its PostgreSQL on seneca, in `/opt/oisd/hindsight` | `compositions/hindsight/docker-compose.yml`; secrets in Infisical (OISD, `prod`, `/hindsight`) | `deploy-seneca-hindsight.yml`, run through `infisical run` (usage in the file) |
| `fs.inotify.max_user_instances = 1024` for istio-cni | `configure-k3s-nodes.yml` | same; add `-K` for sarasate's sudo |
| Longer K3s lease times (60 s, renewed every 10 s, 45 s to succeed), so stalls of sarasate's SSD no longer make K3s exit and etcd writes less | `configure-k3s-nodes.yml` | same; needs `-K`, and restarts K3s when the file changes |
| Garage published on `127.0.0.1` only, image `v2.5.0` | `compositions/s3/garage/docker-compose.yml.j2` | `deploy-nietzsche-s3.yml` (stops the stack first: S3 is down for the restart) |

The Serve listeners and the Garage binding depend on each other: Garage is no
longer reachable on its own ports, so a host rebuilt without its Serve
listeners loses the routes in `apps/traefik-extras/external-endpoints/` and
Longhorn's backup target.

## Manual, documented

| What | Where | Notes |
| --- | --- | --- |
| T3 Code LAN access | each host's T3 settings | Off (`t3 up --no-lan --yes`, 2026-12-03): T3 listens on `127.0.0.1:3773` only, behind Tailscale Serve on `:18443`. |
| T3 environment links | `t3 environment list` on each host | hypatia, sarasate and seneca link each other at `https://t3.<host>.oisd.dev`, with `https://<host>.ison-mirfak.ts.net:18443` as second address. Links to and from tour still use the `ts.net` address; re-link them once tour is online (below). |
| Garage live compose file | `/opt/oisd/s3/docker-compose.yml` on nietzsche-s3 | Edited to match the template on 2026-12-03; previous file `docker-compose.yml.bak-20261203`. |
| SoulSync Spotify redirect URI | Spotify developer dashboard, SoulSync settings | `https://soulsync.oisd.dev/callback`. |
| Tailnet policy | Tailscale admin console | Least privilege since 2026-12-28: a new service, port or machine needs its own grant, and the policy's tests reject edits that break the listed access. Machines are named by Tailscale IP under `hosts`, so update that entry when one is re-added. Pods reach the tailnet from their k3s node's address, except the operator's `tag:k8s` proxies, which must reach `sarasate:18443` (T3 egress proxy) and advertise the `k3s-cluster-ha` Service. |
| SideStore reflector: tailnet policy, first login and the phone's settings | Tailscale admin console, `sidestore-vpn` namespace, SideStore | See [its README](../apps/sidestore-vpn/README.md). |
| AdGuard TLS certificates (DoT for CoreDNS, `dns.<host>.oisd.dev`) | AdGuard on sarasate, peirce, soteria | CoreDNS and Traefik verify the `<host>.ison-mirfak.ts.net` names, so an expired AdGuard certificate breaks cluster DNS (falls through to the next AdGuard) and those routes. |
| Proxmox backup storage `raid-backups` and the two nightly backup jobs | nietzsche, `/etc/pve/storage.cfg` and `/etc/pve/jobs.cfg` | NFSv3 to the RAID on sarasate (`192.168.2.1:/srv/nfs/raid`, folder `proxmox/dump`) since 2026-12-28, so backups survive losing nietzsche's SSDs. |
| ZFS write settings on pool `services` | nietzsche: `zfs set recordsize=16K services`; `blocksize 16k` and `sparse 1` for storage `services` in `/etc/pve/storage.cfg`; `/etc/tmpfiles.d/zfs-txg-timeout.conf` (flush every 15 s instead of 5) | Set on 2026-12-28 to cut SSD writes. Block sizes only affect data written afterwards. Up to 15 s of writes that apps did not force to disk can be lost in a power cut. |
| btrfs `discard=async` | sarasate, `/etc/fstab` | Set on 2026-12-28 so that saves do not wait for the SSD to erase freed blocks. Previous file: `/etc/fstab.bak-20261228`. |
| WireBOS host services on the LAN | wirebos LXC, Docker Compose | Left as is: home-automation devices on the LAN use them. |

## Restoring Hindsight

`hindsight-backup.timer` on seneca dumps the database to the Garage bucket
`hindsight-backups` at 01:30 UTC and keeps 14 days. Check it with
`systemctl list-timers hindsight-backup.timer` and
`journalctl -u hindsight-backup`; run it now with
`sudo systemctl start hindsight-backup`. To restore, as root on seneca:

```sh
cd /opt/oisd/hindsight
rclone() { docker run --rm --network host --env-file backup.env rclone/rclone:1.76.1 "$@"; }
rclone lsl garage:hindsight-backups
rclone cat garage:hindsight-backups/<file> > /root/hindsight.dump
docker compose stop hindsight
docker exec hindsight-db dropdb -U hindsight --force hindsight
docker exec hindsight-db createdb -U hindsight hindsight
docker exec -i hindsight-db pg_restore -U hindsight -d hindsight --exit-on-error < /root/hindsight.dump
docker compose up -d
rm /root/hindsight.dump
```

On a new host, run `deploy-seneca-hindsight.yml` first. Its secrets, including
the Garage key, are in Infisical and not in the backup.

## Clients that used the removed `*.ison-mirfak.ts.net` app names

The Tailscale Ingresses for `ai`, `cpa`, `atuin`, `atuin-ai`, `budget`,
`gatus`, `pulse`, `sure`, `torrent`, `navidrome`, `slskd`, `soulsync`, `wave`
and the `wirebos-redis` Service no longer exist. Any client still pointing at
them must use `https://<name>.oisd.dev` instead (`torrent.oisd.dev` for
qBittorrent, `rediss://redis.oisd.dev:443` for Redis). Checked and updated:
hypatia, seneca and sarasate (Atuin, Pi). Not checked: phones and other
devices (browser bookmarks, Subsonic/Navidrome apps, Actual Budget, Sure).

## Re-linking a T3 environment at its oisd.dev address

T3 refuses to change a linked environment's address, so unlink and link again
with a fresh pairing code from the target (`t3 pair` prints `Token: <code>`,
valid 5 minutes by default):

```sh
# on the target host
t3 pair --ttl 3m --label <from-host>
# on the host that links to it
t3 environment unlink <environment-id>
t3 environment link https://t3.<to>.oisd.dev \
  --url https://<to>.ison-mirfak.ts.net:18443 \
  --pairing-code <code> --access full-access
```

Unlinking ends that link's session on the target; agents running through it
lose access until the new link exists.
