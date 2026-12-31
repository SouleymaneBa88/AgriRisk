<script setup>
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'

import CartAffiche from '@/components/Dashbord/CartAffiche.vue'
import PanneauMer from '@/components/Dashbord/PanneauMer.vue'
import sidebar from '@/components/Dashbord/sidebar.vue'
import SenegalMap from '@/components/Map/SenegalMap.vue'
import { QUAIS } from '@/data/quais'
import { REGIONS } from '@/data/regions'
import { useClimat } from '@/services/useClimat'
import { RISK_LEVELS } from '@/services/outilsRisque'
import { useMer } from '@/services/useMer'
import { useTheme } from '@/services/useTheme'
import { getClimatState } from '@/stores/climatStore'

const regionsTriees = [...REGIONS].sort((a, b) => a.name.localeCompare(b.name, 'fr'))

const {
  selectedRegion,
  selectedRegionId,
  weather,
  forecast,
  risk,
  loading,
  errorMessage,
  selectRegion,
  loadDefaultWeather,
  useMyPosition,
} = useClimat()

const { theme, basculerTheme } = useTheme()

const {
  etat: mer, quai, jours, jour, quaisCarte,
  charger: chargerMer, actualiser, choisirQuai, quaiLePlusProche, nommerJour,
} = useMer()

// 'terre' pour l'agriculteur, 'mer' pour le pêcheur. Le choix est gardé.
const CLE_MODE = 'agririsk:mode'
const mode = ref('terre')
try {
  if (localStorage.getItem(CLE_MODE) === 'mer') mode.value = 'mer'
} catch {
  // Stockage bloqué : on garde le mode par défaut.
}
const enMer = computed(() => mode.value === 'mer')
let minuteur = 0

function changerMode(suivant) {
  if (mode.value === suivant) return
  mode.value = suivant
  try {
    localStorage.setItem(CLE_MODE, suivant)
  } catch {
    // Le choix vaut pour cette visite.
  }
  if (suivant === 'mer') actualiser()
  else if (!weather.value && !loading.value) loadDefaultWeather()
}

function surveillerMer() {
  if (enMer.value && document.visibilityState === 'visible') actualiser()
}

onBeforeUnmount(() => {
  clearInterval(minuteur)
  document.removeEventListener('visibilitychange', surveillerMer)
})

// Message affiché seulement après une demande de localisation.
const info = computed(() => (enMer.value ? mer.info : getClimatState().geolocationMessage))
const panneau = ref(null)
const localisation = ref(false)

// La carte plate s'affiche tout de suite ; la 3D la remplace une fois prête.
const Carte3D = shallowRef(null)
const carte3DPrete = ref(false)

function webglDisponible() {
  const contexte = document.createElement('canvas').getContext('webgl2')
  contexte?.getExtension('WEBGL_lose_context')?.loseContext()
  return Boolean(contexte)
}

onMounted(async () => {
  if (enMer.value) actualiser()
  else loadDefaultWeather()
  minuteur = setInterval(surveillerMer, 60 * 1000)
  document.addEventListener('visibilitychange', surveillerMer)

  if (navigator.connection?.saveData || !webglDisponible()) return
  try {
    Carte3D.value = (await import('@/components/Map/SenegalMap3D.vue')).default
  } catch (erreur) {
    console.warn('Carte 3D non chargée, la carte plate reste affichée.', erreur)
  }
})

function abandonner3D() {
  Carte3D.value = null
  carte3DPrete.value = false
}

function choisirSurCarte(id) {
  if (enMer.value) choisirQuai(id)
  else selectRegion(id)
  // Sur téléphone, le panneau est sous la carte : on y amène l'utilisateur.
  if (window.matchMedia('(max-width: 959px)').matches) {
    const calme = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    panneau.value.scrollIntoView({ behavior: calme ? 'auto' : 'smooth', block: 'start' })
  }
}

async function localiser() {
  localisation.value = true
  await (enMer.value ? quaiLePlusProche() : useMyPosition())
  localisation.value = false
}
</script>

