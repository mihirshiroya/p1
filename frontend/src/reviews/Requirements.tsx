import { useState } from 'react'
import { BookOpen, CircleDot, CircleHelp, FileText, GitCompare, Pencil, Plus, Send, Trash2 } from 'lucide-react'
import { Review, Waiting, useRevision, useSubmit, type PageProps, type Spec } from './shared'

export default function Requirements({ run, refresh }: PageProps) {
  const { current, previous, latest, picker } = useRevision(run.specs)
  const [compare, setCompare] = useState(false)
  const [editing, setEditing] = useState('')
  if (!current) return <Waiting run={run} icon={FileText} title="No requirements yet">
    The Product agent’s stories, acceptance criteria and questions will appear here.
  </Waiting>

  const active = latest && run.status === 'SPEC_REVIEW'
  const editable = active && ['OWNER', 'MAINTAINER'].includes(run.role)
  const editorOpen = editable && editing === current.id
  const showChanges = !editorOpen && compare && previous
  const answered = run.specs.flatMap(s => s.questions).filter(q => !!run.answers[q.id])
  const open = current.questions.filter(q => !run.answers[q.id])
  const count = current.stories.reduce((sum, s) => sum + s.criteria.length, 0)
  const feedback = run.decisions.find(d => d.revisionId === previous?.id && !d.approved)?.comment

  return <div className="rv rv-stack">
    <div className="rv-row">
      <div className="rv-actions">
        {picker}
        {previous && !editorOpen && <button className="btn" aria-pressed={!!showChanges} onClick={() => setCompare(!compare)}>
          <GitCompare size={15} />Compare with v{previous.version}
        </button>}
      </div>
      {editable && !editorOpen && <button className="btn" onClick={() => setEditing(current.id)}>
        <Pencil size={14} />Edit stories
      </button>}
    </div>
    <p className="rv-muted">The generator uses a fixed application template. Tests cover its built-in behavior and check that the approved text appears. Review any custom criteria manually.</p>
    <div className="rv-layout">
      <div className="rv-stack">
        {feedback && <blockquote><strong>Feedback on revision {previous?.version}</strong><p>{feedback}</p></blockquote>}
        {open.length > 0 && <section className="rv-panel card">
          <header className="rv-line"><CircleHelp size={17} className="rv-accent" /><h3>Open questions</h3><span className="rv-badge">{open.length}</span></header>
          {open.map(q => <Question key={q.id} question={q} refresh={refresh}
            editable={latest && run.status === 'WAITING_FOR_ANSWER' && ['OWNER', 'MAINTAINER'].includes(run.role)} />)}
        </section>}
        <section className="rv-panel card">
          <header className="rv-line"><BookOpen size={17} className="rv-accent" /><h3>{showChanges ? 'Revision changes' : 'User stories'}</h3>
            <span className="rv-muted rv-end">{current.stories.length} {current.stories.length === 1 ? 'story' : 'stories'} · {count} {count === 1 ? 'criterion' : 'criteria'}</span>
          </header>
          {editorOpen ? <Editor revision={current} refresh={refresh} close={() => setEditing('')} /> :
          showChanges ? <Changes current={current} previous={previous} /> :
          current.stories.map(story => <article key={story.id} className="rv-story">
            <div className="rv-lead"><code className="rv-badge">{story.id}</code><h4>{story.title}</h4></div>
            <ul>{story.criteria.map((text, i) => <li key={i}><CircleDot size={13} />{text}</li>)}</ul>
          </article>)}
        </section>
        {answered.length > 0 && <details className="rv-panel card">
          <summary>Answered questions ({answered.length})</summary>
          {answered.map(q => <div key={q.id} className="rv-story"><strong>{q.text}</strong><p>{run.answers[q.id]}</p></div>)}
        </details>}
      </div>
      <aside className="rv-stack">
        <Review key={current.id} revision={current} active={active && !editorOpen} run={run} refresh={refresh}>
          {open.length > 0 && latest && <p className="rv-muted">Resolve open questions before approval.</p>}
        </Review>
        <section className="card rv-panel">
          <header className="rv-line"><FileText size={17} className="rv-accent" /><h3>Original brief</h3></header>
          <p className="rv-pad rv-prose">{run.brief}</p>
        </section>
      </aside>
    </div>
  </div>
}

