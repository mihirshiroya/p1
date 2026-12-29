import { useState } from 'react'
import { Check, Copy, Download, KeyRound, SlidersHorizontal, Trash2 } from 'lucide-react'
import { api } from './api'
import { Modal } from './ProjectForm'
import { useData, type Project } from './projects'

type Token = {
  id: string
  label: string
  createdAt: number
  expiresAt: number
  lastUsedAt: number | null
  revokedAt: number | null
}
type Policy = {
  limits: { monthlyRuns: number; timelineDays: number }
  runsThisMonth: number
  tokens: Token[]
}
type Props = { p: Project; refresh: () => void }

export default function Team({ p, refresh }: Props) {
  return p.role === 'OWNER' ? <OwnerControls key={p.id} p={p} refresh={refresh} /> : null
}

function OwnerControls({ p, refresh }: Props) {
  const path = '/projects/' + p.id
  const query = useData<Policy>(path + '/team')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const [secret, setSecret] = useState('')
  const [revoking, setRevoking] = useState<Token | null>(null)

  async function change(operation: () => Promise<void>) {
    setBusy(true)
    setError('')
    setSaved(false)
    try {
      await operation()
      await query.refetch()
      refresh()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  if (query.error)
    return (
      <p role="alert">
        {query.error.message} <button onClick={refresh}>Retry</button>
      </p>
    )
  if (!query.data) return <p>Loading project limits…</p>
  const { limits, runsThisMonth, tokens } = query.data

  return (
    <div className="columns both">
      <section className="card pad">
        <h2 className="row">
          <SlidersHorizontal size={18} />
          Project limits
        </h2>
        <form
          className="form"
          onChange={() => setSaved(false)}
          onSubmit={(e) => {
            e.preventDefault()
            const data = new FormData(e.currentTarget)
            const next = {
              monthlyRuns: Number(data.get('monthlyRuns')),
              timelineDays: Number(data.get('timelineDays')),
            }
            void change(async () => {
              await api(path + '/team', next)
              setSaved(true)
            })
          }}
        >
          <label>
            Monthly run quota
            <input
              type="number"
              name="monthlyRuns"
              min={0}
              max={100000}
              required
              defaultValue={limits.monthlyRuns}
            />
            <small>
              {runsThisMonth} started this month (UTC). Zero allows unlimited runs within the budget.
            </small>
          </label>
          <label>
            Timeline retention (days)
            <input
              type="number"
              name="timelineDays"
              min={0}
              max={3650}
              required
              defaultValue={limits.timelineDays}
            />
            <small>
              Zero keeps messages indefinitely. After 7–3650 days, completed runs lose their timeline
              text permanently. Evidence, approvals and audit records remain available.
            </small>
          </label>
          <button className="btn primary" disabled={busy}>
            Save limits
          </button>
          {saved && <span role="status">Project limits saved.</span>}
        </form>
        <hr />
        <h3>Project export</h3>
        <p>Download the brief, members, audit log, runs, release decisions and incidents as JSON.</p>
        <a href={'/api/v1' + path + '/export'} download className="btn">
          <Download />
          Export project
        </a>
      </section>
      <section className="card pad">
        <h2 className="row">
          <KeyRound size={18} />
          Status tokens
        </h2>
        <p>
          Tokens can read this project’s name and the status of its last 30 runs. Send the token as a
          bearer credential to <code>GET /api/v1/token/project</code>.
        </p>
        {tokens.map((token) => {
          const state = token.revokedAt ? 'Revoked' : token.expiresAt <= Date.now() ? 'Expired' : ''
          return (
            <div className="member row" key={token.id}>
              <span>{token.label}</span>
              <small>
                {state || 'Expires ' + new Date(token.expiresAt).toLocaleDateString()}
                {token.lastUsedAt && <> · Last used {new Date(token.lastUsedAt).toLocaleDateString()}</>}
              </small>
              {!state && (
                <button
                  className="icon"
                  disabled={busy}
                  aria-label={'Revoke ' + token.label}
                  onClick={() => setRevoking(token)}
                >
                  <Trash2 />
                </button>
              )}
            </div>
          )
        })}
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault()
            const form = e.currentTarget
            const values = new FormData(form)
            void change(async () => {
              const issued = await api<{ token: string }>(path + '/tokens', {
                label: values.get('label'),
                days: Number(values.get('days')),
              })
              setSecret(issued.token)
              form.reset()
            })
          }}
        >
          <label>
            Token name
            <input name="label" placeholder="Build status dashboard" required maxLength={64} />
          </label>
          <label>
            Expires in (days)
            <input type="number" name="days" min={1} max={365} required defaultValue={30} />
          </label>
          <button className="btn" disabled={busy}>
            <KeyRound />
            Create status token
          </button>
        </form>
      </section>
      {error && (
        <p className="both" role="alert">
          {error}
        </p>
      )}
      {secret && <Secret value={secret} close={() => setSecret('')} />}
      {revoking && (
        <Modal title="Revoke token" close={() => setRevoking(null)}>
          <p>Any integration using {revoking.label} will lose access immediately.</p>
          {error && <p role="alert">{error}</p>}
          <div className="row end">
            <button className="btn" onClick={() => setRevoking(null)}>
              Cancel
            </button>
            <button
              className="btn danger"
              disabled={busy}
              onClick={() =>
                change(async () => {
                  await api(path + '/tokens/' + revoking.id, undefined, 'DELETE')
                  setRevoking(null)
                })
              }
            >
              Revoke token
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}

function Secret({ value, close }: { value: string; close: () => void }) {
  const [status, setStatus] = useState('')
  return (
    <Modal title="Your status token" close={close}>
      <div className="form">
        <label>
          Save this token now. It will only be shown once.
          <input
            readOnly
            value={value}
            spellCheck={false}
            autoComplete="off"
            onFocus={(e) => e.target.select()}
          />
        </label>
        <div className="row end">
          <span role="status">{status}</span>
          <button
            className="btn"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(value)
                setStatus('Copied')
              } catch {
                setStatus('Select and copy the token manually.')
              }
            }}
          >
            <Copy />
            Copy
          </button>
          <button className="btn primary" onClick={close}>
            <Check />
            Done
          </button>
        </div>
      </div>
    </Modal>
  )
}
