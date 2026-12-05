import { ref, computed } from 'vue'
import { api, errorMessage, ApiError } from '@/api/http'

/**
 * Loads a study set's cards (with this user's progress) and records self-graded recall.
 * Grades are posted as they happen; any that fail are kept and retried by `flush`.
 */
export function useStudyData(docId) {
  const cards = ref([])
  const title = ref('')
  const loading = ref(true)
  const error = ref('')
  const needsUpgrade = ref(false)
  let pending = []

  const topics = computed(() => {
    const seen = []
    for (const c of cards.value) if (!seen.includes(c.topic)) seen.push(c.topic)
    return seen
  })

  const load = async () => {
    loading.value = true
    error.value = ''
    try {
      const data = await api.get(`/study/${docId}/cards`)
      cards.value = data.cards
      title.value = data.title
    } catch (e) {
      needsUpgrade.value = e instanceof ApiError && e.status === 402
      error.value =
        e instanceof ApiError && e.status === 404
          ? 'This study set was not found.'
          : errorMessage(e, 'Could not load this study set.')
    } finally {
      loading.value = false
    }
  }

  const post = (mode, grades) => api.post(`/study/${docId}/reviews`, { mode, grades })

  /** Fire-and-forget for study/voice. Failures are queued, never block the session. */
  const record = async (mode, cardId, grade) => {
    try {
      await post(mode, [{ card_id: cardId, grade }])
    } catch {
      pending.push({ mode, card_id: cardId, grade })
    }
  }

  /** Retry anything that failed. Returns how many are still unsent. */
  const flush = async () => {
    const list = pending
    pending = []
    for (const mode of ['study', 'voice']) {
      const items = list.filter((p) => p.mode === mode).map(({ card_id, grade }) => ({ card_id, grade }))
      if (!items.length) continue
      try {
        await post(mode, items)
      } catch {
        pending.push(...items.map((i) => ({ ...i, mode })))
      }
    }
    return pending.length
  }

  /** A test is submitted once, at the end, and returns the scored attempt. */
  const submitTest = async (grades) =>
    (await post('test', Object.entries(grades).map(([id, grade]) => ({ card_id: Number(id), grade })))).test

  return { cards, title, topics, loading, error, needsUpgrade, load, record, flush, submitTest }
}
