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
  Wallet,
  ChevronRight,
  X,
} from 'lucide-react'
import { BarChart } from '@openuidev/react-ui/Charts'
import { IconButton } from '@openuidev/react-ui/IconButton'
import { Table, TableHeader, TableHead, TableBody, TableRow, TableCell } from '@openuidev/react-ui/Table'
import '@openuidev/react-ui/styles/charts.css'
import '@openuidev/react-ui/styles/table.css'
import { Switcher } from './Controls'
import AgentFlow from './AgentFlow'
import { Badge, next, pending, statuses } from './Monitor'
import { ago, money, type Project } from './projects'
import type { Run } from './runTypes'
import './overview.css'

const route = (r: Run, section = next(r)) => '/projects/' + r.projectId + '/' + section + '?run=' + r.id

function Workload({ runs }: { runs: Run[] }) {
  const [metric, setMetric] = useState(0)
  const events = runs.flatMap((r) => r.events)
  const costs = runs.flatMap((r) => r.costs ?? [])
  const field = metric ? 'Calls' : 'Events'
  const data = ['Product', 'Architect', 'QA', 'Developer', 'Reviewer', 'DevOps'].map((agent) => ({
    agent,
    [field]: (metric ? costs : events).filter((e) => e.agent === agent).length,
  }))
  const total = metric ? costs.length : events.length
  return (
    <section className="workload">
      <header>
        <h2>Agent activity</h2>
        <Switcher
          label="Activity metric"
          selected={metric}
          change={setMetric}
          choices={[{ name: 'Events' }, { name: 'Calls' }]}
        />
      </header>
      {total ? (
        <>
          <div
            className="chart-frame"
            role="img"
            aria-label={field + ' by agent. ' + data.map((d) => d.agent + ' ' + d[field]).join(', ')}
          >
            <BarChart
              data={data}
              categoryKey="agent"
              condensed
              tickVariant="angled"
              maxBarWidth={28}
              height={230}
              customPalette={['#5870e9']}
              legend={false}
              grid
              internalLine={false}
              barRadius={4}
              density="compact"
            />
          </div>
          <Link className="more" to={metric ? '/usage' : '/runs'}>
            {total} {metric ? 'agent calls' : 'events'} across {runs.length}{' '}
            {runs.length === 1 ? 'run' : 'runs'}
            <ArrowUpRight />
          </Link>
        </>
      ) : (
        <p>No {field.toLowerCase()} recorded yet.</p>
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
  const metrics = [
    {
      icon: FolderKanban,
      label: 'Projects',
      value: projects.length,
      sub: drafts.length + ' drafts',
      url: '/projects',
    },
    {
      icon: GitBranch,
      label: 'Agent runs',
      value: runs.length,
      sub: delivered.length + ' delivered',
      url: '/runs',
    },
    {
      icon: Hourglass,
      label: 'Approvals',
      value: inbox.length,
      sub: inbox.length ? 'Awaiting review' : 'All caught up',
      url: '/approvals',
    },
    { icon: Wallet, label: 'Run spend', value: money(spent), sub: 'of ' + money(budget), url: '/usage' },
  ]
  const events = runs
    .flatMap((r) => r.events.map((e) => ({ ...e, r })))
    .sort((a, b) => b.at.localeCompare(a.at))
  return (
    <>
      <nav className="pulse-strip" aria-label="Workspace totals">
        {metrics.map(({ icon: Icon, label, value, sub, url }) => (
          <Link key={label} to={url}>
            <span>
              <Icon />
              {label}
            </span>
            <div>
              <strong>{value}</strong>
              <small>{sub}</small>
            </div>
          </Link>
        ))}
      </nav>
      <AgentFlow
        key={selectedRun?.id}
        run={selectedRun}
        status={selectedRun && statuses[selectedRun.status]}
        runs={runs}
        onRun={setRunId}
      />
      <div className="overview-grid">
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
                {['Project', 'Last run', 'Budget', 'Status'].map((v) => (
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
                    </TableCell>
                    <TableCell>{r ? ago(r.updatedAt) : '—'}</TableCell>
                    <TableCell>{money(p.budgetCents)}</TableCell>
                    <TableCell>
                      <Badge run={r} />
                    </TableCell>
                  </TableRow>
                )
              })}
              {!visible.length && (
                <TableRow>
                  <TableCell colSpan={4}>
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
        <Workload runs={runs} />
        <section className="updates-list">
          <header>
            <h2>Recent activity</h2>
            <Link to="/runs">
              Run history <ArrowUpRight />
            </Link>
          </header>
          {events.slice(0, 4).map(({ id, r, agent, message, at }) => (
            <Link key={r.id + id} to={route(r, 'monitor')} title={message}>
              <strong>{agent}</strong>
              <span>{message}</span>
              <small>{ago(at)}</small>
            </Link>
          ))}
          {!events.length && <p>Activity will appear after the first run.</p>}
        </section>
        <section className="updates-list">
          <header>
            <h2>{attention.length ? 'Needs attention' : 'Recent deliveries'}</h2>
          </header>
          {(attention.length ? attention : delivered).slice(0, 4).map((r) => (
            <Link key={r.id} to={route(r)}>
              {attention.length ? <TriangleAlert /> : <Rocket />}
              <span>
                {r.name} · {statuses[r.status]}
              </span>
              <small>{ago(r.updatedAt)}</small>
              <ChevronRight />
            </Link>
          ))}
          {!attention.length && !delivered.length && (
            <p>
              No releases yet. <Link to="/projects">Open projects</Link>
            </p>
          )}
        </section>
      </div>
    </>
  )
}
