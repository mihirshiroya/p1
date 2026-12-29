# DevForge AI

Spring Boot control plane and React workspace for turning a brief into a reviewable build.

With JDK 25, Node 24, Bash, curl and sha512sum, run `./dev` (Vite :5173, API :8080). The default database is a persistent, PostgreSQL-compatible H2 development file under backend/.data. Use `./dev --postgres` for PostgreSQL 18 with Docker Compose. Local services bind to loopback. Optional infrastructure can be started with `docker compose --profile infra up -d` for integration work. These are development defaults only.

Build with `backend/mvnw verify` and `cd frontend && npm ci && npm run build`. Maven 3.9.12 is bootstrapped into backend/.cache. The first build needs Maven Central and npm access.
