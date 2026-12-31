# DevForge workspace design

The overview at `/` brings together projects, runs and reviews. Use `/projects` for the full gallery, including filtering and sorting. The header search opens with Ctrl+K or ⌘K and matches project names and briefs in the selected workspace. The account menu switches between all projects, personal projects and examples.

## Shared styles

Use the CSS properties in [style.css](../frontend/src/style.css) for shared components. [workspace.css](../frontend/src/workspace.css) defines the shell. [overview.css](../frontend/src/overview.css) maps shared colors and fonts to OpenUI tokens for the project table, filters and activity chart. The reference image informed the palette and proportions. The values are visual estimates.

| Element | Tokens and treatment |
| --- | --- |
| Canvas, navigation, inset controls | `--surface`, `--subtle`, `--wash` |
| Text | `--ink` for headings and values, `--muted` for supporting text |
| Dividers | 1px solid `--border` between sections, dashed lines for activity groups |
| Primary actions and focus | `--primary`, with `--blue-deep` and `--blue-soft` for selected states |
| Status | Pair `--success`, `--warning` or `--danger` text with the corresponding soft background and a written label |
| Shape | `--radius` for cards, `--control-radius` for inputs, `--shadow` for subtle elevation |
| Type | Self-hosted Instrument Sans, 13px body, 15–19px overview headings, 24px page titles. Use `--mono` for code and IDs |

The workspace fills the viewport, with a 54px header and a collapsible sidebar. Keep the overview flush against the navigation. Its activity column moves below the project table at 980px. Navigation becomes a drawer at 800px. At 660px the chart and run health stack, and the table hides the technology stack while keeping row actions.

## Reading the overview

- The top row counts unarchived projects, runs and pending approvals in the selected workspace. Percentages show the share of projects started, runs delivered and runs clear of approvals.
- The event chart shows cumulative totals by phase. Blue represents previous runs and red represents the latest run. Build includes both Developer and QA events, including retries. Focus or hover over a column for its breakdown.
- The project table shows up to five matching projects. Filter by run history, search by name, switch between recent and alphabetical order or open a row's actions.
- The activity column prioritizes pending reviews and interrupted runs. When the queue is clear it shows recent deliveries or projects to start.

## Inspecting agents

Choose a run at `/agents` to inspect handoffs. Replay and the timeline read recorded events without modifying the run. The example workflow appears if no runs exist. The OpenUI bar chart counts recorded events or cost ledger entries per agent across the workspace. Calls include retries. Offline costs are simulated.

Run `npm run e2e -- accessibility.spec.ts workspace.spec.ts agent-flow.spec.ts` from `frontend` against a running local workspace with example projects to check keyboard navigation, replay, search, responsive layout and automated accessibility rules.
