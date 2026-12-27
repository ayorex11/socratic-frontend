import { ref, computed, watch, onUnmounted } from 'vue'
import { api, errorMessage, ApiError } from '@/api/http'
import { normalizeDocument } from '@/api/adapters'
import { useProcessingSSE } from './useProcessingSSE'

/**
 * The user's study sets: list, live progress (SSE with a polling fallback), delete and sharing.
 * `toast(message, type)` is supplied by the page.
 */
export function useDocuments({ toast = () => {} } = {}) {
  const documents = ref([])
  const loading = ref(true)
  const error = ref('')

  const { isConnected: sseConnected, connectToAllDocuments, disconnect: disconnectSSE } = useProcessingSSE()

  const isActive = (d) => d.status === 'PROCESSING' || d.status === 'PENDING'
  const processingCount = computed(() => documents.value.filter(isActive).length)

  const fetchDocuments = async ({ quiet = false } = {}) => {
    try {
      if (!quiet) loading.value = true
      const all = []
      let before = null
      for (let page = 0; page < 20; page++) {
        const qs = new URLSearchParams({ limit: '100' })
        if (before) qs.set('before', before)
        const data = await api.get(`/documents?${qs}`)
        all.push(...data.items)
        before = data.next_before
        if (!before) break
      }
      const prev = new Map(documents.value.map((d) => [d.id, d]))
      documents.value = all.map((d) => {
        const n = normalizeDocument(d)
        const old = prev.get(n.id)
        if (old && isActive(old) && n.status === 'COMPLETED') toast(`"${n.title}" is ready to study!`, 'success')
        return n
      })
      error.value = ''
    } catch (e) {
      if (!quiet) {
        error.value = errorMessage(e, 'Could not load your study sets. Please try again.')
        toast(error.value, 'error')
      }
    } finally {
      loading.value = false
    }
  }

  const isTerminal = (u) => u.status === 'COMPLETED' || u.status === 'FAILED'
  const applyUpdate = (update) => {
    // A finishing set keeps its "processing" look until refreshOne has the real card count, so the
    // dashboard never shows a finished set with 0 questions.
    const u = isTerminal(update) ? { ...update, status: undefined } : update
    const clean = Object.fromEntries(Object.entries(u).filter(([, v]) => v !== undefined))
    documents.value = documents.value.map((d) => (d.id === update.id ? { ...d, ...clean } : d))
  }

  // A finished/failed set is re-read so the card count and timings are exact.
  const refreshOne = async (id, terminal = null) => {
    try {
      const fresh = normalizeDocument(await api.get(`/documents/${id}`))
      const old = documents.value.find((d) => d.id === id)
      documents.value = documents.value.map((d) => (d.id === id ? { ...d, ...fresh } : d))
      if (fresh.status === 'COMPLETED' && old && old.status !== 'COMPLETED') {
        toast(`"${fresh.title}" is ready to study!`, 'success')
      } else if (fresh.status === 'FAILED') {
        toast(`"${fresh.title}" failed: ${fresh.error_message || 'please try again'}`, 'error')
      }
    } catch {
      // Could not re-read the set: show the final status anyway; the next list refresh fixes the count.
      if (terminal) documents.value = documents.value.map((d) => (d.id === id ? { ...d, ...terminal } : d))
    }
  }

  let pollTimer = null
  const stopPolling = () => {
    clearInterval(pollTimer)
    pollTimer = null
  }
  const startPolling = () => {
    if (!pollTimer) pollTimer = setInterval(() => fetchDocuments({ quiet: true }), 5000)
  }

  const startLive = () => {
    if (sseConnected.value) return
    connectToAllDocuments(
      ({ updates }) => updates.forEach(applyUpdate),
      (terminal) => refreshOne(terminal.id, terminal),
      () => startPolling(),
    )
  }

  watch(processingCount, (n) => {
    if (n > 0) startLive()
    else {
      disconnectSSE()
      stopPolling()
    }
  })

  const remove = async (id) => {
    try {
      await api.del(`/documents/${id}`)
      documents.value = documents.value.filter((d) => d.id !== id)
      toast('Study set deleted', 'success')
      return true
    } catch (e) {
      toast(errorMessage(e, 'Failed to delete'), 'error')
      if (e instanceof ApiError && e.status === 404) await fetchDocuments({ quiet: true })
      return false
    }
  }

  const setVisibility = async (id, isPublic) => {
    try {
      await api.patch(`/documents/${id}/visibility`, { is_public: isPublic })
      documents.value = documents.value.map((d) => (d.id === id ? { ...d, is_public: isPublic } : d))
      toast(isPublic ? 'Shared with the community' : 'Now private', 'success')
    } catch (e) {
      toast(errorMessage(e, 'Could not change visibility'), 'error')
    }
  }

  onUnmounted(() => {
    disconnectSSE()
    stopPolling()
  })

  return { documents, loading, error, processingCount, sseConnected, fetchDocuments, remove, setVisibility }
}
