<template>
  <div class="shell" :class="{ shifted: panelOpen && inRun }">
    <div class="sx-page narrow">
      <div v-if="loading" class="sx-card"><span class="sx-spin"></span> Loading…</div>
      <div v-else-if="error" class="sx-notice err">
        {{ error }}
        <router-link v-if="needsUpgrade" to="/pricing"> See plans</router-link>
      </div>

      <!-- 1. session setup -->
      <template v-else-if="phase === 'setup'">
        <router-link to="/dashboard" class="sx-back"><ArrowLeft :size="20" /> Dashboard</router-link>
        <header class="intro">
          <h1>{{ title || 'Study set' }}</h1>
          <p class="sx-muted">Choose the topics and options for your study session.</p>
        </header>

        <div class="sx-card setup">
          <div class="sx-field">
            <span class="lab">Session length</span>
            <div class="sx-seg" role="group" aria-label="Session length">
              <button v-for="o in sizes" :key="o.v" type="button" :class="{ on: size === o.v }" @click="size = o.v">{{ o.label }}</button>
            </div>
          </div>
          <div class="sx-field">
            <span class="lab">Card order</span>
            <div class="sx-seg" role="group" aria-label="Card order">
              <button v-for="o in orders" :key="o.v" type="button" :class="{ on: order === o.v }" @click="order = o.v">{{ o.label }}</button>
            </div>
          </div>
          <p v-if="onlyMissed" class="sx-notice info">
            Showing only cards you have missed.
            <button type="button" class="sx-link" @click="onlyMissed = false">Show everything</button>
          </p>
        </div>

        <div v-if="topics.length" class="sx-card setup">
          <TopicPicker v-model="picked" :cards="cards" label="Topics" :selected-count="pool.length" />
        </div>

        <p v-if="!pool.length" class="sx-notice info">
          {{ onlyMissed ? 'You have no missed cards right now.' : 'Pick at least one topic to start.' }}
        </p>

        <div class="startbar">
          <div class="inner">
            <div class="sum">
              <strong>{{ pool.length }} {{ pool.length === 1 ? 'card' : 'cards' }} selected</strong>
              <span class="sx-muted">{{ orderLabel }} · {{ picked.length }} {{ picked.length === 1 ? 'topic' : 'topics' }}</span>
            </div>
            <button class="sx-btn primary big" :disabled="!pool.length" @click="start(pool)">Start session</button>
          </div>
        </div>
      </template>

      <!-- 2. the Socratic loop -->
      <template v-else-if="phase !== 'done' && current">
        <div class="sx-top">
          <router-link :to="`/sets/${id}`" class="sx-back"><ArrowLeft :size="20" /> {{ title || 'Study set' }}</router-link>
          <span>Card {{ index + 1 }} of {{ queue.length }}<template v-if="tries[current.id]"> · seen {{ tries[current.id] }}× today</template></span>
        </div>
        <div class="sx-progress" role="progressbar" :aria-valuenow="progressPct" aria-valuemin="0" aria-valuemax="100"><i :style="{ width: Math.max(progressPct, 3) + '%' }"></i></div>

        <div class="sx-card run">
          <p class="sx-topic">{{ current.topic }}</p>
          <h1 class="sx-q">{{ current.question }}</h1>

          <textarea v-if="phase === 'ask'" v-model="attempt" class="sx-input" placeholder="Write your answer in your own words…" aria-label="Your answer" maxlength="1500" @keydown.ctrl.enter.prevent="reveal" @keydown.meta.enter.prevent="reveal"></textarea>

          <template v-else>
            <div v-if="attempt.trim()" class="sx-me">
              <span class="sx-label">Your answer</span>
              <p>{{ attempt }}</p>
            </div>
            <div class="reveal">
              <div class="rhead">
                <span class="sx-label" style="color: var(--sx-primary-ink)">Answer</span>
                <button v-if="speech.supported" type="button" class="hear" @click="hear"><Volume2 :size="18" /> <span class="hear-long">Hear the answer again</span><span class="hear-short">Hear again</span></button>
              </div>
              <AnswerText :text="current.answer" class="flat" />
            </div>

            <div v-if="current.deeper_question" class="deeper">
              <button v-if="!deeperOpen" class="sx-btn well" @click="deeperOpen = true">Go deeper</button>
              <template v-else>
                <p class="sx-q sm">{{ current.deeper_question }}</p>
                <button v-if="!deeperAnswer" class="sx-btn well" @click="deeperAnswer = true">Reveal</button>
                <AnswerText v-else :text="current.deeper_answer" />
              </template>
            </div>
          </template>
        </div>

        <!-- actions -->
        <div v-if="phase === 'ask'" class="actions">
          <button class="sx-btn primary big" :class="{ ready: readyToReveal }" @click="reveal">Show answer</button>
          <span class="grow"></span>
          <button class="sx-btn big" :disabled="!current.hints.length" :title="current.hints.length ? '' : 'No hints for this card'" @click="getHint"><Lightbulb :size="20" /> Get a hint</button>
          <button class="sx-btn big" :class="{ active: panelOpen }" @click="openTutor"><MessageSquare :size="20" /> Ask tutor</button>
        </div>
        <template v-else>
          <div class="howdid">
            <span class="sx-muted">How did you do?</span>
            <span class="sx-label kbd-hint">Press 1, 2, or 3</span>
          </div>
          <div class="sx-grades">
            <button class="sx-btn got" @click="grade('got')"><span class="num">1</span> Got it</button>
            <button class="sx-btn partial" @click="grade('partial')"><span class="num">2</span> Partly</button>
            <button class="sx-btn missed" @click="grade('missed')"><span class="num">3</span> Missed</button>
          </div>
        </template>

        <div class="foot">
          <button class="sx-endlink" @click="endSession"><CircleStop :size="20" /> End session</button>
          <button v-if="phase === 'answer'" class="sx-btn big" :class="{ active: panelOpen }" @click="openTutor"><MessageSquare :size="20" /> Ask tutor</button>
        </div>
      </template>

      <!-- 3. summary -->
      <template v-else-if="phase === 'done'">
        <div class="sx-top">
          <router-link :to="`/sets/${id}`" class="sx-back"><ArrowLeft :size="20" /> {{ title || 'Study set' }}</router-link>
          <span>{{ completedCount }} of {{ planned }} completed</span>
        </div>
        <div class="sx-progress"><i :style="{ width: (planned ? Math.round((completedCount / planned) * 100) : 100) + '%' }"></i></div>

        <div class="sx-card done">
          <p class="sx-label">Session complete</p>
          <h1 class="sx-q">{{ completedCount >= planned ? `You finished all ${planned} cards` : `You studied ${completedCount} of ${planned} cards` }}</h1>
          <p class="sx-muted lead">
            <template v-if="missedCards.length">Focus on the {{ missedCards.length }} {{ missedCards.length === 1 ? 'card' : 'cards' }} you marked Partly or Missed to strengthen recall before moving on.</template>
            <template v-else>Missed and partly-known cards come back sooner; the ones you know are spaced further out.</template>
          </p>
          <div class="sx-tiles">
            <div class="sx-tile got"><b>{{ result.got }}</b><span>Got it</span></div>
            <div class="sx-tile"><b>{{ result.partial }}</b><span>Partly</span></div>
            <div class="sx-tile missed"><b>{{ result.missed }}</b><span>Missed</span></div>
          </div>
          <div class="meta">
            <span><Clock :size="20" /> {{ elapsedMin }} min</span>
            <span><Lightbulb :size="20" /> {{ hintsUsed }} {{ hintsUsed === 1 ? 'hint' : 'hints' }} used</span>
          </div>
          <p v-if="unsent" class="sx-notice err">{{ unsent }} grade(s) could not be saved. <button class="sx-link" @click="retryFlush">Retry</button></p>
        </div>

        <div class="actions end">
          <button v-if="missedCards.length" class="sx-btn primary big" @click="start(missedCards)">Review missed cards ({{ missedCards.length }})</button>
          <router-link :to="`/sets/${id}/test`" class="sx-btn big" :class="{ primary: !missedCards.length }">Test myself</router-link>
          <span class="grow"></span>
          <router-link :to="`/sets/${id}`" class="sx-btn big"><ArrowLeft :size="20" /> Back to deck</router-link>
        </div>
      </template>
    </div>

    <!-- tutor: side panel on desktop, bottom sheet on phones -->
    <template v-if="inRun && panelOpen">
      <div class="sx-scrim sheet-only" @click="panelOpen = false"></div>
      <aside class="sx-panel tutor" role="dialog" aria-label="Study tutor">
        <span class="handle sheet-only" aria-hidden="true"></span>
        <div class="sx-panel-head">
          <span><MessageSquare :size="22" /> Study tutor</span>
          <button class="sx-iconbtn" aria-label="Close tutor" @click="panelOpen = false"><X :size="22" /></button>
        </div>
        <div ref="bodyEl" class="sx-panel-body">
          <p v-if="!shownHints.length && !thread.length" class="sx-muted">
            Write what you think the answer is, then send it. The tutor will guide you with questions without giving the answer away.
          </p>
          <div v-for="(h, i) in shownHints" :key="'h' + i" class="sx-hint hintcard">
            <div class="hh">
              <span class="sx-label">Hint {{ i + 1 }} of {{ current.hints.length }}</span>
              <button v-if="i === shownHints.length - 1 && hintsShown < current.hints.length" class="sx-link" @click="getHint">Next hint</button>
            </div>
            <p>{{ h }}</p>
          </div>
          <template v-for="(t, i) in thread" :key="'t' + i">
            <span class="sx-who" :class="{ me: t.role !== 'tutor' }">{{ t.role === 'tutor' ? 'Tutor' : 'You' }}</span>
            <div class="sx-bubble" :class="{ me: t.role !== 'tutor' }">{{ t.text }}</div>
          </template>
          <div v-if="thinking" class="sx-bubble"><span class="sx-spin"></span></div>
          <p v-if="tutorError" class="sx-notice err">{{ tutorError }}</p>
        </div>
        <div v-if="tutorLimitReached" class="sx-panel-foot limit">
          <p>The tutor takes {{ TUTOR_TURNS }} replies per question. Close this panel and tap <strong>Show answer</strong>.</p>
        </div>
        <form v-else class="sx-panel-foot" @submit.prevent="askTutor">
          <input ref="tutorEl" v-model="tutorInput" type="text" :placeholder="thread.length ? 'Reply to the tutor…' : 'Type what you think…'" aria-label="Message the tutor" maxlength="1500" />
          <button class="send" type="submit" :disabled="!tutorInput.trim() || thinking" aria-label="Send"><ArrowUp :size="22" /></button>
          <small class="turns">{{ tutorTurnsUsed ? `Reply ${Math.min(tutorTurnsUsed + 1, TUTOR_TURNS)} of ${TUTOR_TURNS}. ` : '' }}<span class="kbd-hint">Press Enter or the arrow to send.</span><span class="touch-hint">Tap the arrow to send.</span></small>
        </form>
      </aside>
    </template>
  </div>
