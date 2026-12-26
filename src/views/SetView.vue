<template>
  <div class="sx-page">
    <div v-if="loading" class="sx-card"><span class="sx-spin"></span> Loading…</div>
    <div v-else-if="error" class="sx-notice err">
      {{ error }}
      <router-link v-if="needsUpgrade" to="/pricing"> See plans</router-link>
    </div>

    <template v-else>
      <router-link to="/dashboard" class="sx-back sx-noprint"><ArrowLeft :size="20" /> Dashboard</router-link>
      <header class="top">
        <div>
          <h1>{{ title }} <span class="dash">—</span> All questions</h1>
          <p class="sx-muted">{{ cards.length }} questions · {{ topics.length }} {{ topics.length === 1 ? 'topic' : 'topics' }}</p>
          <div class="mastery sx-noprint">
            <div class="sx-bar"><i class="m" :style="{ width: pct(mastered) + '%' }"></i><i class="l" :style="{ width: pct(learning) + '%' }"></i></div>
            <span class="sx-muted">{{ mastered }} mastered · {{ learning }} learning · {{ fresh }} new<strong v-if="due" class="duebit"> · {{ due }} due</strong></span>
          </div>
        </div>
        <div class="sx-row sx-noprint">
          <router-link :to="`/sets/${id}/test`" class="sx-btn big">Test</router-link>
          <router-link :to="`/sets/${id}/voice`" class="sx-btn big"><Mic :size="20" /> Voice</router-link>
          <router-link :to="`/sets/${id}/study`" class="sx-btn primary big">Study set</router-link>
        </div>
      </header>

      <div class="cols">
        <aside class="side sx-noprint" aria-label="Topics">
          <p class="sx-label side-h">Topics</p>
          <div class="tlist">
            <button type="button" class="t" :class="{ on: !topicFilter }" @click="topicFilter = ''"><span>All topics</span><b>{{ cards.length }}</b></button>
            <button v-for="g in grouped" :key="g.topic" type="button" class="t" :class="{ on: topicFilter === g.topic }" @click="topicFilter = g.topic"><span>{{ g.topic }}</span><b>{{ g.cards.length }}</b></button>
          </div>

          <div v-if="attempts.length" class="tests">
            <p class="sx-label side-h">Recent tests</p>
            <ul>
              <li v-for="a in attempts.slice(0, 4)" :key="a.id">
                <b>{{ a.percentage }}%</b>
                <span class="sx-muted">{{ a.got }} got · {{ a.missed }} missed<br />{{ new Date(a.created_at).toLocaleDateString() }}</span>
              </li>
            </ul>
          </div>
        </aside>

        <main class="main">
          <label class="sx-search white sx-noprint">
            <Search :size="20" aria-hidden="true" />
            <input v-model="search" type="search" placeholder="Search questions or answers…" aria-label="Search questions or answers" />
          </label>

          <div class="tools sx-noprint">
            <label class="chk"><input v-model="showAnswers" type="checkbox" class="sx-check" /> Show all answers</label>
            <span class="grow"></span>
            <template v-if="meta?.is_owner">
              <button v-if="allowed" class="sx-btn sm" :disabled="downloading" @click="download"><Download :size="16" /> {{ downloading ? 'Preparing…' : 'Download .docx' }}</button>
              <button v-if="allowed" class="sx-btn sm" @click="print"><Printer :size="16" /> Print / PDF</button>
              <router-link v-else to="/pricing" class="sx-btn sm" title="Downloads are for paid generations and premium users"><Lock :size="16" /> Download (paid)</router-link>
            </template>
          </div>

          <div v-for="g in visible" :key="g.topic" class="topic sx-card">
            <button class="thead" :aria-expanded="isOpen(g.topic)" @click="toggleTopic(g.topic)">
              <span class="tt"><strong>{{ g.topic }}</strong><span class="sx-muted">{{ g.cards.length }} {{ g.cards.length === 1 ? 'question' : 'questions' }}</span></span>
              <component :is="isOpen(g.topic) ? ChevronUp : ChevronDown" :size="20" class="chev" />
            </button>
            <ul v-if="isOpen(g.topic)" class="qs">
              <li v-for="c in g.cards" :key="c.id" class="q">
                <div class="qrow">
                  <p class="qt">{{ c.question }}</p>
                  <button v-if="!showAnswers" class="sx-link sx-noprint" @click="toggleQ(c.id)">{{ openQ.has(c.id) ? 'Hide answer' : 'Show answer' }}</button>
                </div>
                <AnswerText v-if="showAnswers || openQ.has(c.id)" :text="c.answer" />
              </li>
            </ul>
          </div>
          <p v-if="!visible.length" class="sx-card sx-muted">No questions match{{ search ? ` “${search}”` : '' }}.</p>

          <div v-if="meta?.is_owner" class="manage sx-noprint">
            <label class="chk">
              <input type="checkbox" class="sx-check" :checked="meta.is_public" @change="toggleShare($event.target.checked)" />
              <span>Share with the community<small class="sx-muted">{{ meta.is_public ? 'Public: other students can study and test it.' : 'Private: only you can see it.' }}</small></span>
            </label>
            <button class="sx-btn ghost danger sm" @click="remove"><Trash2 :size="16" /> Delete this study set</button>
          </div>
        </main>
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
import { ArrowLeft, Mic, Search, ChevronDown, ChevronUp, Download, Printer, Lock, Trash2 } from 'lucide-vue-next'
import AnswerText from '@/components/AnswerText.vue'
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
const search = ref('')
const topicFilter = ref('')
const openT = ref(new Set())
const openQ = ref(new Set())
const initialised = ref(false)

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

