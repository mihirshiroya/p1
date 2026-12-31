import Logo from './ProjectLogo'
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
  X,
  Ellipsis,
  Check,
  FileText,
} from 'lucide-react'
import { IconButton } from '@openuidev/react-ui/IconButton'
import { Table, TableHeader, TableHead, TableBody, TableRow, TableCell } from '@openuidev/react-ui/Table'
import '@openuidev/react-ui/styles/table.css'
import { Switcher } from './Controls'
import PhaseChart from './PhaseChart'
import { Badge, next, pending, statuses } from './Monitor'
import { ago, money, type Project } from './projects'
import type { Run } from './runTypes'
import './overview.css'

const route = (r: Run, section = next(r)) => '/projects/' + r.projectId + '/' + section + '?run=' + r.id
const ratio = (n: number, d: number) => (d ? Math.min(100, (100 * n) / d) : 0)
const percent = (n: number, d: number) => Math.round(ratio(n, d)) + '%'
const count = (n: number) => String(n).padStart(2, '0')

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
  const latest = (p: Project) => runs.find((r) => r.projectId === p.id)
  const delivered = runs.filter((r) => r.status === 'DELIVERED')
  const inbox = runs.filter(pending)
  const drafts = projects.filter((p) => !latest(p))
  const attention = [
    ...inbox,
    ...runs.filter(
      (r) =>
        ['PAUSED', 'FAILED', 'BUDGET_STOPPED'].includes(r.status) &&
        projects.some((p) => latest(p)?.id === r.id)
    ),
  ]
  const groups = [projects, projects.filter((p) => latest(p)), drafts]
  const visible = groups[tab].filter((p) => p.name.toLowerCase().includes(search?.toLowerCase() || ''))
  if (alpha) visible.sort((a, b) => a.name.localeCompare(b.name))
  const spent = runs.reduce((sum, r) => sum + r.spentCents, 0)
  const budget = projects.reduce((sum, p) => sum + p.budgetCents, 0)
  const started = projects.length - drafts.length
  const clear = runs.length - inbox.length
  const metrics = [
    {
      icon: FolderKanban,
      label: 'Projects',
      value: projects.length,
      part: started,
      total: projects.length,
      left: started + ' with runs',
      right: drafts.length + ' drafts',
      note: 'started',
      url: '/projects',
    },
    {
      icon: GitBranch,
      label: 'Agent runs',
      value: runs.length,
      part: delivered.length,
      total: runs.length,
      left: delivered.length + ' delivered',
      right: runs.length + ' total',
      note: 'delivered',
      url: '/runs',
    },
    {
      icon: Hourglass,
      label: 'Pending approvals',
      value: inbox.length,
      part: clear,
      total: runs.length,
      left: inbox.length + ' pending',
      right: runs.length + ' runs',
      note: 'clear',
      url: '/approvals',
    },
  ]
  const events = runs
    .flatMap((r) => r.events.map((e) => ({ ...e, r })))
    .sort((a, b) => b.at.localeCompare(a.at))
  const handoffs = events.filter(
    (e, i) =>
      !i ||
      e.r.id !== events[i - 1].r.id ||
      e.agent !== events[i - 1].agent ||
      e.status !== events[i - 1].status
  )
  const updates = attention.length
    ? attention
    : delivered.filter((r, i) => delivered.findIndex((other) => other.projectId === r.projectId) === i)
  return (
    <div className="overview">
      <div className="overview-main">
        <nav className="totals" aria-label="Workspace totals">
          {metrics.map(({ icon: Icon, label, value, part, total, left, right, note, url }) => (
            <Link key={label} to={url}>
              <span>
                <Icon />
                {label}
              </span>
              <strong>{value}</strong>
              <div className="fraction">
                {total ? (
                  <>
                    <b>{percent(part, total)}</b> {note}
                  </>
                ) : (
                  'No data yet'
                )}
              </div>
              <div className="track">
                <div>
                  <i style={{ width: ratio(part, total) + '%' }} />
                </div>
              </div>
              <div className="scale">
                <span>{left}</span>
                <span>{right}</span>
              </div>
            </Link>
          ))}
        </nav>
        <div className="insights">
          <PhaseChart runs={runs} />
          <section className="health">
            <h2>Run health</h2>
            <strong>
              {delivered.length}/{runs.length}
            </strong>
            <small>Runs delivered</small>
            <div className="health-track">
              <i style={{ width: ratio(delivered.length, runs.length) + '%' }}>
                {!!runs.length && <Check />}
              </i>
            </div>
            <Link to="/agents">
              Agent activity <em>{events.length}</em>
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
          <header>
            <h2>Projects</h2>
            <Switcher
              label="Project filter"
              selected={tab}
              change={setTab}
              choices={['All', 'With runs', 'Drafts'].map((name, i) => ({
                name,
                content: (
                  <>
                    {name} <span>{groups[i].length}</span>
                  </>
                ),
              }))}
            />
            <IconButton
              variant="tertiary"
              size="small"
              aria-label="Find in table"
              aria-expanded={search !== null}
              icon={search === null ? <Search /> : <X />}
              onClick={() => setSearch(search === null ? '' : null)}
            />
            <IconButton
              variant="tertiary"
              size="small"
              aria-label="Sort alphabetically"
              aria-pressed={alpha}
              icon={<ArrowUpDown />}
              onClick={() => setAlpha(!alpha)}
            />
          </header>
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
          <Table containerClassName="directory-list" aria-label="Recent projects">
            <TableHeader>
              <TableRow>
                {['Project', 'Stack', 'Budget', 'Status', 'More'].map((v) => (
                  <TableHead key={v} scope="col">
                    {v}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {visible.slice(0, 5).map((p) => {
                const r = latest(p)
                return (
                  <TableRow key={p.id}>
                    <TableCell>
                      <Link className="row" to={'/projects/' + p.id}>
                        <Logo p={p} />
                        <div>{p.name}</div>
                      </Link>
                      <small>{r ? ago(r.updatedAt) : 'No runs'}</small>
                    </TableCell>
                    <TableCell>
                      <div className="stack-tags">
                        {p.stack.split(' · ').map((name) => (
                          <span key={name}>{name}</span>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell>{money(p.budgetCents)}</TableCell>
                    <TableCell>
                      <Badge run={r} />
                    </TableCell>
                    <TableCell>
                      <button
                        className="row-actions"
                        popoverTarget={'options-' + p.id}
                        aria-label={'Options for ' + p.name}
                      >
                        <Ellipsis />
                      </button>
                      <div popover="auto" id={'options-' + p.id} className="project-menu">
                        <h3>{p.name}</h3>
                        <Link to={'/projects/' + p.id}>
                          Open project <ArrowUpRight />
                        </Link>
                        {r && (
                          <Link to={route(r)}>
                            View {next(r)}
                            <ArrowUpRight />
                          </Link>
                        )}
                        <Link to={'/projects/' + p.id + '/settings'}>
                          Project settings
                          <ArrowUpRight />
                        </Link>
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })}
              {!visible.length && (
                <TableRow>
                  <TableCell colSpan={5}>
                    {projects.length ? (
                      'No matching projects'
                    ) : (
                      <button onClick={create}>Create your first project</button>
                    )}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
          <Link className="more" to="/projects">
            View all projects
            <ArrowUpRight />
          </Link>
        </section>
      </div>
      <aside className="rail-updates">
        <section className="priorities">
          <h2>
            {attention.length
              ? 'Needs attention'
              : updates.length
                ? 'Recent deliveries'
                : 'Getting started'}{' '}
            <em>{count(updates.length || Math.min(drafts.length, 2))}</em>
          </h2>
          {updates.slice(0, 2).map((r) => (
            <Link key={r.id} className="priority" to={route(r)}>
              <div>
                {attention.length ? <TriangleAlert /> : <Rocket />}
                {r.name}
              </div>
              <article>
                <span>
                  {r.agent} · {statuses[r.status]}
                </span>
                <p>{r.events.at(-1)?.message || r.brief}</p>
                <small>{ago(r.updatedAt)}</small>
                <footer>
                  {attention.length ? 'Review run' : 'View release'} <ArrowUpRight />
                </footer>
              </article>
            </Link>
          ))}
          {!updates.length &&
            drafts.slice(0, 2).map((p) => (
              <Link key={p.id} className="priority" to={'/projects/' + p.id}>
                <div>
                  <FileText />
                  {p.name}
                </div>
                <article>
                  <p>{p.brief}</p>
                  <footer>
                    Review brief
                    <ArrowUpRight />
                  </footer>
                </article>
              </Link>
            ))}
          {!updates.length && !drafts.length && (
            <button className="btn" onClick={create}>
              Create project
            </button>
          )}
        </section>
        <section className="history-feed">
          <h2>
            Recent activity <em>{count(handoffs.length)}</em>
          </h2>
          <div>
            {handoffs.slice(0, 4).map(({ id, r, agent, message, at, status }) => (
              <Link key={r.id + id} to={route(r, 'monitor')} title={message}>
                <i data-status={status} />
                <span>{statuses[status]}</span>
                <small>
                  {r.name} · {agent}
                </small>
                <time dateTime={at}>{ago(at)}</time>
              </Link>
            ))}
          </div>
          {!events.length && <p>Agent activity will appear here after your first run.</p>}
          <Link className="more" to="/runs">
            View run history <ArrowUpRight />
          </Link>
        </section>
      </aside>
    </div>
  )
}
