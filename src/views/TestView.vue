<template>
  <div class="sx-page narrow">
    <div v-if="loading" class="sx-card"><span class="sx-spin"></span> Loading…</div>
    <div v-else-if="error" class="sx-notice err">
      {{ error }}
      <router-link v-if="needsUpgrade" to="/pricing"> See plans</router-link>
    </div>

    <!-- setup -->
    <template v-else-if="phase === 'setup'">
      <router-link :to="`/sets/${id}`" class="sx-back"><ArrowLeft :size="20" /> {{ title || 'Study set' }}</router-link>
      <header class="intro">
        <h1>Test yourself</h1>
        <p class="sx-muted">Exam conditions: no hints, no tutor. Write your answer, reveal the model answer, then mark yourself honestly. Your score is only as good as your honesty.</p>
      </header>

      <div v-if="mostlyNew && !testAnyway" class="sx-card study-first">
        <strong>Read the questions and answers first.</strong>
        <p class="sx-muted">{{ fresh }} of {{ cards.length }} questions are still new to you. You will score much higher if you study them first.</p>
        <div class="sx-row">
          <router-link :to="`/sets/${id}/study`" class="sx-btn primary">Go to Study</router-link>
          <button class="sx-btn" @click="testAnyway = true">Test anyway</button>
        </div>
      </div>

      <div class="sx-card block">
        <div class="sx-field">
          <span class="lab">Number of questions</span>
          <div class="sx-seg" role="group" aria-label="Number of questions">
            <button v-for="o in sizes" :key="o.v" type="button" :class="{ on: size === o.v }" @click="size = o.v">{{ o.label }}</button>
          </div>
        </div>
        <div class="sx-field">
          <span class="lab">How do you want to be marked?</span>
          <div class="marks">
            <label class="opt" :class="{ on: mode === 'self' }">
              <input v-model="mode" type="radio" value="self" class="sr" />
              <strong>Mark myself</strong>
              <small>Answer one at a time, reveal the model answer, grade yourself.</small>
            </label>
            <label v-if="canAi" class="opt" :class="{ on: mode === 'ai' }">
              <input v-model="mode" type="radio" value="ai" class="sr" />
              <strong>Grade with AI</strong>
              <small>Write all your answers, submit once, and get marks plus what to polish (max {{ AI_MAX }} questions).</small>
              <small v-if="quota" class="quota" :class="{ none: quota.remaining <= 0 }">{{ quota.remaining }} of {{ quota.limit }} AI-graded tests left today</small>
            </label>
            <router-link v-else to="/pricing" class="opt locked">
              <strong><Lock :size="16" /> Grade with AI (paid plans)</strong>
              <small>Write all answers, get marks and feedback on each one.</small>
            </router-link>
          </div>
        </div>
      </div>

      <div v-if="topics.length > 1" class="sx-card block">
        <TopicPicker v-model="picked" :cards="cards" label="Topics" :selected-count="count" />
      </div>

      <div class="startbar">
        <div class="inner">
          <div class="sum">
            <strong>{{ mode === 'ai' ? aiCount : count }} questions</strong>
            <span class="sx-muted">{{ mode === 'ai' ? 'AI graded' : 'Self marked' }} · {{ picked.length }} {{ picked.length === 1 ? 'topic' : 'topics' }}</span>
          </div>
          <button class="sx-btn primary big" :disabled="!pool.length" @click="start">Start test</button>
        </div>
      </div>
    </template>

    <!-- AI: write everything first -->
    <template v-else-if="phase === 'write'">
      <div class="sx-top">
        <button class="sx-back" @click="clearDraft(); confirmBlanks = false; phase = 'setup'"><ArrowLeft :size="20" /> Test setup</button>
        <span>{{ answeredCount }} of {{ queue.length }} answered</span>
      </div>
      <div class="sx-progress"><i :style="{ width: Math.round((answeredCount / queue.length) * 100) + '%' }"></i></div>
      <div class="sx-card write">
        <h1 class="sx-q">Write your answers</h1>
        <p class="sx-muted">Answer from memory, then submit once. The AI marks every answer against the model answer. Blank answers count as missed.</p>
        <div v-for="(c, i) in queue" :key="c.id" class="wq">
          <p class="sx-topic">{{ c.topic }}</p>
          <p class="sx-q sm">{{ i + 1 }}. {{ c.question }}</p>
          <textarea v-model="answers[c.id]" class="sx-input short" placeholder="Your answer…" :aria-label="`Answer ${i + 1}`" maxlength="1500"></textarea>
        </div>
        <p v-if="aiError" class="sx-notice err">
          {{ aiError }}
          <span class="sx-row" style="margin-top: 8px">
            <button class="sx-btn sm" @click="submitAi">Try again</button>
            <button class="sx-btn sm" @click="selfGradeInstead">Mark myself instead</button>
          </span>
        </p>
        <div v-if="confirmBlanks" class="sx-notice warn" role="alertdialog" aria-label="Submit with blank answers">
          {{ blankCount }} of {{ queue.length }} answers are blank and will count as missed. Submit anyway?
          <span class="sx-row" style="margin-top: 8px">
            <button class="sx-btn primary sm" @click="submitAi">Submit anyway</button>
            <button class="sx-btn sm" @click="confirmBlanks = false">Keep writing</button>
          </span>
        </div>
        <button v-else class="sx-btn primary big" :disabled="!answeredCount" :title="answeredCount ? '' : 'Write at least one answer first'" @click="onGradeClick">Grade with AI · {{ answeredCount }}/{{ queue.length }} answered</button>
        <p v-if="!answeredCount && !confirmBlanks" class="sx-muted hintline">Write at least one answer to enable grading.</p>
      </div>
    </template>

    <section v-else-if="phase === 'grading'" class="sx-card"><span class="sx-spin"></span> Marking your answers… this can take up to a minute.</section>

    <!-- one question at a time -->
    <template v-else-if="phase === 'run' && current">
      <div class="sx-top">
        <router-link :to="`/sets/${id}`" class="sx-back"><ArrowLeft :size="20" /> {{ title || 'Study set' }}</router-link>
        <span>Question {{ index + 1 }} of {{ queue.length }}</span>
      </div>
      <div class="sx-progress"><i :style="{ width: Math.max(3, Math.round((index / queue.length) * 100)) + '%' }"></i></div>
      <div class="sx-card body">
        <p class="sx-topic">{{ current.topic }}</p>
        <h1 class="sx-q">{{ current.question }}</h1>
        <template v-if="!revealed">
          <textarea v-model="attempt" class="sx-input" placeholder="Write your answer in your own words…" aria-label="Your answer" maxlength="1500" @keydown.ctrl.enter.prevent="revealed = true"></textarea>
        </template>
        <template v-else>
          <div v-if="attempt.trim()" class="sx-me"><span class="sx-label">Your answer</span><p>{{ attempt }}</p></div>
          <div class="reveal"><span class="sx-label" style="color: var(--sx-primary-ink)">Answer</span><AnswerText :text="current.answer" class="flat" /></div>
        </template>
      </div>
      <div v-if="!revealed" class="actions">
        <button class="sx-btn primary big" @click="revealed = true">Reveal answer</button>
      </div>
      <template v-else>
        <div class="howdid"><span class="sx-muted">How did you do?</span><span class="sx-label kbd-hint">Press 1, 2, or 3</span></div>
        <div class="sx-grades">
          <button class="sx-btn got" @click="grade('got')"><span class="num">1</span> Got it</button>
          <button class="sx-btn partial" @click="grade('partial')"><span class="num">2</span> Partly</button>
          <button class="sx-btn missed" @click="grade('missed')"><span class="num">3</span> Missed</button>
        </div>
      </template>
    </template>

    <section v-else-if="phase === 'saving'" class="sx-card"><span class="sx-spin"></span> Scoring…</section>

    <!-- results -->
    <template v-else-if="phase === 'result' && result">
      <router-link :to="`/sets/${id}`" class="sx-back"><ArrowLeft :size="20" /> {{ title || 'Study set' }}</router-link>

      <div class="sx-card block first">
        <div class="rtop">
          <div>
            <p class="sx-label">{{ title }} · test results</p>
            <h1 class="sx-q">{{ result.percentage }}% · {{ result.got }} of {{ total }} correct</h1>
          </div>
          <span class="sx-muted">{{ elapsedMin }} min</span>
        </div>
        <div class="sx-bar thick"><i class="m" :style="{ width: result.percentage + '%' }"></i></div>

        <div class="sx-well revise">
          <span class="sx-label">What to revise</span>
          <p>{{ reviseText }}</p>
        </div>
        <p v-if="aiLeft !== null" class="sx-muted small">AI-graded tests left today: {{ aiLeft }}</p>

        <div class="sx-row">
          <router-link v-if="notGot.length" :to="{ path: `/sets/${id}/study`, query: { scope: 'missed' } }" class="sx-btn primary big stack">Practice missed &amp; partly ({{ notGot.length }})</router-link>
          <button class="sx-btn big stack" @click="phase = 'setup'">Retake test</button>
        </div>
      </div>

      <div class="sx-card block">
        <h2 class="h2">Topic performance</h2>
        <ul class="topics">
          <li v-for="t in byTopic" :key="t.topic">
            <div class="trow"><span class="name">{{ t.topic }}</span><span class="sx-muted nums">{{ t.got }} / {{ t.total }}</span></div>
            <div class="sx-bar"><i class="m" :style="{ width: topicPct(t) + '%' }"></i></div>
          </li>
        </ul>
      </div>

      <div class="sx-card block">
        <div class="ahead">
          <h2 class="h2">Answers</h2>
          <div class="sx-seg" role="group" aria-label="Filter answers">
            <button type="button" :class="{ on: filter === 'all' }" @click="filter = 'all'">All ({{ items.length }})</button>
            <button type="button" :class="{ on: filter === 'partial' }" @click="filter = 'partial'">Partly ({{ countOf('partial') }})</button>
            <button type="button" :class="{ on: filter === 'missed' }" @click="filter = 'missed'">Missed ({{ countOf('missed') }})</button>
          </div>
        </div>
        <ul class="answers">
          <li v-for="it in filteredItems" :key="it.card.id" class="ans">
            <button class="ahead-row" :aria-expanded="openId === it.card.id" @click="openId = openId === it.card.id ? null : it.card.id">
              <span class="sx-badge" :class="it.verdict">{{ it.verdict === 'got' ? 'Got it' : it.verdict === 'partial' ? 'Partly' : 'Missed' }}</span>
              <span class="aq">{{ it.card.question }}</span>
              <component :is="openId === it.card.id ? ChevronUp : ChevronDown" :size="20" class="chev" />
            </button>
            <div v-if="openId === it.card.id" class="adetail">
              <div v-if="answers[it.card.id]" class="sx-well"><span class="sx-label">My answer</span><p>{{ answers[it.card.id] }}</p></div>
              <div v-if="it.feedback || it.improve" class="fb">
                <span class="sx-label">Feedback</span>
                <p v-if="it.feedback">{{ it.feedback }}</p>
                <p v-if="it.improve" class="improve"><strong>To polish:</strong> {{ it.improve }}</p>
              </div>
              <div class="reveal"><span class="sx-label" style="color: var(--sx-primary-ink)">Model answer</span><AnswerText :text="it.card.answer" class="flat" /></div>
            </div>
          </li>
          <li v-if="!filteredItems.length" class="sx-muted empty">Nothing in this group.</li>
        </ul>
      </div>
    </template>
    <p v-if="saveError" class="sx-notice err">{{ saveError }} <button class="sx-link" @click="submit">Try again</button></p>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useRoute } from 'vue-router'
