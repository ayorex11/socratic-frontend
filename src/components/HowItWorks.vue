<template>
  <section class="how" :class="{ compact }" aria-label="How to use SocraSeek">
    <h2 v-if="!compact">How to get the most out of SocraSeek</h2>
    <ol>
      <li>
        <span class="n">1</span>
        <div>
          <strong>Study first</strong>
          <p>Go through the questions and answers. Try each one from memory, use a hint if you're stuck, then check.</p>
        </div>
      </li>
      <li>
        <span class="n">2</span>
        <div>
          <strong>Then test yourself</strong>
          <p>No hints, exam conditions. Test after you have studied, so the score shows what you know.</p>
        </div>
      </li>
      <li>
        <span class="n">3</span>
        <div>
          <strong>Say it out loud</strong>
          <p>Voice drill reads each question, waits for your answer, then reads the answer. Great on the move.</p>
        </div>
      </li>
    </ol>
  </section>
</template>

<script setup>
defineProps({ compact: { type: Boolean, default: false } })
</script>

<style scoped>
.how { background: #fff; border-radius: 14px; padding: clamp(16px, 3vw, 24px); box-shadow: 0 2px 12px rgba(0, 0, 0, 0.06); border-left: 5px solid #27ae60; margin-bottom: clamp(20px, 4vw, 32px); }
.how h2 { font-size: clamp(1.05rem, 3vw, 1.3rem); color: #2c3e50; margin: 0 0 14px; }
ol { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 16px; }
li { display: flex; gap: 12px; align-items: flex-start; }
.n { flex: none; width: 30px; height: 30px; border-radius: 50%; background: #27ae60; color: #fff; font-weight: 800; display: grid; place-items: center; }
strong { display: block; color: #2c3e50; margin-bottom: 2px; }
p { margin: 0; color: #5a6c7d; font-size: 0.92rem; line-height: 1.45; }
.compact { margin-bottom: 18px; box-shadow: none; border: 1px solid #e2e8f0; border-left: 5px solid #27ae60; }
</style>
