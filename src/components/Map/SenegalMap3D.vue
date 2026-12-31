<script setup>
import {
  AmbientLight, Color, DirectionalLight, ExtrudeGeometry, Group, Mesh, MeshLambertMaterial, PCFShadowMap,
  PerspectiveCamera, PlaneGeometry, Raycaster, Scene, ShadowMaterial, Shape, Vector2, Vector3, WebGLRenderer,
} from 'three'
import { LineMaterial } from 'three/addons/lines/LineMaterial.js'
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js'
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js'
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js'
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { CADRE_COTE, NOMS, positionSurCarte } from '@/data/positionsNoms'
import { couleurTheme, useTheme } from '@/services/useTheme'
import { senegalRegionsFromSvg } from '@/data/regionsFromSvg'

const props = defineProps({
  mode: { type: String, default: 'terre' },
  selectedRegion: { type: String, default: null },
  // Quais avec leur niveau de risque, affichés en mode 'mer'.
  quais: { type: Array, default: () => [] },
  selectedQuai: { type: String, default: null },
})
const emit = defineEmits(['region-select', 'quai-select', 'prete', 'echec'])

// Centre de la carte SVG : il devient l'origine de la scène.
const CENTRE = { x: 480, y: 372 }
const EPAISSEUR = 34
const LEVEE_CHOIX = 30
const LEVEE_SURVOL = 9
const VERT = new Color()
const VERT_SURVOL = new Color()
const JAUNE = new Color()

const calme = window.matchMedia('(prefers-reduced-motion: reduce)').matches
const cadre = ref(null)
const toile = ref(null)
const etiquettes = ref([])
const reperes = ref([])

const scene = new Scene()
const carte = new Group()
const camera = new PerspectiveCamera(28, 1, 10, 8000)
const rayon = new Raycaster()
const trait = new LineMaterial({ linewidth: 1.5 })
const ombre = new ShadowMaterial({ color: '#000000' })
const regions = new Map()

let rendu = null
let observateur = null
let image = 0
let precedent = 0
let ouverture = 0
// Vue actuelle de la caméra et vue vers laquelle elle se déplace.
const vue = { x: 0, y: 0, distance: 2000, inclinaison: 0.62 }
let vueCible = null
let survol = null
let durees = []
const pointeur = new Vector2()
const orientation = new Vector2()

scene.add(carte)

const enScene = ([x, y]) => new Vector2(x - CENTRE.x, CENTRE.y - y)

const { theme } = useTheme()

function lireCouleurs() {
  VERT.set(couleurTheme('--terre'))
  VERT_SURVOL.set(couleurTheme('--terre-survol'))
  JAUNE.set(couleurTheme('--soleil'))
  trait.color.set(couleurTheme('--frontiere'))
  ombre.opacity = Number(couleurTheme('--ombre'))
}

function construire() {
  lireCouleurs()
  const analyseur = new SVGLoader()

  for (const region of senegalRegionsFromSvg) {
    const { paths } = analyseur.parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${region.d}"/></svg>`)
    const formes = paths
      .flatMap((chemin) => chemin.toShapes())
      .map((forme) => {
        const { shape, holes } = forme.extractPoints(1)
        const retournee = new Shape(shape.map((p) => enScene([p.x, p.y])))
        retournee.holes = holes.map((trou) => new Shape(trou.map((p) => enScene([p.x, p.y]))))
        return retournee
      })

    const dessus = new MeshLambertMaterial({ color: VERT })
    const bord = new MeshLambertMaterial({ color: VERT })
    const bloc = new Mesh(new ExtrudeGeometry(formes, { depth: EPAISSEUR, bevelEnabled: false }), [dessus, bord])
    bloc.castShadow = true
    bloc.receiveShadow = true
    bloc.userData.id = region.id

    const segments = formes.flatMap((forme) => {
      const points = forme.getPoints()
      return points.flatMap((p, i) => {
        const suivant = points[(i + 1) % points.length]
        return [p.x, p.y, EPAISSEUR + 0.4, suivant.x, suivant.y, EPAISSEUR + 0.4]
      })
    })
    const contour = new LineSegments2(new LineSegmentsGeometry().setPositions(segments), trait)

    const groupe = new Group()
    groupe.add(bloc, contour)
    carte.add(groupe)
    regions.set(region.id, { groupe, bloc, dessus, bord, hauteur: 0, retard: region.cx / 1000 })
  }

  const sol = new Mesh(new PlaneGeometry(4000, 4000), ombre)
  sol.position.z = -1
  sol.receiveShadow = true
  carte.add(sol)

  const soleil = new DirectionalLight('#fff6e0', 2)
  soleil.position.set(-420, 380, 900)
  soleil.castShadow = true
  soleil.shadow.mapSize.set(1024, 1024)
  soleil.shadow.radius = 5
  soleil.shadow.bias = -0.0008
  soleil.shadow.normalBias = 1
  Object.assign(soleil.shadow.camera, { left: -640, right: 640, top: 520, bottom: -520, near: 100, far: 2200 })
  scene.add(soleil, new AmbientLight('#ffffff', 1.6))
}

