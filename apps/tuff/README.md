# Tuff

[Tuff](https://github.com/usetuff/tuff) 1.3.0 (tasks, docs and chat with MCP
agents) runs at https://tuff.oisd.dev through Traefik with the shared
`default-chain` middleware, the wildcard certificate and a 100 MiB body limit
for uploads.

The layout follows upstream's `docker-compose.prod.yml`, with Traefik in place
of Caddy:

- `tuff` pod: the `app` container (API and web client on 8787; migrates the
  database on start) and the `worker` container (mail, webhooks, push and the
  purge of deleted data) from the same image. They share one pod so both mount
  the ReadWriteOnce `tuff-uploads` volume. Keep one replica: realtime updates
  expect a single process.
- `tuff-postgres`: a dedicated Postgres 17 on `tuff-postgres-data`. The shared
  Postgres 18 is not used because the image ships the Postgres 17 `pg_dump`
  for its pre-migration backup, and the migrations create cluster-wide roles
  (`tracker_app`, `tracker_worker`, `tracker_auth`) under a superuser owner.
- `tuff-db-backups`: the dump the app takes before each migration, kept 30 days.

All volumes are Longhorn and join the `default` recurring backup group.

## First opening

Nobody owns the server after the first deployment. Open the setup link
printed in the app log, or build it from the sealed token:

```sh
kubectl -n tuff logs deploy/tuff -c app | grep -i 'setup?token='
echo "https://tuff.oisd.dev/setup?token=$(kubectl -n tuff get secret tuff -o jsonpath='{.data.SETUP_TOKEN}' | base64 -d)"
```

The link creates the owner's account and configures email; it stops working
once the server has an owner. No `OWNER_EMAIL` is set, so the token alone
guards ownership.

## Secrets

`tuff-secrets-sealed.yaml` holds `POSTGRES_PASSWORD`, `APP_DB_PASSWORD`,
`WORKER_DB_PASSWORD` (hex, as they are embedded in URLs), `JWT_SECRET`,
`ENCRYPTION_KEY` and `SETUP_TOKEN`.

- `POSTGRES_PASSWORD` is read only when the data directory is initialised.
  Changing it later also requires `ALTER ROLE tracker PASSWORD ...`.
- The app sets the `tracker_app` and `tracker_worker` passwords on each start.
- Rotating `JWT_SECRET` signs everybody out. Never replace `ENCRYPTION_KEY`
  without upstream's reseal procedure (`docs/self-hosting.md`, "Rotating the
  secrets").

Optional settings (SMTP, OAuth/OIDC sign-in, GitHub App, S3 storage) are
environment variables listed in upstream's `docs/self-hosting.md`; add them
to the sealed secret and both containers.

## Network

The app accepts traffic only from Traefik and may reach DNS, its Postgres and
public addresses on 80, 443, 465 and 587 (release check, sign-in providers,
webhooks, link previews, push and mail). Postgres accepts only the app pod.
Traefik replaces `X-Forwarded-For` for untrusted peers, so the default
`PROXY_HOPS` is correct.

## Updating

Change both the `newTag` and `digest` of `ghcr.io/usetuff/tuff` in
`kustomization.yaml` after reading the release notes. The app dumps the
database to `/backups` before migrating and refuses to start if that fails.
Restore a dump with `pg_restore` from the app container, which has the
client, against `DATABASE_URL`.
