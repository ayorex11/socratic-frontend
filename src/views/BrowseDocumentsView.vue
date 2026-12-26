<template>
  <div class="sx-page">
    <header class="top">
      <div>
        <h1>Browse Community Study Sets</h1>
        <p class="sx-muted">Discover Q&amp;A sets shared by other students. Your progress on them is yours alone.</p>
      </div>
      <router-link to="/upload" class="sx-btn big"><FileUp :size="20" /> Upload document</router-link>
    </header>

    <div class="bar">
      <label class="sx-search white grow">
        <Search :size="20" aria-hidden="true" />
        <input v-model="q" type="search" placeholder="Search by title or author…" aria-label="Search sets" />
      </label>
      <label class="sort">
        <span class="sx-muted">Sort by</span>
        <select v-model="sortBy" class="sx-select pill" aria-label="Sort sets">
          <option value="newest">Newest first</option>
          <option value="title_asc">Title (A–Z)</option>
          <option value="title_desc">Title (Z–A)</option>
          <option value="most_questions">Most questions</option>
        </select>
      </label>
    </div>

    <p v-if="error" class="sx-notice err">{{ error }}</p>

    <p v-if="!loading && items.length > 0" class="found">
      <span>{{ shown.length }} {{ shown.length === 1 ? 'set' : 'sets' }} found<template v-if="q"> for “{{ q }}”</template></span>
      <button v-if="q" class="sx-link" @click="q = ''">Clear search</button>
    </p>

    <div v-if="!loading && shown.length > 0" class="grid">
      <article v-for="s in shown" :key="s.id" class="set">
        <div class="head">
          <h2 class="doc-title">{{ s.title }}</h2>
          <span v-if="s.is_premium_generation" class="tag"><Lock :size="12" /> Premium</span>
        </div>
        <p class="sub">by {{ s.author }} · {{ s.card_count }} {{ s.card_count === 1 ? 'question' : 'questions' }}</p>
        <div class="actions" :class="{ stacked: locked(s) }">
          <router-link v-if="locked(s)" to="/pricing" class="sx-btn big lock"><Lock :size="18" /> Unlock with Premium</router-link>
          <router-link v-else :to="`/sets/${s.id}/study`" class="sx-btn primary big go">Study</router-link>
          <router-link :to="`/sets/${s.id}`" class="sx-btn big prev" :class="{ well: !locked(s) }">Preview</router-link>
        </div>
      </article>
    </div>

    <div v-if="!loading && nextBefore" class="more">
      <button class="sx-btn big" :disabled="loadingMore" @click="loadMore">{{ loadingMore ? 'Loading…' : 'Load more' }}</button>
    </div>

    <div v-if="!loading && !error && items.length === 0" class="sx-card empty">
      <Users :size="32" class="eico" />
      <h2>No community sets yet</h2>
      <p class="sx-muted">Be the first. Open any finished study set, choose <strong>Share with community</strong>, and it appears here within a minute.</p>
      <router-link to="/dashboard" class="sx-btn primary big">Go to my study sets</router-link>
    </div>

    <div v-if="!loading && items.length > 0 && shown.length === 0" class="sx-card empty">
      <h2>No sets found</h2>
      <p class="sx-muted">Try a different search.</p>
      <button class="sx-btn big" @click="q = ''">Clear search</button>
    </div>

    <div v-if="loading" class="sx-card loading"><span class="sx-spin"></span> Loading community sets…</div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { FileUp, Search, Lock, Users } from 'lucide-vue-next'
import { api, errorMessage } from '@/api/http'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
const isPaid = computed(() => !!auth.user?.premium_user)
const locked = (s) => s.is_premium_generation && !isPaid.value

const items = ref([])
const nextBefore = ref(null)
const loading = ref(true)
const loadingMore = ref(false)
const error = ref('')
const q = ref('')
const sortBy = ref('newest')

