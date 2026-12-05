<template>
  <div class="sx-page narrow">
    <router-link :to="`/sets/${id}`" class="sx-muted back">← {{ title || 'Study set' }}</router-link>

    <div v-if="loading" class="sx-card"><span class="sx-spin"></span> Loading…</div>
    <div v-else-if="error" class="sx-notice err">
      {{ error }}
      <router-link v-if="needsUpgrade" to="/pricing"> See plans</router-link>
    </div>

    <!-- 1. choose what to study -->
    <section v-else-if="phase === 'setup'" class="sx-card setup">
      <h1>Study with questions</h1>
      <p class="sx-muted">
        Answer in your own words first. Stuck? Ask for a hint or let the tutor question you. Then check the
        answer and grade yourself honestly. Cards you miss come back until they stick.
      </p>

      <fieldset>
        <legend>What to study</legend>
        <label><input v-model="scope" type="radio" value="due" /> Due and new <span class="sx-muted">({{ counts.due + counts.fresh }})</span></label>
        <label><input v-model="scope" type="radio" value="all" /> Everything <span class="sx-muted">({{ cards.length }})</span></label>
        <label><input v-model="scope" type="radio" value="missed" /> Only ones I've missed <span class="sx-muted">({{ counts.missed }})</span></label>
      </fieldset>

      <fieldset v-if="topics.length > 1">
        <legend>Topics</legend>
        <div class="sx-row">
          <button v-for="t in topics" :key="t" class="sx-chip" :class="{ off: !picked.includes(t) }" @click="toggleTopic(t)">{{ t }}</button>
        </div>
      </fieldset>

      <fieldset>
        <legend>Session length</legend>
        <select v-model.number="size" aria-label="Session length">
          <option :value="10">10 cards</option>
          <option :value="20">20 cards</option>
          <option :value="0">All of them</option>
        </select>
      </fieldset>

      <p v-if="!pool.length" class="sx-notice info">Nothing matches that choice. {{ scope === 'due' ? 'Nothing is due right now — try “Everything”.' : '' }}</p>
      <button class="sx-btn primary big" :disabled="!pool.length" @click="start(pool)">Start · {{ pool.length }} cards</button>
    </section>

    <!-- 2. the Socratic loop -->
    <section v-else-if="phase !== 'done' && current" class="run">
      <div class="sx-progress" aria-hidden="true"><i :style="{ width: progressPct + '%' }"></i></div>
      <p class="sx-muted small">Card {{ index + 1 }} of {{ queue.length }}<span v-if="tries[current.id]"> · seen {{ tries[current.id] }}× this session</span></p>

      <div class="sx-card">
        <p class="sx-topic">{{ current.topic }}</p>
        <p class="sx-q">{{ current.question }}</p>

        <template v-if="phase === 'ask'">
          <textarea v-model="attempt" class="sx-input" placeholder="Your answer, in your own words (writing it makes it stick)…" aria-label="Your answer" maxlength="1500" @keydown.ctrl.enter.prevent="reveal" @keydown.meta.enter.prevent="reveal"></textarea>

          <div v-for="(h, i) in shownHints" :key="'h' + i" class="sx-hint">💡 {{ h }}</div>
          <div v-for="(t, i) in thread" :key="'t' + i" :class="t.role === 'tutor' ? 'sx-tutor' : 'sx-me'">
            <strong>{{ t.role === 'tutor' ? 'Tutor' : 'You' }}:</strong> {{ t.text }}
          </div>
          <p v-if="tutorError" class="sx-notice err">{{ tutorError }}</p>

          <div class="sx-row">
            <button class="sx-btn" :disabled="hintsShown >= current.hints.length" @click="hintsShown++">Hint ({{ hintsShown }}/{{ current.hints.length }})</button>
            <button class="sx-btn" :disabled="!attempt.trim() || thinking" @click="askTutor">
              <span v-if="thinking" class="sx-spin"></span>{{ thread.length ? 'Reply to tutor' : 'Think with me' }}
            </button>
            <button class="sx-btn primary" :class="{ pulse: readyToReveal }" @click="reveal">Show answer</button>
          </div>
          <p class="sx-muted small"><span class="sx-kbd">Ctrl</span> + <span class="sx-kbd">Enter</span> shows the answer</p>
        </template>

        <template v-else>
          <div v-if="attempt.trim()" class="sx-me"><strong>Your answer:</strong> {{ attempt }}</div>
          <AnswerText :text="current.answer" />

          <div v-if="current.deeper_question" class="deeper">
            <button v-if="!deeperOpen" class="sx-btn ghost" @click="deeperOpen = true">Go deeper →</button>
            <template v-else>
              <p class="sx-q small-q">🔎 {{ current.deeper_question }}</p>
              <button v-if="!deeperAnswer" class="sx-btn" @click="deeperAnswer = true">Reveal</button>
              <AnswerText v-else :text="current.deeper_answer" />
            </template>
          </div>

          <p class="sx-muted">How did you do?</p>
          <div class="sx-row grades">
            <button class="sx-btn got" @click="grade('got')"><span class="sx-kbd">1</span> Got it</button>
            <button class="sx-btn partial" @click="grade('partial')"><span class="sx-kbd">2</span> Partly</button>
            <button class="sx-btn missed" @click="grade('missed')"><span class="sx-kbd">3</span> Missed</button>
          </div>
        </template>
      </div>
    </section>

    <!-- 3. done -->
    <section v-else-if="phase === 'done'" class="sx-card done">
      <h1>Session complete</h1>
      <div class="sx-row stats">
        <div class="sx-stat"><b>{{ result.got }}</b><span>Got it</span></div>
        <div class="sx-stat"><b>{{ result.partial }}</b><span>Partly</span></div>
        <div class="sx-stat"><b>{{ result.missed }}</b><span>Missed</span></div>
      </div>
      <p v-if="unsent" class="sx-notice err">{{ unsent }} grade(s) could not be saved. <button class="sx-btn" @click="retryFlush">Retry</button></p>
      <p class="sx-muted">Missed and partly-known cards come back sooner; the ones you know are spaced further out.</p>
      <div class="sx-row">
        <button v-if="missedCards.length" class="sx-btn primary" @click="start(missedCards)">Practise the {{ missedCards.length }} I missed</button>
        <router-link :to="`/sets/${id}/test`" class="sx-btn">Test myself</router-link>
        <router-link :to="`/sets/${id}`" class="sx-btn ghost">Back to set</router-link>
      </div>
    </section>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useRoute } from 'vue-router'
