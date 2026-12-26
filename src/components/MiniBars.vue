<template>
  <figure class="mb">
    <svg :viewBox="`0 0 ${w} ${h}`" preserveAspectRatio="none" role="img" :aria-label="label">
      <g v-for="(v, i) in values" :key="i">
        <rect
          :x="i * step + gap"
          :y="h - bar(v)"
          :width="Math.max(step - gap * 2, 1)"
          :height="bar(v)"
          :fill="color"
          rx="1.5"
        >
          <title>{{ labels[i] }}: {{ format(v) }}</title>
        </rect>
        <rect
          v-if="over && over[i] > 0"
          :x="i * step + gap"
          :y="h - bar(over[i])"
          :width="Math.max(step - gap * 2, 1)"
          :height="bar(over[i])"
          :fill="overColor"
          rx="1.5"
        >
          <title>{{ labels[i] }}: {{ over[i] }} {{ overName }}</title>
        </rect>
      </g>
    </svg>
    <figcaption class="mb-axis">
      <span>{{ labels[0] }}</span><span>{{ labels[labels.length - 1] }}</span>
    </figcaption>
  </figure>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  values: { type: Array, required: true },
  labels: { type: Array, required: true },
  over: { type: Array, default: null }, // drawn on top of values, e.g. failures within documents
  color: { type: String, default: '#27ae60' },
  overColor: { type: String, default: '#c53030' },
  overName: { type: String, default: '' },
  label: { type: String, default: 'Chart' },
  format: { type: Function, default: (v) => v },
})

const w = 600
const h = 120
const gap = 1.5
const step = computed(() => w / Math.max(props.values.length, 1))
const max = computed(() => Math.max(1, ...props.values))
const bar = (v) => (v <= 0 ? 0 : Math.max(3, (v / max.value) * (h - 6)))
</script>

<style scoped>
.mb { margin: 0; }
.mb svg { width: 100%; height: 120px; display: block; background: #f7fafc; border-radius: 8px; }
.mb-axis { display: flex; justify-content: space-between; font-size: .72rem; color: #718096; margin-top: 4px; }
</style>