const point = new Vector3()

function placerCamera({ x, y, distance, inclinaison }, ouverte = 1) {
  const angle = inclinaison * ouverte
  camera.position.set(x, y - Math.sin(angle) * distance, Math.cos(angle) * distance)
  camera.up.set(0, 1, 0)
  camera.lookAt(x, y, 0)
  camera.updateMatrixWorld()
}

/** Recule la caméra juste assez pour que la partie utile de la carte tienne dans le cadre. */
function cadrer({ glisser }) {
  const { clientWidth: largeur, clientHeight: hauteur } = cadre.value
  if (!largeur || !hauteur) return
  rendu.setSize(largeur, hauteur, false)
  trait.resolution.set(largeur, hauteur)
  camera.aspect = largeur / hauteur
  camera.updateProjectionMatrix()

  // Sur grand écran, on garde de la place à gauche pour le nom de Dakar.
  const bords =
    props.mode === 'mer'
      ? { gauche: CADRE_COTE.gauche - CENTRE.x, droite: CADRE_COTE.droite - CENTRE.x, haut: CENTRE.y - CADRE_COTE.haut, bas: CENTRE.y - CADRE_COTE.bas }
      : { gauche: largeur > 600 ? -515 : -450, droite: 460, haut: 330, bas: -340 }
  const { gauche, droite, haut, bas } = bords
  const coins = [[gauche, haut], [droite, haut], [gauche, bas], [droite, bas]]
  const cible = {
    x: props.mode === 'mer' ? (gauche + droite) / 2 : 0,
    y: props.mode === 'mer' ? (haut + bas) / 2 : 0,
    distance: 900,
    // Vue plus droite en mer, pour que les quais voisins ne se chevauchent pas.
    inclinaison: props.mode === 'mer' ? 0.35 : 0.62,
  }
  const tient = () =>
    coins.every(([x, y]) => {
      point.set(x, y, EPAISSEUR).project(camera)
      return Math.abs(point.x) < 0.98 && Math.abs(point.y) < 0.98
    })
  for (; cible.distance < 6000; cible.distance *= 1.02) {
    placerCamera(cible)
    if (tient()) break
  }

  const enDeplacement = vueCible && Math.abs(vueCible.distance - vue.distance) > 1
  vueCible = cible
  if (!glisser && !enDeplacement) Object.assign(vue, cible)
  animer()
}

function placerReperes() {
  const { clientWidth: largeur, clientHeight: hauteur } = cadre.value
  props.quais.forEach((quai, i) => {
    const element = reperes.value[i]
    if (!element) return
    const { x, y } = positionSurCarte(quai)
    carte.localToWorld(point.set(x - CENTRE.x, CENTRE.y - y, 0)).project(camera)
    const gauche = ((point.x + 1) / 2) * largeur
    const haut = ((1 - point.y) / 2) * hauteur
    // La pastille, à droite du nom, tombe sur le point.
    element.style.transform = `translate(${gauche + 10}px, ${haut}px) translate(-100%, -50%)`
  })
}

function placerNoms() {
  const { clientWidth: largeur, clientHeight: hauteur } = cadre.value
  NOMS.forEach((nom, i) => {
    const element = etiquettes.value[i]
    if (!element) return
    const { groupe } = regions.get(nom.id)
    point.set(nom.x - CENTRE.x, CENTRE.y - nom.y, groupe.position.z + EPAISSEUR * groupe.scale.z)
    carte.localToWorld(point).project(camera)
    const x = ((point.x + 1) / 2) * largeur
    const y = ((1 - point.y) / 2) * hauteur
    element.style.transform = `translate(${x}px, ${y}px) translate(${nom.enMer ? '-100%' : '-50%'}, -50%)`
  })
}

