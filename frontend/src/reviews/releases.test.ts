import { expect, test } from 'vitest'
import { previewPath } from './Releases'
import { reviewRun } from './reviewFixture'

const evidence = {
  healthy: true, passed: true, digest: 'sha256:abc', commit: 'abc123', url: '/api/v1/runs/run1/staging',
  logs: [], branch: 'b1', diff: '', tests: [], findings: [], checks: {}, reason: '', links: [],
}

test('staging link is available only for a healthy delivered run with a commit and digest', () => {
  const delivered = reviewRun({ status: 'DELIVERED', evidence })
  expect(previewPath(delivered)).toBe(evidence.url)
  expect(previewPath({ ...delivered, status: 'STAGING' })).toBeNull()
  for (const missing of [{ healthy: false }, { passed: false }, { digest: '' }, { commit: '' }]) {
    expect(previewPath({ ...delivered, evidence: { ...evidence, ...missing } })).toBeNull()
  }
})

test('external and cross-run links never become staging links', () => {
  for (const url of ['https://example.org', 'javascript:alert(1)', '/api/v1/runs/run2/staging']) {
    expect(previewPath(reviewRun({ status: 'DELIVERED', evidence: { ...evidence, url } }))).toBeNull()
  }
})