</template>

<script setup>
import { ref, computed, watch, nextTick, onMounted, onUnmounted } from 'vue'
import { useRoute } from 'vue-router'
import { ArrowLeft, Lightbulb, MessageSquare, CircleStop, Volume2, X, ArrowUp, Clock } from 'lucide-vue-next'
import { api, errorMessage, ApiError } from '@/api/http'
import { useStudyData } from '@/composables/useStudyData'
import { useSpeech } from '@/composables/useSpeech'
import AnswerText from '@/components/AnswerText.vue'
import TopicPicker from '@/components/TopicPicker.vue'
import { pickCards, orderCards, afterGrade, tally, speakableAnswer } from '@/study/queue'

const route = useRoute()
const id = route.params.id
const speech = useSpeech()
const { cards, title, topics, loading, error, needsUpgrade, load, record, flush } = useStudyData(id)

const sizes = [
  { v: 10, label: '10 cards' },
  { v: 20, label: '20 cards' },
  { v: 30, label: '30 cards' },
  { v: 0, label: 'All' },
]
const orders = [
  { v: 'due', label: 'Due first' },
  { v: 'random', label: 'Random' },
  { v: 'missed', label: 'Missed first' },
]

const phase = ref('setup') // setup | ask | answer | done
const onlyMissed = ref(route.query.scope === 'missed')
const order = ref(onlyMissed.value ? 'missed' : 'due')
const picked = ref([])
const size = ref(20)

