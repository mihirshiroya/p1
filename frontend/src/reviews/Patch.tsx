import { useState } from 'react'
import { FileCode2, Search } from 'lucide-react'
import { Download } from './Download'

export function parsePatch(diff: string) {
  return diff.split(/(?=^diff --git )/m).filter(Boolean).map(patch => {
    const path = patch.match(/^diff --git .*? b\/(.+)$/m)?.[1] ?? patch.match(/^\+\+\+ b\/(.+)$/m)?.[1] ?? 'Patch'
    let added = 0
    let removed = 0
    let inHunk = false
    const lines = patch.split('\n').map(line => {
      let style = ''
      if (line.startsWith('@@')) {
        inHunk = true
        style = 'rv-hunk'
      } else if (inHunk && line.startsWith('+')) {
        added++
        style = 'rv-add'
      } else if (inHunk && line.startsWith('-')) {
        removed++
        style = 'rv-remove'
      }
      return { line, style }
    })
    return { path, lines, added, removed }
  })
}

export function Patch({ diff }: { diff: string }) {
  const [selected, setSelected] = useState('')
  const [filter, setFilter] = useState('')
  const files = parsePatch(diff)
  const visible = files.filter(f => f.path.toLowerCase().includes(filter.trim().toLowerCase()))
  const file = visible.find(f => f.path === selected) ?? visible[0]

  if (!files.length) return <p className="card rv-pad rv-muted">No patch has been recorded for this run.</p>
  return <section className="rv-panel card">
    <header className="rv-line">
      <FileCode2 size={18} className="rv-accent" /><h3>{files.length} changed {files.length === 1 ? 'file' : 'files'}</h3>
      <span className="rv-end"><Download file="changes.patch" text={diff}>Download patch</Download></span>
    </header>
    <div className="rv-code-layout">
      <div className="rv-files">
        <label><Search size={15} /><input aria-label="Filter files" placeholder="Filter files…" type="search"
          value={filter} onChange={e => setFilter(e.target.value)} /></label>
        {visible.map(f => <button key={f.path} aria-pressed={file === f} onClick={() => setSelected(f.path)}>
          <FileCode2 size={15} /><code>{f.path}</code>
        </button>)}
      </div>
      {file ? <div className="rv-code" key={file.path}>
        <div className="rv-line"><code>{file.path}</code>
          <div className="rv-end rv-actions">
            <span className="rv-badge rv-add">+{file.added}</span>
            <span className="rv-badge rv-remove">−{file.removed}</span>
          </div>
        </div>
        <pre tabIndex={0} aria-label="Unified patch">
          <code>{file.lines.map(({ line, style }, i) => <span key={i} className={style}>{line}{'\n'}</span>)}</code>
        </pre>
      </div> : <p className="rv-pad rv-muted">No files match this filter.</p>}
    </div>
  </section>
}
