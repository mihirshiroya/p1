import { expect, test } from '@playwright/test'

test('overview filters, search shortcut and project navigation', async ({ page }) => {
  await page.goto('/')
  const table = page.locator('.directory-list')
  const row = table.getByRole('link').first()
  await expect(row).toBeVisible()
  const href = await row.getAttribute('href')
  const name = (await row.locator('.row div').evaluate((el) => el.firstChild?.textContent))!
  await page.getByRole('button', { name: 'Find in table' }).click()
  const filter = page.getByLabel('Filter projects')
  await filter.fill('unmatched-project-19949931')
  await expect(table).toContainText('No matching projects')
  await filter.fill(name)
  await expect(row).toHaveAttribute('href', href!)
  await page.keyboard.press('Control+k')
  const search = page.getByRole('searchbox')
  await expect(search).toBeFocused()
  await search.fill(name)
  await page
    .getByRole('dialog')
    .locator('a[href="' + href + '"]')
    .click()
  await expect(page.getByRole('heading', { name, exact: true }).first()).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('navigation toggles on desktop and mobile', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Collapse sidebar').click()
  await expect(page.locator('.rail')).toBeHidden()
  await page.getByLabel('Expand sidebar').click()
  await expect(page.locator('.rail')).toBeVisible()
  await page.setViewportSize({ width: 390, height: 800 })
  await page.getByLabel('Open navigation').click()
  await page.locator('.rail').getByText('Projects', { exact: true }).click()
  await expect(page).toHaveURL(/\/projects$/)
  await expect(page.locator('.rail')).toBeHidden()
})
