import { execFileSync } from 'node:child_process'
import { expect, test } from '@playwright/test'

test('create, pause, resume, approve both revisions and inspect delivery', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const me = await page.request.get('/api/v1/me')
  expect(await me.json(), 'Use a local instance with offline templates').toMatchObject({
    local: true,
    offline: true,
  })
  await page.goto('/')
  const example = process.env.DEVFORGE_EXAMPLE
  if (example) {
    await page.goto('/projects')
    await page.locator('.project-head').getByText(example, { exact: true }).first().click()
  } else {
    await page.getByRole('button', { name: 'New project' }).first().click()
    await page.getByLabel('Project name').fill('Sprint board')
    await page.getByLabel('Project brief').fill('A Kanban task board with editors and viewers.')
    await page.getByRole('dialog').getByRole('button', { name: 'Create project' }).click()
  }
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const tab = (name: string) => page.locator('.tabs').getByText(name, { exact: true })
  await page.getByRole('button', { name: /^(Start|New) run$/ }).click()
  await button('Pause').click()
  await expect(button('Resume')).toBeVisible()
  await page.reload()
  await button('Resume').click()
  await tab('Requirements').click()
  await button('Approve requirements').click()
  await tab('Design').click()
  await button('Approve design').click()
  await tab('Run monitor').click()
  await expect(page.locator('.run-controls .badge')).toHaveText(/Delivered|Failed/, { timeout: 240000 })
  await expect(page.locator('.run-controls .badge')).toHaveText('Delivered')
  await tab('Code & evidence').click()
  await expect(page.getByText('US-1', { exact: false }).first()).toBeVisible()
  await tab('Releases').click()
  const popup = page.waitForEvent('popup')
  await page.getByRole('link', { name: 'Open staging' }).click()
  await expect((await popup).getByText(/read-only staging preview/i)).toBeVisible()
  const zip = page.getByRole('link', { name: 'Download ZIP' })
  await expect(zip).toHaveAttribute('href', /\/api\/v1\/runs\/[a-z0-9-]+\/archive$/)
  const download = page.waitForEvent('download')
  await zip.click()
  const archive = await (await download).path()
  const manifest = JSON.parse(
    execFileSync(
      'python3',
      [
        '-c',
        `
import json,sys,zipfile
with zipfile.ZipFile(sys.argv[1]) as z:
    assert z.testzip() is None
    assert {'branch.bundle','release.sig','public.pem','README.md','sbom.json','criteria.json'} <= set(z.namelist())
    results=json.loads(z.read('test-report.json'))
    release=json.loads(z.read('release.json'))
    assert release['commit']==results['commit'] and release['digest']==results['digest']
    assert results['tests'] and all(t['status']=='PASSED' for t in results['tests'])
    print(json.dumps(release))
`,
        archive,
      ],
      { encoding: 'utf8' }
    )
  )
  expect(manifest.digest).toMatch(/^sha256:[a-f0-9]{64}$/)
  expect(errors).toEqual([])
})
