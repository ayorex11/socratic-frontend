<template>
  <div class="sx-page">
    <router-link to="/dashboard" class="sx-muted back sx-noprint">← My study sets</router-link>

    <div v-if="loading" class="sx-card"><span class="sx-spin"></span> Loading…</div>
    <div v-else-if="error" class="sx-notice err">
      {{ error }}
      <router-link v-if="needsUpgrade" to="/pricing"> See plans</router-link>
    </div>

    <template v-else>
      <header class="sx-head">
        <div>
          <h1>{{ title }}</h1>
          <p>{{ cards.length }} questions · {{ topics.length }} topics</p>
        </div>
        <div class="sx-row sx-noprint">
          <label v-if="meta?.is_owner" class="share">
            <input type="checkbox" :checked="meta.is_public" @change="toggleShare($event.target.checked)" />
            Share with the community
          </label>
        </div>
      </header>

      <HowItWorks compact class="sx-noprint" />

      <section class="sx-grid modes sx-noprint">
        <router-link :to="`/sets/${id}/study`" class="sx-card mode">
          <h2>1. 🧠 Study first</h2>
          <p class="sx-muted">Answer, get hints, let the tutor question you. Missed cards come back.</p>
          <strong v-if="due">{{ due }} due now</strong>
        </router-link>
        <router-link :to="`/sets/${id}/test`" class="sx-card mode">
          <h2>2. 📝 Then test</h2>
          <p class="sx-muted">No hints. Answer, reveal, grade yourself, see your weak topics.</p>
        </router-link>
        <router-link :to="`/sets/${id}/voice`" class="sx-card mode">
          <h2>3. 🎧 Say it aloud</h2>
          <p class="sx-muted">It asks, you answer aloud, it replies. Hands-free revision.</p>
        </router-link>
      </section>

      <section class="sx-card sx-noprint">
        <div class="sx-bar big-bar">
          <i class="m" :style="{ width: pct(mastered) + '%' }"></i>
          <i class="l" :style="{ width: pct(learning) + '%' }"></i>
        </div>
        <p class="sx-muted">{{ mastered }} mastered · {{ learning }} learning · {{ fresh }} new</p>
      </section>

      <section v-if="attempts.length" class="sx-card sx-noprint">
        <h2>Your tests</h2>
        <ul class="attempts">
          <li v-for="a in attempts.slice(0, 5)" :key="a.id">
            <b>{{ a.percentage }}%</b>
            <span class="sx-muted">{{ a.got }} got · {{ a.partial }} partly · {{ a.missed }} missed — {{ new Date(a.created_at).toLocaleDateString() }}</span>
          </li>
        </ul>
      </section>

      <section class="notes">
        <div class="sx-row sx-noprint head">
          <h2>All questions</h2>
          <label><input v-model="showAnswers" type="checkbox" /> Show answers</label>
          <template v-if="meta?.is_owner">
            <button v-if="allowed" class="sx-btn" :disabled="downloading" @click="download">
              {{ downloading ? 'Preparing…' : '⬇ Download (.docx)' }}
            </button>
            <button v-if="allowed" class="sx-btn" @click="print">🖨 Print / PDF</button>
            <router-link v-else to="/pricing" class="sx-btn" title="Downloads are for paid generations and premium users">🔒 Download (paid)</router-link>
          </template>
        </div>
        <p class="sx-muted sx-noprint">Cover the answers and try each question from memory — or open one at a time.</p>
        <div v-for="g in grouped" :key="g.topic" class="topic">
          <h3>{{ g.topic }} <span class="sx-muted small">· {{ g.cards.length }}</span></h3>
          <div v-for="c in g.cards" :key="c.id" class="sx-card note">
            <p class="q"><span class="tag">Q</span> {{ c.question }}</p>
            <AnswerText v-if="showAnswers" :text="c.answer" />
            <details v-else>
              <summary class="sx-noprint">Show answer</summary>
              <AnswerText :text="c.answer" />
            </details>
          </div>
        </div>
      </section>

      <div v-if="meta?.is_owner" class="sx-noprint danger-zone">
        <button class="sx-btn ghost danger" @click="remove">Delete this study set</button>
      </div>
    </template>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api, errorMessage } from '@/api/http'