import { api, errorMessage, ApiError } from '@/api/http'
import { useStudyData } from '@/composables/useStudyData'
import AnswerText from '@/components/AnswerText.vue'
import { pickCards, afterGrade, tally } from '@/study/queue'

const route = useRoute()
const id = route.params.id
const { cards, title, topics, loading, error, needsUpgrade, load, record, flush } = useStudyData(id)

const phase = ref('setup') // setup | ask | answer | done
const scope = ref(['due', 'all', 'missed'].includes(route.query.scope) ? route.query.scope : 'due')
const picked = ref([])
const size = ref(20)

const queue = ref([])
const index = ref(0)
const tries = ref({})
const grades = ref({})

const attempt = ref('')
const hintsShown = ref(0)
const thread = ref([])
const thinking = ref(false)
const tutorError = ref('')
const readyToReveal = ref(false)
const deeperOpen = ref(false)
const deeperAnswer = ref(false)
const unsent = ref(0)

const counts = computed(() => ({
  due: cards.value.filter((c) => !c.is_new && c.is_due).length,
  fresh: cards.value.filter((c) => c.is_new).length,
  missed: cards.value.filter((c) => !c.is_new && c.level === 0).length,
}))
const pool = computed(() => pickCards(cards.value, { scope: scope.value, topics: picked.value, limit: size.value || null }))
const current = computed(() => queue.value[index.value])
const shownHints = computed(() => (current.value ? current.value.hints.slice(0, hintsShown.value) : []))
const progressPct = computed(() => (queue.value.length ? Math.round((index.value / queue.value.length) * 100) : 0))
const result = computed(() => tally(grades.value))
const missedCards = computed(() => cards.value.filter((c) => grades.value[c.id] && grades.value[c.id] !== 'got'))

const toggleTopic = (t) => {
  picked.value = picked.value.includes(t) ? picked.value.filter((x) => x !== t) : [...picked.value, t]
}

const resetCard = () => {
  attempt.value = ''
  hintsShown.value = 0
  thread.value = []
  tutorError.value = ''
  readyToReveal.value = false
  deeperOpen.value = false
  deeperAnswer.value = false
}

const start = (list) => {
  queue.value = list.slice()
  index.value = 0
  tries.value = {}
  grades.value = {}
  resetCard()
  phase.value = queue.value.length ? 'ask' : 'setup'
}

const reveal = () => {
  if (phase.value === 'ask') phase.value = 'answer'
}

const askTutor = async () => {
  const text = attempt.value.trim()
  if (!text || thinking.value) return
  thinking.value = true
  tutorError.value = ''
  try {
    const r = await api.post(`/study/${id}/cards/${current.value.id}/probe`, { answer: text, history: thread.value })
    thread.value = [...thread.value, { role: 'student', text }, { role: 'tutor', text: r.reply }]
    attempt.value = ''
    readyToReveal.value = r.ready_to_reveal
  } catch (e) {
    tutorError.value =
      e instanceof ApiError && e.status === 429
        ? 'The tutor needs a breather — try a hint, or show the answer.'
        : errorMessage(e, 'The tutor is unavailable right now. You can still use hints and show the answer.')
  } finally {
    thinking.value = false
  }
}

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
  phase.value = 'done'
  unsent.value = await flush()
}
const retryFlush = async () => {
  unsent.value = await flush()
}

const onKey = (e) => {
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
onUnmounted(() => window.removeEventListener('keydown', onKey))
</script>

<style scoped>
.back { display: inline-block; margin-bottom: 14px; text-decoration: none; }
.setup, .run, .done { display: grid; gap: 14px; }
.setup h1, .done h1 { font-size: 1.5rem; }
fieldset { border: 0; display: grid; gap: 8px; }
legend { font-weight: 700; margin-bottom: 6px; }
select { padding: 8px 10px; border-radius: 8px; border: 1px solid var(--sx-line); font: inherit; max-width: 220px; }
.run .sx-card { display: grid; gap: 12px; }
.small { font-size: .85rem; }
.small-q { font-size: 1.05rem; }
.deeper { display: grid; gap: 8px; }
.grades .sx-btn { flex: 1 1 120px; justify-content: center; }
.stats { justify-content: space-around; }
.pulse { animation: pulse 1.6s ease-in-out 3; }
@keyframes pulse { 50% { box-shadow: 0 0 0 6px rgba(39, 174, 96, .25); } }
@media (prefers-reduced-motion: reduce) { .pulse { animation: none; } }
</style>
