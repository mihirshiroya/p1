#!/usr/bin/env bash
# Prepare dependencies using ONLY the trusted template manifests, before taking any work.
set -euo pipefail
cd "$(dirname "$0")"
docker info --format '{{json .Runtimes}}' | grep -q runsc || { echo 'gVisor (Docker runtime runsc) is required' >&2; exit 1; }
workspace="$PWD/.worker"
mkdir -p "$workspace/src/test/java"
cp template/{pom.xml,package*.json} "$workspace/"
cp -L "$(command -v node)" "$workspace/node"
cat > "$workspace/src/test/java/PreloadTest.java" <<'JAVA'
class PreloadTest { @org.junit.jupiter.api.Test void preloadTestEngine() {} }
JAVA
npm ci --cache "$PWD/.npm" --prefix "$workspace" --no-audit --ignore-scripts
../backend/mvnw -Dmaven.repo.local="$workspace/repository" -f "$workspace/pom.xml" package
docker build --network=none -f Dockerfile -t devforge-worker:1 "$workspace"
docker run --runtime=runsc --network=none --rm devforge-worker:1 node -v