import { api, errorMessage, ApiError } from '@/api/http'
import { useAuthStore } from '@/stores/auth'
import { useStudyData } from '@/composables/useStudyData'
import { ArrowLeft, ChevronDown, ChevronUp, Lock } from 'lucide-vue-next'
import AnswerText from '@/components/AnswerText.vue'
import TopicPicker from '@/components/TopicPicker.vue'
import { pickCards, shuffled } from '@/study/queue'

const route = useRoute()
const id = route.params.id
const { cards, title, topics, loading, error, needsUpgrade, load, submitTest } = useStudyData(id)

const auth = useAuthStore()
const AI_MAX = 40
const canAi = computed(() => !!auth.user?.premium_user)
const mode = ref('self') // self | ai
const answers = ref({})
const aiItems = ref([])
const aiSummary = ref('')
const aiLeft = ref(null)
const quota = ref(null) // { limit, remaining } for today, loaded before the test starts
const aiError = ref('')

const phase = ref('setup') // setup | write | grading | run | saving | result
const size = ref(10)
const sizes = [
  { v: 10, label: '10' },
  { v: 20, label: '20' },
  { v: 0, label: 'All' },
]
const startedAt = ref(0)
const elapsedMin = ref(0)
const filter = ref('all')
const openId = ref(null)
const picked = ref([])
const queue = ref([])
const index = ref(0)
const grades = ref({})
const attempt = ref('')
const revealed = ref(false)
const result = ref(null)
const saveError = ref('')

