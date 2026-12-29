import { useState } from 'react'
import { Database, GitFork, Braces, ArrowDownToLine, Layers } from 'lucide-react'
import { Background, Controls, MarkerType, ReactFlow } from '@xyflow/react'
import '@xyflow/react/style.css'
import { Review, Segments, Waiting, useRevision, type PageProps } from './shared'
import { Download } from './Download'
import type { Task } from '../runTypes'
import './design.css'

const views = ['Task graph', 'OpenAPI', 'Schema'] as const

export default function Design({ run, refresh }: PageProps) {
  const { current, latest, picker, previous } = useRevision(run.designs)
  const [view, setView] = useState<typeof views[number]>(views[0])
  if (!current) return <Waiting run={run} icon={GitFork} title="No design yet" target="requirements" link="View requirements">
    The Architect agent can plan tasks, APIs and data storage once the requirements are approved.
  </Waiting>

  const api = view === 'OpenAPI'
  const source = api ? current.openapi : current.schema
  const feedback = run.decisions.find(d => d.revisionId === previous?.id && !d.approved)?.comment
  const stories = run.specs.find(s => run.decisions.some(d => d.approved && d.revisionId === s.id))?.stories ?? []
  return <div className="rv rv-stack">
    <div className="rv-row">
      {picker}
      <Segments current={view} set={setView} options={views} label="Design views" />
    </div>
    <div className="rv-layout">
      <div className="rv-stack">
        {feedback && <blockquote><strong>Feedback on revision {previous?.version}</strong><p>{feedback}</p></blockquote>}
        {view === 'Task graph' ? <TaskGraph key={current.id} tasks={current.tasks} /> :
          <section className="rv-panel card">
            <header className="rv-line">
              {api ? <Braces className="rv-accent" size={18} /> : <Database className="rv-accent" size={18} />}
              <h3>{api ? 'OpenAPI contract' : 'Database schema'}</h3>
              <span className="rv-end">
                <Download file={api ? (source.trimStart().startsWith('{') ? 'openapi.json' : 'openapi.yaml') : 'schema.sql'} text={source}>
                  Download
                </Download>
              </span>
            </header>
            <pre className="rv-source" tabIndex={0}>{source}</pre>
          </section>}
      </div>
      <aside className="rv-stack">
        <Review run={run} refresh={refresh} revision={current} active={latest && run.status === 'DESIGN_REVIEW'} key={current.id} />
        {stories.length > 0 && <section className="card rv-panel">
          <header className="rv-line"><Layers className="rv-accent" size={17} /><h3>Story coverage</h3></header>
          {stories.map(story => {
            const related = current.tasks.filter(task => task.storyId === story.id)
            return <div className="rv-pad rv-stack" key={story.id}>
              <div className="rv-actions"><code className="rv-badge">{story.id}</code>
                {related.length ? related.map(t => <code key={t.id}>{t.id}</code>) : <span className="rv-badge rv-warn">No task</span>}
              </div>
              <p>{story.title}</p>
            </div>
          })}
        </section>}
      </aside>
    </div>
  </div>
}

// Arrange dependency layers from top to bottom while keeping parallel tasks side by side.
export function layout(tasks: Task[]) {
  const layers: Task[][] = []
  const placed = new Set<string>()
  while (placed.size < tasks.length) {
    const ready = tasks.filter(t => !placed.has(t.id) && t.dependsOn.every(id => placed.has(id)))
    if (!ready.length) return null
    layers.push(ready)
    ready.forEach(t => placed.add(t.id))
  }
  return layers.flatMap((layer, row) => layer.map((t, column) => ({
    id: t.id,
    data: { label: <><code>{t.id} · {t.storyId}</code><span>{t.title}</span></> },
    ariaLabel: t.id + ' ' + t.title,
    position: { x: 245 * (column - (layer.length - 1) / 2), y: row * 126 },
  })))
}

function TaskGraph({ tasks }: { tasks: Task[] }) {
  const [selection, setSelection] = useState(tasks[0]?.id)
  const nodes = layout(tasks)
  const edges = tasks.flatMap(t => t.dependsOn.map(id => ({
    id: id + '-' + t.id, source: id, target: t.id,
    markerEnd: { type: MarkerType.ArrowClosed, color: '#9183d0', width: 16, height: 16 },
    style: { stroke: '#9183d0', strokeWidth: 1.6 },
  })))

  return <section className="rv-panel card">
    <header className="rv-line"><GitFork className="rv-accent" size={18} /><h3>Dependencies</h3>
      <span className="rv-end rv-muted">{tasks.length} tasks · {edges.length} links</span>
    </header>
    {nodes ? <div className="rv-graph">
      <ReactFlow fitView fitViewOptions={{ maxZoom: 1, padding: .16 }} minZoom={.05}
        nodes={nodes.map(n => ({ ...n, selected: n.id === selection }))}
        edges={edges} nodesConnectable={false} nodesDraggable={false} deleteKeyCode={null}
        zoomOnScroll={false} preventScrolling={false} onNodeClick={(_, node) => setSelection(node.id)}>
        <Background gap={18} color="#c4c7d8" />
        <Controls position="top-left" showInteractive={false} />
      </ReactFlow>
    </div> : <div className="rv-error" role="alert">This plan has a missing task or a dependency cycle.</div>}
    {tasks.map(t => <button type="button" className="rv-task" key={t.id} aria-pressed={selection === t.id}
      onClick={() => setSelection(t.id)}>
      <code className="rv-badge">{t.id}</code>
      <span><strong>{t.title}</strong>
        <span className="rv-muted"><ArrowDownToLine size={13} />
          {t.dependsOn.length ? 'Requires ' + t.dependsOn.join(', ') : 'No prerequisites'} · {t.storyId}
        </span>
      </span>
    </button>)}
  </section>
}
