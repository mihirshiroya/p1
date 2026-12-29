import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { expect, test } from 'vitest'
import Requirements from './Requirements'
import { reviewRun } from './reviewFixture'
import type { Run } from '../runTypes'

function render(run: Run) {
  return renderToStaticMarkup(createElement(MemoryRouter, {}, createElement(Requirements, { run, refresh: () => {} })))
}

test.each([
  ['OWNER', true, true], ['REVIEWER', true, false],
  ['MAINTAINER', false, true], ['VIEWER', false, false],
] as const)('%s sees only permitted controls', (role, approve, edit) => {
  const html = render(reviewRun({ role }))
  expect(html.includes('Approve requirements')).toBe(approve)
  expect(html.includes('Request changes')).toBe(approve)
  expect(html.includes('Edit stories')).toBe(edit)
})

test('questions block approval and only editors can reply', () => {
  const run = reviewRun({ status: 'WAITING_FOR_ANSWER' })
  run.specs[0].questions.push({ id: 'q1', text: 'Are guest users allowed?' })
  expect(render(run)).toContain('Submit answer')
  expect(render(run)).not.toContain('Approve requirements')
  expect(render({ ...run, role: 'REVIEWER' })).not.toContain('Submit answer')
})

test('latest revision wins regardless of response order, and model text is escaped', () => {
  const run = reviewRun()
  run.specs.unshift({ ...run.specs[0], version: 2, id: 'spec2', stories: [
    { id: 'US-1', title: '<script>alert(1)</script>', criteria: ['New criterion'] },
  ] })
  const html = render(run)
  expect(html).toContain('Compare with v1')
  expect(html).toContain('New criterion')
  expect(html).not.toContain('Cards stay in place')
  expect(html).not.toContain('<script>')
})

test('a recorded decision is displayed instead of another approval request', () => {
  const run = reviewRun({ status: 'DRAFT' })
  run.decisions.push({ revisionId: 'spec1', by: 'Riley', at: run.updatedAt, approved: true, comment: '', hash: 'abc123' })
  const html = render(run)
  expect(html).toContain('Riley')
  expect(html).toContain('Approved')
  expect(html).not.toContain('Approve requirements')
})
