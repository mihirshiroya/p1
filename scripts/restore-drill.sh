#!/usr/bin/env bash
# Never target the original database, even when a drill fails mid-restore.
set -euo pipefail
if [[ $# != 1 || ! -d "$1" ]]; then
    echo "Usage: $0 BACKUP_DIRECTORY" >&2
    exit 2
fi
backup=$(realpath -- "$1")
cd "$(dirname "$0")/.."
(
    cd "$backup"
    sha256sum inventory.gpg database.dump.gpg runner.tar.gz.gpg | cmp - SHA256SUMS
)
decrypt() {
    gpg --batch --no-tty --decrypt "$backup/$1.gpg"
}
expected=$(decrypt inventory)
decrypt runner.tar.gz | tar -tzf - > /dev/null

# No host filesystem, credentials, or network reach the restore process.
# Keep database files in a private tmpfs. Close stdin on all tools except pg_restore.
actual=$(decrypt database.dump | docker run --rm --pull=never --network=none -i \
    --user postgres --read-only --cap-drop=ALL --security-opt=no-new-privileges \
    --tmpfs "/tmp:rw,nosuid,nodev,noexec,mode=1777,size=${DRILL_SIZE:-1g}" \
    --entrypoint bash postgres:18.1 -euc '
        initdb -D /tmp/db --no-sync --auth-local=peer --auth-host=reject </dev/null >/dev/null
        pg_ctl -D /tmp/db -l /tmp/startup.log -o "-c listen_addresses= -k /tmp" -w start </dev/null >/dev/null
        pg_restore --no-owner --no-acl --exit-on-error --single-transaction -h /tmp -d postgres
        psql -h /tmp -XqAt -v ON_ERROR_STOP=1 -d postgres -c "$1" </dev/null
    ' drill "$(cat scripts/backup-inventory.sql)")
if [[ "$actual" != "$expected" || "$actual" != *$'\n0' ]]; then
    echo "Restore inventory differs or a project is missing its owner" >&2
    exit 1
fi
echo "Verified PostgreSQL restore, inventory, project ownership and runner archive"