const testAnyway = ref(false)
const fresh = computed(() => cards.value.filter((c) => c.is_new).length)
const mostlyNew = computed(() => cards.value.length > 0 && fresh.value / cards.value.length > 0.6)
const pool = computed(() => (picked.value.length ? pickCards(cards.value, { scope: 'all', topics: picked.value }) : []))
const count = computed(() => (size.value ? Math.min(size.value, pool.value.length) : pool.value.length))
const aiCount = computed(() => Math.min(count.value, AI_MAX))
const answeredCount = computed(() => queue.value.filter((c) => (answers.value[c.id] || '').trim()).length)
const current = computed(() => queue.value[index.value])
const byTopic = computed(() => (result.value ? [...result.value.by_topic].sort((a, b) => topicPct(a) - topicPct(b)) : []))
const topicPct = (t) => (t.total ? Math.round(((t.got * 100 + t.partial * 50) / t.total)) : 0)
const total = computed(() => (result.value ? result.value.got + result.value.partial + result.value.missed : 0))
const notGot = computed(() => queue.value.filter((c) => grades.value[c.id] && grades.value[c.id] !== 'got'))
const RANK = { missed: 0, partial: 1, got: 2 }
const items = computed(() =>
  queue.value
    .filter((c) => grades.value[c.id])
    .map((c) => {
      const ai = aiItems.value.find((i) => i.card_id === c.id)
      return { card: c, verdict: grades.value[c.id], feedback: ai?.feedback || '', improve: ai?.improve || '' }
    })
    .sort((a, b) => RANK[a.verdict] - RANK[b.verdict]),
)
const filteredItems = computed(() => (filter.value === 'all' ? items.value : items.value.filter((i) => i.verdict === filter.value)))
const countOf = (v) => items.value.filter((i) => i.verdict === v).length
const blankCount = computed(() => queue.value.length - answeredCount.value)
const blankTopics = computed(() => {
  const names = queue.value.filter((c) => !(answers.value[c.id] || '').trim()).map((c) => c.topic)
  return [...new Set(names)]
})
const blankNote = computed(() => {
  if (mode.value !== 'ai' || !blankTopics.value.length || blankCount.value === queue.value.length) return ''
  const t = blankTopics.value
  const shown = t.slice(0, 3).join(', ') + (t.length > 3 ? ` and ${t.length - 3} more` : '')
  return ` You left ${blankCount.value} blank, so also revise: ${shown}.`
})
const reviseText = computed(() => {
  if (aiSummary.value) return aiSummary.value + blankNote.value
  const weak = byTopic.value.filter((t) => t.got < t.total).slice(0, 2)
  const strong = [...byTopic.value].reverse().find((t) => t.got === t.total)
  if (!weak.length) return 'Your recall is complete across every topic. Retake later to keep it that way.'
  const bits = weak.map((t) => {
    const miss = t.total - t.got - t.partial
    const parts = [miss ? `${miss} missed` : '', t.partial ? `${t.partial} partly` : ''].filter(Boolean).join(', ')
    return `${t.topic} (${parts})`
  })
  return `Focus on ${bits.join(' and ')}.${strong ? ` Your recall on ${strong.topic} is complete.` : ''}`
})

