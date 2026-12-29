# DevForge backup and recovery

These scripts target the Compose PostgreSQL 18 database and the local runner store. A default H2 session has different data. Start DevForge with `./dev --postgres` for this workflow.

## Daily backup

Use a Linux host with Bash, Docker Compose, GnuPG, GNU tar and coreutils. The host running the backup needs the verified public key of the recovery team. Keep its private key off the build host. Set `RECOVERY_FINGERPRINT` to the full trusted recipient fingerprint and `BACKUP_DIR` to an existing private destination outside the checkout.

1. Drain active builds and pause writers during the backup. Leave PostgreSQL running. The inventory and database dump share a read-only snapshot. The runner files are captured separately, so active writes can cause mismatched evidence.
2. Run the command below from the repository root. Schedule it daily in the host scheduler during a maintenance window. Alert on a nonzero exit or a missing daily backup. No schedule is installed by the repository.
3. Replicate completed backups to access-controlled, immutable storage over an encrypted connection. Keep an independent record of the checksum manifest and the corresponding source revision. The checksums detect corruption. They cannot establish the identity of a backup supplier.

```bash
scripts/backup.sh "$BACKUP_DIR" "$RECOVERY_FINGERPRINT"
```

The command prints a unique directory on success. Only directories containing `SHA256SUMS` are complete. The encrypted files contain a PostgreSQL custom-format dump, database inventory, and the runner's `runs/` and `projects/` directories. Treat the data as sensitive, including token hashes, briefs, code and Git history.

Escrow `runner/.devforge/keys/sign.pem` separately using your secret manager. Retain signed images by digest in a protected registry or a separate image backup. The script excludes the signing key, image layers, caches, H2 files, runtime credentials, staging memory and optional Temporal, Keycloak and object storage data. Protect these services with their own recovery procedures when used.

## Restore drill

Run on a trusted recovery host with the matching GPG private key available through the local agent. Preload the Compose database image with `docker compose pull postgres` if needed. Use the same source revision that created the backup. Set `SNAPSHOT` to the chosen backup directory.

```bash
scripts/restore-drill.sh "$SNAPSHOT"
```

The drill checks encrypted-file integrity, reads the runner archive and restores the PostgreSQL dump in one transaction inside a disposable container. The container runs as the PostgreSQL user, has no network or host mounts, and uses an in-memory data directory. Increase `DRILL_SIZE` from its 1 GiB default if necessary. The drill checks migration, project, membership, run, event, audit and production-decision counts and verifies project ownership. A failure blocks recovery. Record the selected snapshot, duration and result. The drill does not launch applications or test external identity providers.

## Recovery to a replacement installation

1. Keep the source and its volumes intact. Verify trusted provenance and run the drill first. Provision a fresh, empty PostgreSQL database with an application owner, plus a separate empty runner store on the replacement host. Keep workers stopped.
2. Set `REPLACEMENT_DB` to a libpq service or database name for the new endpoint and `NEW_STORE` to the fresh runner directory. Supply database credentials via a protected password file or credential manager. Use a secure local connection or verified TLS. Run as the application owner with PostgreSQL 18 tools.

```bash
set -euo pipefail
umask 077
gpg --batch --decrypt "$SNAPSHOT/database.dump.gpg" |
    pg_restore --single-transaction --exit-on-error --no-owner --no-acl --dbname="${REPLACEMENT_DB:?}"
gpg --batch --decrypt "$SNAPSHOT/runner.tar.gz.gpg" |
    tar -xzf - --no-same-owner --keep-old-files -C "${NEW_STORE:?}"
```

3. Restore the matching signing key from escrow and restrict its permissions to the runner account. Restore the reviewed images by digest. Point the replacement app at the recovered database and runner store. Reconcile any external deployments from after the backup before resuming work. Revoke credentials whose revocation may have been lost during recovery.
4. Check the health endpoint, sign-in, a known project's membership, an approval, an archive download and a signed staging preview before switching traffic. Keep the old installation available for rollback until the recovered system is verified. Rebuilding an image with a new digest requires fresh verification and approval.
