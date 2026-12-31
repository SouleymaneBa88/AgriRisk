<script setup>
import { computed } from 'vue'
import { CADRE_COTE, NOMS, positionSurCarte } from '../../data/positionsNoms'
import { senegalRegionsFromSvg } from '../../data/regionsFromSvg'

const props = defineProps({
  mode: { type: String, default: 'terre' },
  // on reçoit l'id SVG, ex: 'SNDK'
  selectedRegion: { type: String, default: null },
  quais: { type: Array, default: () => [] },
  selectedQuai: { type: String, default: null },
})
const emit = defineEmits(['region-select', 'quai-select'])

const regions = senegalRegionsFromSvg

const { gauche, haut, droite, bas } = CADRE_COTE
const cadre = computed(() =>
  props.mode === 'mer' ? `${gauche} ${haut} ${droite - gauche} ${bas - haut}` : '-75 25 1085 690',
)
const reperes = computed(() => props.quais.map((quai) => ({ ...quai, ...positionSurCarte(quai) })))
</script>

<template>
  <svg
    class="carte"
    :viewBox="cadre"
    role="group"
    :aria-label="mode === 'mer' ? 'Carte des quais de pêche' : 'Carte des régions du Sénégal'"
  >
    <template v-if="mode === 'mer'">
      <path v-for="region in regions" :key="region.id" :d="region.d" class="cote" />
      <g
        v-for="quai in reperes"
        :key="quai.id"
        :class="['quai', { 'quai--choisi': quai.id === selectedQuai }]"
        role="button"
        tabindex="0"
        :aria-pressed="quai.id === selectedQuai"
        :aria-label="`${quai.name}, risque ${quai.niveau.toLowerCase()}`"
        @click="emit('quai-select', quai.id)"
        @keydown.enter.prevent="emit('quai-select', quai.id)"
        @keydown.space.prevent="emit('quai-select', quai.id)"
      >
        <text :x="quai.x - 20" :y="quai.y" class="quai__nom">{{ quai.name }}</text>
        <circle :cx="quai.x" :cy="quai.y" r="13" :style="{ fill: `var(--risque-${quai.tone})` }" />
        <text :x="quai.x" :y="quai.y + 1" :class="['quai__rang', `quai__rang--${quai.tone}`]">
          {{ quai.rang < 0 ? '?' : quai.rang + 1 }}
        </text>
      </g>
    </template>

    <template v-else>
      <path
        v-for="region in regions"
        :key="region.id"
        :d="region.d"
        :class="['region', { 'region--choisie': region.id === selectedRegion }]"
        role="button"
        tabindex="0"
        :aria-label="region.name"
        :aria-pressed="region.id === selectedRegion"
        @click="emit('region-select', region.id)"
        @keydown.enter.prevent="emit('region-select', region.id)"
        @keydown.space.prevent="emit('region-select', region.id)"
      />

      <g class="noms" aria-hidden="true">
        <text
          v-for="nom in NOMS"
          :key="nom.id"
          :x="nom.x"
          :y="nom.y"
          :class="{
            'nom--choisi': nom.id === selectedRegion,
            'nom--mer': nom.enMer,
            'nom--petit': nom.petit,
          }"
        >
          {{ nom.name }}
        </text>
      </g>
    </template>
  </svg>
</template>

<style scoped>
.carte {
  display: block;
  overflow: visible;
}

.region {
  fill: var(--terre);
  stroke: var(--eau);
  stroke-width: 2.5;
  cursor: pointer;
  transition: fill 0.15s ease;
}
.region:hover {
  fill: var(--terre-survol);
}
.region:focus-visible {
  outline: none;
  stroke: var(--encre);
  stroke-width: 5;
}

.region--choisie,
.region--choisie:hover {
  fill: var(--soleil);
}

.cote {
  fill: var(--terre);
  stroke: var(--eau);
  stroke-width: 1.5;
}
.quai {
  cursor: pointer;
}
.quai:focus-visible {
  outline: none;
}
.quai .quai__nom {
  fill: var(--encre);
  font-size: 20px;
  font-weight: 500;
  text-anchor: end;
}
.quai:hover .quai__nom,
.quai:focus-visible .quai__nom {
  text-decoration: underline;
}
.quai--choisi .quai__nom {
  font-weight: 750;
}
.quai--choisi circle {
  stroke: var(--encre);
  stroke-width: 4;
}
.quai .quai__rang {
  fill: var(--sur-risque);
  font-size: 17px;
  font-weight: 750;
}
.quai .quai__rang--medium {
  fill: var(--sur-risque-medium);
}

.noms {
  pointer-events: none;
}
text {
  fill: #fff;
  font-size: 21px;
  font-weight: 600;
  text-anchor: middle;
  dominant-baseline: central;
}
.nom--petit {
  font-size: 17px;
}
.nom--mer {
  fill: var(--encre);
  font-size: 21px;
  text-anchor: end;
}
.nom--choisi:not(.nom--mer) {
  fill: var(--sur-soleil);
}
.nom--choisi {
  font-weight: 750;
}

/* Trop petits pour être lus sur téléphone : le nom choisi est écrit au-dessus de la carte. */
@media (max-width: 640px) {
  .noms {
    display: none;
  }
}
</style>
