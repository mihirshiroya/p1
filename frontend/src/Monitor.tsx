import Team from './Team'
import Production from './Production'
import Import from './Import'
import Operations from './reviews/Operations'
import Releases from './reviews/Releases'
import Evidence from './reviews/Evidence'
import { lazy, Suspense } from 'react'
import Requirements from './reviews/Requirements'
import { useState, useEffect } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import {
  Activity,
  ArrowRight,
  Braces,
  Check,
  Circle,
  CircleGauge,
  FileCheck2,
  Network,
  Pause,
  Play,
  Radar,
  Rocket,
  Settings2,
  Square,
  Terminal,
} from 'lucide-react'
import type { Run, RunStatus } from './runTypes'
import { api } from './api'
import { ago, money, canEdit, type Project } from './projects'
import { Modal, Settings } from './ProjectForm'
import './monitor.css'

const Design = lazy(() => import('./reviews/Design'))
export const statuses: Record<RunStatus, string> = {
  DRAFT: 'Planning',
  SPEC_REVIEW: 'Spec review',
  DESIGN_REVIEW: 'Design review',
  WAITING_FOR_ANSWER: 'Needs input',
  BUILDING: 'Building',
  VERIFYING: 'Verifying',
  REVIEWING: 'Reviewing',
  STAGING: 'Staging',
  FAILED: 'Failed',
  CANCELLED: 'Cancelled',
  BUDGET_STOPPED: 'Budget stopped',
  DELIVERED: 'Delivered',
  PAUSED: 'Paused',
}
const finished = (run: Run) => ['DELIVERED', 'FAILED', 'CANCELLED'].includes(run.status)
export const pending = (run: Run) =>
  ['SPEC_REVIEW', 'DESIGN_REVIEW', 'WAITING_FOR_ANSWER'].includes(run.status)
export function Badge({ run }: { run?: Run }) {
  return <span className={'badge ' + (run?.status || '')}>{run ? statuses[run.status] : 'Draft'}</span>
}
export function next(run: Run) {
  if (run.status === 'DESIGN_REVIEW') return 'design'
  if (pending(run)) return 'requirements'
  if (run.status === 'DELIVERED') return 'releases'
  if (run.status === 'FAILED' && run.evidence) return 'evidence'
  if (run.status === 'BUDGET_STOPPED') return 'settings'
  return 'monitor'
}
export function History({ runs, title }: { runs: Run[]; title: string }) {
  return (
    <>
      <h1>{title}</h1>
      <div className="card run-list">
        {!runs.length && (
          <div className="empty">
            <Radar size={32} />
            <h2>{title === 'Runs' ? 'No runs yet' : 'All caught up'}</h2>
            <Link className="btn" to="/projects">
              View projects
            </Link>
          </div>
        )}
        {runs.map((r) => (
          <Link
            key={r.id}
            to={'/projects/' + r.projectId + '/' + next(r) + '?run=' + r.id}
            className="row"
          >
            <strong>{r.name}</strong>
            <code>{r.id.slice(0, 8)}</code>
            <Badge run={r} />
            <div className="push" />
            <small>
              {r.agent} · {ago(r.updatedAt)}
            </small>
            <ArrowRight size={15} />
          </Link>
        ))}
      </div>
    </>
  )
}

