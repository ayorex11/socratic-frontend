import { ref } from 'vue'
import { api, errorMessage } from '@/api/http'
import { useAuthStore } from '@/stores/auth'

/**
 * Downloads are a paid feature. The server is the real gate (it answers 402 otherwise);
 * `canDownload` only decides whether to show the button or a lock.
 * Allowed: the owner of a deep set, or anyone with an active paid plan.
 */
export function useDownload({ toast = () => {} } = {}) {
  const auth = useAuthStore()
  const busy = ref({})

  const canDownload = (doc) => !!doc && (doc.is_owner !== false) && (!!doc.is_premium_generation || !!auth.user?.premium_user)

  const safeName = (t) => (String(t || 'study-set').replace(/[^\w\- ]+/g, '_').trim().slice(0, 80) || 'study-set') + ' - SocraSeek Q and A.docx'

  const downloadDocx = async (doc) => {
    if (busy.value[doc.id]) return
    busy.value = { ...busy.value, [doc.id]: true }
    try {
      const blob = await api.blob(`/study/${doc.id}/export`)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = safeName(doc.title)
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
    } catch (e) {
      toast(errorMessage(e, 'Could not download this study set.'), 'error')
    } finally {
      busy.value = { ...busy.value, [doc.id]: false }
    }
  }

  return { canDownload, downloadDocx, downloading: busy }
}
