import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Check, CodeXml, DollarSign, Trash2, X, Plus } from 'lucide-react'
import { api } from './api'
import { canEdit, type Project, useData } from './projects'

export function Modal({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const previous = document.activeElement
    const dialog = ref.current
    dialog?.showModal()
    return () => {
      dialog?.close()
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus()
    }
  }, [])
  return (
    <dialog
      aria-label={title}
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="dialog-body">
        <div className="row between">
          <h2>{title}</h2>
          <button className="icon" aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

export function ProjectForm({
  project: p,
  done,
  close,
}: {
  project?: Project
  done: (project: Project) => void
  close?: () => void
}) {
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  const [brief, setBrief] = useState(p?.brief || '')
  const templates = {
    'Task board':
      'A Kanban board where editors add tasks and move them between columns. Viewers have read-only access.',
    Expenses:
      'An expense tracker with editable amounts in cents, an optional category and a running total.',
    Inventory:
      'An inventory tracker showing stock quantities, storage locations and a warning at five units or fewer.',
  }
  const locked = p && p.role !== 'OWNER'
  return (
    <form
      className="form"
      onSubmit={async (e) => {
        e.preventDefault()
        const data = new FormData(e.currentTarget)
        setBusy(true)
        setError('')
        try {
          done(
            await api<Project>(
              p ? '/projects/' + p.id : '/projects',
              {
                name: data.get('name'),
                brief: data.get('brief'),
                archived: !!p?.archived,
                budgetCents: Math.round(Number(data.get('budget')) * 100),
              },
              p ? 'PUT' : 'POST'
            )
          )
        } catch (err) {
          setError((err as Error).message)
        } finally {
          setBusy(false)
        }
      }}
    >
      <label>
        Project name
        <input
          name="name"
          defaultValue={p?.name}
          placeholder="e.g. Team planner"
          required
          maxLength={80}
          readOnly={locked}
        />
      </label>
      {!p && (
        <div className="starters">
          <small>Start with an example brief</small>
          <div className="row">
            {Object.entries(templates).map(([name, text]) => (
              <button
                key={name}
                className="btn"
                type="button"
                disabled={!!brief && !Object.values(templates).includes(brief)}
                aria-pressed={text === brief}
                onClick={() => setBrief(text === brief ? '' : text)}
              >
                {name}
              </button>
            ))}
          </div>
        </div>
      )}
      <label>
        Project brief
        <textarea
          name="brief"
          value={brief}
          onChange={(e) => setBrief(e.target.value)}
          rows={5}
          maxLength={12000}
          required
          placeholder="What should the app do, and who is it for?"
          readOnly={p && !canEdit(p)}
        />
      </label>
      <div className="row stack">
        <CodeXml size={18} /> Spring Boot · React · PostgreSQL
      </div>
      <label>
        Spending limit (USD)
        <span className="field">
          <DollarSign />
          <input
            type="number"
            name="budget"
            required
            step=".01"
            min=".01"
            max={1000000}
            defaultValue={p ? p.budgetCents / 100 : 50}
            readOnly={locked}
          />
        </span>
        <small>Shared across all runs in this project.</small>
      </label>
      {error && <div role="alert">{error}</div>}
      <div className="row end">
        {close && (
          <button className="btn" type="button" onClick={close}>
            Cancel
          </button>
        )}
        {(!p || canEdit(p)) && (
          <button disabled={busy} className="btn primary">
            {p ? <Check /> : <Plus />}
            {p ? 'Save changes' : 'Create project'}
          </button>
        )}
      </div>
    </form>
  )
}

type Member = { email: string; role: string }
type Audit = { action: string; actor: string; detail: string; at: string }
export function Settings({ p, refresh }: { p: Project; refresh: () => void }) {
  const path = '/projects/' + p.id
  const members = useData<Member[]>(path + '/members')
  const owner = p.role === 'OWNER'
  const [msg, setMsg] = useState('')
  async function change(url: string, data: unknown, method: string) {
    try {
      await api(path + url, data, method)
      refresh()
      setMsg('Changes saved')
    } catch (e) {
      setMsg((e as Error).message)
    }
  }
  return (
    <div className="columns">
      <section className="card pad">
        <h2>Project details</h2>
        <ProjectForm
          key={p.brief + p.name + p.budgetCents}
          project={p}
          done={() => {
            refresh()
            setMsg('Project saved')
          }}
        />
      </section>
      <section className="card pad">
        <h2>Members</h2>
        {members.data?.map((m) => (
          <div className="member row" key={m.email}>
            <span>{m.email}</span>
            <small>{m.role}</small>
            {m.role !== 'OWNER' && owner && (
              <button
                className="icon"
                aria-label={'Remove ' + m.email}
                onClick={() =>
                  change('/members?email=' + encodeURIComponent(m.email), undefined, 'DELETE')
                }
              >
                <Trash2 />
              </button>
            )}
          </div>
        ))}
        {owner && (
          <>
            <form
              className="form"
              onSubmit={(e) => {
                e.preventDefault()
                change('/members', Object.fromEntries(new FormData(e.currentTarget)), 'POST')
              }}
            >
              <label>
                Member email
                <input type="email" name="email" placeholder="name@example.com" required />
              </label>
              <label>
                Project role
                <select name="role">
                  {['Viewer', 'Reviewer', 'Maintainer'].map((r) => (
                    <option key={r} value={r.toUpperCase()}>
                      {r}
                    </option>
                  ))}
                </select>
              </label>
              <button className="btn">Add or update member</button>
            </form>
            <hr />
            <button
              className="btn danger"
              onClick={() => change('', { ...p, archived: !p.archived }, 'PUT')}
            >
              {p.archived ? 'Restore' : 'Archive'} project
            </button>
          </>
        )}
        <p role="status">{msg}</p>
      </section>
      {owner && <History path={path} />}
    </div>
  )
}
function History({ path }: { path: string }) {
  const history = useData<Audit[]>(path + '/audit')
  return (
    <section className="card pad both">
      <h2>Audit log</h2>
      {history.data?.map((e, i) => (
        <div className="member row" key={i}>
          <span>
            {e.actor} · {e.action.replaceAll('_', ' ').toLowerCase()} · {e.detail}
          </span>
          <small>{new Date(e.at).toLocaleString()}</small>
        </div>
      ))}
      {!history.data?.length && <p>No changes recorded yet.</p>}
    </section>
  )
}