import { useStudyData } from '@/composables/useStudyData'
import { useToast } from '@/composables/useToast'
import AnswerText from '@/components/AnswerText.vue'
import HowItWorks from '@/components/HowItWorks.vue'
import { useDownload } from '@/composables/useDownload'

const route = useRoute()
const router = useRouter()
const id = route.params.id
const { showToast } = useToast()
const { cards, title, topics, loading, error, needsUpgrade, load } = useStudyData(id)

const { canDownload, downloadDocx, downloading: busy } = useDownload({ toast: showToast })
const meta = ref(null)
const attempts = ref([])
const showAnswers = ref(false)

const docRef = computed(() => ({ id, title: title.value, is_owner: !!meta.value?.is_owner, is_premium_generation: !!meta.value?.is_premium_generation }))
const allowed = computed(() => canDownload(docRef.value))
const downloading = computed(() => !!busy.value[id])
const download = () => downloadDocx(docRef.value)

const due = computed(() => cards.value.filter((c) => !c.is_new && c.is_due).length)
const fresh = computed(() => cards.value.filter((c) => c.is_new).length)
const mastered = computed(() => cards.value.filter((c) => c.mastered).length)
const learning = computed(() => Math.max(0, cards.value.length - fresh.value - mastered.value))
const pct = (n) => (cards.value.length ? Math.round((n / cards.value.length) * 100) : 0)
const grouped = computed(() => {
  const out = []
  for (const c of cards.value) {
    let g = out.find((x) => x.topic === c.topic)
    if (!g) out.push((g = { topic: c.topic, cards: [] }))
    g.cards.push(c)
  }
  return out
})

const toggleShare = async (on) => {
  try {
    await api.patch(`/documents/${id}/visibility`, { is_public: on })
    meta.value = { ...meta.value, is_public: on }
    showToast(on ? 'Shared with the community' : 'Now private', 'success')
  } catch (e) {
    showToast(errorMessage(e, 'Could not change visibility'), 'error')
  }
}

const remove = async () => {
  if (!window.confirm('Delete this study set and your progress on it? This cannot be undone.')) return
  try {
    await api.del(`/documents/${id}`)
    router.push('/dashboard')
  } catch (e) {
    showToast(errorMessage(e, 'Could not delete'), 'error')
  }
}

const print = () => {
  if (!allowed.value) return
  showAnswers.value = true
  setTimeout(() => window.print(), 50)
}

onMounted(async () => {
  await load()
  if (error.value) return
  try {
    meta.value = await api.get(`/documents/${id}`)
    attempts.value = await api.get(`/study/${id}/attempts`)
  } catch {
    /* the page works without the extras */
  }
})
</script>

<style scoped>
.back { display: inline-block; margin-bottom: 14px; text-decoration: none; }
.modes { grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); margin-bottom: 14px; }
.mode { text-decoration: none; color: inherit; display: grid; gap: 6px; transition: box-shadow .15s, transform .1s; }
.mode:hover { box-shadow: 0 4px 14px rgba(0, 0, 0, .08); transform: translateY(-1px); }
.mode h2 { font-size: 1.15rem; }
.mode strong { color: var(--sx-amber); font-size: .9rem; }
.big-bar { height: 12px; margin-bottom: 8px; }
.share { display: flex; gap: 8px; align-items: center; }
.attempts { list-style: none; display: grid; gap: 6px; margin-top: 8px; }
.attempts b { display: inline-block; min-width: 48px; }
section { margin-bottom: 18px; }
.notes .head { justify-content: space-between; margin-top: 8px; }
.topic h3 { margin: 18px 0 8px; font-size: 1.05rem; }
.note { margin-bottom: 8px; padding: 12px 14px; }
.q { font-weight: 600; margin-bottom: 8px; }
.tag { display: inline-block; background: var(--sx-blue); color: #fff; border-radius: 5px; padding: 0 6px; margin-right: 6px; font-size: .78rem; }
summary { cursor: pointer; color: var(--sx-blue); font-weight: 600; }
.small { font-size: .85rem; }
.danger-zone { margin-top: 28px; text-align: center; }
</style>