/** Vrai si l'appareil n'arrive pas à suivre : mesuré une fois, à l'ouverture. */
function tropLent(ecart) {
  if (!durees) return false
  durees.push(ecart)
  if (durees.length < 12) return false
  // Les premières images, qui préparent la scène, sont toujours lentes.
  const mediane = durees.slice(3).sort((a, b) => a - b)[4]
  durees = null
  return mediane > 70
}

const adoucir = (t) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3

/** Dessine une image, et continue seulement tant que quelque chose bouge. */
function dessiner(instant) {
  image = 0
  if (precedent && tropLent(instant - precedent)) {
    emit('echec')
    return
  }
  const delta = Math.min(0.05, precedent ? (instant - precedent) / 1000 : 0.016)
  precedent = instant
  const pas = calme ? 1 : 1 - Math.exp(-delta * 8)
  let bouge = false

  if (ouverture < 1.9) {
    ouverture = calme ? 1.9 : ouverture + delta
    bouge = true
  }
  let ecartVue = 0
  for (const cle in vueCible) {
    const ecart = vueCible[cle] - vue[cle]
    // Pas plus lent que pour les régions : le déplacement doit se voir.
    vue[cle] += ecart * (calme ? 1 : pas * 0.45)
    ecartVue = Math.max(ecartVue, Math.abs(ecart) * (cle === 'inclinaison' ? 1000 : 1))
  }
  if (ecartVue > 0.5) bouge = true
  else Object.assign(vue, vueCible)
  placerCamera(vue, adoucir(ouverture / 1.3))

  for (const [id, region] of regions) {
    const choisie = props.mode === 'terre' && id === props.selectedRegion
    const cible = choisie ? LEVEE_CHOIX : id === survol ? LEVEE_SURVOL : 0
    region.hauteur += (cible - region.hauteur) * pas
    const couleur = choisie ? JAUNE : id === survol ? VERT_SURVOL : VERT
    const { r, g, b } = region.dessus.color
    const ecartCouleur = Math.abs(couleur.r - r) + Math.abs(couleur.g - g) + Math.abs(couleur.b - b)
    if (Math.abs(cible - region.hauteur) > 0.05 || ecartCouleur > 0.01) bouge = true
    else region.hauteur = cible

    region.dessus.color.lerp(couleur, pas)
    // Côtés éclaircis : ils restent de la même teinte que le dessus, même à l'ombre.
    region.bord.color.copy(region.dessus.color).multiplyScalar(1.3)

    // À l'ouverture, les régions prennent du volume d'ouest en est.
    const sortie = adoucir((ouverture - 0.25 - region.retard * 0.6) / 0.8)
    region.groupe.scale.z = Math.max(0.02, sortie)
    region.groupe.position.z = region.hauteur * sortie
  }

  orientation.lerp(pointeur, pas * 0.5)
  if (orientation.distanceTo(pointeur) > 0.002) bouge = true
  carte.rotation.set(-orientation.y * 0.07, orientation.x * 0.1, 0)
  carte.updateMatrixWorld()

  rendu.render(scene, camera)
  if (props.mode === 'mer') placerReperes()
  else placerNoms()

  if (bouge) animer()
  else precedent = 0
}

function animer() {
  if (!image && rendu) image = requestAnimationFrame(dessiner)
}

function regionSous(event) {
  const { left, top, width, height } = toile.value.getBoundingClientRect()
  const position = new Vector2(((event.clientX - left) / width) * 2 - 1, 1 - ((event.clientY - top) / height) * 2)
  rayon.setFromCamera(position, camera)
  const [touche] = rayon.intersectObjects([...regions.values()].map((r) => r.bloc), false)
  return { id: touche?.object.userData.id ?? null, position }
}

function surMouvement(event) {
  if (event.pointerType !== 'mouse') return
  const { id: touchee, position } = regionSous(event)
  const id = props.mode === 'terre' ? touchee : null
  survol = id
  toile.value.style.cursor = id ? 'pointer' : 'default'
  if (!calme) pointeur.copy(position)
  animer()
}

function surSortie() {
  survol = null
  pointeur.set(0, 0)
  animer()
}

