import { useEffect, useState, type CSSProperties } from 'react'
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
} from 'lucide-react'
import { Link } from 'react-router-dom'
import type { Agent, Run } from './runTypes'
import './agent-flow.css'

const roles = [
  {
    name: 'Product',
    Icon: ClipboardList,
    color: '#216ae4',
    task: 'Requirements',
    description: 'Turns the project brief into user stories and acceptance criteria for your approval.',
  },
  {
    name: 'Architect',
    Icon: Network,
    color: '#7950db',
    task: 'System design',
    description: 'Plans the data model, APIs and implementation tasks for your review.',
  },
  {
    name: 'QA',
    Icon: FlaskConical,
    color: '#058675',
    task: 'Testing',
    description:
      'Prepares acceptance tests before implementation and checks the results after the build.',
  },
  {
    name: 'Developer',
    Icon: CodeXml,
    color: '#2764d9',
    task: 'Implementation',
    description: 'Builds the application from the approved design and runs the protected tests.',
  },
  {
    name: 'Reviewer',
    Icon: ShieldCheck,
    color: '#bd5d11',
    task: 'Code review',
    description: 'Checks the test evidence and dependency policies before release.',
  },
  {
    name: 'DevOps',
    Icon: Rocket,
    color: '#ab3e98',
    task: 'Deployment',
    description: 'Verifies the build identity and staging health before handing over the release.',
  },
] as const

function Core() {
  return (
    <svg className="af-core" viewBox="0 0 160 164" aria-hidden="true">
      <defs>
        <linearGradient id="af-face" x2="1" y2=".6">
          <stop stopColor="#90f1ff" />
          <stop offset=".55" stopColor="#459aff" />
          <stop offset="1" stopColor="#6056ff" />
        </linearGradient>
        <linearGradient id="af-wall">
          <stop stopColor="#78daff" />
          <stop offset=".49" stopColor="#469fff" />
          <stop offset=".51" stopColor="#1356e5" />
          <stop offset="1" stopColor="#678eff" />
        </linearGradient>
        <g id="af-layer" strokeLinejoin="round" strokeWidth="1.4">
          <path
            fill="url(#af-wall)"
            stroke="#84bafa"
            d="M16 50V67Q16 72 22 75L73 103Q80 107 87 103L138 75Q144 72 144 67V50Z"
          />
          <path
            fill="url(#af-face)"
            stroke="white"
            d="M22 43L73 15Q80 11 87 15L138 43Q150 50 138 57L87 85Q80 89 73 85L22 57Q10 50 22 43Z"
          />
          <path fill="none" stroke="#fff" opacity=".54" d="M23 50L80 19L137 50L80 81Z" />
          <path
            stroke="#d6ffff"
            strokeWidth="3"
            strokeLinecap="round"
            d="M30 68l1 .6M37 72l1 .6M44 76l1 .6"
          />
        </g>
      </defs>
      <use href="#af-layer" y="46" opacity=".45" />
      <use href="#af-layer" y="23" opacity=".77" />
      <use href="#af-layer" />
      <g transform="translate(80 50) scale(1 .58) rotate(-30)" fill="white">
        <path d="M-5-34Q-3-8 21-5Q-3-2-5 24Q-8-2-32-5Q-8-8-5-34M15 4Q17 16 28 17Q17 19 15 30Q13 19 2 17Q13 16 15 4" />
      </g>
    </svg>
  )
}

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
}: {
  run?: Run
  status?: string
  target?: string
}) {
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
    }, 2500)
    return () => window.clearTimeout(timer)
  }, [index, last, playing])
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
  return (
    <section className="af" aria-label="Agent orchestration">
      <div className="af-board">
        <header>
          <Workflow size={17} />
          <h2>Agent orchestration</h2>
          <span title={run?.name}>{run?.name ?? 'Guided tour'}</span>
          <button
            type="button"
            disabled={last === 0}
            onClick={() => {
              if (!playing && (cursor === null || index === last)) setCursor(0)
              setPlaying(!playing)
            }}
          >
            {playing ? <Pause /> : <Play />}
            {playing ? 'Pause replay' : cursor !== null && index < last ? 'Resume replay' : 'Replay'}
          </button>
        </header>
        <div className="af-map">
          <div className="af-wires">
            <svg viewBox="0 0 600 180" preserveAspectRatio="none" aria-hidden="true">
              {roles.map(({ name }, i) => {
                const visited = steps.slice(0, index + 1).some((s) => s.agent === name)
                const y = 30 + (i % 3) * 60
                const path = 'M0 ' + y + ' H92 C192 ' + y + ' 148 90 240 90 H300'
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
            <Core />
          </div>
          {roles.map(({ name, task, Icon, color }, i) => {
            const pos = steps.findLastIndex((s) => s.agent === name)
            const selected = role.name === name
            const seen = steps.slice(0, index + 1).some((s) => s.agent === name)
            return (
              <button
                type="button"
                key={name}
                style={{ '--agent': color } as CSSProperties}
                className="af-node"
                aria-pressed={selected}
                disabled={pos < 0}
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
                ) : (
                  <b>{'0' + (i + 1)}</b>
                )}
              </button>
            )
          })}
        </div>
      </div>
      <div className="af-detail">
        <div className="af-meta">
          <span>{!run ? 'Example workflow' : history ? 'Run replay' : status}</span>
          <div>
            <button aria-label="Previous handoff" disabled={!index} onClick={() => seek(index - 1)}>
              <ChevronLeft />
            </button>
            {index + 1} / {steps.length}
            <button aria-label="Next handoff" disabled={index === last} onClick={() => seek(index + 1)}>
              <ChevronRight />
            </button>
          </div>
        </div>
        <div className="af-copy" aria-live="polite" aria-atomic="true">
          <div key={index}>
            <h3>
              {role.name} <span>· {role.task}</span>
            </h3>
            <p title={message?.message}>{message?.message ?? role.description}</p>
            {message && (
              <time dateTime={message.at}>
                {new Date(message.at).toLocaleTimeString()} · {step.events.length}{' '}
                {step.events.length === 1 ? 'event' : 'events'}
              </time>
            )}
          </div>
        </div>
        <div className="af-bars">
          {steps.map((s, i) => (
            <button
              key={i}
              aria-label={'Handoff ' + (i + 1) + ' ' + s.agent}
              aria-current={index === i ? 'step' : undefined}
              className={i <= index ? 'seen' : ''}
              onClick={() => seek(i)}
            />
          ))}
        </div>
        <footer>
          {run && history ? (
            <button
              onClick={() => {
                setPlaying(false)
                setCursor(null)
              }}
            >
              Back to latest
            </button>
          ) : (
            <small>{run ? run.events.length + ' events' : '6 agents'}</small>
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
    </section>
  )
}