const shown = computed(() => {
  const needle = q.value.trim().toLowerCase()
  let list = needle
    ? items.value.filter((s) => s.title.toLowerCase().includes(needle) || (s.author || '').toLowerCase().includes(needle))
    : [...items.value]
  if (sortBy.value === 'title_asc') list.sort((a, b) => a.title.localeCompare(b.title))
  else if (sortBy.value === 'title_desc') list.sort((a, b) => b.title.localeCompare(a.title))
  else if (sortBy.value === 'most_questions') list.sort((a, b) => b.card_count - a.card_count)
  return list
})

const page = (before) => {
  const qs = new URLSearchParams({ limit: '24' })
  if (before) qs.set('before', before)
  return api.get(`/community?${qs}`)
}

onMounted(async () => {
  try {
    const d = await page(null)
    items.value = d.items
    nextBefore.value = d.next_before
  } catch (e) {
    error.value = errorMessage(e, 'Could not load community sets.')
  } finally {
    loading.value = false
  }
})

const loadMore = async () => {
  loadingMore.value = true
  try {
    const d = await page(nextBefore.value)
    items.value = [...items.value, ...d.items]
    nextBefore.value = d.next_before
  } catch (e) {
    error.value = errorMessage(e, 'Could not load more.')
  } finally {
    loadingMore.value = false
  }
}
</script>
<style scoped>
.top { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 16px; margin-bottom: 32px; }
.top h1 { font-size: 24px; line-height: 34px; font-weight: 600; margin: 0; }
.top p { margin: 2px 0 0; }
.bar { display: flex; gap: 16px; align-items: center; margin-bottom: 16px; }
.grow { flex: 1 1 auto; min-width: 0; }
.sort { display: flex; align-items: center; gap: 12px; font-size: 14px; flex: none; }
.sx-select.pill { width: auto; min-width: 160px; background: var(--sx-card); box-shadow: var(--sx-shadow); border-radius: 12px; font-weight: 500; font-size: 14px; }
.found { display: flex; align-items: center; gap: 12px; margin: 8px 0 20px; font-size: 14px; color: var(--sx-muted); }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(300px, 100%), 1fr)); gap: 24px; margin-bottom: 32px; }
.set { background: var(--sx-card); border-radius: 16px; box-shadow: var(--sx-shadow); padding: 24px; display: flex; flex-direction: column; gap: 8px; min-width: 0; }
.head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
.doc-title { font-size: 20px; line-height: 28px; font-weight: 600; letter-spacing: -0.2px; margin: 0; overflow-wrap: anywhere; }
.tag { display: inline-flex; align-items: center; gap: 4px; flex: none; background: var(--sx-well); color: var(--sx-muted); font-size: 12px; font-weight: 600; padding: 3px 10px; border-radius: 999px; margin-top: 2px; }
.sub { margin: 0; color: var(--sx-muted); font-size: 16px; overflow-wrap: anywhere; }
.actions { display: flex; gap: 8px; margin-top: auto; padding-top: 16px; }
.actions.stacked { flex-direction: column; }
.actions .go { flex: 1 1 auto; }
.actions .prev { flex: none; box-shadow: none; }
.actions .well { padding: 0 20px; }
.actions .lock, .actions.stacked .prev { width: 100%; box-shadow: none; background: transparent; border: 1px solid var(--sx-line); min-height: 48px; }
.actions .lock:hover, .actions.stacked .prev:hover { background: var(--sx-well); }
.more { display: flex; justify-content: center; margin-bottom: 32px; }
.empty { display: grid; justify-items: center; text-align: center; gap: 12px; padding: 56px 24px; }
.empty h2 { font-size: 20px; margin: 0; }
.empty p { margin: 0; max-width: 460px; }
.eico { color: var(--sx-primary); }
.loading { display: flex; align-items: center; gap: 12px; color: var(--sx-muted); }
@media (max-width: 640px) {
  .top { margin-bottom: 20px; }
  .top .sx-btn { width: 100%; }
  .bar { flex-direction: column; align-items: stretch; gap: 12px; }
  .sort { justify-content: space-between; }
  .sx-select.pill { flex: 1 1 auto; }
}
</style>