function Question({ question, editable, refresh }: { question: Spec['questions'][number], editable: boolean, refresh: PageProps['refresh'] }) {
  const [answer, setAnswer] = useState('')
  const { submit, busy, error } = useSubmit(refresh)
  return <form className="rv-stack rv-pad" onSubmit={e => {
    e.preventDefault()
    void submit(`/questions/${question.id}/answer`, { answer: answer.trim() })
  }}>
    <label className="rv-field">{question.text}
      {editable && <textarea required rows={2} placeholder="Write your answer…" value={answer} maxLength={800}
        onChange={e => setAnswer(e.target.value)} />}
    </label>
    {editable && <button className="btn primary rv-end" disabled={busy || !answer.trim()}><Send size={14} />Submit answer</button>}
    {error}
  </form>
}

function Editor({ revision, refresh, close }: { revision: Spec, refresh: PageProps['refresh'], close: () => void }) {
  const [stories, setStories] = useState(revision.stories)
  const { submit, busy, error } = useSubmit(refresh)
  const invalid = stories.some(s => !s.title.trim() || s.criteria.some(c => !c.trim()))
  return <form onSubmit={async e => {
    e.preventDefault()
    if (await submit(`/spec-revisions/${revision.id}/edit`, { hash: revision.hash, stories })) close()
  }}>
    {stories.map((story, i) => {
      const change = (title: string, criteria: string[]) => setStories(stories.map((s, j) => i === j ? { ...s, title, criteria } : s))
      return <div className="rv-story rv-stack" key={story.id}>
        <label className="rv-field">{story.id} · Story title
          <textarea required rows={2} maxLength={500} value={story.title} onChange={e => change(e.target.value, story.criteria)} />
        </label>
        <strong>Acceptance criteria</strong>
        {story.criteria.map((criterion, k) => <div className="rv-lead" key={k}>
          <textarea aria-label={`${story.id} criterion ${k + 1}`} required rows={2} maxLength={1000} value={criterion}
            onChange={e => change(story.title, story.criteria.map((c, j) => j === k ? e.target.value : c))} />
          {story.criteria.length > 1 && <button className="btn" type="button" aria-label={`Remove criterion ${k + 1}`}
            onClick={() => change(story.title, story.criteria.filter((_, j) => j !== k))}><Trash2 size={14} /></button>}
        </div>)}
        <div className="rv-row">
          <button className="btn" type="button" disabled={story.criteria.length >= 20}
            onClick={() => change(story.title, [...story.criteria, ''])}>
            <Plus size={14} />Add criterion
          </button>
          {stories.length > 1 && <button className="btn danger" type="button"
            onClick={() => setStories(stories.filter((_, j) => i !== j).map((s, j) => ({ ...s, id: 'US-' + (j + 1) })))}>
            <Trash2 size={14} />Remove story
          </button>}
        </div>
      </div>
    })}
    {error}
    <div className="rv-line">
      <button className="btn" type="button" disabled={busy || stories.length >= 12}
        onClick={() => setStories([...stories, { id: 'US-' + (stories.length + 1), title: '', criteria: [''] }])}>
        <Plus size={14} />Add story
      </button>
      <button className="btn rv-end" type="button" onClick={close} disabled={busy}>Cancel</button>
      <button className="btn primary" disabled={invalid || busy || stories === revision.stories}>Save new revision</button>
    </div>
  </form>
}

function Changes({ current, previous }: { current: Spec, previous: Spec }) {
  const ids = new Set([...current.stories, ...previous.stories].map(s => s.id))
  const changes = Array.from(ids).flatMap(id => {
    const before = previous.stories.find(s => s.id === id)
    const after = current.stories.find(s => s.id === id)
    if (before?.title === after?.title && JSON.stringify(before?.criteria) === JSON.stringify(after?.criteria)) return []
    return [<article className="rv-story" key={id}>
      <code className="rv-badge">{id}</code>
      {before && <del className="rv-remove">{[before.title, ...before.criteria].join('\n')}</del>}
      {after && <ins className="rv-add">{[after.title, ...after.criteria].join('\n')}</ins>}
    </article>]
  })
  return changes.length ? changes : <p className="rv-pad rv-muted">The stories and criteria are unchanged.</p>
}