const queue = ref([])
const planned = ref(0)
const index = ref(0)
const tries = ref({})
const grades = ref({})
const startedAt = ref(0)
const elapsedMin = ref(0)
const hintsUsed = ref(0)

const attempt = ref('')
const hintsShown = ref(0)
const thread = ref([])
const thinking = ref(false)
const tutorError = ref('')
const tutorInput = ref('')
const panelOpen = ref(false)
const bodyEl = ref(null)
const readyToReveal = ref(false)
const TUTOR_TURNS = 3 // keep in step with MAX_PROBE_TURNS on the server
const tutorEl = ref(null)
const tutorTurnsUsed = computed(() => thread.value.filter((t) => t.role !== 'tutor').length)
const tutorLimitReached = computed(() => tutorTurnsUsed.value >= TUTOR_TURNS)
const deeperOpen = ref(false)
const deeperAnswer = ref(false)
const unsent = ref(0)

const pool = computed(() => {
  if (!picked.value.length) return []
  const base = pickCards(cards.value, { scope: onlyMissed.value ? 'missed' : 'all', topics: picked.value })
  const ordered = orderCards(base, order.value)
  return size.value ? ordered.slice(0, size.value) : ordered
})
const orderLabel = computed(() => orders.find((o) => o.v === order.value)?.label || '')
const current = computed(() => queue.value[index.value])
const inRun = computed(() => phase.value === 'ask' || phase.value === 'answer')
const shownHints = computed(() => (current.value ? current.value.hints.slice(0, hintsShown.value) : []))
const progressPct = computed(() => (queue.value.length ? Math.round((index.value / queue.value.length) * 100) : 0))
const result = computed(() => tally(grades.value))
const completedCount = computed(() => Object.keys(grades.value).length)
const missedCards = computed(() => cards.value.filter((c) => grades.value[c.id] && grades.value[c.id] !== 'got'))

