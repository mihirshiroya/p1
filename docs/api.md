# DevForge control plane API

The [OpenAPI 3.1 contract](../api/openapi.yaml) covers the dashboard's REST API and run event stream under `/api/v1`. Each generated app has its own API. Its proposed OpenAPI document appears in the approved design.

## Identity and project scope

The local profile supplies a single development identity on loopback. With the OIDC profile, sign in through `/oauth2/authorization/devforge` and use the resulting browser session over HTTPS. Send the `X-DevForge` header with value `dashboard` on every POST, PUT and DELETE. Use JSON request bodies except for multipart import uploads.

Members can read the project's runs. Owners and maintainers can start and control runs, edit requirements and answer questions. Owners and reviewers can approve or reject revisions. Owners manage access, spending limits, quotas, exports and tokens. An unknown project or nonmember receives 404. A member without the required permission receives 403.

The only endpoint accepting an Authorization header is `GET /token/project`. Its bearer token grants a read-only summary of a single project and its latest 30 run statuses. Store a newly issued token securely when it is returned. It cannot be retrieved later.

## From brief to staging

1. Create a project with `POST /projects` and a positive budget in USD cents.

   ```json
   {
     "name": "Sprint board",
     "brief": "Build a task board. Editors can move cards. Viewers can only read.",
     "budgetCents": 1500
   }
   ```

2. Send `POST /projects/{id}/runs` with the `Idempotency-Key` header. Use a new UUID for each intended run. Reuse the same key on retry to fetch the original run. An archived project cannot start new runs. A run quota error returns 429.
3. Read `GET /runs/{id}` and subscribe to `GET /runs/{id}/events?after=0`. Each server-sent event carries one JSON `RunEvent` and a numeric ID. Ignore heartbeat comments. Reconnect with the latest ID in `Last-Event-ID` or the `after` query parameter. The header takes precedence. Fetch the run snapshot again when an event arrives.
4. Answer open questions at `POST /questions/{id}/answer`. Review the latest requirements. To change the stories, send the current hash and a complete ordered list of stories to `POST /spec-revisions/{id}/edit`. This creates a new revision.
5. A human reviewer sends `approved`, `hash` and optional `comment` to `POST /spec-revisions/{id}/decision`. Repeat the review at `POST /design-revisions/{id}/decision` for the actual design hash. Use the revision ID in each path. Rejection requires feedback. On a 409 conflict, retrieve the updated snapshot and have the reviewer inspect it again.
6. Check the run status and evidence. The evidence and diff endpoints return an empty object until a build report exists. A spending stop requires enough remaining budget before resuming the run. The project limit covers all its runs.
7. Download `GET /runs/{id}/archive` for the ZIP once there is build output. A delivered run with healthy evidence exposes a sandboxed read-only preview at `GET /runs/{id}/staging`. Production approval is a separate, versioned decision tied to the reviewed image digest and commit. Downloading its manifest does not deploy the app.

## Maintain the TypeScript contract

Edit the OpenAPI document alongside request or response changes. From the repository root, install the locked frontend dependencies and regenerate the declarations.

```sh
cd frontend
npm ci
npm exec -- openapi-typescript ../api/openapi.yaml -o src/contract.d.ts
npm exec -- openapi-typescript ../api/openapi.yaml -o src/contract.d.ts --check
```

Use `components['schemas']['Run']` for the snapshot and `paths['/runs/{id}']['get']` for the operation. These are compile-time declarations. Java controllers remain responsible for access checks, input validation and state transitions.
