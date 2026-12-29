import { Link } from 'react-router-dom'
import {
  Archive, BookOpen, CheckCircle2, CircleDashed, Clock3, ExternalLink, GitBranch,
  GitCommitHorizontal, Package, Rocket, Server,
} from 'lucide-react'
import type { Run } from '../runTypes'
import { Download } from './Download'
import { CopyValue, type PageProps } from './shared'

export function previewPath(run: Run) {
  const e = run.evidence
  if (run.status !== 'DELIVERED' || !e?.healthy || !e.passed || !e.digest || !e.commit) return null
  // Never navigate to a model-supplied site. The platform serves a sandboxed preview per run.
  const path = `/api/v1/runs/${encodeURIComponent(run.id)}/staging`
  return e.url === path ? path : null
}

function Staging({ run }: { run: Run }) {
  const preview = previewPath(run)
  const e = run.evidence
  const state = run.status === 'STAGING' ? 'Checking' : run.status === 'FAILED' ? 'Blocked' : 'Unavailable'
  return <section className="card rv-panel">
    <header className="rv-line">
      <Server className="rv-accent" size={17} /><h3>Staging</h3>
      {preview ? <span className="rv-badge rv-ok rv-end"><CheckCircle2 size={14} />Healthy</span>
        : <span className="rv-badge rv-warn rv-end"><CircleDashed size={14} />{state}</span>}
    </header>
    <div className="rv-stack rv-pad">
      {preview ? <div className="rv-row">
        <div><strong>Read-only preview</strong><p className="rv-muted">This build passed the staging health check.</p></div>
        <a className="btn primary" target="_blank" rel="noopener noreferrer" href={preview}>
          Open staging <ExternalLink size={15} />
        </a>
      </div> : <>
        <p>{run.status === 'FAILED' ? e?.reason || 'The run stopped before release.' :
          'The staging URL appears once the reviewed build passes its health check.'}</p>
        <div className="rv-actions">
          <Link className="btn" to={`/projects/${run.projectId}/${e ? 'evidence' : 'monitor'}`}>{e ? 'View evidence' : 'View run'}</Link>
        </div>
      </>}
    </div>
    {e && <dl className="rv-stack rv-pad">
      <div className="rv-row"><dt className="rv-actions"><GitBranch size={16} />Branch</dt>
        <dd><CopyValue value={e.branch} label="branch" length={e.branch?.length} /></dd></div>
      <div className="rv-row"><dt className="rv-actions"><GitCommitHorizontal size={16} />Commit</dt>
        <dd><CopyValue value={e.commit} label="commit" length={14} /></dd></div>
      <div className="rv-row"><dt className="rv-actions"><Package size={16} />Image digest</dt>
        <dd><CopyValue value={e.digest} label="image digest" length={22} /></dd></div>
    </dl>}
  </section>
}

export default function Releases({ run, runs = [] }: PageProps & { runs?: Run[] }) {
  const e = run.evidence
  const history = runs.filter(entry => entry.projectId === run.projectId && entry.id !== run.id && previewPath(entry))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  const events = run.events.filter(event => event.agent === 'DevOps' || ['STAGING', 'DELIVERED'].includes(event.status))
  return <div className="rv rv-layout">
    <div className="rv-stack">
      <Staging run={run} />
      {events.length > 0 && <section className="card rv-panel">
        <header className="rv-line"><Rocket size={17} className="rv-accent" /><h3>Deployment log</h3></header>
        {events.map(event => <div key={event.id} className="rv-pad">
          <time className="rv-muted" dateTime={event.at}>{new Date(event.at).toLocaleString()}</time>
          <p>{event.message}</p>
        </div>)}
      </section>}
      <section className="card rv-panel">
        <header className="rv-line"><Clock3 className="rv-accent" size={17} /><h3>Other releases</h3></header>
        {!history.length && <p className="rv-pad rv-muted">No other healthy releases for this project.</p>}
        {history.map(entry => <div className="rv-pad rv-row" key={entry.id}>
          <div><time dateTime={entry.updatedAt}>{new Date(entry.updatedAt).toLocaleString()}</time>
            <div className="rv-actions"><CopyValue value={entry.evidence!.commit} label="commit" />
              <CopyValue value={entry.evidence!.digest} label="image digest" length={18} /></div>
          </div>
          <a className="btn" href={previewPath(entry)!} target="_blank" rel="noopener noreferrer">
            Preview <ExternalLink size={14} />
          </a>
        </div>)}
      </section>
    </div>
    <aside className="rv-stack">
      <section className="card rv-panel">
        <header className="rv-line"><Archive className="rv-accent" size={17} /><h3>Build artifacts</h3></header>
        <div className="rv-pad rv-stack">
          {e?.commit ? <>
            <p className="rv-muted">The archive includes the source, Git bundle, setup guide and test report.</p>
            <a className="btn primary" href={`/api/v1/runs/${run.id}/archive`} download>
              <Archive size={15} />Download ZIP
            </a>
            {e.guide && <Download file="README.md" text={e.guide}>Setup guide</Download>}
            <Download file="test-report.json" text={JSON.stringify({ commit: e.commit, tests: e.tests, checks: e.checks, findings: e.findings }, null, 2)}>
              Test report
            </Download>
          </> : <p className="rv-muted">Downloads appear after the first commit is available.</p>}
        </div>
      </section>
      {e?.guide && <details className="card rv-panel">
        <summary><BookOpen size={14} /> Setup guide</summary>
        <p className="rv-pad rv-prose">{e.guide}</p>
      </details>}
    </aside>
  </div>
}
