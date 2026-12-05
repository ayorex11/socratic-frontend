<template>
  <div class="sx-answer">
    <template v-for="(b, i) in blocks" :key="i">
      <p v-if="b.type === 'p'">{{ b.text }}</p>
      <ul v-else>
        <li v-for="(item, j) in b.items" :key="j">{{ item }}</li>
      </ul>
    </template>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { parseAnswer } from '@/study/queue'

const props = defineProps({ text: { type: String, default: '' } })
// Plain interpolation only: model output is never rendered as HTML.
const blocks = computed(() => parseAnswer(props.text))
</script>
