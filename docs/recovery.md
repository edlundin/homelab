# Restoring ai.oisd.dev without an agent

The coding agent's provider, CLIProxyAPI, runs in this cluster. A change that
breaks the path below also removes the agent that could repair it, so these
steps need no AI. Run them from a machine on the tailnet with Kubie's `OISD`
context.

```text
client --> ai.oisd.dev (Tailscale VIP k3s-cluster-ha, 100.99.91.13)
       --> ingress-two-hosts-{0,1} (tailscale-system) --> Traefik :443
       --> CLIProxyAPI :8317 over the Istio mesh --> providers (needs cluster DNS)
```

## Risky changes go through the guard

`scripts/guarded-push.sh` pushes the HEAD commit, checks `ai.oisd.dev` and
CLIProxyAPI's DNS every 15 s, and reverts and pushes the commit itself after
about a minute of failures. Run it detached, then follow its log:

```sh
nohup scripts/guarded-push.sh 15 > /tmp/guarded-push.log 2>&1 &
tail -f /tmp/guarded-push.log
```

Changes outside Git (node configuration, k3s flags) cannot be reverted this
way; they need their own rollback, prepared before the change.

## 1. Find the broken hop

```sh
curl -s -o /dev/null -w '%{http_code}\n' https://ai.oisd.dev/omc/api/healthz   # 200 expected
kubie exec OISD default -- kubectl -n tailscale-system get pods -l tailscale.com/parent-resource=ingress-two-hosts
kubie exec OISD default -- kubectl -n traefik get pods
kubie exec OISD default -- kubectl -n cliproxyapi get pods
kubie exec OISD default -- kubectl -n istio-system get pods
kubie exec OISD default -- kubectl -n cliproxyapi exec deploy/cliproxyapi -c cliproxyapi -- getent hosts api.anthropic.com
```

## 2. Undo the usual suspects

Each step takes effect within seconds. Argo CD's self-heal puts the Git
state back, so revert the commit as well (`git revert <sha> && git push`).

| Symptom | Undo |
| --- | --- |
| Connections reset after an Istio change | `kubectl delete peerauthentication -n istio-system default` (drops STRICT mTLS) |
| One namespace broken after joining the mesh | `kubectl label ns <ns> istio.io/dataplane-mode-` (leaves the mesh, no restart) |
| Pods cannot resolve names | `kubectl -n kube-system apply -f <previous coredns.yaml from git log>` |
| `ingress-two-hosts-*` crash-looping | The k3s API on sarasate is down; restart `k3s` on sarasate |

To stop Argo CD from re-applying a broken commit while you work:

```sh
kubectl -n argocd patch application <app> --type=merge -p '{"spec":{"syncPolicy":{"automated":null}}}'
```

Re-enable it by syncing `homelab-apps`, which restores the Application from Git.

## 3. Reach CLIProxyAPI without the VIP

If Tailscale or Traefik is the broken hop, forward the API to the workstation
and point the agent's provider at it (`baseUrl` in
`~/.pi/agent/cliproxyapi.json`):

```sh
kubie exec OISD default -- kubectl -n cliproxyapi port-forward deploy/cliproxyapi 8317:8317
# baseUrl: http://127.0.0.1:8317
```

This works as long as the Kubernetes API and the CLIProxyAPI pod are up.
