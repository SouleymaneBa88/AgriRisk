<script setup>
defineProps({ conseils: { type: Array, required: true } })
</script>

<template>
  <section v-if="conseils.length">
    <h2>Que faire</h2>
    <ul>
      <li v-for="conseil in conseils" :key="conseil">{{ conseil }}</li>
    </ul>
  </section>
</template>

<style scoped>
h2 { font-size: 1.15rem; font-weight: 700; letter-spacing: -0.01em; }
ul { margin-top: 0.4rem; }
li { padding-block: 0.6rem; }
li + li { border-top: 1px solid var(--trait); }
</style>
