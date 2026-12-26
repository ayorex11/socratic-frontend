<template>
  <section class="picker">
    <div class="head">
      <div>
        <h2>{{ label }}</h2>
        <p class="sx-muted">{{ summary }}</p>
      </div>
      <button type="button" class="sx-link" @click="toggleAll">{{ allOn ? 'Clear all' : 'Select all' }}</button>
    </div>

    <label v-if="rows.length > 6" class="sx-search">
      <Search :size="20" aria-hidden="true" />
      <input v-model="q" type="search" :placeholder="`Search ${label.toLowerCase()}…`" :aria-label="`Search ${label.toLowerCase()}`" />
    </label>

    <ul class="list">
      <li v-for="t in shown" :key="t.name" class="row">
        <div class="line">
          <input :id="'tp-' + t.i" type="checkbox" class="sx-check" :checked="modelValue.includes(t.name)" @change="toggle(t.name)" />
          <label :for="'tp-' + t.i" class="txt">
            <span class="name">{{ t.name }}</span>
            <span class="sx-muted meta">{{ t.count }} {{ t.count === 1 ? 'card' : 'cards' }}<template v-if="t.due"> · {{ t.due }} due</template></span>
          </label>
          <button type="button" class="chev" :aria-expanded="open === t.name" :aria-label="`Show questions in ${t.name}`" @click="open = open === t.name ? '' : t.name">
            <component :is="open === t.name ? ChevronUp : ChevronDown" :size="20" />
          </button>
        </div>
        <ul v-if="open === t.name" class="qs">
          <li v-for="c in t.cards.slice(0, 8)" :key="c.id">{{ c.question }}</li>
          <li v-if="t.cards.length > 8" class="sx-muted">and {{ t.cards.length - 8 }} more</li>
        </ul>
      </li>
      <li v-if="!shown.length" class="sx-muted empty">Nothing matches “{{ q }}”.</li>
    </ul>
  </section>
</template>

<script setup>
import { ref, computed } from 'vue'
import { Search, ChevronDown, ChevronUp } from 'lucide-vue-next'

const props = defineProps({
  cards: { type: Array, required: true },
  modelValue: { type: Array, required: true },
  label: { type: String, default: 'Topics' },
  selectedCount: { type: Number, default: null },
})
const emit = defineEmits(['update:modelValue'])

const q = ref('')
const open = ref('')

const rows = computed(() => {
  const by = new Map()
  for (const c of props.cards) {
    if (!by.has(c.topic)) by.set(c.topic, [])
    by.get(c.topic).push(c)
  }
  return [...by.entries()].map(([name, cards], i) => ({
    i,
    name,
    cards,
    count: cards.length,
    due: cards.filter((c) => !c.is_new && c.is_due).length,
  }))
})
const shown = computed(() => {
  const s = q.value.trim().toLowerCase()
  return s ? rows.value.filter((r) => r.name.toLowerCase().includes(s) || r.cards.some((c) => c.question.toLowerCase().includes(s))) : rows.value
})
const allOn = computed(() => rows.value.length > 0 && rows.value.every((r) => props.modelValue.includes(r.name)))
const picked = computed(() => rows.value.filter((r) => props.modelValue.includes(r.name)))
const summary = computed(() => {
  const n = props.selectedCount ?? picked.value.reduce((a, r) => a + r.count, 0)
  return `${picked.value.length} of ${rows.value.length} ${props.label.toLowerCase()} · ${n} cards selected`
})

const toggle = (name) => {
  emit('update:modelValue', props.modelValue.includes(name) ? props.modelValue.filter((x) => x !== name) : [...props.modelValue, name])
}
const toggleAll = () => emit('update:modelValue', allOn.value ? [] : rows.value.map((r) => r.name))
</script>

<style scoped>
.head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; margin-bottom: 20px; }
h2 { font-size: 18px; line-height: 26px; font-weight: 600; margin: 0; }
.head p { font-size: 14px; margin: 2px 0 0; }
.sx-search { display: block; margin-bottom: 8px; }
.list { list-style: none; margin: 0; padding: 0; }
.row { border-bottom: 1px solid var(--sx-line); }
.row:last-child { border-bottom: 0; }
.line { display: flex; align-items: center; gap: 16px; padding: 16px 0; }
.txt { flex: 1 1 auto; min-width: 0; display: grid; gap: 2px; cursor: pointer; }
.name { font-size: 16px; line-height: 24px; color: var(--sx-ink); }
.meta { font-size: 14px; }
.chev { flex: none; width: 40px; height: 40px; border: 0; background: transparent; border-radius: 8px; color: var(--sx-muted); display: grid; place-items: center; cursor: pointer; }
.chev:hover { background: var(--sx-well); }
.qs { list-style: none; margin: -4px 0 16px 40px; padding: 12px 16px; background: var(--sx-well); border-radius: 12px; display: grid; gap: 8px; font-size: 14px; color: var(--sx-ink); }
.empty { padding: 16px 0; }
</style>
