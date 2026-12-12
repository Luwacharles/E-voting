const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:8787').replace(/\/+$/, '')

export class ApiError extends Error {
  constructor(message, status) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

function csrfToken() {
  const cookie = document.cookie.split('; ').find((part) => part.startsWith('__Host-acusa_csrf='))
  return cookie ? decodeURIComponent(cookie.slice('__Host-acusa_csrf='.length)) : ''
}

export async function apiRequest(path, options = {}) {
  const method = options.method || 'GET'
  const headers = new Headers(options.headers || {})
  const request = { method, headers, credentials: 'include' }
  if (options.body !== undefined) {
    headers.set('Content-Type', 'application/json')
    request.body = JSON.stringify(options.body)
  }
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method) && !options.bootstrap) {
    const token = csrfToken()
    if (token) headers.set('X-CSRF-Token', token)
  }

  const response = await fetch(`${API_URL}${path}`, request)
  const result = response.status === 204 ? null : await response.json()
  if (!response.ok) {
    throw new ApiError(result?.error || 'The request could not be completed.', response.status)
  }
  return result
}
