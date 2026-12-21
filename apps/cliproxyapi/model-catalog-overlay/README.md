# Model catalog overlay (temporary)

Adds models that CPA's official catalog does not list yet. It currently adds
`claude-opus-5-6` for the Claude OAuth credentials. Each entry is a copy of the
closest official entry (here `claude-opus-5-5`) with a new ID and name.

CPA replaces its whole general catalog with a custom source. The
`build-model-catalog` init container therefore fetches the official catalog on
every pod start, appends the entries from `overlay.json` that it lacks, and writes
`/catalog/models.json` on an `emptyDir`. If the official catalog cannot be
fetched, it writes nothing and CPA keeps its embedded catalog without the overlay.
CPA re-reads the file every 3 hours, but the file only changes when the pod
restarts, so official catalog updates arrive with the next rollout (CPA image
updates cause one).

## Enabling

The live `config.yaml` is on the PVC and is not managed by Git. After ArgoCD has
deployed this component, set the following in the Oh My CPA configuration editor.
CPA reloads the configuration without a restart.

```yaml
models:
  catalog: "/catalog/models.json"
```

Check that `claude-opus-5-6` is listed by `GET https://ai.oisd.dev/v1/models`
with a client key, then send a test request. The model only works if Anthropic
serves it to the OAuth account.

## Removing

Remove the overlay once the official catalog lists the models. The init
container's log then says `... is in the official catalog; remove it from the
overlay`:

```bash
kubie exec OISD cliproxyapi kubectl logs deploy/cliproxyapi -c build-model-catalog
```

1. In Oh My CPA, set `models.catalog` back to `""`. Do this first: CPA never
   falls back from a missing custom source to the official one.
2. Delete this directory and its `components:` entry in `../kustomization.yaml`.