export function ProjectView({
  p,
  runs,
  section,
  refresh,
}: {
  p: Project
  runs: Run[]
  section: string
  refresh: () => void
}) {
  const [params] = useSearchParams()
  const ordered = [...runs].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const run = ordered.find((r) => r.id === params.get('run')) || ordered[0]
  const [err, setErr] = useState(''),
    [busy, setBusy] = useState(false),
    [cancel, setCancel] = useState(false)
  const nav = useNavigate(),
    query = useQueryClient()
  const base = '/projects/' + p.id + '/'
  const link = (tab: string, id = run?.id) => base + tab + (id ? '?run=' + id : '')
  useEffect(() => {
    if (!run || finished(run)) return
    const source = new EventSource(
      '/api/v1/runs/' + run.id + '/events?after=' + (run.events.at(-1)?.id || 0)
    )
    source.onmessage = () => {
      void query.invalidateQueries({ queryKey: ['/runs'] })
    }
    return () => source.close()
  }, [run?.id, run?.status, query])
  async function action(command: string) {
    setBusy(true)
    setErr('')
    try {
      const start = command === 'start'
      const updated = await api<Run>(
        start ? '/projects/' + p.id + '/runs' : '/runs/' + run.id + '/' + command,
        {},
        'POST',
        { 'Idempotency-Key': crypto.randomUUID() }
      )
      query.setQueryData<Run[]>(['/runs'], (v) => [
        updated,
        ...(v || []).filter((r) => r.id !== updated.id),
      ])
      refresh()
      nav(link('monitor', updated.id))
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
      setCancel(false)
    }
  }
  const tabs = [
    ['monitor', 'Run monitor', Activity],
    ['requirements', 'Requirements', FileCheck2],
    ['design', 'Design', Network],
    ['evidence', 'Code & evidence', Braces],
    ['releases', 'Releases', Rocket],
    ['operations', 'Operations', Radar],
    ['settings', 'Settings', Settings2],
  ] as const
  const controls = canEdit(p) && !p.archived
  const paused = run && ['PAUSED', 'BUDGET_STOPPED'].includes(run.status)
  return (
    <>
      <div className="row run-controls">
        {run && (
          <select
            aria-label="Run history"
            value={run.id}
            onChange={(e) => nav(link(section, e.target.value))}
          >
            {ordered.map((r, i) => (
              <option key={r.id} value={r.id}>
                Run #{runs.length - i} · {r.id.slice(0, 8)}
              </option>
            ))}
          </select>
        )}
        {run && <Badge run={run} />}
        <div className="push" />
        {canEdit(p) && run && !finished(run) ? (
          <>
            <button className="btn" disabled={busy} onClick={() => action(paused ? 'resume' : 'pause')}>
              {paused ? <Play /> : <Pause />}
              {paused ? 'Resume' : 'Pause'}
            </button>
            <button className="btn danger" disabled={busy} onClick={() => setCancel(true)}>
              <Square />
              Cancel run
            </button>
          </>
        ) : (
          controls && (
            <button className="btn primary" disabled={busy} onClick={() => action('start')}>
              <Play />
              {run ? 'New run' : 'Start run'}
            </button>
          )
        )}
      </div>
      {cancel && (
        <Modal close={() => setCancel(false)} title="Cancel this run?">
          <p>This stops future steps. The history and any spending so far will remain.</p>
          <button className="btn danger" disabled={busy} onClick={() => action('cancel')}>
            Confirm cancellation
          </button>
        </Modal>
      )}
      {err && <p role="alert">{err}</p>}
      <nav className="tabs">
        {tabs.map(([path, label, Icon]) => (
          <Link key={path} className={path === section ? 'selected' : ''} to={link(path)}>
            <Icon size={16} />
            {label}
          </Link>
        ))}
      </nav>
      {section === 'settings' ? (
        <>
          <Settings p={p} refresh={refresh} />
          <Import p={p} refresh={refresh} />
          <Team p={p} refresh={refresh} />
        </>
      ) : !run ? (
        <section className="card pad">
          <h2>Project brief</h2>
          <p style={{ whiteSpace: 'pre-wrap' }}>{p.brief}</p>
          <p>
            {p.stack} · {money(p.budgetCents)} limit
          </p>
          <hr />
          <h3>{p.archived ? 'This project is archived' : 'Ready for planning'}</h3>
          <p>
            Starting a run sends this brief to the Product agent. You review the requirements and design
            before building. The generator supports three templates based on your brief. Choose a task
            board, expense tracker or inventory tracker. Check the generated scope before you approve.
          </p>
          <Link className="btn" to={link('settings')}>
            Edit project
          </Link>
        </section>
      ) : section === 'requirements' ? (
        <Requirements key={run.id} run={run} refresh={refresh} />
      ) : section === 'design' ? (
        <Suspense fallback={<p>Loading design…</p>}>
          <Design key={run.id} run={run} refresh={refresh} />
        </Suspense>
      ) : section === 'evidence' ? (
        <Evidence key={run.id} run={run} refresh={refresh} />
      ) : section === 'releases' ? (
        <>
          <Releases key={run.id} run={run} refresh={refresh} runs={runs} />
          <Production run={run} refresh={refresh} />
        </>
      ) : section === 'operations' ? (
        <Operations key={run.id} run={run} refresh={refresh} runs={runs} />
      ) : (
        <Monitor run={run} />
      )}
    </>
  )
}

