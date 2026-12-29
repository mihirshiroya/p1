import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Bell, BellRing, CheckCheck, CircleAlert, GitPullRequest, Plus, Settings2, Ticket } from 'lucide-react'
import { useData } from '../projects'
import { useSubmit, type PageProps } from './shared'
import { Download } from './Download'
import type { Run } from '../runTypes'

const categories = {
  approvals: 'Approval requests',
  questions: 'Open questions',
  failures: 'Failed runs',
  budget: 'Budget warnings',
}
type Preferences = Record<keyof typeof categories, boolean> & { readThrough: number }
type Incident = {
  id: string, summary: string, steps: string, expected: string, hits: number, lastSeen: string,
  ticket: string | null, scenario: string | null, patch: string | null, status: string | null
}
type Ops = {
  incidents: Incident[], preferences: Preferences,
  alerts: { id: number, runId: string, status: string, at: string, message: string }[]
}

export default function Operations({ run, refresh }: PageProps & { runs?: Run[] }) {
  const project = '/projects/' + run.projectId
  const ops = useData<Ops>(project + '/operations', true)
  const [open, setOpen] = useState(false)
  const reload = async () => { await ops.refetch(); refresh() }
  const edit = run.role === 'OWNER' || run.role === 'MAINTAINER'
  if (ops.error) return <div className="rv"><div className="rv-error" role="alert">{ops.error.message}
    <button className="btn" onClick={() => ops.refetch()}>Retry</button>
  </div></div>
  if (!ops.data) return <p role="status">Loading incidents and alerts…</p>
  return <div className="rv rv-layout">
    <section className="card rv-panel">
      <header className="rv-line">
        <CircleAlert className="rv-accent" size={18} /><h3>Incidents</h3>
        <span className="rv-badge">{ops.data.incidents.length}</span>
        {edit && !open && <button className="btn rv-end" onClick={() => setOpen(true)}>
          <Plus size={15} />Report incident
        </button>}
      </header>
      {edit && open && <Report key={run.id} run={run} refresh={reload} close={() => setOpen(false)} />}
      {!ops.data.incidents.length && !open && <p className="rv-pad">
        No incidents yet. Failed staging checks appear here automatically. A second occurrence opens a maintenance ticket.
      </p>}
      {ops.data.incidents.map(issue =>
        <Issue key={issue.id} issue={issue} project={project} refresh={reload} edit={edit} />)}
    </section>
    <Alerts data={ops.data} project={project} refresh={reload} />
  </div>
}

function Report({ run, refresh, close }: PageProps & { close: () => void }) {
  const [requestId] = useState(() => crypto.randomUUID())
  const { submit, busy, error } = useSubmit(refresh)
  return <form className="rv-stack rv-pad" onSubmit={async e => {
    e.preventDefault()
    const values = Object.fromEntries(new FormData(e.currentTarget))
    if (await submit(`/projects/${run.projectId}/incidents`, { ...values, runId:run.id, requestId })) close()
  }}>
    <label className="rv-field">Summary
      <textarea name="summary" rows={2} maxLength={180} placeholder="Moving a card resets its status" required />
    </label>
    <label className="rv-field">Steps to reproduce
      <textarea name="steps" rows={2} maxLength={600} placeholder="I move a card to Done and reload the board" required />
    </label>
    <label className="rv-field">Expected behavior
      <textarea name="expected" rows={2} maxLength={600} placeholder="The card remains in Done" required />
    </label>
    <p className="rv-muted">Leave out credentials and personal information.</p>
    {error}
    <div className="rv-actions">
      <button disabled={busy} className="btn primary">Save incident</button>
      <button disabled={busy} className="btn" type="button" onClick={close}>Cancel</button>
    </div>
  </form>
}

type OpsProps = { project: string, refresh: () => void }

