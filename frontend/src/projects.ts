import type { components } from './contract'
import { useQuery } from '@tanstack/react-query'
import { api } from './api'
export type Project = components['schemas']['Project']
export type Me = components['schemas']['Me']
export function useData<T>(path: string, poll = false) {
  return useQuery({
    queryKey: [path],
    queryFn: () => api<T>(path),
    refetchInterval: poll ? 4000 : false,
  })
}
export const money = (amount: number) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: amount % 100 ? 2 : 0,
  }).format(amount / 100)
export function ago(date: string) {
  const m = Math.max(0, Math.floor((Date.now() - Date.parse(date)) / 60000))
  return m < 1
    ? 'Just now'
    : m < 60
      ? m + 'm ago'
      : m < 1440
        ? Math.floor(m / 60) + 'h ago'
        : Math.floor(m / 1440) + 'd ago'
}
export function canEdit(p: Project) {
  return ['OWNER', 'MAINTAINER'].includes(p.role)
}