const agents = ['Product', 'Architect', 'QA', 'Developer', 'Reviewer', 'DevOps']
function Monitor({ run: r }: { run: Run }) {
  const target = next(r)
  const tasks = r.designs.at(-1)?.tasks
  return (
    <div className="monitor">
      <div className="card pad">
        <div className="row between">
          <h2>Agent timeline</h2>
          <small>{r.id.slice(0, 8)}</small>
        </div>
        <div className="timeline">
          {agents.map((name, i) => {
            const active = r.agent === name && r.status !== 'DELIVERED'
            const done = !active && r.events.some((e) => e.agent === name)
            return (
              <div key={name} className={active ? 'now' : done ? 'complete' : ''}>
                {done ? <Check /> : active ? <CircleGauge /> : <Circle />}
                {name}
              </div>
            )
          })}
        </div>
        <div className="callout row" aria-live="polite">
          <span>{r.events.at(-1)?.message}</span>
          {target !== 'monitor' && (
            <Link
              className="btn primary"
              to={'/projects/' + r.projectId + '/' + target + '?run=' + r.id}
            >
              View {target}
              <ArrowRight />
            </Link>
          )}
        </div>
      </div>
      <div className="columns">
        <section className="card pad">
          <h2>Task board</h2>
          {tasks?.length ? (
            tasks.map((t) => (
              <div key={t.id} className="member row">
                <code>{t.id}</code>
                {t.title}
                <small>
                  {r.evidence?.passed
                    ? 'Build passed'
                    : r.evidence
                      ? 'Check report'
                      : r.status === 'BUILDING'
                        ? 'In build'
                        : 'Planned'}
                </small>
              </div>
            ))
          ) : (
            <p>Tasks appear when the Architect prepares the design.</p>
          )}
        </section>
        <section className="card pad">
          <div className="row between">
            <h2>Project budget</h2>
            <strong>
              {money(r.projectSpentCents)} / {money(r.budgetCents)}
            </strong>
          </div>
          <progress value={r.projectSpentCents} max={r.budgetCents} aria-label="Budget used" />
          {r.projectSpentCents >= r.budgetCents * 0.8 && (
            <p role="alert">20% or less of the budget remains.</p>
          )}
          <p>This run · {money(r.spentCents)}</p>
          {r.costs.map((cost, i) => (
            <div className="row member" key={i}>
              {cost.agent}
              <small>{cost.model}</small>
              {money(cost.cents)}
            </div>
          ))}
          {r.costs.some((c) => c.model.startsWith('local-template')) && (
            <p>Local planning costs are simulated.</p>
          )}
        </section>
        <details className="card pad both">
          <summary>Run brief</summary>
          <p>{r.brief}</p>
        </details>
      </div>
      <section className="log" tabIndex={0} aria-label="Activity log">
        <div className="row">
          <Terminal size={17} />
          Activity log
        </div>
        {r.events
          .slice()
          .reverse()
          .map((e) => (
            <p key={e.id}>
              <time>{new Date(e.at).toLocaleTimeString()}</time> <b>{e.agent}</b> {e.message}
            </p>
          ))}
      </section>
    </div>
  )
}
