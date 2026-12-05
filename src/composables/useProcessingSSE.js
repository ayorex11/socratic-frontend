import { ref, onUnmounted } from 'vue'
import { API_URL } from '@/config'
import { normalizeProgress } from '@/api/adapters'

/**
 * Live processing progress over Server-Sent Events.
 *
 * Auth is the HttpOnly session cookie, so the browser's native EventSource works
 * (withCredentials). The browser reconnects by itself; the server sends a DB snapshot on every
 * (re)connect, so a dropped connection never leaves the UI stale.
 *
 * Server events:  `progress`  { doc_id, status, stage, progress, message }
 *                 `timeout`   the server recycles long-lived streams; we just reconnect.
 */
export function useProcessingSSE() {
  const eventSource = ref(null)
  const isConnected = ref(false)
  const error = ref(null)

  const disconnect = () => {
    if (eventSource.value) {
      eventSource.value.close()
      eventSource.value = null
    }
    isConnected.value = false
  }

  const open = (path, onUpdate, onTerminal, onError) => {
    disconnect()
    const es = new EventSource(`${API_URL}${path}`, { withCredentials: true })
    eventSource.value = es

    es.onopen = () => {
      isConnected.value = true
      error.value = null
    }

    es.addEventListener('progress', (event) => {
      try {
        const update = normalizeProgress(JSON.parse(event.data))
        // Same shape the views already consumed: { updates: [ {id, status, ...} ] }
        onUpdate?.({ updates: [update] })
        if (update.status === 'COMPLETED' || update.status === 'FAILED') onTerminal?.(update)
      } catch (e) {
        error.value = 'Malformed progress event'
      }
    })

    es.addEventListener('timeout', () => {
      // Server asked us to reconnect; EventSource does that automatically.
    })

    es.onerror = () => {
      // readyState CLOSED means the browser gave up (e.g. 401/403): do not loop forever.
      isConnected.value = false
      error.value = 'Connection error'
      if (es.readyState === EventSource.CLOSED) {
        onError?.({ error: 'Live updates disconnected' })
      }
    }
  }

  const connectToDocument = (documentId, onUpdate, onTerminal, onError) =>
    open(`/documents/${documentId}/events`, onUpdate, onTerminal, onError)

  const connectToAllDocuments = (onUpdate, onTerminal, onError) =>
    open('/documents/events', onUpdate, onTerminal, onError)

  onUnmounted(disconnect)

  return { eventSource, isConnected, error, connectToDocument, connectToAllDocuments, disconnect }
}
