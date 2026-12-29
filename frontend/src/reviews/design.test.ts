import { expect, test } from 'vitest'
import { layout } from './Design'

const task = (id: string, dependsOn: string[] = []) => ({ id, dependsOn, title: id, storyId: 'US-1' })

test('parallel tasks share a row and precede a dependent task even with unordered input', () => {
  const graph = layout([task('D', ['B', 'C']), task('C', ['A']), task('B', ['A']), task('A')])!
  const pos = (id: string) => graph.find(node => node.id === id)!.position
  expect(pos('B').y).toBe(pos('C').y)
  expect(pos('B').x).not.toBe(pos('C').x)
  expect(pos('D').y).toBeGreaterThan(pos('C').y)
  expect(pos('A').y).toBeLessThan(pos('B').y)
})

test('unrenderable plans fail closed instead of looping', () => {
  expect(layout([task('A', ['B']), task('B', ['A'])])).toBeNull()
  expect(layout([task('A', ['missing'])])).toBeNull()
})
