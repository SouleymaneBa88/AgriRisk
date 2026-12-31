<script setup>
import { Chart, LineController, LineElement, PointElement, LinearScale, CategoryScale, Tooltip } from 'chart.js'
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { getRiskLevel } from '@/services/outilsRisque'
import { couleurTheme, useTheme } from '@/services/useTheme'

Chart.register(LineController, LineElement, PointElement, LinearScale, CategoryScale, Tooltip)

const props = defineProps({
  // [{ label, detail, score, infos: [] }], un point par jour
  points: { type: Array, required: true },
})
const { theme } = useTheme()

const chartCanvas = ref(null)
let chart = null

const resume = computed(() =>
  props.points.map((p) => `${p.label} ${p.score} sur 100, ${p.detail}`).join(' ; ')
)

watch(
  [() => props.points, theme],
  async () => {
    await nextTick()
    renderRiskChart()
  },
  { immediate: true }
)

onBeforeUnmount(destroyChart)

// Écrit le score au-dessus de chaque point, sans avoir à survoler la courbe.
const etiquettes = {
  id: 'etiquettes',
  afterDatasetsDraw(graphique) {
    const { ctx, data } = graphique
    ctx.save()
    ctx.font = '700 14px "Hanken Grotesk Variable", sans-serif'
    ctx.fillStyle = couleurTheme('--encre')
    ctx.textAlign = 'center'
    graphique.getDatasetMeta(0).data.forEach((point, i) => ctx.fillText(data.datasets[0].data[i], point.x, point.y - 15))
    ctx.restore()
  },
}

function renderRiskChart() {
  destroyChart()
  if (!chartCanvas.value || !props.points.length) return

  const { points } = props
  const calme = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  chart = new Chart(chartCanvas.value, {
    type: 'line',
    plugins: [etiquettes],
    data: {
      labels: points.map((p) => [p.label, p.detail]),
      datasets: [
        {
          data: points.map((p) => p.score),
          borderColor: couleurTheme('--ligne-courbe'),
          borderWidth: 2,
          pointBackgroundColor: points.map((p) => couleurTheme(`--risque-${getRiskLevel(p.score).tone}`)),
          pointBorderColor: couleurTheme('--surface'),
          pointBorderWidth: 3,
          pointRadius: 9,
          pointHoverRadius: 10,
          tension: 0.3,
          // Un score proche de 0 ne doit pas être coupé par le bord du graphique.
          clip: false,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      // Les points montent depuis le bas, un jour après l'autre.
      animation: calme
        ? false
        : { duration: 600, easing: 'easeOutCubic', delay: ({ type, dataIndex }) => (type === 'data' ? dataIndex * 90 : 0) },
      animations: { x: { duration: 0 } },
      layout: { padding: { top: 12 } },
      interaction: { mode: 'index', intersect: false },
      plugins: {
        tooltip: {
          displayColors: false,
          backgroundColor: couleurTheme('--bouton'),
          titleColor: couleurTheme('--sur-bouton'),
          bodyColor: couleurTheme('--sur-bouton'),
          padding: 12,
          cornerRadius: 8,
          callbacks: {
            title: ([item]) => points[item.dataIndex].label,
            label: ({ dataIndex }) => {
              const { score, infos } = points[dataIndex]
              return [`Risque ${getRiskLevel(score).label.toLowerCase()} : ${score} sur 100`, ...infos]
            },
          },
        },
      },
      scales: {
        x: {
          offset: true,
          grid: { display: false },
          border: { display: false },
          ticks: { color: couleurTheme('--encre-douce'), font: { family: 'Hanken Grotesk Variable', size: 14 } },
        },
        y: {
          min: 0,
          max: 100,
          border: { display: false },
          ticks: { display: false, stepSize: 25 },
          grid: { color: couleurTheme('--trait') },
        },
      },
    },
  })
}

function destroyChart() {
  chart?.destroy()
  chart = null
}
</script>

<template>
  <section>
    <h2>Les 5 prochains jours</h2>
    <div v-if="points.length" class="courbe">
      <canvas ref="chartCanvas" role="img" :aria-label="`Risque par jour : ${resume}`"></canvas>
    </div>
    <p v-else>Aucune prévision disponible pour tracer la courbe.</p>
  </section>
</template>

<style scoped>
h2 { font-size: 1.15rem; font-weight: 700; letter-spacing: -0.01em; }
.courbe { height: 210px; margin-top: 0.5rem; }
p { color: var(--encre-douce); }
</style>
