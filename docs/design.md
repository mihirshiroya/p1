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
| Type | Inter Variable, 13px body, 16px section titles, 24px page titles. Use `--mono` for code and IDs |

The shell uses a 56px header. The overview grid stacks at 1140px. Navigation becomes a drawer at 800px. At 600px the project table keeps the project, budget and status columns.

## Reading the overview

- The top strip summarizes unarchived projects, runs, pending approvals and spending in the selected workspace.
- Choose a run in the agent map to inspect its handoffs. Replay and the timeline read recorded events without modifying the run. The example workflow appears if no runs exist.
- The OpenUI bar chart counts recorded events or cost ledger entries per agent across the workspace. Calls include retries. Offline costs are simulated.
- Use the project filters to find projects with runs or drafts. The updates panel prioritizes pending reviews and interrupted runs. With no outstanding actions it shows deliveries.

Run `npm run e2e -- accessibility.spec.ts workspace.spec.ts agent-flow.spec.ts` from `frontend` against a running local workspace with example projects to check keyboard navigation, replay, search, responsive layout and automated accessibility rules.
