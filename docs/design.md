# DevForge workspace design

The overview at `/` brings together projects, runs and reviews. Use `/projects` for the full gallery, including filtering and sorting. The header search opens with Ctrl+K or ⌘K and matches project names and briefs in the selected workspace. The account menu switches between all projects, personal projects and examples.

## Shared styles

Use the CSS properties in [style.css](../frontend/src/style.css) for shared components. [workspace.css](../frontend/src/workspace.css) defines the shell and overview layout. The reference image informed the palette and proportions. The values are visual estimates.

| Element | Tokens and treatment |
| --- | --- |
| Canvas, navigation, inset controls | `--surface`, `--subtle`, `--wash` |
| Text | `--ink` for headings and values, `--muted` for supporting text |
| Dividers | 1px solid `--border` between sections, dashed lines for activity groups |
| Primary actions and focus | `--primary`, with `--blue-deep` and `--blue-soft` for selected states |
| Status | Pair `--success`, `--warning` or `--danger` text with the corresponding soft background and a written label |
| Shape | `--radius` for cards, `--control-radius` for inputs, `--shadow` for subtle elevation |
| Type | Inter Variable, 13px body, 16px section titles, 24px page titles. Use `--mono` for code and IDs |

The shell uses a 56px header. The activity rail moves below the main content at 960px. Navigation becomes a drawer at 800px. At 650px the chart and health panel stack and the table keeps project, budget and status.

## Reading the overview

- The meters show projects with runs, delivered runs and runs clear of pending approval. Each meter prints its numerator and denominator.
- The chart sums events by agent role in workflow order. Each bar includes previous phases. Blue represents the latest run and coral represents all other runs. Before the first run the chart shows cumulative budgets for up to five recent projects.
- The right rail prioritizes pending reviews and interrupted runs. With no outstanding actions it shows deliveries or project briefs. Activity links open the corresponding run monitor.

Run `npm run e2e -- accessibility.spec.ts workspace.spec.ts` from `frontend` against a running local workspace with example projects to check keyboard navigation, search, responsive layout and automated accessibility rules.
