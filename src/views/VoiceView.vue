<template>
  <div class="sx-page narrow">
    <div v-if="loading" class="sx-card"><span class="sx-spin"></span> Loading…</div>
    <div v-else-if="error" class="sx-notice err">
      {{ error }}
      <router-link v-if="needsUpgrade" to="/pricing"> See plans</router-link>
    </div>
    <div v-else-if="!speech.supported" class="sx-notice err">
      This browser can't speak aloud. Try Chrome, Edge or Safari, or use
      <router-link :to="`/sets/${id}/study`">Study mode</router-link>.
    </div>

    <!-- setup -->
    <template v-else-if="phase === 'setup'">
      <router-link :to="`/sets/${id}`" class="sx-back"><ArrowLeft :size="20" /> {{ title || 'Study set' }}</router-link>
      <header class="intro">
        <h1>Voice drill</h1>
        <p class="sx-muted">It reads the question, waits while you answer out loud (or in your head), then reads the answer. You grade yourself. Good for walking, commuting, or tired eyes.</p>
      </header>

      <div class="sx-card block">
        <div class="sx-field">
          <span class="lab">What to practise</span>
          <div class="sx-seg" role="group" aria-label="What to practise">
            <button type="button" :class="{ on: scope === 'due' }" @click="scope = 'due'">Due and new ({{ counts.due + counts.fresh }})</button>
            <button type="button" :class="{ on: scope === 'all' }" @click="scope = 'all'">Everything ({{ cards.length }})</button>
          </div>
        </div>
        <div class="sx-field">
          <span class="lab">Session length</span>
          <div class="sx-seg" role="group" aria-label="Session length">
            <button v-for="o in sizes" :key="o.v" type="button" :class="{ on: size === o.v }" @click="size = o.v">{{ o.label }}</button>
          </div>
        </div>
        <div class="sx-field">
          <label class="lab" for="think">Time to think</label>
          <select id="think" v-model="think" class="sx-select">
            <option value="auto">Automatic (longer answers get more time)</option>
            <option value="5">5 seconds</option>
            <option value="10">10 seconds</option>
            <option value="20">20 seconds</option>
            <option value="30">30 seconds</option>
          </select>
        </div>
        <div class="sx-field">
          <label class="lab" for="voice">Voice</label>
          <select id="voice" class="sx-select" :value="speech.voiceURI.value" @change="speech.setVoice($event.target.value)">
            <option value="">Default (best English voice)</option>
            <option v-for="v in speech.voices.value" :key="v.voiceURI" :value="v.voiceURI">{{ v.name }} ({{ v.lang }})</option>
          </select>
          <label class="rate">Speed {{ speech.rate.value }}×
            <input type="range" min="0.7" max="1.5" step="0.1" :value="speech.rate.value" @input="speech.setRate(Number($event.target.value))" />
          </label>
          <button class="sx-btn well sm" style="justify-self: start" @click="speech.speak('Cyber law governs the use of computer technology and the internet.')"><Play :size="18" /> Test voice</button>
        </div>
      </div>

      <div class="startbar">
        <div class="inner">
          <div class="sum">
            <strong>{{ pool.length }} {{ pool.length === 1 ? 'card' : 'cards' }}</strong>
            <span class="sx-muted">Voice drill · {{ scope === 'due' ? 'due first' : 'everything' }}</span>
          </div>
          <button class="sx-btn primary big" :disabled="!pool.length" @click="start"><Play :size="20" /> Start voice drill</button>
        </div>
      </div>
    </template>

    <!-- drill -->
    <template v-else-if="phase !== 'done' && current">
      <div class="sx-top">
        <button class="sx-back" @click="stop"><ArrowLeft :size="20" /> {{ title || 'Study set' }}</button>
        <span>Voice drill · {{ index + 1 }} of {{ queue.length }}</span>
      </div>
      <div class="sx-progress"><i :style="{ width: Math.max(3, Math.round((index / queue.length) * 100)) + '%' }"></i></div>

      <div class="sx-card body" aria-live="polite">
        <div class="chiprow">
          <span class="pill">
            <Volume2 v-if="phase === 'question' || phase === 'answer'" :size="18" />
            <Mic v-else-if="phase === 'think'" :size="18" />
            <CircleCheck v-else :size="18" />
            {{ phase === 'question' ? 'Reading the question…' : phase === 'think' ? 'Speak your answer aloud' : phase === 'answer' ? 'Reading the answer…' : 'Check yourself' }}
          </span>
        </div>

        <div v-if="phase === 'think'" class="ringwrap">
          <svg class="ring" viewBox="0 0 176 176" role="img" :aria-label="`${Math.ceil(remaining)} seconds remaining`">
            <circle cx="88" cy="88" r="80" class="track" />
            <circle cx="88" cy="88" r="80" class="arc" :stroke-dasharray="CIRC" :stroke-dashoffset="CIRC * (1 - ringFrac)" />
          </svg>
          <div class="clock"><b>{{ clock }}</b><span>remaining</span></div>
        </div>

        <div class="qblock">
          <p class="sx-topic">{{ current.topic }}</p>
          <h1 class="sx-q">{{ current.question }}</h1>
        </div>

        <template v-if="phase === 'answer' || phase === 'grade'">
          <div class="reveal">
            <span class="sx-label" style="color: var(--sx-primary-ink)">Answer</span>
            <AnswerText :text="current.answer" class="flat" />
          </div>
        </template>
      </div>

      <div v-if="phase === 'think'" class="ctrls">
        <button class="sx-btn big" @click="paused = !paused"><component :is="paused ? Play : Pause" :size="20" /> {{ paused ? 'Resume' : 'Pause' }}</button>
        <button class="sx-btn big" @click="extend"><TimerReset :size="20" /> +10 s</button>
        <button class="sx-btn primary big ready" @click="skipThink"><CircleCheck :size="20" /> I'm ready</button>
      </div>
      <template v-else-if="phase === 'grade'">
        <div class="howdid"><span class="sx-muted">How did you do?</span><button class="sx-link" @click="repeat">Hear the answer again</button></div>
        <div class="sx-grades">
          <button class="sx-btn got" @click="submitGrade('got')"><span class="num">1</span> Got it</button>
          <button class="sx-btn partial" @click="submitGrade('partial')"><span class="num">2</span> Partly</button>
          <button class="sx-btn missed" @click="submitGrade('missed')"><span class="num">3</span> Missed</button>
        </div>
      </template>

      <div class="foot"><button class="sx-endlink" @click="stop"><CircleStop :size="20" /> End voice drill</button></div>
    </template>

    <!-- done -->
    <template v-else-if="phase === 'done'">
      <router-link :to="`/sets/${id}`" class="sx-back"><ArrowLeft :size="20" /> {{ title || 'Study set' }}</router-link>
      <div class="sx-card block done first">
        <p class="sx-label">Voice drill complete</p>
        <h1 class="sx-q">Nice work</h1>
        <div class="sx-tiles">
          <div class="sx-tile got"><b>{{ result.got }}</b><span>Got it</span></div>
          <div class="sx-tile"><b>{{ result.partial }}</b><span>Partly</span></div>
          <div class="sx-tile missed"><b>{{ result.missed }}</b><span>Missed</span></div>
        </div>
        <p v-if="unsent" class="sx-notice err">{{ unsent }} grade(s) could not be saved. <button class="sx-link" @click="retryFlush">Retry</button></p>
      </div>
      <div class="sx-row endrow">
        <button class="sx-btn primary big" @click="phase = 'setup'">Another round</button>
        <router-link :to="`/sets/${id}/study`" class="sx-btn big">Study the hard ones</router-link>
        <router-link :to="`/sets/${id}`" class="sx-btn big"><ArrowLeft :size="20" /> Back to deck</router-link>
      </div>
    </template>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useStudyData } from '@/composables/useStudyData'
