<template>
  <article class="set" :class="cardStateClass">
    <!-- COMPLETED -->
    <template v-if="doc.status === 'COMPLETED'">
      <header class="head">
        <div class="titles">
          <div class="trow">
            <h3 class="document-title">{{ doc.title }}</h3>
            <span v-if="summary && summary.due" class="due-badge">{{ summary.due }} due</span>
            <span v-if="doc.is_premium_generation" class="tag">Deep set</span>
            <span v-if="doc.is_public" class="tag">Shared</span>
          </div>
          <p class="sub">{{ doc.card_count }} questions · {{ formatTime(doc.created_at) }}</p>
        </div>
        <div ref="menuEl" class="menu">
          <button class="sx-iconbtn" aria-haspopup="menu" :aria-expanded="menuOpen" aria-label="More actions" @click="menuOpen = !menuOpen"><Ellipsis :size="22" /></button>
          <div v-if="menuOpen" class="pop" role="menu">
            <router-link role="menuitem" :to="`/sets/${doc.id}`" @click="menuOpen = false"><List :size="18" /> All questions</router-link>
            <button v-if="allowed" role="menuitem" :disabled="downloading" @click="$emit('download', doc); menuOpen = false"><Download :size="18" /> {{ downloading ? 'Preparing…' : 'Download (.docx)' }}</button>
            <router-link v-else role="menuitem" to="/pricing" title="Downloads need a deep set or a paid plan"><Lock :size="18" /> Download (paid)</router-link>
            <button role="menuitem" @click="$emit('share', doc, !doc.is_public); menuOpen = false"><Share2 :size="18" /> {{ doc.is_public ? 'Make private' : 'Share with community' }}</button>
            <button role="menuitem" class="danger" :disabled="deleting" @click="$emit('delete', doc.id); menuOpen = false"><Trash2 :size="18" /> Delete</button>
          </div>
        </div>
      </header>

      <div v-if="summary" class="mastery">
        <div class="sx-bar" :title="`${summary.mastered} mastered of ${summary.total}`">
          <i class="m" :style="{ width: pct(summary.mastered) + '%' }"></i>
          <i class="l" :style="{ width: pct(learning) + '%' }"></i>
        </div>
        <p class="mtext">{{ summary.mastered }} mastered · {{ learning }} learning · {{ summary.new }} new</p>
      </div>

      <div class="actions">
        <router-link :to="`/sets/${doc.id}/study`" class="sx-btn primary big study">Study</router-link>
        <router-link :to="`/sets/${doc.id}/test`" class="sx-btn well big">Test</router-link>
        <router-link :to="`/sets/${doc.id}/voice`" class="sx-btn well big"><Mic :size="18" /> Voice</router-link>
      </div>
    </template>

    <!-- FAILED -->
    <template v-else-if="doc.status === 'FAILED'">
      <header class="head">
        <div class="titles">
          <h3 class="document-title">{{ doc.title }}</h3>
          <p class="sub failed">{{ doc.error_message || 'Processing failed.' }} Your credit was returned.</p>
        </div>
        <button class="sx-iconbtn" :disabled="deleting" title="Remove" aria-label="Remove" @click="$emit('delete', doc.id)"><X :size="22" /></button>
      </header>
    </template>

    <!-- PROCESSING -->
    <template v-else>
      <header class="head">
        <div class="titles">
          <div class="trow">
            <h3 class="document-title">{{ doc.title }}</h3>
            <span v-if="doc.is_premium_generation" class="tag">Deep set</span>
          </div>
          <p class="sub"><span class="dot"></span> {{ stageConfig.label }}</p>
        </div>
        <span class="pct">{{ doc.progress || 0 }}%</span>
      </header>
      <div class="sx-bar thick"><i class="m" :style="{ width: `${doc.progress || 0}%` }"></i></div>
      <p class="mtext">{{ doc.stage_message || 'Please wait…' }}</p>
      <div class="steps" aria-hidden="true">
        <span v-for="(s, i) in STAGES" :key="s.key" :class="{ done: i < stageIndex, now: i === stageIndex }">{{ s.label }}</span>
      </div>
      <p class="mtext">Usually takes a few minutes. You can leave this page.</p>
    </template>
  </article>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { Ellipsis, List, Download, Lock, Share2, Trash2, Mic, X } from 'lucide-vue-next'

const props = defineProps({
  doc: { type: Object, required: true },
  summary: { type: Object, default: null },
  deleting: { type: Boolean, default: false },
  downloading: { type: Boolean, default: false },
  allowed: { type: Boolean, default: false },
})
defineEmits(['delete', 'download', 'share'])

const menuOpen = ref(false)
const menuEl = ref(null)
const onDoc = (e) => {
  if (menuOpen.value && menuEl.value && !menuEl.value.contains(e.target)) menuOpen.value = false
}
const onEsc = (e) => {
  if (e.key === 'Escape') menuOpen.value = false
}
onMounted(() => {
  document.addEventListener('click', onDoc)
  document.addEventListener('keydown', onEsc)
})
onUnmounted(() => {
  document.removeEventListener('click', onDoc)
  document.removeEventListener('keydown', onEsc)
})

