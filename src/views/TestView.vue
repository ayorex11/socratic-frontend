<template>
  <div class="sx-page narrow">
    <router-link :to="`/sets/${id}`" class="sx-muted back">← {{ title || 'Study set' }}</router-link>

    <div v-if="loading" class="sx-card"><span class="sx-spin"></span> Loading…</div>
    <div v-else-if="error" class="sx-notice err">
      {{ error }}
      <router-link v-if="needsUpgrade" to="/pricing"> See plans</router-link>
    </div>

    <section v-else-if="phase === 'setup'" class="sx-card setup">
      <h1>Test yourself</h1>
      <p class="sx-muted">
        Exam conditions: no hints, no tutor. Write your answer (or say it out loud), reveal the model answer,
        then mark yourself honestly. Your score is only as good as your honesty.
      </p>
      <div v-if="mostlyNew && !testAnyway" class="study-first">
        <strong>Read the questions and answers first.</strong>
        <p>{{ fresh }} of {{ cards.length }} questions are still new to you. You will score much higher if you study them first.</p>
        <div class="sx-row">
          <router-link :to="`/sets/${id}/study`" class="sx-btn primary">Go to Study</router-link>
          <button class="sx-btn" @click="testAnyway = true">Test anyway</button>
        </div>
      </div>
      <fieldset>
        <legend>How many questions?</legend>
        <select v-model.number="size" aria-label="Number of questions">
          <option :value="10">10</option>
          <option :value="20">20</option>
          <option :value="0">All ({{ pool.length }})</option>
        </select>
      </fieldset>
      <fieldset v-if="topics.length > 1">
        <legend>Topics</legend>
        <div class="sx-row">
          <button v-for="t in topics" :key="t" class="sx-chip" :class="{ off: !picked.includes(t) }" @click="toggleTopic(t)">{{ t }}</button>
        </div>
      </fieldset>
      <fieldset>
        <legend>How do you want to be marked?</legend>
        <label class="mode-opt" :class="{ on: mode === 'self' }">
          <input v-model="mode" type="radio" value="self" />
          <span><strong>Mark myself</strong><small>Answer one at a time, reveal the model answer, grade yourself.</small></span>
        </label>
        <label v-if="canAi" class="mode-opt" :class="{ on: mode === 'ai' }">
          <input v-model="mode" type="radio" value="ai" />
          <span><strong>Grade with AI</strong><small>Write all your answers, submit once, and get marks plus what to polish (max {{ AI_MAX }} questions).</small></span>
        </label>
        <router-link v-else to="/pricing" class="mode-opt locked">
          <span><strong>🔒 Grade with AI (paid plans)</strong><small>Write all answers, get marks and feedback on each one.</small></span>
        </router-link>
      </fieldset>
      <button class="sx-btn primary big" :disabled="!pool.length" @click="start">Start test · {{ mode === 'ai' ? aiCount : count }} questions</button>
    </section>

    <section v-else-if="phase === 'write'" class="sx-card write">
      <h1>Write your answers</h1>
      <p class="sx-muted">Answer from memory, then submit once. The AI marks every answer against the model answer. Blank answers count as missed.</p>
      <div v-for="(c, i) in queue" :key="c.id" class="wq">
        <p class="sx-topic">{{ c.topic }}</p>
        <p class="sx-q">{{ i + 1 }}. {{ c.question }}</p>
        <textarea v-model="answers[c.id]" class="sx-input" placeholder="Your answer…" :aria-label="`Answer ${i + 1}`" maxlength="1500"></textarea>
      </div>
      <p v-if="aiError" class="sx-notice err">
        {{ aiError }}
        <span class="sx-row">
          <button class="sx-btn" @click="submitAi">Try again</button>
          <button class="sx-btn" @click="selfGradeInstead">Mark myself instead</button>
        </span>
      </p>
      <button class="sx-btn primary big" @click="submitAi">Grade with AI · {{ answeredCount }}/{{ queue.length }} answered</button>
    </section>

    <section v-else-if="phase === 'grading'" class="sx-card"><span class="sx-spin"></span> Marking your answers… this can take up to a minute.</section>

    <section v-else-if="phase === 'run' && current" class="run">
      <div class="sx-progress" aria-hidden="true"><i :style="{ width: Math.round((index / queue.length) * 100) + '%' }"></i></div>
      <p class="sx-muted small">Question {{ index + 1 }} of {{ queue.length }}</p>
      <div class="sx-card body">
        <p class="sx-topic">{{ current.topic }}</p>
        <p class="sx-q">{{ current.question }}</p>
        <template v-if="!revealed">
          <textarea v-model="attempt" class="sx-input" placeholder="Write your answer…" aria-label="Your answer" maxlength="1500" @keydown.ctrl.enter.prevent="revealed = true"></textarea>
          <button class="sx-btn primary" @click="revealed = true">Reveal answer</button>
        </template>
        <template v-else>
          <div v-if="attempt.trim()" class="sx-me"><strong>Your answer:</strong> {{ attempt }}</div>
          <AnswerText :text="current.answer" />
          <div class="sx-row grades">
            <button class="sx-btn got" @click="grade('got')"><span class="sx-kbd">1</span> Got it</button>
            <button class="sx-btn partial" @click="grade('partial')"><span class="sx-kbd">2</span> Partly</button>
            <button class="sx-btn missed" @click="grade('missed')"><span class="sx-kbd">3</span> Missed</button>
          </div>
        </template>
      </div>
    </section>

    <section v-else-if="phase === 'saving'" class="sx-card"><span class="sx-spin"></span> Scoring…</section>

    <section v-else-if="phase === 'result' && result" class="sx-card done">
      <h1>{{ verdict }}</h1>
      <p class="score">{{ result.percentage }}%</p>
      <div class="sx-row stats">
        <div class="sx-stat"><b>{{ result.got }}</b><span>Got it</span></div>
        <div class="sx-stat"><b>{{ result.partial }}</b><span>Partly</span></div>
        <div class="sx-stat"><b>{{ result.missed }}</b><span>Missed</span></div>
      </div>

      <p v-if="aiSummary" class="ai-summary"><strong>Revise first:</strong> {{ aiSummary }}</p>
      <p v-if="aiLeft !== null" class="sx-muted small">AI-graded tests left today: {{ aiLeft }}</p>

      <template v-if="aiItems.length">
        <h2>Your answers, marked</h2>
        <details v-for="it in aiItems" :key="it.card_id" class="sx-card miss" :open="it.verdict !== 'got'">
          <summary>
            <span class="verd" :class="it.verdict">{{ it.verdict === 'got' ? 'Got it' : it.verdict === 'partial' ? 'Partly' : 'Missed' }}</span>
            {{ cardById(it.card_id)?.question }}
          </summary>
          <p v-if="answers[it.card_id]" class="sx-me"><strong>Your answer:</strong> {{ answers[it.card_id] }}</p>
          <p>{{ it.feedback }}</p>
          <p v-if="it.improve" class="improve"><strong>To polish:</strong> {{ it.improve }}</p>
          <AnswerText v-if="cardById(it.card_id)" :text="cardById(it.card_id).answer" />
        </details>
      </template>

      <h2>By topic</h2>
      <ul class="topics">
        <li v-for="t in byTopic" :key="t.topic">
          <span class="name">{{ t.topic }}</span>
          <div class="sx-bar"><i class="m" :style="{ width: topicPct(t) + '%' }"></i></div>
          <span class="sx-muted small">{{ topicPct(t) }}%</span>
        </li>
      </ul>

      <template v-if="missed.length && !aiItems.length">
        <h2>To revisit ({{ missed.length }})</h2>
        <details v-for="c in missed" :key="c.id" class="sx-card miss">
          <summary>{{ c.question }}</summary>
          <AnswerText :text="c.answer" />
        </details>
      </template>

      <div class="sx-row">
        <button class="sx-btn primary" @click="phase = 'setup'">Take another test</button>
        <router-link v-if="missed.length" :to="{ path: `/sets/${id}/study`, query: { scope: 'missed' } }" class="sx-btn">Study what I missed</router-link>
        <router-link :to="`/sets/${id}`" class="sx-btn ghost">Back to set</router-link>
      </div>
    </section>
    <p v-if="saveError" class="sx-notice err">{{ saveError }} <button class="sx-btn" @click="submit">Try again</button></p>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useRoute } from 'vue-router'