const resetCard = () => {
  speech.supported && speech.cancel()
  attempt.value = ''
  hintsShown.value = 0
  thread.value = []
  tutorError.value = ''
  tutorInput.value = ''
  panelOpen.value = false
  readyToReveal.value = false
  deeperOpen.value = false
  deeperAnswer.value = false
}

const start = (list) => {
  queue.value = list.slice()
  planned.value = queue.value.length
  index.value = 0
  tries.value = {}
  grades.value = {}
  hintsUsed.value = 0
  startedAt.value = Date.now()
  resetCard()
  phase.value = queue.value.length ? 'ask' : 'setup'
  window.scrollTo?.({ top: 0 })
}

const reveal = () => {
  if (phase.value === 'ask') phase.value = 'answer'
}
const hear = () => current.value && speech.speak(speakableAnswer(current.value.answer))

const getHint = () => {
  if (current.value && hintsShown.value < current.value.hints.length) {
    hintsShown.value += 1
    hintsUsed.value += 1
  }
  panelOpen.value = true
}
const openTutor = () => {
  panelOpen.value = !panelOpen.value
  if (panelOpen.value && !thread.value.length && !tutorInput.value && attempt.value.trim()) tutorInput.value = attempt.value.trim()
  if (panelOpen.value) nextTick(() => tutorEl.value?.focus())
}

