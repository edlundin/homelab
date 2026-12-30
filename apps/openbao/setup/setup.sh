#!/bin/sh
# Sets up OpenBao after a deployment or a change to settings.json. Usage, with cluster access:
#   setup/setup.sh                  apply settings.json
#   setup/setup.sh passkey-link     print a link that lets the owner add a passkey
#   setup/setup.sh enroll <machine> print new credentials for a machine, as JSON
set -eu
cd "$(dirname "$0")"
kube() { kubie exec -e OISD openbao -- kubectl "$@"; }
STATE=$(mktemp -d)
export STATE
trap 'rm -rf "${STATE:?}"; kill $(jobs -p) 2>/dev/null || true; wait 2>/dev/null || true' EXIT
existing=$(kube get secret openbao-setup --ignore-not-found -o name)
if [ -n "$existing" ]; then
  for file in recovery.json client.json approver.json; do
    kube get secret openbao-setup -o "go-template={{with index .data \"$file\"}}{{. | base64decode}}{{end}}" > "$STATE/$file"
  done
  # Never go on without it: saving below would erase the only copy.
  [ -s "$STATE/recovery.json" ] || { echo "Could not read the recovery key." >&2; exit 1; }
fi
POCKET_ID_KEY=$(kube get secret openbao-secrets -o 'go-template={{index .data "STATIC_API_KEY" | base64decode}}')
export POCKET_ID_KEY
# kubectl itself, because stopping kubie would leave it running.
kube config view --raw --flatten --minify > "$STATE/kubeconfig"
for forward in "pod/openbao-0 18200:8200" "deployment/pocket-id 11411:1411"; do
  # shellcheck disable=SC2086
  kubectl --kubeconfig "$STATE/kubeconfig" -n openbao port-forward $forward >/dev/null &
done
sleep 4
[ "$(jobs -r | wc -l)" -eq 2 ] || { echo "Could not connect. Is port 18200 or 11411 in use?" >&2; exit 1; }
status=0
python3 configure.py "$@" || status=$?
# Kept even after a failure, because the recovery key is shown only once.
set --
for file in recovery.json client.json approver.json; do
  if [ -s "$STATE/$file" ]; then set -- "$@" "--from-file=$STATE/$file"; fi
done
if [ $# -gt 0 ]; then
  kube create secret generic openbao-setup "$@" --dry-run=client -o yaml | kube apply -f - >/dev/null
fi
# On its own, so that the approver does not get the recovery key.
if [ -s "$STATE/approver.json" ]; then
  kube create secret generic openbao-approver "--from-file=$STATE/approver.json" --dry-run=client -o yaml | kube apply -f - >/dev/null
fi
exit $status
