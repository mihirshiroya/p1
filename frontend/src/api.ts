export async function api<T>(
  path: string,
  body?: unknown,
  method = body === undefined ? 'GET' : 'POST',
  headers: Record<string, string> = {}
): Promise<T> {
  const response = await fetch('/api/v1' + path, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-DevForge': 'dashboard', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (response.status === 401) {
    location.assign('/oauth2/authorization/devforge')
    throw new Error('Sign in required')
  }
  const payload = response.status === 204 ? null : await response.json().catch(() => null)
  if (!response.ok)
    throw new Error(payload?.detail || payload?.message || 'Request failed (' + response.status + ')')
  return payload as T
}
