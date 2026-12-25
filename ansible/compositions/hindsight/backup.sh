#!/usr/bin/env bash
# Nightly dump of Hindsight's database to Garage, run by hindsight-backup.timer.
# Restore: docs/manual-state.md, "Restoring Hindsight".
set -euo pipefail
cd "$(dirname "$0")"
# shellcheck source=/dev/null
source ./backup.env

# The full copy is written and checked before anything is uploaded, so a dump
# that fails midway never becomes the newest backup.
umask 077
dump=$(mktemp -p "${TMPDIR:-/tmp}" hindsight-XXXXXX.dump)
trap 'rm -f "$dump"' EXIT
docker exec hindsight-db pg_dump --username hindsight --format custom hindsight >"$dump"
docker exec -i hindsight-db pg_restore --list <"$dump" >/dev/null

rclone() {
    # The host's network, because only the host resolves tailnet names.
    docker run --rm -i --network host --env-file backup.env \
        rclone/rclone:1.76.1@sha256:62dae32d3bf7a5d665b6bdb184ae8a154f94a4ef3481de0172d9f25768166134 "$@"
}
name=hindsight-$(date -u +%Y%m%dT%H%M%SZ).dump
rclone rcat --size "$(stat -c %s "$dump")" "garage:$BACKUP_BUCKET/$name" <"$dump"

# Reached only after a good upload: if backups stop working, the old ones stay.
rclone delete --min-age "${BACKUP_KEEP_DAYS}d" --include 'hindsight-*.dump' "garage:$BACKUP_BUCKET" </dev/null
echo "uploaded $name ($(stat -c %s "$dump") bytes)"
