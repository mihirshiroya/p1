import { useEffect, useState } from 'react'
import { Check, Download, ShieldCheck, Undo2 } from 'lucide-react'
import { api } from './api'
import type { Run } from './runTypes'
import './reviews/reviews.css'

type Gate = {
  version: number
  approved: boolean
  digest: string
  commit: string
  by: string
  at: string
}
type Props = { run: Run; refresh: () => void }

export default function Production({ run, refresh }: Props) {
  const evidence = run.evidence
  if (run.status !== 'DELIVERED' || !evidence?.healthy || !evidence.digest) return null
  return <Decision key={run.id + evidence.digest} run={run} refresh={refresh} digest={evidence.digest} />
}

function Decision({ run, refresh, digest }: Props & { digest: string }) {
  const [gate, setGate] = useState<Gate>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [attempt, retry] = useState(0)
  const path = '/images/' + encodeURIComponent(digest)
  const query = '?runId=' + encodeURIComponent(run.id)
  const canApprove = ['OWNER', 'REVIEWER'].includes(run.role)
  useEffect(() => {
    let mounted = true
    api<Gate>(path + '/approval' + query)
      .then((result) => {
        if (mounted) {
          setGate(result)
          setError('')
        }
      })
      .catch((e) => {
        if (mounted) setError(e.message)
      })
    return () => {
      mounted = false
    }
  }, [path, query, attempt])

  async function decide() {
    if (!gate || busy) return
    setBusy(true)
    try {
      const updated = await api<Gate>(path + '/approval', {
        runId: run.id,
        commit: gate.commit,
        approved: !gate.approved,
        expectedVersion: gate.version,
      })
      setGate(updated)
      setError('')
      refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Decision could not be saved.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="rv" style={{ marginTop: 18 }}>
      <section className="rv-panel card">
        <header className="rv-line">
          <ShieldCheck size={17} className="rv-accent" />
          <h3>Production approval</h3>
          {gate && (
            <span role="status" className={'rv-badge rv-end ' + (gate.approved ? 'rv-ok' : 'rv-warn')}>
              {gate.approved ? 'Approved' : gate.version ? 'Revoked' : 'Awaiting review'}
            </span>
          )}
        </header>
        <div className="rv-stack rv-pad">
          <p>
            Approval applies only to this staged image. Deployment is a separate step for the operator.
          </p>
          <code>{digest}</code>
          {gate?.by && (
            <p className="rv-muted">
              {gate.approved ? 'Approved' : 'Revoked'} by {gate.by} ·{' '}
              {new Date(gate.at).toLocaleString()}
            </p>
          )}
          {error ? (
            <div className="rv-error" role="alert">
              {error}
              <button type="button" className="btn" onClick={() => retry((n) => n + 1)}>
                Reload
              </button>
            </div>
          ) : gate ? (
            <div className="rv-actions">
              {canApprove && (
                <button
                  type="button"
                  disabled={busy}
                  className={gate.approved ? 'btn' : 'btn primary'}
                  onClick={decide}
                >
                  {gate.approved ? (
                    <>
                      <Undo2 size={15} />
                      Revoke approval
                    </>
                  ) : (
                    <>
                      <Check size={15} />
                      Approve this image
                    </>
                  )}
                </button>
              )}
              {gate.approved && run.role === 'OWNER' && (
                <a className="btn" href={'/api/v1' + path + '/production-manifest' + query} download>
                  <Download size={15} />
                  Download approval
                </a>
              )}
              {!canApprove && (
                <p className="rv-muted">An owner or reviewer manages approval for this image.</p>
              )}
            </div>
          ) : (
            <p className="rv-muted">Checking approval…</p>
          )}
        </div>
      </section>
    </div>
  )
}