const finishResult = () => {
  elapsedMin.value = Math.max(1, Math.round((Date.now() - startedAt.value) / 60000))
  filter.value = 'all'
  openId.value = null // answers start collapsed; the student opens what they want to read
}

const start = () => {
  startedAt.value = Date.now()
  const n = mode.value === 'ai' && canAi.value ? aiCount.value : count.value
  queue.value = shuffled(pool.value).slice(0, n)
  answers.value = {}
  aiItems.value = []
  aiSummary.value = ''
  aiLeft.value = null
  aiError.value = ''
  if (mode.value === 'ai' && canAi.value) {
    result.value = null
    grades.value = {}
    phase.value = 'write'
    return
  }
  index.value = 0
  grades.value = {}
  attempt.value = ''
  revealed.value = false
  result.value = null
  phase.value = 'run'
}

const confirmBlanks = ref(false)
const onGradeClick = () => {
  if (!answeredCount.value) return
  if (blankCount.value) confirmBlanks.value = true
  else submitAi()
}

// Typed answers survive a refresh (per set, this tab only) until the test is submitted.
const DRAFT_KEY = `sx.testdraft.${id}`
const saveDraft = () => {
  try {
    if (phase.value !== 'write') return
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ ids: queue.value.map((c) => c.id), answers: answers.value }))
  } catch { /* storage unavailable: drafts just will not survive a refresh */ }
}
const clearDraft = () => { try { sessionStorage.removeItem(DRAFT_KEY) } catch { /* ignore */ } }
const restoreDraft = () => {
  try {
    const d = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || 'null')
    if (!d || !Array.isArray(d.ids) || !canAi.value) return
    const byId = new Map(cards.value.map((c) => [c.id, c]))
    const q = d.ids.map((i) => byId.get(i)).filter(Boolean)
    if (!q.length) return
    queue.value = q
    answers.value = d.answers || {}
    mode.value = 'ai'
    phase.value = 'write'
  } catch { /* ignore a corrupt draft */ }
}
watch(answers, saveDraft, { deep: true })

