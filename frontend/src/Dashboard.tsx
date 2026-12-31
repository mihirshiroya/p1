import AgentFlow from './AgentFlow'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowUpRight,
  FolderKanban,
  GitBranch,
  Hourglass,
  TriangleAlert,
  Rocket,
  Search,
  ArrowUpDown,
  Bot,
  Layers,
  Database,
  Boxes,
  FileCode,
  CircleCheck,
} from 'lucide-react'
import { Badge, next, pending, statuses } from './Monitor'
import { ago, money, type Project } from './projects'
import type { Run } from './runTypes'

const count = (n: number) => String(n).padStart(2, '0')
const route = (r: Run, section = next(r)) => '/projects/' + r.projectId + '/' + section + '?run=' + r.id
const icons = [Boxes, FileCode, Database, Layers, Bot]

function ActivityChart({ runs, projects }: { runs: Run[]; projects: Project[] }) {
  const phases = [['Product'], ['Architect'], ['QA', 'Developer'], ['Reviewer'], ['DevOps']]
  const totals = [0, 0]
  const points = runs.length
    ? phases.map((agents, i) => {
        runs.forEach((r, j) => {
          totals[j ? 1 : 0] += r.events.filter((e) => agents.includes(e.agent)).length
        })
        return { label: ['Plan', 'Design', 'Build', 'Review', 'Stage'][i], a: totals[0], b: totals[1] }
      })
    : projects.slice(0, 5).map((p, i) => {
        totals[p.id.startsWith('example-') ? 1 : 0] += p.budgetCents / 100
        return { label: '#' + (i + 1), a: totals[0], b: totals[1] }
      })
  const max = Math.max(1, ...points.map((p) => p.a + p.b))
  const bars = points.map(({ a, b, label }, i) => ({
    x: 15 + (i * 360) / Math.max(1, points.length - 1),
    top: 144 - (115 * (a + b)) / max,
    mid: 144 - (115 * a) / max,
    label,
    total: a + b,
  }))
  return (
    <section className="graph">
      <div className="row between">
        <h2>{runs.length ? 'Agent events' : 'Cumulative budget'}</h2>
        <div className="legend">
          <i />
          {runs.length ? 'Latest run' : 'Mine'}
          <i />
          {runs.length ? 'Other runs' : 'Examples'}
        </div>
      </div>
      {bars.length ? (
        <svg
          viewBox="0 0 390 171"
          role="img"
          aria-label={
            runs.length
              ? 'Cumulative event counts by agent phase'
              : 'Cumulative budget of recent projects in dollars'
          }
        >
          <defs>
            {['#2487ed', '#f04437'].map((color, i) => (
              <linearGradient id={'fill' + i} key={i} x2="0" y2="1">
                <stop stopColor={i ? '#ff9085' : '#77c1ff'} />
                <stop offset=".2" stopColor={color} />
                <stop offset="1" stopColor={i ? '#f65449' : '#409cf7'} />
              </linearGradient>
            ))}
          </defs>
          {bars.map(({ x, top, mid, label, total }, i) => {
            const last = bars[i - 1]
            return (
              <g key={label}>
                {last && (
                  <>
                    <path
                      fill="#d6eaff"
                      d={`M${last.x + 15} ${last.mid + 2} L${x - 15} ${mid + 2} V144 H${last.x + 15}Z`}
                    />
                    <path
                      fill="#ffdbd7"
                      d={`M${last.x + 15} ${last.top} L${x - 15} ${top} V${mid - 1} L${last.x + 15} ${last.mid - 1}Z`}
                    />
                  </>
                )}
                <rect
                  x={x - 14}
                  y={mid + 1}
                  width="28"
                  height={Math.max(0, 143 - mid)}
                  rx="5"
                  fill="url(#fill0)"
                />
                <rect
                  x={x - 14}
                  y={top}
                  width="28"
                  height={Math.max(0, mid - top - 1)}
                  rx="5"
                  fill="url(#fill1)"
                />
                <text x={x} y={top - 6}>
                  {runs.length ? '' : '$'}
                  {runs.length ? total : Number(total.toFixed(2))}
                </text>
                <text x={x} y="163" fill="#575757">
                  {label}
                </text>
              </g>
            )
          })}
        </svg>
      ) : (
        <p>Create a project to track activity.</p>
      )}
    </section>
  )
}
export default function Dashboard({
  projects,
  runs,
  create,
}: {
  projects: Project[]
  runs: Run[]
  create: () => void
}) {
  const [tab, setTab] = useState(0),
    [search, setSearch] = useState<string | null>(null),
    [alpha, setAlpha] = useState(false)
  const [runId, setRunId] = useState('')
  const selectedRun = runs.find((r) => r.id === runId) ?? runs[0]
  const latest = (p: Project) => runs.find((r) => r.projectId === p.id)
  const delivered = runs.filter((r) => r.status === 'DELIVERED')
  const inbox = runs.filter(pending)
  const drafts = projects.filter((p) => !latest(p))
  const attention = [
    ...inbox,
    ...runs.filter((r) => ['PAUSED', 'FAILED', 'BUDGET_STOPPED'].includes(r.status)),
  ]
  const events = runs
    .flatMap((r) => r.events.map((e) => ({ ...e, r })))
    .sort((a, b) => b.at.localeCompare(a.at))
  const metrics = [
    {
      icon: FolderKanban,
      label: 'Projects',
      value: projects.length,
      info: drafts.length + ' drafts',
      part: projects.length - drafts.length,
      total: projects.length,
      left: 'with runs',
      right: 'total',
      url: '/projects',
    },
    {
      icon: GitBranch,
      label: 'Agent runs',
      value: runs.length,
      info: new Set(events.map((e) => e.agent)).size + ' agents used',
      part: delivered.length,
      total: runs.length,
      left: 'delivered',
      right: 'runs',
      url: '/runs',
    },
    {
      icon: Hourglass,
      label: 'Pending approvals',
      value: inbox.length,
      info: inbox.length ? 'Review required' : 'All caught up',
      part: runs.length - inbox.length,
      total: runs.length,
      left: 'clear',
      right: 'runs',
      url: '/approvals',
    },
  ]
  const groups = [projects, projects.filter((p) => latest(p)), drafts]
  const visible = groups[tab].filter((p) => p.name.toLowerCase().includes(search?.toLowerCase() || ''))
  if (alpha) visible.sort((a, b) => a.name.localeCompare(b.name))
  const alerts = attention.length ? attention : delivered
  const spent = runs.reduce((sum, r) => sum + r.spentCents, 0)
  const budget = projects.reduce((sum, p) => sum + p.budgetCents, 0)
  return (
    <>
      <AgentFlow
        key={selectedRun?.id}
        run={selectedRun}
        status={selectedRun && statuses[selectedRun.status]}
        runs={runs}
        onRun={setRunId}
      />
      <div className="dashboard">
        <div className="center">
          <div className="metrics">
            {metrics.map(({ icon: Icon, label, value, info, part, total, left, right, url }) => (
              <Link key={label} to={url}>
                <span className="row">
                  <Icon />
                  {label}
                </span>
                <strong>{count(value)}</strong>
                <span className="trend">{info}</span>
                <div className="meter">
                  <div>
                    <i style={{ width: (total ? (100 * part) / total : 0) + '%' }} />
                  </div>
                </div>
                <div className="row between">
                  <span>
                    {part} {left}
                  </span>
                  <span>
                    {total} {right}
                  </span>
                </div>
              </Link>
            ))}
          </div>
          <div className="insights">
            <ActivityChart runs={runs} projects={projects} />
            <section className="health">
              <h2>Run health</h2>
              <strong>
                {delivered.length}/{runs.length}
              </strong>
              <small>Runs delivered</small>
              <div className="gauge">
                <i style={{ width: (runs.length ? (100 * delivered.length) / runs.length : 0) + '%' }}>
                  <Rocket />
                </i>
              </div>
              <Link to="/approvals">
                Awaiting review <em>{inbox.length}</em>
                <ArrowUpRight />
              </Link>
              <Link to="/usage">
                Run spend <em>{money(spent)}</em>
                <ArrowUpRight />
              </Link>
              <Link to="/projects">
                Total budget <em>{money(budget)}</em>
                <ArrowUpRight />
              </Link>
            </section>
          </div>
          <section className="directory">
            <div className="row">
              <h2>Projects</h2>
              <div className="push" />
              <div className="segments">
                {['All', 'With runs', 'Drafts'].map((t, i) => (
                  <button key={t} onClick={() => setTab(i)} aria-pressed={tab === i}>
                    {t} <em>{groups[i].length}</em>
                  </button>
                ))}
              </div>
              <button
                className="icon"
                aria-label="Find in table"
                onClick={() => setSearch(search === null ? '' : null)}
              >
                <Search />
              </button>
              <button
                className="icon"
                aria-label="Sort alphabetically"
                aria-pressed={alpha}
                onClick={() => setAlpha(!alpha)}
              >
                <ArrowUpDown />
              </button>
            </div>
            {search !== null && (
              <input
                className="lookup"
                autoFocus
                aria-label="Filter projects"
                placeholder="Filter projects"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            )}
            <div className="directory-list">
              <div>
                <span>Project</span>
                <span>Stack</span>
                <span>Budget</span>
                <span>Status</span>
                <span>Open</span>
              </div>
              {visible.slice(0, 5).map((p) => {
                const Icon = icons[p.name.charCodeAt(0) % icons.length],
                  r = latest(p)
                return (
                  <Link key={p.id} to={'/projects/' + p.id}>
                    <div className="row">
                      <Icon />
                      <div>
                        {p.name}
                        <small>{r ? ago(r.updatedAt) : 'No runs'}</small>
                      </div>
                    </div>
                    <div>
                      {p.stack.split(' · ').map((s) => (
                        <em key={s}>{s}</em>
                      ))}
                    </div>
                    <span>{money(p.budgetCents)}</span>
                    <Badge run={r} />
                    <ArrowUpRight />
                  </Link>
                )
              })}
              {!visible.length && (
                <p>
                  {projects.length ? (
                    'No matching projects'
                  ) : (
                    <button onClick={create}>Create your first project</button>
                  )}
                </p>
              )}
            </div>
            {visible.length > 5 && (
              <Link className="all-link" to="/projects">
                View all projects <ArrowUpRight />
              </Link>
            )}
          </section>
        </div>
        <aside className="updates">
          <section>
            <h2>
              {attention.length
                ? 'Needs attention'
                : alerts.length
                  ? 'Recent deliveries'
                  : 'Getting started'}{' '}
              <em>{count(alerts.length || Math.min(2, drafts.length))}</em>
            </h2>
            {alerts.slice(0, 2).map((r) => (
              <Link className="alert-item" key={r.id} to={route(r)}>
                <div className="row">
                  {attention.length ? <TriangleAlert /> : <Rocket />}
                  {r.name}
                </div>
                <div>
                  {statuses[r.status]} · {r.agent}
                  <p>{r.events.at(-1)?.message}</p>
                  <small>{ago(r.updatedAt)}</small>
                  <span>
                    {attention.length ? 'Open run' : 'View release'}
                    <ArrowUpRight />
                  </span>
                </div>
              </Link>
            ))}
            {!alerts.length &&
              drafts.slice(0, 2).map((p) => (
                <Link className="alert-item" key={p.id} to={'/projects/' + p.id}>
                  <div className="row">
                    <FileCode />
                    {p.name}
                  </div>
                  <div>
                    <p>{p.brief}</p>
                    <span>
                      Review brief
                      <ArrowUpRight />
                    </span>
                  </div>
                </Link>
              ))}
            {!alerts.length && !drafts.length && (
              <button className="btn" onClick={create}>
                Create project
              </button>
            )}
          </section>
          <section>
            <h2>
              Recent activity <em>{count(events.length)}</em>
            </h2>
            <div className="event-feed">
              {events.slice(0, 4).map(({ r, at, agent, message, id }) => (
                <Link key={r.id + id} to={route(r, 'monitor')} title={message}>
                  <i />
                  <span>{message}</span>
                  <small>
                    {r.name} · {agent}
                  </small>
                  <small>{ago(at)}</small>
                </Link>
              ))}
              {!events.length && (
                <p>
                  <CircleCheck /> Run activity will appear here.
                </p>
              )}
            </div>
            <Link className="all-link" to="/runs">
              View run history
              <ArrowUpRight />
            </Link>
          </section>
        </aside>
      </div>
    </>
  )
}
