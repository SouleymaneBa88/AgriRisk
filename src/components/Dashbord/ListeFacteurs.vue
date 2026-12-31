<script setup>
defineProps({
  titre: { type: String, required: true },
  // [{ id, label, valeur, tone, niveau }]
  facteurs: { type: Array, required: true },
})
</script>

<template>
  <section>
    <h2>{{ titre }}</h2>
    <ul>
      <li v-for="facteur in facteurs" :key="facteur.id">
        <span>{{ facteur.label }}</span>
        <strong>{{ facteur.valeur }}</strong>
        <span class="niveau"><i :style="{ background: `var(--risque-${facteur.tone})` }" />{{ facteur.niveau }}</span>
      </li>
    </ul>
  </section>
</template>

<style scoped>
h2 { font-size: 1.15rem; font-weight: 700; letter-spacing: -0.01em; }
ul { margin-top: 0.4rem; }
li { display: grid; grid-template-columns: 1fr auto 5.4rem; gap: 0.9rem; align-items: center; padding-block: 0.7rem; }
li + li { border-top: 1px solid var(--trait); }
li strong { font-weight: 700; font-variant-numeric: tabular-nums; }
.niveau { display: flex; align-items: center; gap: 0.45rem; color: var(--encre-douce); font-size: 0.95rem; }
.niveau i { width: 10px; height: 10px; border-radius: 50%; }

@media (max-width: 380px) {
  li { grid-template-columns: 1fr auto 4.9rem; gap: 0.5rem; }
}
</style>