<template>
  <main class="page">
    <section class="scene">
      <header>
        <p class="marque">AgriRisk Sénégal</p>
        <div class="activite" role="group" aria-label="Votre activité">
          <button type="button" :aria-pressed="!enMer" @click="changerMode('terre')">Agriculteur</button>
          <button type="button" :aria-pressed="enMer" @click="changerMode('mer')">Pêcheur</button>
        </div>
        <div class="choix">
          <select v-if="enMer" aria-label="Quai de pêche" :value="mer.quaiId" @change="choisirQuai($event.target.value)">
            <option v-for="q in QUAIS" :key="q.id" :value="q.id">{{ q.name }}</option>
          </select>
          <select v-else aria-label="Région" :value="selectedRegionId" @change="selectRegion($event.target.value)">
            <option v-for="region in regionsTriees" :key="region.id" :value="region.id">{{ region.name }}</option>
          </select>
          <button type="button" :disabled="localisation" @click="localiser">
            {{ localisation ? 'Recherche…' : 'Ma position' }}
          </button>
          <button
            type="button"
            class="mode"
            :aria-label="theme === 'sombre' ? 'Passer en mode clair' : 'Passer en mode sombre'"
            :title="theme === 'sombre' ? 'Mode clair' : 'Mode sombre'"
            @click="basculerTheme"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path v-if="theme === 'clair'" d="M20 14.500A8.500 8.500 0 0 1 9.500 4 8.500 8.500 0 1 0 20 14.500Z" fill="currentColor" />
              <g v-else stroke="currentColor" stroke-width="2.200" stroke-linecap="round">
                <circle cx="12" cy="12" r="4.200" fill="currentColor" stroke="none" />
                <path d="M12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M18.700 5.300l-1.400 1.400M6.700 17.300l-1.400 1.400" />
              </g>
            </svg>
          </button>
        </div>
      </header>

      <div class="carte">
        <SenegalMap
          v-if="!carte3DPrete"
          :mode="mode"
          :selected-region="selectedRegionId"
          :quais="quaisCarte"
          :selected-quai="mer.quaiId"
          @region-select="choisirSurCarte"
          @quai-select="choisirSurCarte"
        />
        <component
          :is="Carte3D"
          v-if="Carte3D"
          v-show="carte3DPrete"
          :mode="mode"
          :selected-region="selectedRegionId"
          :quais="quaisCarte"
          :selected-quai="mer.quaiId"
          @region-select="choisirSurCarte"
          @quai-select="choisirSurCarte"
          @prete="carte3DPrete = true"
          @echec="abandonner3D"
        />
      </div>
      <ul v-if="enMer" class="legende" aria-label="Niveaux de risque">
        <li v-for="(niveau, i) in RISK_LEVELS" :key="niveau.tone">
          <i :class="`pastille pastille--${niveau.tone}`">{{ i + 1 }}</i>{{ niveau.label }}
        </li>
      </ul>
      <p v-else class="aide">Choisissez une région pour voir sa météo et son risque agricole.</p>
    </section>

    <div ref="panneau" class="cote">
      <CartAffiche
        v-if="enMer"
        key="mer"
        :titre="quai.name"
        :info="info"
        :pret="Boolean(jour)"
        :loading="mer.chargement"
        :error-message="
          mer.erreur && !jour ? 'Impossible de charger les prévisions de mer. Vérifiez votre connexion internet.' : null
        "
        @reessayer="chargerMer"
      >
        <PanneauMer
          :key="mer.quaiId"
          :jours="jours"
          :jour="jour"
          :nommer-jour="nommerJour"
          :maj="mer.maj"
          :perime="mer.erreur"
          @choisir-jour="mer.date = $event"
          @actualiser="chargerMer"
        />
      </CartAffiche>
      <CartAffiche
        v-else
        key="terre"
        :titre="selectedRegion?.name"
        :info="info"
        :pret="Boolean(weather)"
        :loading="loading"
        :error-message="errorMessage"
        @reessayer="selectRegion(selectedRegionId)"
      >
        <sidebar :key="weather.regionId" :weather="weather" :forecast="forecast" :risk="risk" />
      </CartAffiche>
    </div>
  </main>
</template>

<style scoped>
.page { min-height: 100vh; }

.scene { display: flex; flex-direction: column; padding: clamp(1rem, 3vw, 2.2rem); }

header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.9rem 1.5rem; }
.marque { font-size: 1.3rem; font-weight: 750; letter-spacing: -0.02em; }

.choix { display: flex; gap: 0.5rem; }
.choix select, .choix button { min-height: 46px; border: 0; border-radius: 23px; font-weight: 600; }
.choix select { min-width: 0; padding: 0 1rem; border-right: 0.8rem solid var(--surface); background: var(--surface); }
.choix button { padding: 0 1.2rem; background: var(--bouton); color: var(--sur-bouton); white-space: nowrap; }
.choix button:hover { background: var(--bouton-survol); }
.choix .mode { display: grid; flex: none; place-items: center; width: 46px; padding: 0; background: var(--surface); color: var(--encre); }
.choix .mode:hover { background: var(--trait); }
.mode svg { width: 22px; height: 22px; }

.carte { position: relative; padding-block: 1.5rem; }
.carte :deep(svg) { width: 100%; height: auto; }
.aide { color: var(--encre-douce); }
.legende { display: flex; flex-wrap: wrap; gap: 0.4rem 1.1rem; }
.legende li { display: flex; align-items: center; gap: 0.45rem; }

.activite { display: flex; padding: 4px; border-radius: 23px; background: var(--trait); }
.activite button {
  flex: 1;
  min-height: 38px;
  padding: 0 1rem;
  border: 0;
  border-radius: 19px;
  background: none;
  font-weight: 600;
}
.activite button[aria-pressed='true'] { background: var(--soleil); color: var(--sur-soleil); }

@media (max-width: 560px) {
  .activite, .choix { width: 100%; }
  .choix select { flex: 1; }
  .choix button:not(.mode) { padding: 0 0.9rem; }
}

/* Grand écran : la carte reste en place, seul le panneau défile. */
@media (min-width: 960px) {
  .page { display: grid; grid-template-columns: minmax(0, 1fr) clamp(400px, 34vw, 480px); }
  .scene { position: sticky; top: 0; height: 100vh; }
  .carte { flex: 1; min-height: 0; }
  .carte :deep(svg) { height: 100%; }
  .cote { background: var(--surface); }
}
</style>
