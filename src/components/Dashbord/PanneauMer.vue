<script setup>
import { computed } from 'vue'
import { getRiskLevel, heureCourte } from '@/services/outilsRisque'
import { conseilsMer, explicationMer, prochainCreneau, verdictMer } from '@/services/risqueMerService'
import CourbeRisque from './CourbeRisque.vue'
import EchelleRisque from './EchelleRisque.vue'
import ListeConseils from './ListeConseils.vue'
import ListeFacteurs from './ListeFacteurs.vue'

const props = defineProps({
  jours: { type: Array, required: true },
  jour: { type: Object, required: true },
  nommerJour: { type: Function, required: true },
  maj: { type: Number, default: null },
  perime: { type: Boolean, default: false },
})
const emit = defineEmits(['choisir-jour', 'actualiser'])

const risque = computed(() => props.jour.risque)
const conseils = computed(() => conseilsMer(risque.value))
const creneau = computed(() => prochainCreneau(props.jours, props.nommerJour))

const vagueMax = (heures) => {
  const vagues = heures.map((h) => h.vague).filter((v) => v !== null)
  return vagues.length ? `${Math.max(...vagues).toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} m` : '--'
}

const facteurs = computed(() =>
  risque.value.facteurs.map(({ id, label, value, valeur, heure }) => {
    const niveau = getRiskLevel(value)
    return { id, label, valeur: value > 0 ? `${valeur} à ${heureCourte(heure)}` : valeur, tone: niveau.tone, niveau: niveau.label }
  })
)

const points = computed(() =>
  props.jours
    .filter((j) => j.risque.score !== null)
    .map((j) => ({
      label: j.court.split(' ')[0],
      detail: vagueMax(j.heures),
      score: j.risque.score,
      infos: j.risque.facteurs.slice(0, 2).map((f) => `${f.label} : ${f.valeur}`),
    }))
)

const dateMaj = computed(() =>
  props.maj ? new Date(props.maj).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : ''
)
</script>

<template>
  <div class="contenu">
    <div v-if="perime" class="perime" role="alert">
      <p>Prévisions du {{ dateMaj }}, non actualisées. Ne partez pas en mer sur cette base.</p>
      <button type="button" @click="emit('actualiser')">Actualiser</button>
    </div>

    <div class="jours" role="group" aria-label="Choisir un jour">
      <button
        v-for="j in jours"
        :key="j.date"
        type="button"
        :aria-pressed="j.date === jour.date"
        :aria-label="`${j.nom}, risque ${j.risque.label?.toLowerCase() ?? 'inconnu'}`"
        @click="emit('choisir-jour', j.date)"
      >
        {{ j.court }}<i :style="{ background: `var(--risque-${j.risque.tone})` }" />
      </button>
    </div>

    <div class="verdict" aria-live="polite">
      <p class="phrase">{{ verdictMer(risque) }}</p>
      <p class="raison">{{ explicationMer(risque) }}</p>
    </div>

    <div class="vagues">
      <strong>{{ vagueMax(jour.heures) }}</strong>
      <svg viewBox="0 0 96 60" aria-hidden="true">
        <path d="M0 20q12-14 24 0t24 0 24 0 24 0 24 0 24 0" />
        <path d="M0 42q12-14 24 0t24 0 24 0 24 0 24 0 24 0" />
      </svg>
      <p>Vagues les plus<br />hautes, {{ jour.nom }}</p>
    </div>

    <EchelleRisque
      v-if="risque.score !== null"
      :titre="`Risque en mer ${risque.label.toLowerCase()}`"
      :score="risque.score"
      :tone="risque.tone"
      resume="Le danger le plus fort fixe le niveau."
    />

    <ListeConseils :conseils="conseils" />

    <section>
      <h2>Quand sortir</h2>
      <p class="raison">{{ creneau }}</p>
    </section>

    <ListeFacteurs titre="Les dangers, un par un" :facteurs="facteurs" />
    <CourbeRisque :points="points" />

    <p class="source">
      Prévisions chargées le {{ dateMaj }}, Open-Meteo. Seuils indicatifs : ce n'est pas un bulletin marin. Avant de partir,
      suivez les avis de l'ANACIM et du quai.
    </p>
  </div>
</template>

<style scoped>
.contenu { display: grid; grid-template-columns: minmax(0, 1fr); gap: 1.9rem; margin-top: 1rem; }

.perime { padding: 1rem; border-radius: 10px; background: var(--soleil); color: var(--sur-soleil); font-weight: 600; }
.perime button { min-height: 44px; margin-top: 0.7rem; padding: 0 1.1rem; border: 0; border-radius: 22px; background: var(--sur-soleil); color: #fff; }

.jours { display: grid; grid-auto-columns: minmax(0, 1fr); grid-auto-flow: column; }
.jours button {
  display: grid;
  justify-items: center;
  gap: 0.35rem;
  min-height: 52px;
  padding: 0.5rem 0;
  border: 0;
  border-bottom: 3px solid var(--trait);
  background: none;
  color: var(--encre-douce);
  font-size: 0.95rem;
}
.jours button:hover { color: var(--encre); }
.jours button[aria-pressed='true'] { border-color: var(--encre); color: var(--encre); font-weight: 700; }
.jours i { width: 10px; height: 10px; border-radius: 50%; }

.phrase { font-size: 1.9rem; font-weight: 700; line-height: 1.12; letter-spacing: -0.025em; text-wrap: balance; }
.raison { margin-top: 0.5rem; color: var(--encre-douce); }

.vagues { display: flex; align-items: center; gap: 1rem; margin-block: -0.4rem; }
.vagues strong { font-size: 4rem; font-weight: 300; line-height: 1; letter-spacing: -0.05em; white-space: nowrap; }
.vagues svg { flex: none; width: 70px; }
.vagues path { fill: none; stroke: #3f93bd; stroke-width: 6; stroke-linecap: round; animation: houle 3.5s linear infinite; }
.vagues path + path { opacity: 0.55; animation-duration: 5s; }
.vagues p { margin-left: auto; color: var(--encre-douce); }
@keyframes houle { to { transform: translateX(-48px); } }

h2 { font-size: 1.15rem; font-weight: 700; letter-spacing: -0.01em; }

.source { color: var(--encre-douce); font-size: 0.9rem; }

@media (max-width: 380px) {
  .vagues { gap: 0.6rem; }
  .vagues strong { font-size: 3.2rem; }
  .vagues svg { width: 48px; }
  .vagues p { font-size: 0.9rem; }
}
</style>