const STAGES = [
  { key: 'extracting', label: 'Reading' },
  { key: 'generating', label: 'Writing questions' },
  { key: 'saving', label: 'Saving' },
]
const LABELS = {
  queued: 'Waiting in line',
  retrying: 'Trying again',
  extracting: 'Reading your notes',
  generating: 'Writing questions',
  saving: 'Saving your set',
}
const stageConfig = computed(() => ({ label: LABELS[props.doc.stage] || LABELS.queued }))
const stageIndex = computed(() => STAGES.findIndex((s) => s.key === props.doc.stage))

const cardStateClass = computed(() => ({
  'state-completed': props.doc.status === 'COMPLETED',
  'state-failed': props.doc.status === 'FAILED',
  'state-processing': props.doc.status === 'PROCESSING' || props.doc.status === 'PENDING',
}))

const learning = computed(() => (props.summary ? Math.max(0, props.summary.total - props.summary.new - props.summary.mastered) : 0))
const pct = (n) => (props.summary && props.summary.total ? Math.round((n / props.summary.total) * 100) : 0)

const formatTime = (timestamp) => {
  const diff = Date.now() - new Date(timestamp).getTime()
  const minutes = Math.floor(diff / 60000)
  const hours = Math.floor(minutes / 60)
  const days = Math.floor(hours / 24)
  if (days > 0) return `${days}d ago`
  if (hours > 0) return `${hours}h ago`
  if (minutes > 0) return `${minutes}m ago`
  return 'just now'
}
</script>

<style scoped>
.set { background: var(--sx-card); border-radius: 16px; box-shadow: var(--sx-shadow); padding: 32px; display: grid; gap: 16px; align-content: start; min-width: 0; font-family: var(--sx-font); color: var(--sx-ink); }
.head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
.titles { min-width: 0; }
.trow { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 10px; }
.document-title { font-size: 20px; line-height: 28px; font-weight: 600; letter-spacing: -0.2px; margin: 0; overflow-wrap: anywhere; }
.due-badge { background: var(--sx-primary-soft); color: var(--sx-primary-ink); font-size: 12px; font-weight: 600; padding: 2px 10px; border-radius: 999px; white-space: nowrap; }
.tag { background: var(--sx-well); color: var(--sx-muted); font-size: 12px; font-weight: 600; padding: 2px 10px; border-radius: 999px; white-space: nowrap; }
.sub { margin: 4px 0 0; color: var(--sx-muted); font-size: 14px; display: flex; align-items: center; gap: 8px; }
.sub.failed { color: var(--sx-red-ink); display: block; }
.menu { position: relative; flex: none; margin: -6px -10px 0 0; }
.pop { position: absolute; right: 0; top: 44px; z-index: 20; min-width: 220px; background: #fff; border-radius: 12px; box-shadow: 0 12px 32px -8px rgba(15, 23, 42, 0.25), 0 0 0 1px var(--sx-line); padding: 6px; display: grid; }
.pop a, .pop button { display: flex; align-items: center; gap: 12px; padding: 10px 12px; border-radius: 8px; border: 0; background: none; font: inherit; font-size: 14px; color: var(--sx-ink); text-align: left; text-decoration: none; cursor: pointer; }
.pop a:hover, .pop button:hover { background: var(--sx-well); }
.pop .danger { color: var(--sx-red); }
.mastery { display: grid; gap: 8px; }
.mtext { margin: 0; color: var(--sx-muted); font-size: 14px; }
.sx-bar.thick { height: 6px; }
.actions { display: flex; gap: 8px; margin-top: 8px; }
.actions .study { flex: 1 1 auto; }
.actions .sx-btn.big { min-height: 56px; }
.actions .well { padding: 0 20px; }
.pct { font-weight: 600; color: var(--sx-primary); }
.dot { width: 8px; height: 8px; border-radius: 50%; background: var(--sx-primary); animation: pulse 1.4s ease-in-out infinite; }
@keyframes pulse { 50% { opacity: 0.3; } }
.steps { display: flex; gap: 8px; flex-wrap: wrap; font-size: 12px; font-weight: 600; color: var(--sx-muted); }
.steps span { background: var(--sx-well); border-radius: 999px; padding: 2px 10px; }
.steps .done { background: var(--sx-primary-soft); color: var(--sx-primary-ink); }
.steps .now { background: var(--sx-ink); color: #fff; }
.state-failed { background: var(--sx-red-soft); box-shadow: none; align-self: start; }
.state-failed .document-title { color: var(--sx-red-ink); }
@media (max-width: 560px) {
  .set { padding: 24px; }
  .actions .well { padding: 0 16px; }
}
@media (prefers-reduced-motion: reduce) { .dot { animation: none; } }
</style>
