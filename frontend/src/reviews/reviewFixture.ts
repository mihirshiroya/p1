import type { Run } from '../runTypes'

export function reviewRun(overrides: Partial<Run> = {}): Run {
  const time = '2026-12-29T00:00:00.000Z'
  return {
    id: 'run1', projectId: 'p1', role: 'OWNER', name: 'Sprint', status: 'SPEC_REVIEW', agent: 'Product',
    brief: 'Build a task board', createdAt: time, updatedAt: time,
    spentCents: 0, budgetCents: 500, projectSpentCents: 0, events: [], costs: [],
    specs: [{
      id: 'spec1', version: 1, hash: 'abc123', createdAt: time, questions: [],
      stories: [{ id: 'US-1', title: 'Move cards', criteria: ['Cards stay in place on reload'] }],
    }],
    designs: [], decisions: [], answers: {}, evidence: null, ...overrides,
  }
}
