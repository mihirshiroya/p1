import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Check, Copy, FileClock, MessageSquareText, ShieldCheck, CircleAlert, type LucideIcon } from 'lucide-react'
import { api } from '../api'
import type { Run } from '../runTypes'
import './reviews.css'

export type PageProps = { run: Run, refresh: () => void }
export type Spec = Run['specs'][number]
export type DesignPlan = Run['designs'][number]

export function Waiting({ run, icon: Icon, title, children, target = 'monitor', link = 'View run' }: {
  run: Run, icon: LucideIcon, title: string, children: ReactNode, target?: string, link?: string
}) {
  return <div className="rv card rv-waiting">
    <span className="rv-tile"><Icon size={24} /></span>
    <h2>{title}</h2>
    <p>{children}</p>
    <Link className="btn" to={`/projects/${run.projectId}/${target}`}>{link}</Link>
  </div>
}

export function CopyValue({ value, label, length = 10 }: { value: string, label: string, length?: number }) {
  const [status, setStatus] = useState('')
  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      setStatus('Copied')
    } catch {
      setStatus('Copy manually')
    }
    setTimeout(() => setStatus(''), 2200)
  }
  if (!value) return <span className="rv-muted">—</span>
  return <span className="rv-copy">
    <code title={value}>{status === 'Copy manually' ? value : value.slice(0, length)}</code>
    <button type="button" aria-label={`Copy ${label}`} title={`Copy ${label}`} onClick={copy}>
      {status === 'Copied' ? <Check size={14} /> : <Copy size={14} />}
    </button>
    {status && <span role="status">{status}</span>}
  </span>
}

export function Segments<T extends string>({ options, current, set, label }: {
  options: readonly T[], current: T, set: (option: T) => void, label: string
}) {
  return <div className="rv-segments" role="group" aria-label={label}>
    {options.map(option => <button key={option} type="button" aria-pressed={current === option}
      onClick={() => set(option)}>{option}</button>)}
  </div>
}

export function useRevision<T extends Spec | DesignPlan>(revisions: T[]) {
  const [selection, setSelection] = useState('')
  const list = [...revisions].sort((a, b) => b.version - a.version)
  const current = list.find(r => r.id === selection) ?? list[0]
  const previous = list.find(r => r.version < current.version)
  const latest = current === list[0]
  const picker = <label className="rv-picker">
    <FileClock size={16} />
    <select value={latest ? '' : current.id} onChange={e => setSelection(e.target.value)}
      aria-label="Revision" disabled={list.length === 1}>
      {list.map((r, i) => <option key={r.id} value={i ? r.id : ''}>Revision {r.version}{i || list.length === 1 ? '' : ' (latest)'}</option>)}
    </select>
  </label>
  return { current, previous, latest, picker }
}

export function useSubmit(refresh: () => void) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  async function submit(path: string, payload: object) {
    setBusy(true)
    setMessage('')
    try {
      await api(path, payload)
      await refresh()
      return true
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not save changes. Please try again.')
      return false
    } finally {
      setBusy(false)
    }
  }
  const error = message && <div className="rv-error" role="alert"><CircleAlert size={16} />{message}</div>
  return { busy, submit, error }
}

type ReviewProps = PageProps & { revision: Spec | DesignPlan, active: boolean, children?: ReactNode }

export function Review({ run, refresh, revision, active, children }: ReviewProps) {
  const [reject, setReject] = useState(false)
  const [comment, setComment] = useState('')
  const { busy, submit, error } = useSubmit(refresh)
  const design = 'tasks' in revision
  const decision = run.decisions.find(d => d.revisionId === revision.id)
  const authorized = ['OWNER', 'REVIEWER'].includes(run.role)
  const subject = design ? 'design' : 'requirements'
  return <section className="rv-panel card">
    <header className="rv-line">
      <ShieldCheck size={18} className="rv-accent" />
      <h3>{decision ? decision.approved ? 'Approved' : 'Changes requested' : active ? 'Approval required' : 'Revision details'}</h3>
    </header>
    <div className="rv-stack rv-pad">
      <div className="rv-row">
        <span>Revision {revision.version}</span>
        <CopyValue label="revision hash" value={revision.hash} />
      </div>
      {children}
      {decision ? <>
        <div>
          <strong>{decision.by}</strong>
          <p className="rv-muted">{new Date(decision.at).toLocaleString()}</p>
        </div>
        {decision.comment && <blockquote>{decision.comment}</blockquote>}
        {decision.approved && <Link className="btn" to={`/projects/${run.projectId}/${design ? 'monitor' : 'design'}`}>
          {design ? 'View run' : 'View design'}
        </Link>}
      </> : active ? authorized ? <form className="rv-stack" onSubmit={e => {
        e.preventDefault()
        void submit(`/${design ? 'design' : 'spec'}-revisions/${revision.id}/decision`,
          { approved: !reject, comment: comment.trim(), hash: revision.hash })
      }}>
        {reject ? <>
          <label className="rv-field">
            What needs to change?
            <textarea autoFocus required rows={4} maxLength={800} placeholder="Describe your requested changes…"
              value={comment} onChange={e => setComment(e.target.value)} />
          </label>
          <button className="btn primary" disabled={busy || !comment.trim()}>Send feedback</button>
          <button type="button" className="btn" disabled={busy} onClick={() => {setReject(false); setComment('')}}>Cancel</button>
        </> : <>
          <p className="rv-muted">{design ? 'Approval starts test creation and implementation.' : 'Approval sends these requirements to the Architect agent.'}</p>
          <button className="btn primary" disabled={busy}><Check size={16} />Approve {subject}</button>
          <button type="button" className="btn" disabled={busy} onClick={() => setReject(true)}>
            <MessageSquareText size={15} />Request changes
          </button>
        </>}
        {error}
      </form> : <p className="rv-muted">An owner or reviewer can approve this revision.</p> : null}
    </div>
  </section>
}
