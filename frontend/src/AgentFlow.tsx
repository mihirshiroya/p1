import { Switcher } from './Controls'
import { useEffect, useState } from 'react'
import {
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  CodeXml,
  FlaskConical,
  Network,
  Pause,
  Play,
  Rocket,
  ShieldCheck,
  Workflow,
  ListOrdered,
  Orbit,
  Waves,
  ChevronDown,
  Activity,
  Timer,
  Layers3,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import type { Agent, Run } from './runTypes'
import './agent-flow.css'

const roles = [
  {
    name: 'Product',
    Icon: ClipboardList,
    task: 'Requirements',
    description: 'Turns the project brief into user stories and acceptance criteria for your approval.',
  },
  {
    name: 'Architect',
    Icon: Network,
    task: 'System design',
    description: 'Plans the data model, APIs and implementation tasks for your review.',
  },
  {
    name: 'QA',
    Icon: FlaskConical,
    task: 'Testing',
    description:
      'Prepares acceptance tests before implementation and checks the results after the build.',
  },
  {
    name: 'Developer',
    Icon: CodeXml,
    task: 'Implementation',
    description: 'Builds the application from the approved design and runs the protected tests.',
  },
  {
    name: 'Reviewer',
    Icon: ShieldCheck,
    task: 'Code review',
    description: 'Checks the test evidence and dependency policies before release.',
  },
  {
    name: 'DevOps',
    Icon: Rocket,
    task: 'Deployment',
    description: 'Verifies the build identity and staging health before handing over the release.',
  },
] as const

// Keep repeated handoffs (such as QA after the build) separate in playback.
function stepsFor(run?: Run) {
  if (!run) return roles.map((r) => ({ agent: r.name as Agent, events: [] as Run['events'] }))
  const steps: { agent: Agent; events: Run['events'] }[] = []
  for (const e of run.events) {
    if (steps.at(-1)?.agent !== e.agent) steps.push({ agent: e.agent, events: [] })
    steps.at(-1)!.events.push(e)
  }
  if (steps.at(-1)?.agent !== run.agent) steps.push({ agent: run.agent, events: [] })
  return steps
}

export default function AgentFlow({
  run,
  status,
  target,
  runs,
  onRun,
}: {
  run?: Run
  status?: string
  target?: string
  runs?: Run[]
  onRun?: (id: string) => void
}) {
  const [timeline, setTimeline] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [paused, setPaused] = useState(false)
  const [logs, setLogs] = useState(false)
  const steps = stepsFor(run)
  const last = steps.length - 1
  const [cursor, setCursor] = useState<number | null>(null)
  const [playing, setPlaying] = useState(false)
  const index = Math.min(cursor ?? (run ? last : 0), last)
  const step = steps[index]
  const role = roles.find((r) => r.name === step.agent)!
  const message = step.events.findLast((e) => !e.message.includes(' started · ')) ?? step.events.at(-1)
  const history = cursor !== null || playing
  function seek(i: number) {
    setPlaying(false)
    setCursor(i)
  }
  useEffect(() => {
    if (!playing) return
    const timer = window.setTimeout(() => {
      if (index === last) {
        setPlaying(false)
        setCursor(null)
      } else setCursor(index + 1)
    }, 2500 / speed)
    return () => window.clearTimeout(timer)
  }, [index, last, playing, speed])
  const section = history
    ? {
        Product: 'requirements',
        Architect: 'design',
        QA: 'evidence',
        Developer: 'evidence',
        Reviewer: 'evidence',
        DevOps: 'releases',
      }[step.agent]
    : (target ?? 'monitor')
  const href = run ? '/projects/' + run.projectId + '/' + section + '?run=' + run.id : '/projects'
  const duration = run
    ? Math.max(0, Math.round((Date.parse(run.updatedAt) - Date.parse(run.createdAt)) / 1000))
    : 0
  const elapsed =
    duration >= 60 ? Math.floor(duration / 60) + 'm ' + (duration % 60) + 's' : duration + 's'
  return (
    <section className={'af' + (paused ? ' still' : '')} aria-label="Agent orchestration">
      <div className="af-board">
        <header>
          <Workflow />
          <h2>Agent orchestration</h2>
          {runs?.length && run && onRun ? (
            <label className="af-picker">
              <span>{run.name}</span>
              <ChevronDown />
              <select aria-label="Inspect run" value={run.id} onChange={(e) => onRun(e.target.value)}>
                {runs.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} · {r.id.slice(0, 8)}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <span className="af-context">{run?.name ?? 'Guided tour'}</span>
          )}
          <Switcher
            label="Workflow view"
            selected={Number(timeline)}
            change={(i) => setTimeline(Boolean(i))}
            choices={[
              { name: 'Agent map', content: <Orbit /> },
              { name: 'Handoff timeline', content: <ListOrdered /> },
            ]}
          />
          <button
            className="af-motion"
            aria-label="Freeze animation"
            title={paused ? 'Resume animation' : 'Freeze animation'}
            aria-pressed={paused}
            onClick={() => setPaused(!paused)}
          >
            <Waves />
          </button>
        </header>
        {timeline ? (
          <div className="af-list">
            {steps.map((s, i) => {
              const item = roles.find((r) => r.name === s.agent)!
              return (
                <button key={i} aria-pressed={i === index} onClick={() => seek(i)}>
                  <b>{i + 1}</b>
                  <item.Icon />
                  <strong>{s.agent}</strong>
                  <span>{s.events.at(-1)?.message ?? item.task}</span>
                  <ChevronRight />
                </button>
              )
            })}
          </div>
        ) : (
          <div className="af-map">
            <div className="af-wires">
              <svg viewBox="0 0 600 180" preserveAspectRatio="none" aria-hidden="true">
                {roles.map(({ name }, i) => {
                  const visited = steps.slice(0, index + 1).some((s) => s.agent === name)
                  const y = 30 + (i % 3) * 60
                  const path = 'M0 ' + y + ' H48 C158 ' + y + ' 137 90 262 90 H300'
                  return (
                    <g
                      key={name}
                      transform={i > 2 ? 'translate(600 0) scale(-1 1)' : undefined}
                      className={name === role.name ? 'focused' : visited ? 'visited' : ''}
                    >
                      <path d={path} />
                      <path className="af-pulse" d={path} pathLength="100" />
                    </g>
                  )
                })}
              </svg>
              <div className="af-hub">
                <svg aria-hidden="true" viewBox="0 0 100 100">
                  {steps.map((_, i) => (
                    <circle
                      key={i}
                      cx="50"
                      cy="50"
                      r="46"
                      pathLength={steps.length}
                      strokeDasharray={steps.length === 1 ? undefined : `0.96 ${steps.length - 0.96}`}
                      transform={`rotate(${-90 + (360 * i) / steps.length} 50 50)`}
                      className={i <= index ? 'reached' : ''}
                    />
                  ))}
                </svg>
                <small>Handoff</small>
                <strong>
                  {index + 1}
                  <span> / {steps.length}</span>
                </strong>
              </div>
            </div>
            {roles.map(({ name, task, Icon }) => {
              const pos = steps.findLastIndex((s) => s.agent === name)
              const selected = role.name === name
              const seen = steps.slice(0, index + 1).some((s) => s.agent === name)
              return (
                <button
                  type="button"
                  key={name}
                  className="af-node"
                  aria-pressed={selected}
                  disabled={pos < 0}
                  title={pos < 0 ? 'No events for this agent yet' : 'Inspect ' + name}
                  onClick={() => seek(pos)}
                >
                  <span>
                    <Icon size={18} />
                  </span>
                  <div>
                    {name}
                    <small>{task}</small>
                  </div>
                  {seen && run && (!selected || (index === last && run.status === 'DELIVERED')) ? (
                    <Check className="af-check" />
                  ) : null}
                </button>
              )
            })}
          </div>
        )}
        <div className="af-player">
          <button
            className="af-play"
            type="button"
            disabled={last === 0}
            onClick={() => {
              if (!playing && (cursor === null || index === last)) setCursor(0)
              setPlaying(!playing)
            }}
          >
            {playing ? <Pause /> : <Play />}
            <span>
              {playing ? 'Pause replay' : cursor !== null && index < last ? 'Resume replay' : 'Replay'}
            </span>
          </button>
          <button aria-label="Previous handoff" disabled={!index} onClick={() => seek(index - 1)}>
            <ChevronLeft />
          </button>
          <div className="af-bars">
            {steps.map((s, i) => (
              <button
                key={i}
                aria-label={'Handoff ' + (i + 1) + ' ' + s.agent}
                title={s.agent + ' · ' + (i + 1)}
                aria-current={index === i ? 'step' : undefined}
                className={i <= index ? 'seen' : ''}
                onClick={() => seek(i)}
              />
            ))}
          </div>
          <button aria-label="Next handoff" disabled={index === last} onClick={() => seek(index + 1)}>
            <ChevronRight />
          </button>
          {timeline && (
            <span>
              {index + 1} / {steps.length}
            </span>
          )}
          <button
            className="af-speed"
            aria-label={'Playback speed ' + speed + 'x'}
            title="Change replay speed"
            onClick={() => setSpeed(speed === 2 ? 0.5 : speed * 2)}
          >
            {speed}×
          </button>
        </div>
      </div>
      <div className="af-detail">
        <div className="af-meta">
          <span>
            <Activity /> {history && run ? 'Run replay' : run ? 'Run details' : 'Example workflow'}
          </span>
          {run && <code>#{run.id.slice(0, 8)}</code>}
        </div>
        <div className="af-title">
          <span>
            <role.Icon />
          </span>
          <div>
            <h3>{role.name}</h3>
            <small>{role.task}</small>
          </div>
          {run && <b data-status={run.status}>{status}</b>}
        </div>
        <div className="af-copy" aria-live="polite" aria-atomic="true">
          <div key={index}>
            <p title={message?.message}>{message?.message ?? role.description}</p>
            {message && <time dateTime={message.at}>{new Date(message.at).toLocaleTimeString()}</time>}
          </div>
        </div>
        {run && (
          <div className="af-stats">
            <div>
              <small>
                <Timer />
                Run time
              </small>
              <strong>{Number.isFinite(duration) ? elapsed : '—'}</strong>
            </div>
            <div>
              <small>
                <Layers3 />
                Events
              </small>
              <strong>{run.events.length}</strong>
            </div>
            <div>
              <small>Run spend</small>
              <strong>${(run.spentCents / 100).toFixed(2)}</strong>
            </div>
          </div>
        )}
        <footer>
          {history && run ? (
            <button
              onClick={() => {
                setPlaying(false)
                setCursor(null)
              }}
            >
              Back to latest
            </button>
          ) : run ? (
            <button aria-expanded={logs} onClick={() => setLogs(!logs)}>
              <ListOrdered />
              {logs ? 'Hide events' : 'Event log'}
            </button>
          ) : (
            <small>6 agents</small>
          )}
          {target === 'monitor' && !history ? (
            <a href="#activity-log">
              Activity log
              <ArrowUpRight />
            </a>
          ) : (
            <Link to={href}>
              {run ? 'View ' + section : 'Explore projects'}
              <ArrowUpRight />
            </Link>
          )}
        </footer>
      </div>
      {logs && run && (
        <div className="af-events">
          <header>
            <h3>Run events</h3>
            <button onClick={() => setLogs(false)}>Close</button>
          </header>
          <div tabIndex={0} role="region" aria-label="Recorded events">
            {run.events.map((e) => (
              <p key={e.id}>
                <time>{new Date(e.at).toLocaleTimeString()}</time>
                <strong>{e.agent}</strong>
                <span>{e.message}</span>
              </p>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}
