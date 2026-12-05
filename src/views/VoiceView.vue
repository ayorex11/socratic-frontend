<template>
  <div class="sx-page narrow">
    <router-link :to="`/sets/${id}`" class="sx-muted back">← {{ title || 'Study set' }}</router-link>

    <div v-if="loading" class="sx-card"><span class="sx-spin"></span> Loading…</div>
    <div v-else-if="error" class="sx-notice err">
      {{ error }}
      <router-link v-if="needsUpgrade" to="/pricing"> See plans</router-link>
    </div>
    <div v-else-if="!speech.supported" class="sx-notice err">
      This browser can't speak aloud. Try Chrome, Edge or Safari, or use
      <router-link :to="`/sets/${id}/study`">Study mode</router-link>.
    </div>

    <section v-else-if="phase === 'setup'" class="sx-card setup">
      <h1>Voice drill</h1>
      <p class="sx-muted">
        It reads the question, waits while you answer out loud (or in your head), then reads the answer.
        You grade yourself. Good for walking, commuting, or tired eyes.
      </p>

      <fieldset>
        <legend>Time to think</legend>
        <select v-model="think" aria-label="Time to think">
          <option value="auto">Automatic (longer answers get more time)</option>
          <option value="5">5 seconds</option>
          <option value="10">10 seconds</option>
          <option value="20">20 seconds</option>
          <option value="30">30 seconds</option>
        </select>
      </fieldset>
      <fieldset>
        <legend>Voice</legend>
        <select :value="speech.voiceURI.value" aria-label="Voice" @change="speech.setVoice($event.target.value)">
          <option value="">Default (best English voice)</option>
          <option v-for="v in speech.voices.value" :key="v.voiceURI" :value="v.voiceURI">{{ v.name }} ({{ v.lang }})</option>
        </select>
        <label class="rate">Speed {{ speech.rate.value }}×
          <input type="range" min="0.7" max="1.5" step="0.1" :value="speech.rate.value" @input="speech.setRate(Number($event.target.value))" />
        </label>
        <button class="sx-btn" @click="speech.speak('Cyber law governs the use of computer technology and the internet.')">▶ Test voice</button>
      </fieldset>
      <fieldset>
        <legend>What to practise</legend>
        <label><input v-model="scope" type="radio" value="due" /> Due and new ({{ counts.due + counts.fresh }})</label>
        <label><input v-model="scope" type="radio" value="all" /> Everything ({{ cards.length }})</label>
        <select v-model.number="size" aria-label="Session length">
          <option :value="10">10 cards</option>
          <option :value="20">20 cards</option>
          <option :value="0">All of them</option>
        </select>
      </fieldset>
      <button class="sx-btn primary big" :disabled="!pool.length" @click="start">▶ Start · {{ pool.length }} cards</button>
    </section>

    <section v-else-if="phase !== 'done' && current" class="run">
      <div class="sx-progress" aria-hidden="true"><i :style="{ width: Math.round((index / queue.length) * 100) + '%' }"></i></div>
      <p class="sx-muted small">Card {{ index + 1 }} of {{ queue.length }}</p>

      <div class="sx-card body" aria-live="polite">
        <p class="sx-topic">{{ current.topic }}</p>
        <p class="sx-q">{{ current.question }}</p>

        <div v-if="phase === 'question'" class="status">🔊 Reading the question…</div>

        <div v-else-if="phase === 'think'" class="think">
          <div class="ring" :style="{ '--p': ringPct }"><b>{{ Math.ceil(remaining) }}</b></div>
          <p class="sx-muted">Your turn — answer out loud.</p>
          <div class="sx-row">
            <button class="sx-btn" @click="paused = !paused">{{ paused ? '▶ Resume' : '⏸ Pause' }}</button>
            <button class="sx-btn" @click="extend">+10 s</button>
            <button class="sx-btn primary" @click="skipThink">I'm ready</button>
          </div>
        </div>

        <template v-else>
          <div v-if="phase === 'answer'" class="status">🔊 Reading the answer…</div>
          <AnswerText :text="current.answer" />
          <template v-if="phase === 'grade'">
            <p class="sx-muted">How did you do?</p>
            <div class="sx-row grades">
              <button class="sx-btn got" @click="submitGrade('got')"><span class="sx-kbd">1</span> Got it</button>
              <button class="sx-btn partial" @click="submitGrade('partial')"><span class="sx-kbd">2</span> Partly</button>
              <button class="sx-btn missed" @click="submitGrade('missed')"><span class="sx-kbd">3</span> Missed</button>
            </div>
            <button class="sx-btn ghost" @click="repeat">↻ Hear the answer again</button>
          </template>
        </template>
      </div>
      <div class="sx-row"><button class="sx-btn ghost" @click="stop">■ End session</button></div>
    </section>

    <section v-else-if="phase === 'done'" class="sx-card done">
      <h1>Nice work</h1>
      <div class="sx-row stats">
        <div class="sx-stat"><b>{{ result.got }}</b><span>Got it</span></div>
        <div class="sx-stat"><b>{{ result.partial }}</b><span>Partly</span></div>
        <div class="sx-stat"><b>{{ result.missed }}</b><span>Missed</span></div>
      </div>
      <p v-if="unsent" class="sx-notice err">{{ unsent }} grade(s) could not be saved. <button class="sx-btn" @click="retryFlush">Retry</button></p>
      <div class="sx-row">
        <button class="sx-btn primary" @click="phase = 'setup'">Another round</button>
        <router-link :to="`/sets/${id}/study`" class="sx-btn">Study the hard ones</router-link>
        <router-link :to="`/sets/${id}`" class="sx-btn ghost">Back to set</router-link>
      </div>
    </section>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useStudyData } from '@/composables/useStudyData'
