# DevForge AI

DevForge turns a project brief into a reviewable Spring Boot and React application. The local workflow supports Kanban boards, expense tracking and inventory. Six roles share a durable run history. Two human approvals separate planning from building. Every delivered run has a Git branch bundle, setup guide, test results, signed local image and read-only staging preview.

## Start locally

Use Linux x86-64, Bash, JDK 25, Node 24 with npm, Python 3.10+, Git, curl, sha512sum, OpenSSL 3, Docker with Compose and the gVisor `runsc` runtime. Use a dedicated development machine. Only trusted operators should have Docker access. The first run needs access to Maven Central, npm and Docker Hub.

```sh
./dev --postgres
```

Open the dashboard at **http://127.0.0.1:5173** on the development machine. The API listens on port 8080. The launcher starts PostgreSQL 18, prepares the offline worker image if missing, installs the locked dependencies and starts both services. Ctrl+C stops the application. Use `docker compose stop postgres` to stop the database separately. Rerun `runner/prepare.sh` after trusted template dependency changes.

- `./dev` uses a persistent H2 file under `backend/.data/` instead of PostgreSQL. The two databases have separate projects.
- `FORGE_PLAN_ONLY=true ./dev` skips Docker setup. Planning works without a worker. Builds require the sandbox and will fail closed if it is missing.
- The default loopback identity is a single local developer. On the first start, the local profile creates six editable example briefs. Set `FORGE_EXAMPLES=false` before first boot for a blank workspace. Starting the server never approves or builds an example.
- Keep the development UI and API private. A public tunnel to the local profile would give access to the development account.

## Try a build

1. Choose the **+** button (New project) in the header, enter a name and select an example brief or write one. Set a spending limit across all project runs.
2. Select **Start run**. Review the Product agent's numbered stories and criteria. Answer questions, edit a story or request a revision. Approve the exact requirements version.
3. Check the Architect's API, proposed schema and dependency graph. Approve the design to unlock QA.
4. QA locks the acceptance manifest. The Developer assembles protected starter files into a separate Git repository. The runner tests a clean archive inside a disposable gVisor container with networking disabled. The Reviewer checks the reports and signed image identity. DevOps starts staging by digest and updates the healthy pointer only after a smoke test.
5. In **Code & evidence**, inspect the diff, checks, logs and requirement links. In **Releases**, open the read-only staging preview and download the ZIP. To recover the Git history, extract the ZIP and run `git clone branch.bundle app`. The generated README explains running the app with an editor key.

The task board preserves card moves and denies viewer writes. Expenses add editable integer amounts in cents and a total. Inventory adds stock counts and flags five or fewer units. Other briefs use the board as a starting point. The generator can tailor these templates, but it cannot implement arbitrary software. Tests exercise template behavior and verify that each story and criterion appears. A rendered criterion alone does not establish that its business logic works.

## Configuration

| Setting | Purpose |
| --- | --- |
| `DB_URL`, `DB_USER`, `DB_PASSWORD` | JDBC connection. The launcher supplies local Compose defaults with `--postgres`. |
| `SPRING_PROFILES_ACTIVE=oidc` | Enable an OIDC client with `OIDC_ISSUER`, `OIDC_CLIENT_ID` and `OIDC_CLIENT_SECRET`. Use a verified email claim, HTTPS, same-origin routing and a registered `/login/oauth2/code/devforge` callback. Never reuse the example database for shared accounts. |
| `SPRING_PROFILES_ACTIVE=temporal` | Dispatch activities with the Temporal Java SDK. Configure `FORGE_TEMPORAL_TARGET` if the local server is not at 127.0.0.1:7233. Profiles can be combined with a comma. The default worker uses leased, transactional database checkpoints. |
| `FORGE_MODEL_URL`, `FORGE_MODEL_NAME`, `FORGE_MODEL_KEY`, `FORGE_MODEL_CENTS` | Optional HTTPS OpenAI-compatible chat completions endpoint, model, bearer credential and conservative maximum cents per request. Leave the URL unset for offline templates. |
| `FORGE_WORKER_ENABLED=false` | Disable background run execution, including Temporal dispatch. |

Keep credentials in server-side environment settings. Model mode can send redacted project data to the configured provider. Redaction is best effort. Keep secrets out of briefs and attachments. Product, Architect and Developer can request structured model output. QA, Reviewer and DevOps enforce deterministic policies. A call reserves its full configured price before dispatch, including retries. This ledger is not provider billing. The offline planner simulates five cents for each Product and Architect call, with no external requests.

`docker compose --profile infra up -d` also offers optional development services for Keycloak, Temporal and MinIO. Provision the OIDC realm and client separately. Artifacts currently live in `runner/.devforge`. Keep this directory private and preserve its signing key. See the [operations guide](docs/operations.md) for backup and recovery.

## Verify

With the frontend dependencies installed, run `scripts/check.sh` for Java tests, contract drift, frontend tests, production build, Python suites and Compose validation. Use `cd frontend && npm ci` on a fresh checkout. To test delivery on a dedicated offline instance running the full stack, run the following from the repository root.

```sh
cd frontend
CHROME=/usr/bin/chromium npm run e2e
```

Set `CHROME` to an installed Chromium executable or install Playwright's browser. The journey creates a project, approves its own test revisions and verifies a real build and staging preview. It also checks the downloaded ZIP. The accessibility suite checks keyboard focus and automated WCAG rules at two viewport widths. For an instance with existing runs, `python3 scripts/read-load.py` measures a 20-client local API read workload.

- [API guide](docs/api.md) and [OpenAPI contract](api/openapi.yaml)
- [Benchmark harness](evaluation/README.md) and [validation and scope](docs/validation.md)
- [Database backups, artifact recovery and restore drill](docs/operations.md)

See the [workspace design guide](docs/design.md) for navigation, chart definitions and shared UI tokens.
