import { useState } from 'react'
import { Link } from 'react-router-dom'
import { money, type Project } from './projects'
import type { Run } from './runTypes'

export default function Usage({ projects, runs }: { projects: Project[]; runs: Run[] }) {
  const [project, setProject] = useState('')
  const selected = projects.filter((p) => !project || p.id === project)
  const costs = runs.filter((r) => !project || r.projectId === project).flatMap((r) => r.costs)
  const totals = new Map<string, { calls: number; cents: number }>()
  for (const entry of costs) {
    const previous = totals.get(entry.agent) || { calls: 0, cents: 0 }
    totals.set(entry.agent, { calls: previous.calls + 1, cents: previous.cents + entry.cents })
  }
  const limit = selected.reduce((a, p) => a + p.budgetCents, 0)
  const spent = costs.reduce((a, c) => a + c.cents, 0)
  return (
    <>
      <div className="row between heading">
        <h1>Usage</h1>
        <select
          aria-label="Usage by project"
          style={{ width: 'auto', maxWidth: '100%' }}
          value={project}
          onChange={(e) => setProject(e.target.value)}
        >
          <option value="">All projects</option>
          {projects.map((p) => (
            <option value={p.id} key={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>
      <section className="summary">
        <div>
          <span>Reserved</span>
          <strong>{money(spent)}</strong>
        </div>
        <div>
          <span>Remaining</span>
          <strong>{money(limit - spent)}</strong>
        </div>
        <div>
          <span>Agent calls</span>
          <strong>{costs.length}</strong>
        </div>
      </section>
      <div className="columns">
        <section className="card pad">
          <h2>Cost by agent</h2>
          <p>Reservations include retries. Offline model costs are simulated.</p>
          {Array.from(totals.entries())
            .sort((a, b) => b[1].cents - a[1].cents)
            .map(([name, total]) => (
              <div className="member row" key={name}>
                <strong>{name}</strong>
                <small>{total.calls} calls</small>
                {money(total.cents)}
              </div>
            ))}
          {!costs.length && <p>Start a run to see agent spending.</p>}
        </section>
        <section className="card pad">
          <h2>Project budgets</h2>
          {selected.map((p) => {
            const used = runs.find((r) => r.projectId === p.id)?.projectSpentCents || 0
            return (
              <div className="budget" key={p.id}>
                <Link to={'/projects/' + p.id + '/settings'} className="row between">
                  <strong>{p.name}</strong>
                  {money(used)} / {money(p.budgetCents)}
                </Link>
                <progress value={used} max={p.budgetCents} aria-label={p.name + ' budget used'} />
              </div>
            )
          })}
        </section>
      </div>
    </>
  )
}
