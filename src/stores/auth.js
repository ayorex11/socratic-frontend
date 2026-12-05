import { defineStore } from 'pinia'
import { ref } from 'vue'
import { api, ApiError, errorMessage, onSessionExpired } from '@/api/http'
import { normalizeUser } from '@/api/adapters'

// Only a boolean hint lives in the browser ("this browser has had a session"), so anonymous
// first-time visitors do not trigger a pointless /auth/me + refresh round trip. No user data and
// no tokens are stored client-side: the session itself is in HttpOnly cookies JS cannot read.
const HINT_KEY = 'sx_session_hint'
const setHint = (on) => {
  try {
    on ? localStorage.setItem(HINT_KEY, '1') : localStorage.removeItem(HINT_KEY)
  } catch {
    /* storage unavailable (private mode): the hint is optional */
  }
}
const hasHint = () => {
  try {
    return localStorage.getItem(HINT_KEY) === '1'
  } catch {
    return true
  }
}

const fpHeaders = (fingerprint) => (fingerprint ? { 'X-Device-Fingerprint': fingerprint } : {})

export const useAuthStore = defineStore('auth', () => {
  const user = ref(null)
  const isAuthenticated = ref(false)
  const authReady = ref(false)
  const loading = ref(false)

  const setUser = (u) => {
    user.value = normalizeUser(u)
    isAuthenticated.value = !!u
    setHint(!!u)
  }
  const clearLocal = () => {
    user.value = null
    isAuthenticated.value = false
    setHint(false)
  }

  // If the API says the session is dead (refresh failed), drop local state; route guards do the rest.
  onSessionExpired(() => {
    if (isAuthenticated.value) {
      clearLocal()
      if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/login')) {
        window.location.assign('/login?session_expired=1')
      }
    }
  })

  const fail = (e, fallback) => ({
    success: false,
    error: errorMessage(e, fallback),
    code: e instanceof ApiError ? e.code : 'error',
    status: e instanceof ApiError ? e.status : 0,
  })

  const login = async (credentials, fingerprint = null) => {
    loading.value = true
    try {
      // The API accepts an e-mail address or a username in `identifier`.
      const identifier = credentials.identifier ?? credentials.email ?? credentials.username
      const data = await api.post('/auth/login', { identifier, password: credentials.password }, { headers: fpHeaders(fingerprint) })
      setUser(data.user)
      return { success: true }
    } catch (e) {
      return fail(e, 'Login failed')
    } finally {
      loading.value = false
    }
  }

  const register = async (userData) => {
    loading.value = true
    try {
      const { fingerprint, password1, password2: _ignored, ...rest } = userData
      const body = {
        email: rest.email,
        username: rest.username,
        first_name: rest.first_name || '',
        last_name: rest.last_name || '',
        password: rest.password ?? password1,
      }
      // 202: never reveals whether the address already exists. The user must verify by e-mail
      // before they can sign in, so there is no session to set here.
      const data = await api.post('/auth/register', body, { headers: fpHeaders(fingerprint) })
      return { success: true, message: data?.message }
    } catch (e) {
      return fail(e, 'Registration failed')
    } finally {
      loading.value = false
    }
  }

  const logout = async () => {
    try {
      await api.post('/auth/logout')
    } catch (e) {
      console.warn('Logout request failed; clearing local state anyway')
    }
    clearLocal()
  }

  const logoutAllDevices = async () => {
    try {
      const data = await api.post('/auth/logout-all')
      clearLocal()
      return { success: true, message: data?.message }
    } catch (e) {
      return fail(e, 'Failed to log out of all devices')
    }
  }

  const checkAuth = async () => {
    try {
      setUser(await api.get('/auth/me'))
      return true
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) clearLocal()
      return false
    }
  }

  let initPromise = null
  const initializeAuth = () => {
    // Single-flight: main.js and the router guard may both ask. api.get transparently attempts
    // one refresh on a 401, so an expired access token is invisible here.
    if (!initPromise) {
      initPromise = (async () => {
        if (hasHint()) await checkAuth()
        authReady.value = true
      })()
    }
    return initPromise
  }

  const googleAuth = async (credential, fingerprint = null) => {
    loading.value = true
    try {
      const data = await api.post('/auth/google', { credential }, { headers: fpHeaders(fingerprint) })
      setUser(data.user)
      return { success: true, isNewUser: !!data.is_new_user }
    } catch (e) {
      return fail(e, 'Google sign-in failed')
    } finally {
      loading.value = false
    }
  }

  const refreshUser = checkAuth

  return {
    user,
    isAuthenticated,
    authReady,
    loading,
    login,
    logout,
    logoutAllDevices,
    initializeAuth,
    checkAuth,
    refreshUser,
    googleAuth,
    register,
  }
})