const submitAi = async () => {
  confirmBlanks.value = false
  aiError.value = ''
  phase.value = 'grading'
  try {
    const payload = queue.value.map((c) => ({ card_id: c.id, answer: answers.value[c.id] || '' }))
    const r = await api.post(`/study/${id}/grade`, { answers: payload })
    result.value = r.test
    aiItems.value = r.items
    aiSummary.value = r.summary
    aiLeft.value = r.remaining_today
    if (quota.value) quota.value = { ...quota.value, remaining: r.remaining_today }
    grades.value = Object.fromEntries(r.items.map((i) => [i.card_id, i.verdict]))
    finishResult()
    clearDraft()
    phase.value = 'result'
  } catch (e) {
    phase.value = 'write'
    if (e instanceof ApiError && e.status === 429) aiError.value = 'You have used all your AI-graded tests for today. You can mark this one yourself.'
    else if (e instanceof ApiError && e.status === 402) aiError.value = 'AI grading is part of the paid plans.'
    else aiError.value = errorMessage(e, 'The AI could not mark this test right now.') + ' Your answers are kept.'
  }
}

// AI unavailable: keep what was typed and let the student mark themselves, one question at a time.
const selfGradeInstead = () => {
  clearDraft()
  grades.value = {}
  aiError.value = ''
  index.value = 0
  attempt.value = answers.value[queue.value[0].id] || ''
  revealed.value = false
  phase.value = 'run'
}

const submit = async () => {
  saveError.value = ''
  phase.value = 'saving'
  try {
    result.value = await submitTest(grades.value)
    finishResult()
    phase.value = 'result'
  } catch (e) {
    saveError.value = errorMessage(e, 'Could not save your score.')
    phase.value = 'saving'
  }
}

const grade = (g) => {
  answers.value = { ...answers.value, [current.value.id]: attempt.value }
  grades.value = { ...grades.value, [current.value.id]: g }
  if (index.value + 1 >= queue.value.length) return submit()
  index.value += 1
  attempt.value = answers.value[queue.value[index.value].id] || ''
  revealed.value = false
}

const onKey = (e) => {
  if (phase.value !== 'run' || !revealed.value || e.target.closest?.('textarea,input,select')) return
  if (e.key === '1') grade('got')
  else if (e.key === '2') grade('partial')
  else if (e.key === '3') grade('missed')
}

