<script setup>
import { computed } from 'vue'
import { RISK_LEVELS } from '@/services/outilsRisque'
import { useCompteur } from '@/services/useCompteur'

const props = defineProps({
  titre: { type: String, required: true },
  score: { type: Number, required: true },
  tone: { type: String, required: true },
  resume: { type: String, default: '' },
})

const scoreAffiche = useCompteur(() => props.score)
const paliers = computed(() =>
  RISK_LEVELS.map((niveau, i) => ({ ...niveau, largeur: niveau.max - (RISK_LEVELS[i - 1]?.max ?? 0) }))
)
</script>

<template>
  <section>
    <div class="entete">
      <h2>{{ titre }}</h2>
      <p class="score"><strong>{{ Math.round(scoreAffiche) }}</strong> sur 100</p>
    </div>
    <div class="echelle" aria-hidden="true">
      <span
        v-for="palier in paliers"
        :key="palier.tone"
        :style="{ flexGrow: palier.largeur, background: `var(--risque-${palier.tone})` }"
        :class="{ 'echelle--actif': palier.tone === tone }"
      />
      <i :style="{ left: `${score}%` }" />
    </div>
    <p v-if="resume" class="resume">{{ resume }}</p>
  </section>
</template>

<style scoped>
.entete { display: flex; align-items: baseline; justify-content: space-between; gap: 1rem; }
h2 { font-size: 1.4rem; font-weight: 700; line-height: 1.2; letter-spacing: -0.01em; }
.score { white-space: nowrap; color: var(--encre-douce); }
.score strong { color: var(--encre); font-size: 1.7rem; font-weight: 700; }

.echelle { position: relative; display: flex; gap: 3px; margin-block: 0.9rem 0.8rem; }
.echelle span { flex-basis: 0; height: 12px; opacity: 0.3; }
.echelle span:first-child { border-radius: 6px 0 0 6px; }
.echelle span:nth-last-child(2) { border-radius: 0 6px 6px 0; }
.echelle .echelle--actif { opacity: 1; }
.echelle i {
  position: absolute;
  top: -5px;
  width: 8px;
  height: 22px;
  margin-left: -4px;
  border: 2px solid var(--surface);
  border-radius: 4px;
  background: var(--encre);
  transition: left 0.5s cubic-bezier(0.2, 0.8, 0.2, 1);
  animation: glisser 0.7s cubic-bezier(0.2, 0.8, 0.2, 1);
}
@keyframes glisser { from { left: 0; } }
.resume { color: var(--encre-douce); }
</style>