import { useSpeech, settingsStore } from '@/composables/useSpeech'
import { ArrowLeft, Play, Pause, Mic, Volume2, CircleCheck, CircleStop, TimerReset } from 'lucide-vue-next'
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
const sizes = [
  { v: 10, label: '10 cards' },
  { v: 20, label: '20 cards' },
  { v: 30, label: '30 cards' },
  { v: 0, label: 'All' },
]
const CIRC = 2 * Math.PI * 80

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
const ringFrac = computed(() => Math.max(0, Math.min(1, remaining.value / (total.value || 1))))
const clock = computed(() => {
  const s = Math.max(0, Math.ceil(remaining.value))
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
})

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
.intro { margin: 16px 0 24px; }
.intro h1 { font-size: 24px; line-height: 34px; font-weight: 600; }
.intro p { margin-top: 4px; }
.block { margin-bottom: 24px; }
.block.first { margin-top: 16px; }
.rate { display: grid; gap: 4px; font-size: 14px; color: var(--sx-muted); }
.rate input { accent-color: var(--sx-primary); }
.body { display: grid; gap: 20px; justify-items: center; text-align: center; margin-bottom: 24px; }
.body .sx-q { margin: 0; }
.chiprow { display: flex; justify-content: center; }
.pill { display: inline-flex; align-items: center; gap: 8px; background: var(--sx-well); color: var(--sx-muted); border-radius: 999px; padding: 4px 16px; min-height: 32px; font-size: 14px; font-weight: 500; }
.pill svg { color: var(--sx-primary); }
.ringwrap { position: relative; width: 176px; height: 176px; }
.ring { width: 100%; height: 100%; transform: rotate(-90deg); }
.ring .track { fill: none; stroke: var(--sx-line); stroke-width: 8; }
.ring .arc { fill: none; stroke: var(--sx-primary); stroke-width: 8; stroke-linecap: round; transition: stroke-dashoffset 0.1s linear; }
.clock { position: absolute; inset: 0; display: grid; place-content: center; text-align: center; }
.clock b { font-size: 40px; line-height: 44px; font-weight: 600; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
.clock span { font-size: 14px; color: var(--sx-muted); }
.qblock { width: 100%; padding-top: 20px; border-top: 1px solid var(--sx-line); display: grid; gap: 8px; }
.body .reveal { width: 100%; text-align: left; background: var(--sx-primary-soft); color: var(--sx-primary-ink); border-radius: 12px; padding: 16px 20px; display: grid; gap: 4px; box-sizing: border-box; }
.body .reveal :deep(.sx-answer.flat) { background: transparent; padding: 0; }
.ctrls { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; margin-bottom: 24px; }
.howdid { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; font-size: 14px; }
.foot { margin-top: 16px; }
.done { display: grid; gap: 16px; }
.done .sx-q { margin: 0; }
.endrow { margin-top: 8px; }
.startbar { position: fixed; left: 0; right: 0; bottom: 0; z-index: 800; background: #fff; border-top: 1px solid var(--sx-line); font-family: var(--sx-font); }
.startbar .inner { max-width: 720px; margin: 0 auto; padding: 16px 24px; display: flex; align-items: center; justify-content: space-between; gap: 16px; }
.sum { display: grid; font-size: 14px; line-height: 20px; }
.sum strong { font-weight: 500; }
@media (max-width: 560px) {
  .ctrls { grid-template-columns: 1fr 1fr; gap: 12px; }
  .ctrls .ready { grid-column: 1 / -1; }
  .clock b { font-size: 36px; }
  .startbar .inner { padding: 12px 16px; }
  .startbar .sum { display: none; }
  .startbar .sx-btn { width: 100%; }
  .sx-seg button { font-size: 13px; padding: 0 4px; }
}
</style>
