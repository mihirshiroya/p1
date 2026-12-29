#!/usr/bin/env bash
# Invoke during a quiet window after draining all writers. See docs/operations.md.
set -euo pipefail
umask 077
if [[ $# != 2 || ! -d "$1" || ! "$2" =~ ^([a-fA-F0-9]{40}|[a-fA-F0-9]{64})$ ]]; then
    echo "Usage: $0 EXISTING_BACKUP_DIRECTORY GPG_RECIPIENT_FINGERPRINT" >&2
    exit 2
fi
dest=$(realpath -- "$1")
cd "$(dirname "$0")/.."
if [[ "$dest/" == "$PWD/"* ]]; then
    echo "Choose a backup directory outside the checkout" >&2
    exit 2
fi
out=$(mktemp -d "$dest/devforge-$(date -u +%Y%m%dT%H%M%SZ)-XXXXXXXX")
encrypt() {
    gpg --batch --no-tty --encrypt --recipient "$2" --output "$out/$1.gpg"
}

db=(docker compose exec -T postgres)
# Keep an exported snapshot open so pg_dump and the inventory see the same rows
# even when status events or background jobs arrive between the two reads.
coproc SNAPSHOT { "${db[@]}" psql -XqAt -v ON_ERROR_STOP=1 -U devforge -d devforge; }
snapshot_pid=$SNAPSHOT_PID
printf '%s\n' 'begin isolation level repeatable read read only;' 'select pg_export_snapshot();' >&"${SNAPSHOT[1]}"
read -r token <&"${SNAPSHOT[0]}"
[[ "$token" =~ ^[[:xdigit:]-]+$ ]]
"${db[@]}" psql -XqAt -v ON_ERROR_STOP=1 -U devforge -d devforge \
    -c "begin isolation level repeatable read read only; set transaction snapshot '$token';" \
    -f - < scripts/backup-inventory.sql | encrypt inventory "$2"
"${db[@]}" pg_dump -U devforge -d devforge --snapshot="$token" --format=custom --no-acl | encrypt database.dump "$2"
printf '%s\n' 'commit;' '\q' >&"${SNAPSHOT[1]}"
wait "$snapshot_pid"

# Scope the archive to the runner's output. Never include the separate signing key.
store=runner/.devforge
paths=()
for name in projects runs; do
    if [[ -d "$store/$name" ]]; then paths+=("$name"); fi
done
if (( ${#paths[@]} )); then
    tar -C "$store" --exclude=.lock --exclude='*.pending' -czf - "${paths[@]}"
else
    tar -czf - --files-from=/dev/null
fi | encrypt runner.tar.gz "$2"

# Publish the completion marker only after each upstream command and GPG succeeded.
(
    cd "$out"
    sha256sum inventory.gpg database.dump.gpg runner.tar.gz.gpg > SHA256SUMS.pending
    mv SHA256SUMS.pending SHA256SUMS
)
printf '%s\n' "$out"