function Issue({ project, refresh, issue, edit }: OpsProps & { issue: Incident, edit: boolean }) {
  const { submit, busy, error } = useSubmit(refresh)
  return <article className="rv-pad rv-stack">
    <div className="rv-row">
      <span className="rv-badge rv-warn">{issue.hits} {issue.hits === 1 ? 'occurrence' : 'occurrences'}</span>
      <time className="rv-muted" dateTime={issue.lastSeen}>{new Date(issue.lastSeen).toLocaleString()}</time>
    </div>
    <h4>{issue.summary}</h4>
    {issue.ticket && issue.scenario ? <>
      <div className="rv-actions"><Ticket className="rv-accent" size={16} />Maintenance ticket <code>{issue.ticket.slice(0,8)}</code></div>
      <blockquote>{issue.scenario}</blockquote>
      {edit && !issue.patch && <p className="rv-muted">A patch run uses this project’s budget and needs both approvals.</p>}
      <div className="rv-actions">
        <Download file="regression.feature" text={'Feature: Incident ' + issue.ticket + '\n\n' + issue.scenario}>Regression scenario</Download>
        {issue.patch ? <Link className="btn" to={`${project}/monitor?run=${issue.patch}`}>
          <GitPullRequest size={15} />View patch · {issue.status?.toLowerCase().replaceAll('_',' ')}
        </Link> : edit && <button className="btn primary" disabled={busy}
          onClick={() => submit(project + '/tickets/' + issue.ticket + '/patch', {})}>
          <GitPullRequest size={15} />Start patch run
        </button>}
      </div>
      {error}
    </> : <div>
      <p><strong>Steps</strong> · {issue.steps}</p>
      <p><strong>Expected</strong> · {issue.expected}</p>
    </div>}
  </article>
}

function Alerts({ data, project, refresh }: OpsProps & { data: Ops }) {
  const { alerts, preferences } = data
  const { busy, submit, error } = useSubmit(refresh)
  const unread = alerts.filter(a => a.id > preferences.readThrough).length
  const save = (next: Preferences) => submit(project + '/notifications', next)
  return <aside className="rv-stack">
    <section className="card rv-panel">
      <header className="rv-line"><Settings2 className="rv-accent" size={16} /><h3>In-app notifications</h3></header>
      <div className="rv-stack rv-pad">
        {(Object.keys(categories) as (keyof typeof categories)[]).map(key =>
          <label key={key} className="rv-row">{categories[key]}
            <input type="checkbox" checked={preferences[key]} disabled={busy} style={{ width: 17, height: 17, accentColor: 'var(--primary)' }}
              onChange={e => save({ ...preferences, [key]: e.target.checked })} />
          </label>)}
        {error}
      </div>
    </section>
    <section className="card rv-panel">
      <header className="rv-line"><Bell className="rv-accent" size={16} /><h3>Alerts</h3>
        {unread > 0 && <span className="rv-badge">{unread} new</span>}
      </header>
      {unread > 0 && <div className="rv-pad">
        <button className="btn" disabled={busy} onClick={() => save({ ...preferences, readThrough: alerts[0].id })}>
          <CheckCheck size={15} />Mark all as read
        </button>
      </div>}
      {!alerts.length && <p className="rv-pad">No alerts for your selected categories.</p>}
      {alerts.map(a => {
        const target = a.status === 'DESIGN_REVIEW' ? 'design' :
          ['SPEC_REVIEW','WAITING_FOR_ANSWER'].includes(a.status) ? 'requirements' : 'monitor'
        return <Link key={a.id} className="rv-stack rv-pad" to={`${project}/${target}?run=${a.runId}`}>
          <span className="rv-lead">
            {a.id > preferences.readThrough && <BellRing className="rv-accent" size={16} aria-label="Unread" />}{a.message}
          </span>
          <time className="rv-muted" dateTime={a.at}>{new Date(a.at).toLocaleString()}</time>
        </Link>
      })}
    </section>
  </aside>
}
