# Validation and release scope

## What was exercised

The local release check used Java 25, Spring Boot 4.2.1, React 19.3.1, Chromium, Docker with gVisor, and PostgreSQL 18.1 for the browser journey. Spring tests also use H2 and an in-process Temporal test server. Generated apps use an isolated H2 database during test and staging. The generated app setup guide documents its PostgreSQL configuration.

| Check | Observation |
| --- | --- |
| Java platform | 28 tests passed, including role isolation, concurrent reservations, lease fencing, Temporal replay, malformed plans, stale approvals, repair limit, release gates, maintenance, imports and scoped access. |
| Dashboard | 13 Vitest cases passed. Generated TypeScript matched the OpenAPI definition. Production bundling passed. |
| Runner and benchmark harness | 6 runner and 9 evaluation tests passed. Tests include protected paths, conflict handling, image identity changes and retaining a previous healthy release after a simulated health failure. |
| Live browser journey | Project, pause, page reload, resume, two approvals, build, evidence, staging, and ZIP verification. The ZIP check reads the branch bundle entry, reports and signature files and compares commit and digest. |
| Accessibility | Automated dashboard and creation dialog checks at 390 and 1366 pixels, including keyboard opening, Escape and focus restoration. These checks cover a subset of WCAG 2.2. |
| Sandbox | `scripts/check-sandbox.sh` verified a non-root gVisor worker, absence of external interfaces, host workspace and Docker socket, and absence of the selected platform credentials. |
| Local read load | 100 requests to the run list with 20 clients measured 133.3 ms p95 on a small PostgreSQL workspace. This does not measure 20 simultaneous builds or establish a service-level objective. |
| Recovery | A PostgreSQL dump was restored into a separate temporary database. The restored row inventory matched the snapshot. See [operations](operations.md) for scheduling and signing key escrow. |

## Smoke observations

The offline evaluation collector used a separate local database, automated the two review votes and retrieved a staging response for each case. The three runs used local template planning and no paid model calls. They exercised the generated JUnit and Chromium tests. Each run reserved ten simulated cents. No repair was required, so the repair success rate is unavailable.

| Brief | Built | Healthy staging | Elapsed seconds |
| --- | --- | --- | ---: |
| Task board | Yes | Yes | 60.324 |
| Expense tracker | Yes | Yes | 106.871 |
| Inventory tracker | Yes | Yes | 106.098 |

Recompute the summary from [recorded measurements](../evaluation/local-smoke.jsonl) with `python3 evaluation/benchmark.py report evaluation/local-smoke.jsonl`. These are smoke observations from development. The ten trials per app per approach, independent hidden tests and matched single-agent comparison are outstanding. These results cannot establish the PRD's quality targets or justify a choice of agent count.

## Limits before a production rollout

- The project generator selects one of three templates. The approved stories guide fixed behavioral tests, presentation and scope rendering. Arbitrary custom functionality and automatic semantic verification of every criterion remain outside this implementation. Repairs retry constrained template changes up to three times.
- Imports require a compatible DevForge export and verify a fresh baseline before offering to reuse scope. Parallel assembly uses separate paths for API, schema and React. It rejects conflicting changes. General repository imports, free-form parallel coding and pull request automation are outstanding.
- Staging runs on the local Docker host. The UI exposes a read-only sandboxed rendering. A failed smoke test leaves the previous healthy pointer in place. Local Ed25519 signing, pinned dependency checks and static rules do not replace a registry trust policy, Cosign, a vulnerability advisory feed, a security assessment or penetration testing.
- Production approval exports a digest-specific manifest. No production infrastructure is provisioned or deployed. Operations use in-app alerts, recorded deployment failures and manually reported incidents. Tickets provide Gherkin scenarios and a new review run. External alert channels, runtime incident ingestion, autonomous patch generation and production rollback require integration.
- Memberships, status tokens, quotas, JSON export and timeline message expiry are project-scoped. Organisation administration, MFA policy, full artifact lifecycle, managed secrets and verified erasure remain deployment work.
- The hosted model, OIDC issuer, external Temporal service, S3 storage, OpenTelemetry exporter and hosted CI were not validated in this run. Micrometer records agent observations. Provision and secure exporters separately. Database scheduling, key management and operational recovery ownership must be in place before shared use.
