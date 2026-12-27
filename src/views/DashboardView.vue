<template>
  <div class="sx-page mid dashboard">
    <header class="top">
      <div>
        <h1>Your study sets</h1>
        <p v-if="!loading && documents.length" class="stats">
          <span>{{ readyCount }} {{ readyCount === 1 ? 'study set' : 'study sets' }}</span>
          <i aria-hidden="true">·</i>
          <span>{{ totalQuestions }} questions</span>
          <template v-if="totalDue > 0">
            <i aria-hidden="true">·</i>
            <router-link v-if="nextDue" :to="`/sets/${nextDue.document_id}/study`" class="due">{{ totalDue }} due today</router-link>
          </template>
          <template v-if="processingCount > 0">
            <i aria-hidden="true">·</i>
            <span>{{ processingCount }} processing</span>
          </template>
        </p>
        <p v-else class="sx-muted">Questions, not summaries. Go through them, then test yourself.</p>
      </div>
      <div class="sx-row">
        <router-link to="/browse" class="sx-btn">Browse community</router-link>
        <router-link to="/upload" class="sx-btn primary"><Plus :size="20" /> New study set</router-link>
      </div>
    </header>

    <div v-if="error" class="sx-notice err" style="margin-bottom: 16px">
      {{ error }} <button class="sx-link" @click="reload">Retry</button>
    </div>

    <div v-if="!loading && documents.length > 0" class="grid">
      <SetCard
        v-for="d in documents"
        :key="d.id"
        :doc="d"
        :summary="summaryById[d.id]"
        :deleting="deleting === d.id"
        :downloading="!!downloading[d.id]"
        :allowed="canDownload(d)"
        @delete="askDelete"
        @download="downloadDocx"
        @share="(d, on) => setVisibility(d.id, on)"
      />
    </div>

    <div v-else-if="!loading && !error" class="sx-card empty">
      <h2>No study sets yet</h2>
      <p class="sx-muted">Upload your lecture notes as a PDF or DOCX, plus past questions if you have them. SocraSeek turns them into questions with hints and follow-ups.</p>
      <router-link to="/upload" class="sx-btn primary big">Create your first study set</router-link>
    </div>

    <div v-if="loading" class="sx-card loading"><span class="sx-spin"></span> Loading your study sets…</div>

    <HowItWorks v-if="!loading" class="how" />

    <!-- Delete confirmation -->
    <div v-if="confirmId" class="modal-overlay" @click="confirmId = null">
      <div class="modal-content" role="dialog" aria-modal="true" aria-label="Delete study set" @click.stop>
        <h3>Delete this study set?</h3>
        <p class="sx-muted">This cannot be undone. The questions and your progress on them will be permanently deleted.</p>
        <div class="sx-row modal-actions">
          <button class="sx-btn big" @click="confirmId = null">Cancel</button>
          <button class="sx-btn primary big danger-fill" @click="doDelete">Delete</button>
        </div>
      </div>
    </div>
    <ToastContainer />
  </div>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import { api } from '@/api/http'
import { useDocuments } from '@/composables/useDocuments'
import { useDownload } from '@/composables/useDownload'
import { useToast } from '@/composables/useToast'
import { Plus } from 'lucide-vue-next'
import SetCard from '@/components/SetCard.vue'
import HowItWorks from '@/components/HowItWorks.vue'
import ToastContainer from '@/components/ToastContainer.vue'

const { showToast } = useToast()
const { documents, loading, error, fetchDocuments, remove, processingCount, setVisibility } = useDocuments({ toast: showToast })
const { canDownload, downloadDocx, downloading } = useDownload({ toast: showToast })

const summary = ref([])
const confirmId = ref(null)
const deleting = ref(null)

const summaryById = computed(() => Object.fromEntries(summary.value.map((s) => [s.document_id, s])))
const completed = computed(() => documents.value.filter((d) => d.status === 'COMPLETED'))
// The server summary can also hold community sets you have studied, which this page does not list.
// The header counts only the sets on screen, so it always adds up to the cards below it.
const shownSummary = computed(() => completed.value.map((d) => summaryById.value[d.id]).filter(Boolean))
const totalDue = computed(() => shownSummary.value.reduce((n, s) => n + (s.due || 0), 0))
const nextDue = computed(() => [...shownSummary.value].sort((a, b) => b.due - a.due).find((s) => s.due > 0))
const readyCount = computed(() => completed.value.length)
const totalQuestions = computed(() => completed.value.reduce((n, d) => n + (d.card_count || 0), 0))

const loadSummary = async () => {
  try {
    summary.value = await api.get('/study/summary')
  } catch {
    summary.value = [] // the dashboard works without the progress numbers
  }
}
const reload = async () => {
  await fetchDocuments()
  await loadSummary()
}

const askDelete = (id) => (confirmId.value = id)
const doDelete = async () => {
  const id = confirmId.value
  confirmId.value = null
  deleting.value = id
  await remove(id)
  deleting.value = null
}

watch(
  () => completed.value.length,
  () => loadSummary(),
)
onMounted(reload)
</script>
<style scoped>
.top { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 16px; margin-bottom: 32px; }
.top h1 { font-size: 24px; line-height: 34px; font-weight: 600; margin: 0; }
.stats { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; margin: 4px 0 0; color: var(--sx-muted); font-size: 16px; line-height: 24px; }
.top > div:first-child { flex: 1 1 360px; min-width: 0; }
.top > .sx-row { flex: none; flex-wrap: nowrap; }
.top .sx-row .sx-btn { white-space: nowrap; }
@media (max-width: 380px) {
  .top .sx-row { flex-direction: column; align-items: stretch; }
  .top .sx-row .sx-btn { width: 100%; flex: none; }
}
.stats i { font-style: normal; }
.stats .due { color: var(--sx-primary); font-weight: 500; text-decoration: none; }
.stats .due:hover { text-decoration: underline; }
.grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 24px; margin-bottom: 32px; }
.how { margin-top: 8px; }
.empty { display: grid; gap: 12px; justify-items: start; margin-bottom: 32px; }
.empty h2 { font-size: 20px; margin: 0; }
.empty p { margin: 0; }
.loading { display: flex; align-items: center; gap: 12px; color: var(--sx-muted); }
.modal-overlay { position: fixed; inset: 0; background: rgba(15, 23, 42, 0.4); display: grid; place-items: center; z-index: 2000; padding: 16px; }
.modal-content { background: #fff; border-radius: 16px; padding: 32px; max-width: 440px; width: 100%; box-shadow: 0 24px 48px -12px rgba(15, 23, 42, 0.3); }
.modal-content h3 { font-size: 20px; margin: 0 0 8px; }
.modal-content p { margin: 0 0 24px; }
.modal-actions { justify-content: flex-end; }
.danger-fill { background: var(--sx-red); }
.danger-fill:hover:not(:disabled) { background: #93000a; }
@media (max-width: 860px) {
  .grid { grid-template-columns: minmax(0, 1fr); gap: 16px; }
}
@media (max-width: 560px) {
  .top { margin-bottom: 20px; }
  .top .sx-row { width: 100%; }
  .top .sx-row .sx-btn { flex: 1 1 0; min-width: 0; padding: 0 12px; }
  .top .sx-row .primary { order: -1; }
}
</style>
