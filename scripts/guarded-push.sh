#!/usr/bin/env bash
# Push the HEAD commit, then watch the AI path (ai.oisd.dev and CLIProxyAPI's
# upstream DNS). If it stays broken, revert that commit, push the revert and
# ask Argo CD to resync. Runs on its own, so a change that cuts off the coding
# agent's provider (CLIProxyAPI runs in this cluster) is still rolled back.
#
# Usage: scripts/guarded-push.sh [minutes-to-watch=15] [-- extra check command]
# Run it detached when the agent itself depends on the path:
#   nohup scripts/guarded-push.sh 15 > /tmp/guarded-push.log 2>&1 &
#
# Requires: kubie context OISD, git push rights, ~/.pi/agent/cliproxyapi.json
# (apiKey for ai.oisd.dev; read at runtime, never printed).
set -uo pipefail

minutes=${1:-15}
shift || true
[ "${1:-}" = "--" ] && shift
extra=("$@")

# Four failed rounds in a row (about one minute) count as broken; a single
# failed probe during a rollout does not.
max_failures=4
interval=15

repo=$(git rev-parse --show-toplevel) || exit 1
cd "$repo"
commit=$(git rev-parse HEAD)
kubectl_oisd() { kubie exec OISD default -- kubectl "$@"; }
key=$(python3 -c 'import json,os;print(json.load(open(os.path.expanduser("~/.pi/agent/cliproxyapi.json")))["apiKey"])')

check() {
  curl -sf -m 10 -o /dev/null -H "Authorization: Bearer $key" https://ai.oisd.dev/v1/models || { echo "ai.oisd.dev /v1/models failed"; return 1; }
  kubectl_oisd -n cliproxyapi exec deploy/cliproxyapi -c cliproxyapi -- getent hosts api.anthropic.com >/dev/null 2>&1 || { echo "CLIProxyAPI cannot resolve api.anthropic.com"; return 1; }
  if [ ${#extra[@]} -gt 0 ]; then "${extra[@]}" >/dev/null 2>&1 || { echo "extra check failed: ${extra[*]}"; return 1; }; fi
}

refresh() {
  for app in $(kubectl_oisd -n argocd get applications -o name); do
    kubectl_oisd -n argocd annotate "$app" argocd.argoproj.io/refresh=normal --overwrite >/dev/null 2>&1
  done
}

check || { echo "$(date -u +%T) checks already failing before the push; not pushing"; exit 2; }
git push -q origin HEAD || exit 1
echo "$(date -u +%T) pushed $commit; watching for $minutes min"
refresh

failures=0
end=$((SECONDS + minutes * 60))
while [ $SECONDS -lt $end ]; do
  sleep "$interval"
  if reason=$(check); then
    failures=0
  else
    failures=$((failures + 1))
    echo "$(date -u +%T) failure $failures/$max_failures: $reason"
    if [ $failures -ge $max_failures ]; then
      echo "$(date -u +%T) reverting $commit"
      git revert --no-edit "$commit" && git push -q origin HEAD && refresh
      for _ in $(seq 1 40); do
        sleep "$interval"
        if check >/dev/null; then echo "$(date -u +%T) recovered after revert"; exit 1; fi
      done
      echo "$(date -u +%T) STILL BROKEN after revert; see docs/recovery.md"
      exit 3
    fi
  fi
done
echo "$(date -u +%T) healthy for $minutes min; keeping $commit"