import { useSpeech, settingsStore } from '@/composables/useSpeech'
import AnswerText from '@/components/AnswerText.vue'
import { pickCards, afterGrade, tally, speakableAnswer } from '@/study/queue'

const route = useRoute()
const id = route.params.id
const speech = useSpeech()
const { cards, title, loading, error, needsUpgrade, load, record, flush } = useStudyData(id)

const phase = ref('setup') // setup | question | think | answer | grade | done
const think = ref(settingsStore.get('sx.think', 'auto'))
const scope = ref('due')
const size = ref(20)

const queue = ref([])
const index = ref(0)
const tries = ref({})
const grades = ref({})
const remaining = ref(0)
const total = ref(1)
const paused = ref(false)
const unsent = ref(0)

let run = 0 // bumping this cancels the loop in flight
let skip = null
let gradeResolver = null
let wakeLock = null

const counts = computed(() => ({
  due: cards.value.filter((c) => !c.is_new && c.is_due).length,
  fresh: cards.value.filter((c) => c.is_new).length,
}))
const pool = computed(() => pickCards(cards.value, { scope: scope.value, limit: size.value || null }))
const current = computed(() => queue.value[index.value])
const result = computed(() => tally(grades.value))
const ringPct = computed(() => `${Math.max(0, Math.min(100, (remaining.value / total.value) * 100))}%`)

watch(think, (v) => settingsStore.set('sx.think', v))

const thinkSeconds = (card) => {
  if (think.value !== 'auto') return Number(think.value)
  const words = speakableAnswer(card.answer).split(' ').length
  return Math.round(Math.min(30, Math.max(6, 4 + words * 0.4)))
}

/** Wait `secs` (pausable). Resolves early if the student says they're ready; false if cancelled. */
const countdown = (secs, token) =>
  new Promise((resolve) => {
    total.value = secs
    remaining.value = secs
    const tick = setInterval(() => {
      if (token !== run) {
        clearInterval(tick)
        return resolve(false)
      }
      if (paused.value) return
      remaining.value -= 0.1
      if (remaining.value <= 0) {
        clearInterval(tick)
        resolve(true)
      }
    }, 100)
    skip = () => {
      clearInterval(tick)
      resolve(true)
    }
  })

