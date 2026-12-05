import { ref, onUnmounted } from 'vue'

/**
 * Text-to-speech through the browser's own speech engine (Web Speech API): free, instant, no
 * server round trip and nothing to store. Long text is spoken sentence by sentence because
 * Chrome silently stops utterances that run past ~15 seconds.
 */
const store = {
  get(k, d) {
    try {
      const v = localStorage.getItem(k)
      return v == null ? d : JSON.parse(v)
    } catch {
      return d
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(k, JSON.stringify(v))
    } catch {
      /* private mode: the setting just won't persist */
    }
  },
}

function sentences(text, max = 180) {
  const parts = String(text).match(/[^.!?;:]+[.!?;:]?/g) || [String(text)]
  const out = []
  let cur = ''
  for (const p of parts) {
    if ((cur + p).length > max && cur) {
      out.push(cur.trim())
      cur = ''
    }
    cur += p
  }
  if (cur.trim()) out.push(cur.trim())
  return out
}

export function useSpeech() {
  const supported = typeof window !== 'undefined' && 'speechSynthesis' in window
  const voices = ref([])
  const voiceURI = ref(store.get('sx.voice', ''))
  const rate = ref(store.get('sx.rate', 1))
  let gen = 0

  const loadVoices = () => {
    if (!supported) return
    const all = window.speechSynthesis.getVoices()
    // English voices first (en-NG, en-GB, en-US...), then the rest.
    voices.value = [...all].sort((a, b) => Number(b.lang.startsWith('en')) - Number(a.lang.startsWith('en')))
  }
  if (supported) {
    loadVoices()
    window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices)
  }

  const pickVoice = () =>
    voices.value.find((v) => v.voiceURI === voiceURI.value) ||
    voices.value.find((v) => v.lang === 'en-NG') ||
    voices.value.find((v) => v.lang.startsWith('en') && v.localService) ||
    voices.value.find((v) => v.lang.startsWith('en')) ||
    null

  const setVoice = (uri) => {
    voiceURI.value = uri
    store.set('sx.voice', uri)
  }
  const setRate = (r) => {
    rate.value = r
    store.set('sx.rate', r)
  }

  /** Resolves `true` when finished, `false` when cancelled. */
  const speak = (text) =>
    new Promise((resolve) => {
      if (!supported) return resolve(false)
      const myGen = ++gen
      window.speechSynthesis.cancel()
      const chunks = sentences(text)
      const next = (i) => {
        if (myGen !== gen) return resolve(false)
        if (i >= chunks.length) return resolve(true)
        const u = new SpeechSynthesisUtterance(chunks[i])
        const v = pickVoice()
        if (v) {
          u.voice = v
          u.lang = v.lang
        }
        u.rate = rate.value
        u.onend = () => next(i + 1)
        u.onerror = () => resolve(myGen === gen && false)
        window.speechSynthesis.speak(u)
      }
      next(0)
    })

  const cancel = () => {
    gen++
    if (supported) window.speechSynthesis.cancel()
  }
  const pause = () => supported && window.speechSynthesis.pause()
  const resume = () => supported && window.speechSynthesis.resume()

  onUnmounted(() => {
    cancel()
    if (supported) window.speechSynthesis.removeEventListener?.('voiceschanged', loadVoices)
  })

  return { supported, voices, voiceURI, rate, setVoice, setRate, speak, cancel, pause, resume }
}

export { store as settingsStore }