onMounted(async () => {
  await load()
  picked.value = topics.value.slice()
  restoreDraft()
  if (canAi.value) {
    try {
      const q = await api.get('/study/ai-quota')
      if (typeof q?.remaining === 'number') quota.value = q
    } catch { /* the count is a convenience; grading still enforces the limit */ }
  }
  window.addEventListener('keydown', onKey)
})
onUnmounted(() => window.removeEventListener('keydown', onKey))
</script>
<style scoped>
.intro { margin: 16px 0 24px; }
.quota { font-weight: 600; color: var(--sx-primary-ink); }
.quota.none { color: var(--sx-red-ink); }
.hintline { margin: 8px 0 0; font-size: 14px; }
.intro h1 { font-size: 24px; line-height: 34px; font-weight: 600; }
.intro p { margin-top: 4px; }
.block { margin-bottom: 24px; }
.block.first { margin-top: 16px; display: grid; gap: 20px; }
.study-first { margin-bottom: 24px; background: var(--sx-amber-soft); box-shadow: none; display: grid; gap: 8px; color: #78350f; }
.study-first p { margin: 0; color: #78350f; }
.marks { display: grid; gap: 12px; }
.opt { display: grid; gap: 2px; padding: 16px; border-radius: 12px; background: var(--sx-well); cursor: pointer; text-decoration: none; color: inherit; border: 2px solid transparent; position: relative; }
.opt strong { font-weight: 600; display: inline-flex; align-items: center; gap: 6px; }
.opt small { color: var(--sx-muted); font-size: 14px; }
.opt.on { background: #fff; border-color: var(--sx-primary); }
.opt.locked { opacity: 0.85; }
.sr { position: absolute; opacity: 0; pointer-events: none; }
.opt:has(.sr:focus-visible) { outline: 3px solid #86efac; outline-offset: 2px; }
.write, .body { display: grid; gap: 16px; margin-bottom: 24px; }
.write .sx-q, .body .sx-q { margin: 0; }
.wq { display: grid; gap: 8px; }
.sx-input.short { min-height: 96px; }
.body .sx-me p, .adetail p { margin: 0; }
.reveal { background: var(--sx-primary-soft); color: var(--sx-primary-ink); border-radius: 12px; padding: 16px 20px; display: grid; gap: 4px; }
.reveal :deep(.sx-answer.flat) { background: transparent; padding: 0; }
.actions { margin-bottom: 24px; }
.howdid { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; font-size: 14px; }
.rtop { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; }
.rtop .sx-q { margin: 4px 0 0; }
.sx-bar.thick { height: 4px; }
.revise p { margin: 0; font-size: 16px; line-height: 26px; }
.small { font-size: 14px; margin: 0; }
.h2 { font-size: 18px; line-height: 26px; font-weight: 600; margin: 0 0 20px; }
.topics { list-style: none; margin: 0; padding: 0; display: grid; gap: 20px; }
.trow { display: flex; justify-content: space-between; gap: 12px; margin-bottom: 6px; }
.nums { font-size: 14px; white-space: nowrap; }
.ahead { display: flex; justify-content: space-between; align-items: center; gap: 16px; flex-wrap: wrap; margin-bottom: 8px; }
.ahead .h2 { margin: 0; }
.ahead .sx-seg { min-width: min(320px, 100%); }
.answers { list-style: none; margin: 0; padding: 0; }
.ans { border-bottom: 1px solid var(--sx-line); }
.ans:last-child { border-bottom: 0; }
.ahead-row { width: 100%; display: flex; align-items: center; gap: 16px; padding: 16px 0; background: none; border: 0; text-align: left; font: inherit; color: var(--sx-ink); cursor: pointer; }
.ahead-row .sx-badge { flex: none; min-width: 56px; justify-content: center; }
.aq { flex: 1 1 auto; min-width: 0; }
.chev { flex: none; color: var(--sx-muted); }
.adetail { display: grid; gap: 12px; padding: 0 0 20px; }
.fb { padding: 0 4px; display: grid; gap: 4px; color: var(--sx-muted); }
.fb p { margin: 0; }
.improve { color: var(--sx-amber); }
.empty { padding: 16px 0; }
.startbar { position: fixed; left: 0; right: 0; bottom: 0; z-index: 800; background: #fff; border-top: 1px solid var(--sx-line); font-family: var(--sx-font); }
.startbar .inner { max-width: 720px; margin: 0 auto; padding: 16px 24px; display: flex; align-items: center; justify-content: space-between; gap: 16px; }
.sum { display: grid; font-size: 14px; line-height: 20px; }
.sum strong { font-weight: 500; }
@media (max-width: 560px) {
  .ahead-row { align-items: flex-start; flex-direction: column; gap: 6px; position: relative; padding-right: 28px; }
  .ahead-row .chev { position: absolute; right: 0; top: 18px; }
  .startbar .inner { padding: 12px 16px; }
  .startbar .sum { display: none; }
  .startbar .sx-btn { width: 100%; }
  .block.first .sx-btn { width: 100%; }
}
</style>
