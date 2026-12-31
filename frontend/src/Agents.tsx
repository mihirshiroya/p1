import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight } from 'lucide-react'
import { BarChart } from '@openuidev/react-ui/Charts'
import '@openuidev/react-ui/styles/charts.css'
import { Switcher } from './Controls'
import AgentFlow from './AgentFlow'
import { statuses } from './Monitor'
import type { Run } from './runTypes'
import './overview.css'

export default function Agents({ runs }: { runs: Run[] }) {
  const [runId, setRunId] = useState('')
  const selected = runs.find((r) => r.id === runId) ?? runs[0]
  return (
    <div className="agents-page">
      <h1>Agents</h1>
      <AgentFlow
        key={selected?.id}
        run={selected}
        status={selected && statuses[selected.status]}
        runs={runs}
        onRun={setRunId}
      />
      <Workload runs={runs} />
    </div>
  )
}
function Workload({ runs }: { runs: Run[] }) {
  const [metric, setMetric] = useState(0)
  const events = runs.flatMap((r) => r.events)
  const costs = runs.flatMap((r) => r.costs ?? [])
  const field = metric ? 'Calls' : 'Events'
  const data = ['Product', 'Architect', 'QA', 'Developer', 'Reviewer', 'DevOps'].map((agent) => ({
    agent,
    [field]: (metric ? costs : events).filter((e) => e.agent === agent).length,
  }))
  const total = metric ? costs.length : events.length
  return (
    <section className="workload">
      <header>
        <h2>Agent activity</h2>
        <Switcher
          label="Activity metric"
          selected={metric}
          change={setMetric}
          choices={[{ name: 'Events' }, { name: 'Calls' }]}
        />
      </header>
      {total ? (
        <>
          <div
            className="chart-frame"
            role="img"
            aria-label={field + ' by agent. ' + data.map((d) => d.agent + ' ' + d[field]).join(', ')}
          >
            <BarChart
              data={data}
              categoryKey="agent"
              condensed
              tickVariant="angled"
              maxBarWidth={28}
              height={230}
              customPalette={['#5870e9']}
              legend={false}
              grid
              internalLine={false}
              barRadius={4}
              density="compact"
            />
          </div>
          <Link className="more" to={metric ? '/usage' : '/runs'}>
            {total} {metric ? 'agent calls' : 'events'} across {runs.length}{' '}
            {runs.length === 1 ? 'run' : 'runs'}
            <ArrowUpRight />
          </Link>
        </>
      ) : (
        <p>No {field.toLowerCase()} recorded yet.</p>
      )}
    </section>
  )
}
