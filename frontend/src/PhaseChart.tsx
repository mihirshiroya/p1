import { useState } from 'react'
import type { Run, Agent } from './runTypes'

const labels = ['Plan', 'Design', 'Build', 'Review', 'Deploy']
const phase: Record<Agent, number> = {
  Product: 0,
  Architect: 1,
  Developer: 2,
  QA: 2,
  Reviewer: 3,
  DevOps: 4,
}

// Bars show cumulative work by role, including retries, not elapsed time.
export function phaseTotals(runs: Run[]) {
  const counts = labels.map(() => [0, 0])
  runs.forEach((run, i) => run.events.forEach((e) => counts[phase[e.agent]][i === 0 ? 1 : 0]++))
  let prior = 0,
    latest = 0
  return labels.map((label, i) => {
    prior += counts[i][0]
    latest += counts[i][1]
    return { label, prior, latest, total: prior + latest }
  })
}

export default function PhaseChart({ runs }: { runs: Run[] }) {
  const points = phaseTotals(runs)
  const max = points.at(-1)!.total
  const [active, setActive] = useState<number | null>(null)
  const bars = points.map((p, i) => ({
    ...p,
    x: 22 + i * 99,
    mid: 170 - (p.prior * 132) / (max || 1),
    top: 170 - (p.total * 132) / (max || 1),
  }))
  return (
    <section className="phase-chart">
      <header>
        <h2>Agent events</h2>
        <div className="key">
          <span>Previous runs</span>
          <span>Latest run</span>
        </div>
      </header>
      {max ? (
        <div className="plot">
          <svg viewBox="0 0 440 198" aria-label="Cumulative events through each phase" role="img">
            <defs>
              {[
                ['#83c6ff', '#278df3', '#419efa'],
                ['#ffa196', '#ed453a', '#fa5648'],
              ].map(([a, b, c], i) => (
                <linearGradient key={b} id={'column' + i} x2="0" y2="1">
                  <stop stopColor={a} />
                  <stop offset=".22" stopColor={b} />
                  <stop offset="1" stopColor={c} />
                </linearGradient>
              ))}
            </defs>
            {bars.map(({ label, total, x, top, mid, prior, latest }, i) => {
              const prev = bars[i - 1]
              return (
                <g key={label} opacity={active === null || i === active ? 1 : 0.52}>
                  {prev && (
                    <>
                      {(prev.prior || prior) > 0 && (
                        <path
                          fill="#d5e9ff"
                          d={`M${prev.x + 18} ${prev.mid + 1} L${x - 18} ${mid + 1} V170 H${prev.x + 18}Z`}
                        />
                      )}
                      {(prev.latest || latest) > 0 && (
                        <path
                          fill="#ffdbd8"
                          d={`M${prev.x + 18} ${prev.top} L${x - 18} ${top} V${mid - 2} L${prev.x + 18} ${prev.mid - 2}Z`}
                        />
                      )}
                    </>
                  )}
                  <rect x={x - 16} y={mid} width={32} height={170 - mid} fill="url(#column0)" rx={5} />
                  <rect
                    x={x - 16}
                    y={top}
                    width={32}
                    height={Math.max(0, mid - top - (prior ? 2 : 0))}
                    fill="url(#column1)"
                    rx={5}
                  />
                  <text x={x} y={top - 7}>
                    {total}
                  </text>
                  <text x={x} y={191} fill="#54565a">
                    {label}
                  </text>
                </g>
              )
            })}
          </svg>
          {bars.map(({ x, label, prior, latest }, i) => (
            <button
              type="button"
              aria-label={label + ' cumulative events, ' + prior + ' previous, ' + latest + ' latest'}
              key={label}
              style={{ left: x / 4.4 + '%' }}
              onFocus={() => setActive(i)}
              onMouseEnter={() => setActive(i)}
              onMouseLeave={() => setActive(null)}
              onBlur={() => setActive(null)}
              onClick={() => setActive(i)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setActive(null)
              }}
            />
          ))}
          {active !== null && (
            <output>
              Through {labels[active]} · {bars[active].prior} previous + {bars[active].latest} latest
            </output>
          )}
        </div>
      ) : (
        <p>Start a run to see events from planning through deployment.</p>
      )}
    </section>
  )
}