function surClic(event) {
  if (props.mode !== 'terre') return
  const { id } = regionSous(event)
  if (id) emit('region-select', id)
}

function surPerte(event) {
  event.preventDefault()
  emit('echec')
}

watch(() => props.selectedRegion, animer)
watch(
  () => props.mode,
  () => {
    survol = null
    toile.value.style.cursor = 'default'
    cadrer({ glisser: true })
  },
  { flush: 'post' }
)
watch(theme, () => {
  lireCouleurs()
  animer()
})

onMounted(() => {
  try {
    rendu = new WebGLRenderer({ canvas: toile.value, antialias: true, alpha: true })
    rendu.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    rendu.shadowMap.enabled = true
    rendu.shadowMap.type = PCFShadowMap
    construire()
  } catch (erreur) {
    console.warn('Carte 3D indisponible.', erreur)
    emit('echec')
    return
  }
  observateur = new ResizeObserver(() => cadrer({ glisser: false }))
  observateur.observe(cadre.value)
  emit('prete')
})

onBeforeUnmount(() => {
  cancelAnimationFrame(image)
  observateur?.disconnect()
  scene.traverse((objet) => {
    objet.geometry?.dispose()
    ;[objet.material].flat().forEach((matiere) => matiere?.dispose())
  })
  rendu?.dispose()
  rendu = null
})
</script>

<template>
  <div ref="cadre" :class="['relief', `relief--${mode}`]">
    <!-- La liste des régions, en haut de page, donne le même accès au clavier. -->
    <canvas
      ref="toile"
      role="img"
      aria-label="Carte des régions du Sénégal en relief"
      @pointermove="surMouvement"
      @pointerleave="surSortie"
      @click="surClic"
      @webglcontextlost="surPerte"
    />
    <div v-show="mode === 'terre'" class="noms" aria-hidden="true">
      <span
        v-for="nom in NOMS"
        :key="nom.id"
        ref="etiquettes"
        :class="{ mer: nom.enMer, petit: nom.petit, choisi: nom.id === selectedRegion }"
      >{{ nom.name }}</span>
    </div>
    <div v-show="mode === 'mer'" class="quais">
      <button
        v-for="quai in quais"
        :key="quai.id"
        ref="reperes"
        type="button"
        :aria-pressed="quai.id === selectedQuai"
        :aria-label="`${quai.name}, risque ${quai.niveau.toLowerCase()}`"
        @click="emit('quai-select', quai.id)"
      >
        {{ quai.name }}
        <i :class="`pastille pastille--${quai.tone}`">{{ quai.rang < 0 ? '?' : quai.rang + 1 }}</i>
      </button>
    </div>
  </div>
</template>

<style scoped>
.relief { position: relative; width: 100%; aspect-ratio: 1085 / 760; overflow: hidden; }
canvas { position: absolute; inset: 0; width: 100%; height: 100%; }

.noms span {
  position: absolute;
  top: 0;
  left: 0;
  color: #fff;
  font-size: 0.95rem;
  font-weight: 600;
  line-height: 1;
  white-space: nowrap;
  pointer-events: none;
}
.noms .petit { font-size: 0.76rem; }
.noms .choisi { color: var(--sur-soleil); }
.noms .mer { color: var(--encre); }
.noms .choisi { font-weight: 750; }

.quais button {
  position: absolute;
  top: 0;
  left: 0;
  display: flex;
  align-items: center;
  gap: 6px;
  height: 24px;
  padding: 0;
  border: 0;
  background: none;
  font-size: 0.92rem;
  font-weight: 500;
  line-height: 1;
  white-space: nowrap;
}
.quais button:hover { text-decoration: underline; }
.quais button[aria-pressed='true'] { z-index: 1; font-weight: 750; }
.quais button[aria-pressed='true'] .pastille { box-shadow: 0 0 0 3px var(--eau), 0 0 0 6px var(--encre); }

@media (max-width: 640px) {
  .noms { display: none; }
  .quais button { height: 18px; font-size: 0.8rem; }
  .quais button[aria-pressed='true'] .pastille { box-shadow: 0 0 0 1px var(--eau), 0 0 0 3px var(--encre); }
  .relief--mer { aspect-ratio: 1 / 1.35; }
}
@media (min-width: 960px) {
  .relief { height: 100%; aspect-ratio: auto; }
}
</style>
