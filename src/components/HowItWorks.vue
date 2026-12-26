<template>
  <section v-if="!hidden" class="how" aria-label="How to use SocraSeek">
    <header>
      <span class="sx-label">How it works</span>
      <button v-if="dismissible" class="sx-iconbtn" aria-label="Hide this" @click="hide"><X :size="20" /></button>
    </header>
    <ol>
      <li>
        <strong>1. Study first</strong>
        <p>Try each question from memory, use a hint if stuck, then check the answer.</p>
      </li>
      <li>
        <strong>2. Test yourself</strong>
        <p>No hints, exam conditions. Test after studying so your score shows what you know.</p>
      </li>
      <li>
        <strong>3. Say it out loud</strong>
        <p>Voice drill reads each question, waits for your answer, then reads the answer.</p>
      </li>
    </ol>
  </section>
</template>

<script setup>
import { ref } from 'vue'
import { X } from 'lucide-vue-next'

const props = defineProps({ dismissible: { type: Boolean, default: true } })
const KEY = 'sx.how.hidden'
const read = () => {
  try {
    return props.dismissible && localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}
const hidden = ref(read())
const hide = () => {
  hidden.value = true
  try {
    localStorage.setItem(KEY, '1')
  } catch {
    /* private mode: it will show again next visit */
  }
}
</script>

<style scoped>
.how { background: var(--sx-card); border-radius: 16px; box-shadow: var(--sx-shadow); padding: 24px 32px 32px; font-family: var(--sx-font); color: var(--sx-ink); }
header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; min-height: 40px; }
ol { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 32px; }
strong { display: block; font-size: 18px; line-height: 26px; font-weight: 600; margin-bottom: 4px; }
p { margin: 0; color: var(--sx-muted); font-size: 16px; line-height: 24px; }
@media (max-width: 720px) {
  .how { padding: 20px 24px 24px; }
  ol { grid-template-columns: 1fr; gap: 20px; }
}
</style>