import { api, errorMessage, ApiError } from '@/api/http'
import { useAuthStore } from '@/stores/auth'
import { useStudyData } from '@/composables/useStudyData'
import AnswerText from '@/components/AnswerText.vue'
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
const aiError = ref('')

const phase = ref('setup') // setup | write | grading | run | saving | result
const size = ref(10)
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
const pool = computed(() => pickCards(cards.value, { scope: 'all', topics: picked.value }))
const count = computed(() => (size.value ? Math.min(size.value, pool.value.length) : pool.value.length))
const aiCount = computed(() => Math.min(count.value, AI_MAX))
const answeredCount = computed(() => queue.value.filter((c) => (answers.value[c.id] || '').trim()).length)
const cardById = (cid) => cards.value.find((c) => c.id === cid)
const current = computed(() => queue.value[index.value])
const byTopic = computed(() => (result.value ? [...result.value.by_topic].sort((a, b) => topicPct(a) - topicPct(b)) : []))
const missed = computed(() => cards.value.filter((c) => grades.value[c.id] && grades.value[c.id] !== 'got'))
const topicPct = (t) => (t.total ? Math.round(((t.got * 100 + t.partial * 50) / t.total)) : 0)
const verdict = computed(() => {
  const p = result.value?.percentage ?? 0
  return p >= 80 ? 'Strong result' : p >= 60 ? 'Solid, with gaps' : p >= 40 ? 'Getting there' : 'Needs more work'
})