const askTutor = async () => {
  const text = tutorInput.value.trim()
  if (!text || thinking.value) return
  thinking.value = true
  tutorError.value = ''
  const card = current.value
  try {
    const r = await api.post(`/study/${id}/cards/${card.id}/probe`, { answer: text, history: thread.value })
    if (current.value?.id !== card.id) return
    thread.value = [...thread.value, { role: 'student', text }, { role: 'tutor', text: r.reply }]
    tutorInput.value = ''
    readyToReveal.value = r.ready_to_reveal
  } catch (e) {
    tutorError.value =
      e instanceof ApiError && e.status === 429
        ? 'The tutor needs a breather. Try a hint, or show the answer.'
        : errorMessage(e, 'The tutor is unavailable right now. You can still use hints and show the answer.')
  } finally {
    thinking.value = false
  }
}
watch([thread, shownHints, thinking], () => nextTick(() => bodyEl.value && (bodyEl.value.scrollTop = bodyEl.value.scrollHeight)))

const grade = (g) => {
  const card = current.value
  if (!card) return
  tries.value = { ...tries.value, [card.id]: (tries.value[card.id] || 0) + 1 }
  grades.value = { ...grades.value, [card.id]: g }
  record('study', card.id, g)
  queue.value = afterGrade(queue.value, index.value, g, tries.value)
  if (index.value + 1 >= queue.value.length) {
    finish()
  } else {
    index.value += 1
    resetCard()
    phase.value = 'ask'
  }
}

const finish = async () => {
  resetCard()
  elapsedMin.value = Math.max(1, Math.round((Date.now() - startedAt.value) / 60000))
  phase.value = 'done'
  unsent.value = await flush()
}
const endSession = () => {
  if (!completedCount.value) {
    resetCard()
    phase.value = 'setup'
    return
  }
  finish()
}
const retryFlush = async () => {
  unsent.value = await flush()
}

const onKey = (e) => {
  if (e.key === 'Escape' && panelOpen.value) {
    panelOpen.value = false
    return
  }
  if (phase.value !== 'answer' || e.target.closest?.('textarea,input,select')) return
  if (e.key === '1') grade('got')
  else if (e.key === '2') grade('partial')
  else if (e.key === '3') grade('missed')
}

watch(topics, (t) => { if (!picked.value.length) picked.value = t.slice() })
onMounted(async () => {
  await load()
  picked.value = topics.value.slice()
  window.addEventListener('keydown', onKey)
})
onUnmounted(() => {
  speech.supported && speech.cancel()
  window.removeEventListener('keydown', onKey)
})
</script>