const visible = computed(() => {
  const s = search.value.trim().toLowerCase()
  return grouped.value
    .filter((g) => !topicFilter.value || g.topic === topicFilter.value)
    .map((g) => ({ ...g, cards: s ? g.cards.filter((c) => c.question.toLowerCase().includes(s) || c.answer.toLowerCase().includes(s)) : g.cards }))
    .filter((g) => g.cards.length)
})
const searching = computed(() => !!search.value.trim() || !!topicFilter.value)
const isOpen = (t) => searching.value || showAnswers.value || openT.value.has(t)
const toggleTopic = (t) => {
  if (searching.value || showAnswers.value) return
  const n = new Set(openT.value)
  n.has(t) ? n.delete(t) : n.add(t)
  openT.value = n
}
const toggleQ = (id) => {
  const n = new Set(openQ.value)
  n.has(id) ? n.delete(id) : n.add(id)
  openQ.value = n
}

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
  if (!initialised.value && grouped.value.length) {
    openT.value = new Set([grouped.value[0].topic])
    initialised.value = true
  }
  try {
    meta.value = await api.get(`/documents/${id}`)
    attempts.value = await api.get(`/study/${id}/attempts`)
  } catch {
    /* the page works without the extras */
  }
})
</script>
<style scoped>
.top { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-end; gap: 16px; margin: 12px 0 28px; }
.top h1 { font-size: 24px; line-height: 34px; font-weight: 600; margin: 0; }
.dash { color: var(--sx-muted); font-weight: 400; }
.top p { margin: 2px 0 0; }
.mastery { margin-top: 10px; display: grid; gap: 6px; max-width: 340px; font-size: 14px; }
.duebit { color: var(--sx-primary); font-weight: 600; }
.cols { display: grid; grid-template-columns: 240px minmax(0, 1fr); gap: 32px; align-items: start; }
.side { position: sticky; top: 94px; }
.side-h { padding: 0 16px; margin: 0 0 8px; }
.tlist { display: grid; gap: 2px; }
.t { display: flex; justify-content: space-between; align-items: center; gap: 12px; text-align: left; border: 0; background: transparent; padding: 8px 16px; min-height: 40px; border-radius: 8px; font: inherit; font-size: 16px; color: var(--sx-muted); cursor: pointer; }
.t b { font-size: 12px; font-weight: 600; }
.t:hover { background: var(--sx-well); }
.t.on { background: #fff; color: var(--sx-ink); font-weight: 500; box-shadow: var(--sx-shadow); }
.tests { margin-top: 28px; }
.tests ul { list-style: none; margin: 0; padding: 0 16px; display: grid; gap: 10px; }
.tests li { display: flex; gap: 12px; align-items: baseline; font-size: 14px; }
.tests b { min-width: 44px; font-size: 16px; }
.main { display: grid; gap: 16px; min-width: 0; }
.tools { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.tools .grow { flex: 1 1 0; }
.chk { display: inline-flex; align-items: flex-start; gap: 12px; font-size: 14px; cursor: pointer; }
.chk small { display: block; }
.topic { padding: 0; overflow: hidden; }
.thead { width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 24px 32px; background: none; border: 0; font: inherit; color: var(--sx-ink); cursor: pointer; text-align: left; }
.tt { display: flex; align-items: baseline; gap: 16px; flex-wrap: wrap; }
.tt strong { font-size: 18px; line-height: 26px; font-weight: 600; }
.tt span { font-size: 14px; }
.chev { flex: none; color: var(--sx-muted); }
.qs { list-style: none; margin: 0; padding: 0 32px 8px; border-top: 1px solid var(--sx-line); }
.q { padding: 16px 0; border-bottom: 1px solid var(--sx-line); display: grid; gap: 12px; }
.q:last-child { border-bottom: 0; }
.qrow { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; }
.qt { margin: 0; flex: 1 1 auto; min-width: 0; }
.qrow .sx-link { flex: none; white-space: nowrap; }
.manage { margin-top: 16px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 16px; }
@media (max-width: 860px) {
  .cols { grid-template-columns: minmax(0, 1fr); gap: 16px; }
  .side { position: static; }
  .side-h { display: none; }
  .tlist { display: flex; gap: 8px; overflow-x: auto; padding-bottom: 4px; margin: 0 -16px; padding: 0 16px 4px; scrollbar-width: none; }
  .tlist::-webkit-scrollbar { display: none; }
  .t { flex: none; border-radius: 999px; padding: 8px 16px; background: var(--sx-well); gap: 6px; font-size: 14px; white-space: nowrap; }
  .t b { display: none; }
  .t.on { background: #fff; }
  .tests { display: none; }
  .thead { padding: 20px 24px; }
  .tt { flex-direction: column; gap: 2px; }
  .qs { padding: 0 24px 8px; }
  .qrow { flex-direction: column; gap: 6px; }
  .top { margin-bottom: 16px; }
  .top .sx-row { width: 100%; }
  .top .sx-row .sx-btn { flex: 1 1 0; }
  .top .sx-row .primary { order: -1; flex: 1 1 100%; }
}
@media print {
  .cols { display: block; }
  .topic { break-inside: avoid; }
}
</style>
