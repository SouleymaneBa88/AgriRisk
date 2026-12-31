<script setup>
import { computed } from 'vue'
import IconMeteo from '@/components/icons/IconMeteo.vue'
import { getRiskLevel, heureCourte } from '@/services/outilsRisque'
import { conseilsChamp, explicationChamp } from '@/services/riskService'
import { useCompteur } from '@/services/useCompteur'
import CourbeRisque from './CourbeRisque.vue'
import EchelleRisque from './EchelleRisque.vue'
import ListeConseils from './ListeConseils.vue'
import ListeFacteurs from './ListeFacteurs.vue'

const props = defineProps({
  weather: { type: Object, required: true },
  forecast: { type: Array, default: () => [] },
  risk: { type: Object, default: null },
})

const nombre = (valeur, decimales = 0) =>
  valeur === null || valeur === undefined
    ? '--'
    : valeur.toLocaleString('fr-FR', { maximumFractionDigits: decimales })

const temperatureAffichee = useCompteur(() => props.weather.temp)

const facteurs = computed(() =>
  (props.risk?.facteurs ?? []).map(({ id, label, value, valeur, heure }) => {
    const niveau = getRiskLevel(value)
    return { id, label, valeur: value > 0 && heure ? `${valeur} à ${heureCourte(heure)}` : valeur, tone: niveau.tone, niveau: niveau.label }
  })
)
const explication = computed(() => explicationChamp(props.risk))
const conseils = computed(() => conseilsChamp(props.risk))

const points = computed(() =>
  props.forecast
    .filter((day) => day.risk?.score != null)
    .map(({ label, tempMax, risk }) => ({
      label,
      detail: `${nombre(tempMax)}°`,
      score: risk.score,
      infos: risk.facteurs.slice(0, 2).map((f) => `${f.label} : ${f.valeur}`),
    }))
)
</script>

<template>
  <div class="contenu">
    <p class="ciel">{{ weather.conditionFr }}</p>

    <div class="temperature">
      <strong>{{ nombre(temperatureAffichee) }}°</strong>
      <IconMeteo :code="weather.icon" class="icone" />
      <p>
        Humidité {{ nombre(weather.humidity) }} %<br />Vent {{ nombre(weather.windSpeed) }} km/h {{ weather.windDirection }}
      </p>
    </div>

    <EchelleRisque
      v-if="risk && risk.score !== null"
      :titre="`Risque agricole ${risk.label.toLowerCase()}`"
      :score="risk.score"
      :tone="risk.tone"
      :resume="explication"
    />
    <p v-else class="manque" role="alert">{{ explication }}</p>

    <ListeConseils :conseils="conseils" />
    <ListeFacteurs titre="Les dangers du jour, un par un" :facteurs="facteurs" />
    <CourbeRisque :points="points" />

    <p class="source">
      <template v-if="weather.updatedAt">Relevé du {{ weather.updatedAt }}, </template>{{ weather.source }}.
      Le danger le plus fort fixe le niveau. Seuils indicatifs&nbsp;: suivez aussi les avis de l'ANACIM.
    </p>
  </div>
</template>

<style scoped>
.contenu { display: grid; grid-template-columns: minmax(0, 1fr); gap: 2rem; }

.ciel { margin-top: 0.35rem; color: var(--encre-douce); font-size: 1.1rem; }
.ciel::first-letter { text-transform: uppercase; }

.temperature { display: flex; align-items: center; gap: 1rem; margin-top: -1rem; }
.temperature strong { font-size: 5.5rem; font-weight: 300; line-height: 1; letter-spacing: -0.05em; }
.temperature p { margin-left: auto; color: var(--encre-douce); }
.icone { width: 76px; height: 76px; flex: none; }

.manque { font-weight: 600; }
.source { color: var(--encre-douce); font-size: 0.9rem; }

@media (max-width: 380px) {
  .temperature { gap: 0.5rem; }
  .temperature strong { font-size: 4.4rem; }
  .temperature p { font-size: 0.9rem; }
  .icone { width: 58px; height: 58px; }
}
</style>
