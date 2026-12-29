#!/usr/bin/env bash
# Run policy checks inside the same offline runtime used for generated apps.
set -euo pipefail
cd "$(dirname "$0")/../runner"
python3 - <<'PY'
from build import docker, ISOLATE, WORKER
policy = """
set -eu
test "$(id -u)" = 65534
test ! -e /var/run/docker.sock
test ! -e /workspace
test ! -e /root/.m2/settings.xml
test -z "${DB_PASSWORD:-}${FORGE_MODEL_KEY:-}${OIDC_CLIENT_SECRET:-}"
# No non-loopback interfaces are allowed.
node -e 'const nets = Object.values(require("node:os").networkInterfaces()).flat(); if (nets.some(n => !n.internal)) process.exit(1)'
"""
p = docker("run", *ISOLATE, "--rm", WORKER, "sh", "-c", policy, check=False, timeout=60)
if p.returncode:
    raise SystemExit(f"Worker isolation check failed (exit {p.returncode})")
print("Worker isolation checks passed")
PY