const waitForGrade = () => new Promise((resolve) => (gradeResolver = resolve))

const loop = async (token) => {
  while (token === run && index.value < queue.value.length) {
    const card = queue.value[index.value]
    phase.value = 'question'
    if (!(await speech.speak(`Question ${index.value + 1}. ${card.question}`)) || token !== run) return
    phase.value = 'think'
    if (!(await countdown(thinkSeconds(card), token)) || token !== run) return
    phase.value = 'answer'
    if (!(await speech.speak(`The answer. ${speakableAnswer(card.answer)}`)) || token !== run) return
    phase.value = 'grade'
    const g = await waitForGrade()
    if (token !== run) return
    tries.value = { ...tries.value, [card.id]: (tries.value[card.id] || 0) + 1 }
    grades.value = { ...grades.value, [card.id]: g }
    record('voice', card.id, g)
    queue.value = afterGrade(queue.value, index.value, g, tries.value)
    index.value += 1
  }
  if (token === run) await finish()
}

const submitGrade = (g) => {
  const r = gradeResolver
  gradeResolver = null
  r?.(g)
}
const skipThink = () => {
  speech.cancel()
  skip?.()
}
const extend = () => {
  remaining.value += 10
  total.value = Math.max(total.value, remaining.value)
}
const repeat = () => speech.speak(`${speakableAnswer(current.value.answer)}`)

const acquireWakeLock = async () => {
  try {
    wakeLock = await navigator.wakeLock?.request('screen')
  } catch {
    /* not supported or denied: the screen may dim, the drill still works */
  }
}
const releaseWakeLock = () => {
  wakeLock?.release?.().catch(() => {})
  wakeLock = null
}

const start = () => {
  queue.value = pool.value.slice()
  index.value = 0
  tries.value = {}
  grades.value = {}
  paused.value = false
  acquireWakeLock()
  loop(++run)
}

const stop = async () => {
  run++
  speech.cancel()
  gradeResolver?.(null)
  gradeResolver = null
  await finish()
}

const finish = async () => {
  releaseWakeLock()
  phase.value = 'done'
  unsent.value = await flush()
}
const retryFlush = async () => {
  unsent.value = await flush()
}

watch(paused, (p) => (p ? speech.pause() : speech.resume()))

const onKey = (e) => {
  if (phase.value !== 'grade' || e.target.closest?.('textarea,input,select')) return
  if (e.key === '1') submitGrade('got')
  else if (e.key === '2') submitGrade('partial')
  else if (e.key === '3') submitGrade('missed')
}

onMounted(async () => {
  await load()
  window.addEventListener('keydown', onKey)
})
onUnmounted(() => {
  run++
  speech.cancel()
  releaseWakeLock()
  window.removeEventListener('keydown', onKey)
})
</script>

<style scoped>
.back { display: inline-block; margin-bottom: 14px; text-decoration: none; }
.setup, .done, .run, .body, .think { display: grid; gap: 14px; }
h1 { font-size: 1.5rem; }
fieldset { border: 0; display: grid; gap: 8px; }
legend { font-weight: 700; margin-bottom: 6px; }
select { padding: 8px 10px; border-radius: 8px; border: 1px solid var(--sx-line); font: inherit; max-width: 100%; }
.rate { display: grid; gap: 4px; }
.small { font-size: .85rem; }
.status { color: var(--sx-muted); }
.think { justify-items: center; text-align: center; }
.ring { --p: 100%; width: 110px; height: 110px; border-radius: 50%; display: grid; place-items: center; background: conic-gradient(var(--sx-blue) var(--p), var(--sx-line) 0); position: relative; }
.ring::after { content: ''; position: absolute; inset: 9px; background: #fff; border-radius: 50%; }
.ring b { position: relative; z-index: 1; font-size: 2rem; }
.grades .sx-btn { flex: 1 1 120px; justify-content: center; }
.stats { justify-content: space-around; }
</style>
