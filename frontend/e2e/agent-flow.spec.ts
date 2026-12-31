import { test, expect } from '@playwright/test'

test('replay follows repeated handoffs and opens the recorded run without changing it', async ({
  page,
}) => {
  const agents = ['Product', 'Architect', 'QA', 'Developer', 'QA', 'Reviewer', 'DevOps']
  const events = agents.map((agent, id) => ({
    agent,
    id,
    message: 'Recorded event ' + id,
    at: '2026-01-01T00:00:00Z',
    status: 'BUILDING',
  }))
  const writes: string[] = []
  page.on('request', (r) => {
    if (r.url().includes('/api/') && r.method() !== 'GET') writes.push(r.method())
  })
  await page.route('**/api/v1/runs', (route) =>
    route.fulfill({
      json: [
        {
          id: 'recorded',
          projectId: 'example-1',
          name: 'TaskFlow',
          agent: 'DevOps',
          status: 'DELIVERED',
          events,
          updatedAt: events[0].at,
          spentCents: 10,
        },
      ],
    })
  )
  await page.goto('/')
  const map = page.getByRole('region', { name: 'Agent orchestration' })
  const click = (name: string) => map.getByRole('button', { name, exact: true }).click()
  await expect(map).toContainText('Recorded event 6')
  await click('Replay')
  await expect(map).toContainText('Recorded event 0')
  await expect(map).toContainText('Recorded event 1')
  await click('Pause replay')
  await click('Handoff 3 QA')
  await expect(map).toContainText('Recorded event 2')
  await click('Next handoff')
  await expect(map).toContainText('Recorded event 3')
  await click('Next handoff')
  await expect(map).toContainText('Recorded event 4')
  await expect(map.getByRole('link')).toHaveAttribute(
    'href',
    '/projects/example-1/evidence?run=recorded'
  )
  await click('Back to latest')
  await expect(map).toContainText('Recorded event 6')
  await expect(map.getByRole('link')).toHaveAttribute('href', '/projects/example-1/monitor?run=recorded')
  expect(writes).toEqual([])
})

test('empty workspace presents an example and supports reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/api/v1/runs', (route) => route.fulfill({ json: [] }))
  await page.goto('/')
  const map = page.getByRole('region', { name: 'Agent orchestration' })
  await expect(map).toContainText('Example workflow')
  await map
    .getByRole('button', { name: /Architect/ })
    .first()
    .click()
  await expect(map).toContainText('Plans the data model')
  await expect(map.locator('.focused .af-pulse')).toHaveCSS('animation-name', 'none')
  for (const width of [1366, 970, 820, 390, 320]) {
    await page.setViewportSize({ width, height: 840 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
  }
})
