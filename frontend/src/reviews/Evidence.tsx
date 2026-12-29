import { useState } from 'react'
import {
  CircleCheck, CircleMinus, CircleX, FlaskConical, GitBranch, GitCommitHorizontal,
  ListChecks, ScrollText, ShieldAlert, TableProperties,
} from 'lucide-react'
import { CopyValue, Segments, Waiting, type PageProps } from './shared'
import { Patch } from './Patch'
import { Download } from './Download'
import type { Evidence as Report } from '../runTypes'
import './evidence.css'

const views = ['Test report', 'Code diff', 'Traceability', 'Build log'] as const
const checkLabels: Record<string, string> = {
  build: 'Clean build', unit: 'Unit tests', integration: 'Integration tests', browser: 'Browser tests',
  staticScan: 'Static analysis', secrets: 'Secret scan', dependencies: 'Dependency scan',
  signed: 'Signed image', reports: 'Required reports',
}

function Result({ status }: { status: string }) {
  const good = /^(pass|passed|success)$/i.test(status)
  const bad = /^(fail|failed|error|critical|high)$/i.test(status)
  const Icon = good ? CircleCheck : bad ? CircleX : CircleMinus
  return <span className={'rv-badge ' + (good ? 'rv-ok' : bad ? 'rv-bad' : 'rv-warn')}>
    <Icon size={14} />{status.replaceAll('_', ' ')}
  </span>
}

export default function Evidence({ run }: PageProps) {
  const [view, setView] = useState<typeof views[number]>(views[0])
  const report = run.evidence
  if (!report) return <Waiting run={run} icon={ListChecks} title="No evidence yet">
    The patch, checks and test results will appear after the first build attempt.
  </Waiting>
  return <div className="rv rv-stack">
    <div className="rv-row">
      <div className="rv-actions">
        <GitBranch size={16} className="rv-accent" /><code>{report.branch}</code>
        <GitCommitHorizontal size={17} className="rv-muted" /><CopyValue label="commit" value={report.commit} />
      </div>
      <Segments label="Evidence views" options={views} current={view} set={setView} />
    </div>
    {view === 'Test report' && <Tests report={report} />}
    {view === 'Code diff' && <Patch diff={report.diff} />}
    {view === 'Traceability' && <Matrix report={report} />}
    {view === 'Build log' && <section className="rv-panel card">
      <header className="rv-line"><ScrollText size={18} className="rv-accent" /><h3>Build log</h3>
        {report.logs.length > 0 && <span className="rv-end"><Download file="build.log" text={report.logs.join('\n')}>Download log</Download></span>}
      </header>
      <pre tabIndex={0} className="rv-build-log">{report.logs.join('\n') || 'No build output available.'}</pre>
    </section>}
  </div>
}

function Tests({ report }: { report: Report }) {
  return <div className="rv-layout">
    <div className="rv-stack">
      <section className="rv-panel card">
        <header className="rv-line"><FlaskConical className="rv-accent" size={18} /><h3>Test report</h3>
          <span className="rv-end"><Download file="evidence.json" text={JSON.stringify(report, null, 2)}>Export evidence</Download></span>
        </header>
        {report.tests.length === 0 && <p className="rv-pad rv-muted">No test results reported.</p>}
        {report.tests.map((test, i) => <article className="rv-pad rv-stack" key={i}>
          <div className="rv-row"><strong>{test.name}</strong><Result status={test.status} /></div>
          {test.detail && <p className="rv-muted rv-prose">{test.detail}</p>}
        </article>)}
      </section>
      <section className="rv-panel card">
        <header className="rv-line"><ShieldAlert size={18} className="rv-accent" /><h3>Review findings</h3>
          <span className="rv-badge">{report.findings.length}</span>
        </header>
        {!report.findings.length && <p className="rv-pad rv-muted">No findings recorded.</p>}
        {report.findings.map((f, i) => <div key={i} className="rv-lead rv-pad">
          <Result status={f.severity} /><p>{f.message}</p>
        </div>)}
      </section>
    </div>
    <section className="rv-panel card">
      <header className="rv-line"><ListChecks className="rv-accent" size={18} /><h3>Build checks</h3></header>
      <div className="rv-stack rv-pad">
        {Object.entries(report.checks).map(([name, ok]) =>
          <div key={name} className="rv-row">
            <span>{checkLabels[name] ?? name}</span>
            <Result status={ok ? 'Passed' : 'Unverified'} />
          </div>)}
        {report.reason && <p className="rv-muted">{report.reason}</p>}
      </div>
    </section>
  </div>
}

function Matrix({ report }: { report: Report }) {
  return <section className="rv-panel card">
    <header className="rv-line"><TableProperties className="rv-accent" size={17} /><h3>Requirement evidence</h3></header>
    {report.links.length > 0 ? <div className="rv-matrix" tabIndex={0}>
      <table aria-label="Requirement evidence">
        <thead><tr><th>Story</th><th>Task</th><th>Commit</th><th>Test</th><th>Image digest</th></tr></thead>
        <tbody>{report.links.map((link, i) => {
          const test = report.tests.find(t => t.name === link.test)
          return <tr key={i}>
            <td><code className="rv-badge">{link.storyId}</code></td>
            <td><code>{link.taskId}</code></td>
            <td><CopyValue value={link.commit} label="commit" /></td>
            <td>{link.test || 'No test linked'} {test && <Result status={test.status} />}</td>
            <td><CopyValue value={link.digest} label="image digest" length={18} /></td>
          </tr>
        })}</tbody>
      </table>
    </div> : <p className="rv-pad rv-muted">No tasks linked to test results yet.</p>}
  </section>
}
