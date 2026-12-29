import { useState } from 'react'
import { FileArchive } from 'lucide-react'
import { api } from './api'
import { canEdit, type Project } from './projects'

type Baseline = {
  name: string
  kind: 'board' | 'expense' | 'inventory'
  stories: { title: string; criteria: string[] }[]
  commit: string
  passed: boolean
  reason: string
}

export default function Import({ p, refresh }: { p: Project; refresh: () => void }) {
  const [busy, setBusy] = useState(false)
  const [verified, setVerified] = useState<Baseline>()
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  if (!canEdit(p) || p.archived) return null

  async function check(file: File) {
    setBusy(true)
    setError('')
    setNotice('Verifying the export and running isolated baseline tests…')
    setVerified(undefined)
    try {
      const form = new FormData()
      form.append('file', file)
      const response = await fetch('/api/v1/projects/' + p.id + '/imports', {
        method: 'POST',
        headers: { 'X-DevForge': 'dashboard' },
        body: form,
      })
      const result = await response.json()
      if (!response.ok || !result.passed)
        throw new Error(result.detail || result.reason || 'Baseline failed.')
      setVerified(result)
      setNotice('Baseline passed · ' + result.commit.slice(0, 10))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to verify this export.')
      setNotice('')
    } finally {
      setBusy(false)
    }
  }
  async function apply() {
    if (!verified) return
    const kind = { board: 'Task board', expense: 'Expense tracker', inventory: 'Inventory tracker' }[
      verified.kind
    ]
    const brief = [
      kind + ' · ' + verified.name,
      ...verified.stories.map((s) => [s.title, ...s.criteria].join('\n')),
    ].join('\n\n')
    if (brief.length > 12000) return setError('This scope exceeds the 12,000-character brief limit.')
    setBusy(true)
    try {
      await api(
        '/projects/' + p.id,
        { name: p.name, brief, budgetCents: p.budgetCents, archived: p.archived },
        'PUT'
      )
      setNotice('Project brief updated. Start a run to review the scope.')
      setVerified(undefined)
      refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to update the brief.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <details className="card" style={{ padding: 20, marginBlock: 16 }}>
      <summary style={{ cursor: 'pointer', fontWeight: 600 }}>Import board scope</summary>
      <p>
        Select a DevForge board ZIP with unmodified starter files. The baseline runs in isolation before
        you can replace this project’s brief.
      </p>
      <label className="btn" style={{ cursor: 'pointer', position: 'relative' }}>
        <FileArchive />
        Choose ZIP
        <input
          aria-label="Board ZIP"
          type="file"
          accept=".zip"
          disabled={busy}
          style={{ position: 'absolute', inset: 0, width: '100%', opacity: 0, cursor: 'pointer' }}
          onChange={(e) => {
            const file = e.currentTarget.files?.[0]
            e.currentTarget.value = ''
            if (file) void check(file)
          }}
        />
      </label>
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert">{error}</p>}
      {verified && (
        <>
          <h3>{verified.name}</h3>
          <ul>
            {verified.stories.map((s, i) => (
              <li key={i}>{s.title}</li>
            ))}
          </ul>
          <button className="btn primary" disabled={busy} onClick={apply}>
            Replace brief with verified scope
          </button>
        </>
      )}
    </details>
  )
}
