# Atuin

Atuin is deployed as a single sync-server replica backed by the shared PostgreSQL
service. Argo CD Image Updater tracks stable Atuin 18.x releases using semantic
versioning and refreshes the digest behind the PostgreSQL `18-alpine` bootstrap
image. It is available at:

- `https://atuin.oisd.dev`
- `https://atuin.oisd.dev`

The database role and database are reconciled by `atuin-database-bootstrap`. The
credential is stored in the `postgres-atuin-credentials` SealedSecret in the
`postgres` namespace and copied into an Atuin connection URI by External Secrets.

## Client setup

Set the server in `~/.config/atuin/config.toml`:

```toml
sync_address = "https://atuin.oisd.dev"
```

Register the first account and save its end-to-end encryption key:

```shell
atuin account register -u <username> -e <email>
atuin key
atuin sync
```

On another machine, configure the same `sync_address` and run `atuin account
login -u <username>`; Atuin prompts for the password and encryption key so they
do not enter shell history. Registration is initially enabled so the intended
accounts can be created. After they exist, set `ATUIN_OPEN_REGISTRATION` to
`"false"` in `deployment.yaml`.