const toggleTopic = (t) => {
  picked.value = picked.value.includes(t) ? picked.value.filter((x) => x !== t) : [...picked.value, t]
}

const start = () => {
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

const submitAi = async () => {
  aiError.value = ''
  phase.value = 'grading'
  try {
    const payload = queue.value.map((c) => ({ card_id: c.id, answer: answers.value[c.id] || '' }))
    const r = await api.post(`/study/${id}/grade`, { answers: payload })
    result.value = r.test
    aiItems.value = r.items
    aiSummary.value = r.summary
    aiLeft.value = r.remaining_today
    grades.value = Object.fromEntries(r.items.map((i) => [i.card_id, i.verdict]))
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
  window.addEventListener('keydown', onKey)
})
onUnmounted(() => window.removeEventListener('keydown', onKey))
</script>

<style scoped>
.back { display: inline-block; margin-bottom: 14px; text-decoration: none; }
.setup, .done { display: grid; gap: 14px; }
.run, .body { display: grid; gap: 12px; }
h1 { font-size: 1.5rem; }
h2 { font-size: 1.1rem; margin-top: 6px; }
fieldset { border: 0; display: grid; gap: 8px; }
legend { font-weight: 700; margin-bottom: 6px; }
select { padding: 8px 10px; border-radius: 8px; border: 1px solid var(--sx-line); font: inherit; max-width: 220px; }
.small { font-size: .85rem; }
.score { font-size: 3.2rem; font-weight: 800; text-align: center; color: var(--sx-blue); line-height: 1; }
.stats { justify-content: space-around; }
.topics { list-style: none; display: grid; gap: 8px; }
.topics li { display: grid; grid-template-columns: minmax(120px, 1.4fr) 2fr 44px; gap: 10px; align-items: center; }
.name { overflow-wrap: anywhere; font-size: .92rem; }
.miss summary { cursor: pointer; font-weight: 600; }
.miss .sx-answer { margin-top: 10px; }
.grades .sx-btn { flex: 1 1 120px; justify-content: center; }
@media (max-width: 560px) { .topics li { grid-template-columns: 1fr 44px; } .topics .sx-bar { grid-column: 1 / -1; order: 3; } }
.study-first { background: #fff8e6; border: 1px solid #f2d78a; border-radius: 10px; padding: 12px 14px; margin: 12px 0; }
.study-first p { margin: 4px 0 10px; }
.mode-opt { display: flex; gap: 10px; align-items: flex-start; padding: 10px 12px; border: 1px solid var(--sx-line); border-radius: 10px; cursor: pointer; text-decoration: none; color: inherit; }
.mode-opt small { display: block; color: #7b8794; margin-top: 2px; }
.mode-opt.on { border-color: #27ae60; background: #f0faf4; }
.mode-opt.locked { background: #f7f8fa; }
.write { display: grid; gap: 16px; }
.wq { display: grid; gap: 6px; }
.wq textarea { min-height: 84px; }
.ai-summary { background: #f0faf4; border-left: 4px solid #27ae60; padding: 10px 12px; border-radius: 6px; }
.verd { display: inline-block; font-size: .75rem; font-weight: 700; padding: 1px 8px; border-radius: 10px; margin-right: 6px; color: #fff; }
.verd.got { background: #27ae60; } .verd.partial { background: #e0a100; } .verd.missed { background: #d64545; }
.improve { color: #8a5a00; }
</style>