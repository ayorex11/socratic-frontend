/**
 * The one place that talks to the backend.
 *
 *  - Sends the HttpOnly session cookies (credentials: 'include'); no token ever touches JS.
 *  - On a 401 it tries ONE shared refresh (so ten parallel requests cause one refresh call),
 *    then replays the request once. If the refresh fails the session is over.
 *  - Normalises errors to ApiError { status, code, message } using the backend's
 *    { error: { code, message } } shape, so views never parse error bodies themselves.
 */
import { API_URL } from '@/config'

export class ApiError extends Error {
  constructor(status, code, message) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

const NO_REFRESH = [
  '/auth/login',
  '/auth/register',
  '/auth/refresh',
  '/auth/google',
  '/auth/logout',
  '/auth/verify-email',
  '/auth/resend-verification',
  '/auth/password/forgot',
  '/auth/password/reset',
]

let refreshInFlight = null
let sessionExpiredHandler = null

/** The auth store registers a callback so a dead session clears state and redirects. */
export function onSessionExpired(fn) {
  sessionExpiredHandler = fn
}

export function refreshSession() {
  if (!refreshInFlight) {
    refreshInFlight = fetch(`${API_URL}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: { Accept: 'application/json' },
    })
      .then((r) => r.ok)
      .catch(() => false)
      .finally(() => {
        refreshInFlight = null
      })
  }
  return refreshInFlight
}

async function parse(res) {
  if (res.status === 204) return null
  const type = res.headers.get('content-type') || ''
  if (type.includes('application/json')) {
    try {
      return await res.json()
    } catch {
      return null
    }
  }
  return null
}

export async function request(path, { method = 'GET', json, body, headers = {}, signal, as, _retried = false } = {}) {
  const h = { Accept: as === 'blob' ? '*/*' : 'application/json', ...headers }
  let payload = body
  if (json !== undefined) {
    h['Content-Type'] = 'application/json'
    payload = JSON.stringify(json)
  }

  let res
  try {
    res = await fetch(`${API_URL}${path}`, { method, headers: h, body: payload, credentials: 'include', signal })
  } catch (e) {
    if (e?.name === 'AbortError') throw e
    throw new ApiError(0, 'network', 'Network error. Check your connection and try again.')
  }

  if (res.status === 401 && !_retried && !NO_REFRESH.some((p) => path.startsWith(p))) {
    if (await refreshSession()) {
      return request(path, { method, json, body, headers, signal, as, _retried: true })
    }
    if (sessionExpiredHandler) sessionExpiredHandler()
  }

  if (as === 'blob' && res.ok) return res.blob()
  const data = await parse(res)
  if (!res.ok) {
    const err = data?.error
    throw new ApiError(res.status, err?.code || 'error', err?.message || `Request failed (${res.status})`)
  }
  return data
}

export const api = {
  get: (path, opts) => request(path, { ...opts, method: 'GET' }),
  post: (path, json, opts) => request(path, { ...opts, method: 'POST', json }),
  patch: (path, json, opts) => request(path, { ...opts, method: 'PATCH', json }),
  del: (path, opts) => request(path, { ...opts, method: 'DELETE' }),
  blob: (path, opts) => request(path, { ...opts, method: 'GET', as: 'blob' }),
  upload: (path, formData, opts) => request(path, { ...opts, method: 'POST', body: formData }),
}

/** Turn a caught error into a message that is safe to show. */
export function errorMessage(e, fallback = 'Something went wrong. Please try again.') {
  if (e instanceof ApiError) return e.message || fallback
  return fallback
}
