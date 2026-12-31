<script setup>
defineProps({
  titre: { type: String, default: '' },
  pret: { type: Boolean, default: false },
  loading: { type: Boolean, default: false },
  errorMessage: { type: String, default: null },
  info: { type: String, default: null },
})

const emit = defineEmits(['reessayer'])
</script>

<template>
  <aside class="panneau" :aria-busy="loading">
    <p v-if="info" class="info" role="status">{{ info }}</p>
    <h1>{{ titre }}</h1>

    <div v-if="errorMessage" class="erreur" role="alert">
      <p>{{ errorMessage }}</p>
      <button type="button" @click="emit('reessayer')">Réessayer</button>
    </div>

    <slot v-else-if="pret" />

    <div v-else class="attente" role="status">
      <span class="attente__texte">Chargement des prévisions…</span>
      <i style="height: 84px" /><i style="height: 150px" /><i style="height: 190px" />
    </div>
  </aside>
</template>

<style scoped>
.panneau { padding: clamp(1.4rem, 3vw, 2.4rem); background: var(--surface); }

h1 { font-size: clamp(2.2rem, 5vw, 2.9rem); font-weight: 750; line-height: 1.05; letter-spacing: -0.03em; }

.info { margin-bottom: 1rem; padding: 0.6rem 0.9rem; border-radius: 8px; background: var(--eau); font-size: 0.95rem; }

.erreur { margin-top: 1.5rem; }
.erreur p { max-width: 40ch; }
.erreur button {
  min-height: 46px;
  margin-top: 1rem;
  padding: 0 1.3rem;
  border: 0;
  border-radius: 23px;
  background: var(--bouton);
  color: var(--sur-bouton);
  font-weight: 600;
}

.attente { display: grid; gap: 1.2rem; margin-top: 0.5rem; color: var(--encre-douce); }
.attente i { border-radius: 10px; background: var(--attente); animation: attendre 1.3s ease-in-out infinite alternate; }
@keyframes attendre { to { opacity: 0.45; } }
</style>