<style scoped>
.shell { transition: padding-right 0.25s cubic-bezier(0.2, 0, 0, 1); }
.intro { margin: 16px 0 24px; }
.intro h1 { font-size: 24px; line-height: 34px; font-weight: 600; }
.intro p { margin-top: 4px; }
.setup { margin-bottom: 24px; }
.run { display: grid; gap: 16px; margin-bottom: 24px; }
.run .sx-q { margin: 0; }
.run .sx-me p { margin: 0; }
.sx-panel-foot.limit p { margin: 0; font-size: 14px; color: var(--sx-muted); }
.sx-panel-foot .turns { flex-basis: 100%; color: var(--sx-muted); font-size: 12px; }
.reveal { background: var(--sx-primary-soft); color: var(--sx-primary-ink); border-radius: 12px; padding: 16px 20px; }
.rhead { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 8px; }
.hear { display: inline-flex; align-items: center; gap: 6px; background: none; border: 0; padding: 4px 0; color: var(--sx-primary-ink); font: inherit; font-size: 14px; font-weight: 500; cursor: pointer; }
.hear:hover { text-decoration: underline; }
.hear { flex: none; white-space: nowrap; }
.hear-short { display: none; }
@media (max-width: 420px) { .hear-long { display: none; } .hear-short { display: inline; } }
.reveal :deep(.sx-answer.flat) { background: transparent; padding: 0; }
.deeper { display: grid; gap: 12px; justify-items: start; }
.actions { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; margin-bottom: 24px; }
.actions .grow, .foot .grow { flex: 1 1 0; }
.actions .active, .foot .active { box-shadow: inset 0 0 0 1px var(--sx-ink), var(--sx-shadow); }
.ready { animation: ready 1.6s ease-in-out 3; }
@keyframes ready { 50% { box-shadow: 0 0 0 6px rgba(21, 128, 61, 0.25); } }
.howdid { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; font-size: 14px; }
.foot { display: flex; justify-content: space-between; align-items: center; margin-top: 24px; gap: 12px; }
.sx-grades { margin-bottom: 8px; }
.done { display: grid; gap: 16px; }
.done .sx-q { margin: 0; }
.lead { font-size: 18px; line-height: 28px; margin: 0; }
.meta { display: flex; flex-wrap: wrap; gap: 24px; padding-top: 16px; border-top: 1px solid var(--sx-line); color: var(--sx-muted); font-size: 16px; }
.meta span { display: inline-flex; align-items: center; gap: 8px; }
.actions.end { margin-top: 24px; }

.startbar { position: fixed; left: 0; right: 0; bottom: 0; z-index: 800; background: #fff; border-top: 1px solid var(--sx-line); font-family: var(--sx-font); }
.startbar .inner { max-width: 720px; margin: 0 auto; padding: 16px 24px; display: flex; align-items: center; justify-content: space-between; gap: 16px; }
.sum { display: grid; font-size: 14px; line-height: 20px; }
.sum strong { font-weight: 500; font-size: 14px; }

.tutor .handle { display: none; }
.hintcard .hh { display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px; }
.hintcard p { margin: 0; font-size: 16px; line-height: 24px; }
.sheet-only { display: none; }

@media (min-width: 900px) {
  .shifted { padding-right: 384px; }
  .tutor { top: 70px; right: 0; bottom: 0; width: 384px; border-left: 1px solid var(--sx-line); animation: slidein 0.25s cubic-bezier(0.2, 0, 0, 1); }
}
@keyframes slidein { from { transform: translateX(24px); opacity: 0; } to { transform: none; opacity: 1; } }

@media (max-width: 899px) {
  .sheet-only { display: block; }
  .tutor { left: 0; right: 0; bottom: 0; max-height: 72vh; height: 72vh; border-radius: 24px 24px 0 0; box-shadow: 0 -8px 32px rgba(15, 23, 42, 0.18); animation: sheetin 0.25s cubic-bezier(0.2, 0, 0, 1); }
  .tutor .handle { display: block; width: 40px; height: 4px; border-radius: 4px; background: #cbd5e1; margin: 10px auto 0; flex: none; }
  .tutor .sx-panel-head { min-height: 52px; padding: 0 16px 0 20px; }
  .tutor .sx-panel-body { padding: 16px 20px; }
  .tutor .sx-panel-foot { padding: 12px 16px; }
}
@keyframes sheetin { from { transform: translateY(32px); opacity: 0; } to { transform: none; opacity: 1; } }

@media (max-width: 560px) {
  .actions .sx-btn.primary { flex: 1 1 100%; }
  .actions .sx-btn:not(.primary) { flex: 1 1 0; padding: 0 12px; }
  .actions .grow { display: none; }
  .intro h1 { font-size: 22px; }
  .startbar .inner { padding: 12px 16px; }
  .startbar .sum { display: none; }
  .startbar .sx-btn { width: 100%; }
}
@media (prefers-reduced-motion: reduce) { .ready, .tutor, .shell { animation: none; transition: none; } }
</style>
