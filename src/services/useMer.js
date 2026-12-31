import { computed, reactive, ref } from 'vue'
import { QUAIS } from '@/data/quais'
import { getMessageErreurGeolocalisation, getPositionActuelle } from '@/services/geolocalisationService'
import { chargerMer } from '@/services/merService'
import { trouverPlusProche } from '@/services/regionMapper'
import { evaluerMer } from '@/services/risqueMerService'

const FRAICHEUR = 30 * 60 * 1000

const etat = reactive({ quaiId: 'dakar', date: null, previsions: null, maj: null, chargement: false, erreur: false, info: null })

// Le Sénégal est à l'heure GMT toute l'année.
const heureActuelle = () => `${new Date().toISOString().slice(0, 13)}:00`
const maintenant = ref(heureActuelle())

function nommerJour(date) {
  const ecart = Math.round((Date.parse(date) - Date.parse(maintenant.value.slice(0, 10))) / 86400000)
  if (ecart === 0) return "aujourd'hui"
  if (ecart === 1) return 'demain'
  return new Date(date).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', timeZone: 'UTC' })
}

function joursDuQuai(id) {
  const parDate = new Map()
  for (const heure of etat.previsions?.[id] ?? []) {
    if (heure.t < maintenant.value) continue
    const date = heure.t.slice(0, 10)
    if (!parDate.has(date)) parDate.set(date, [])
    parDate.get(date).push(heure)
  }
  return [...parDate].map(([date, heures]) => ({
    date,
    heures,
    nom: nommerJour(date),
    court: new Date(date).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', timeZone: 'UTC' }),
    risque: evaluerMer(heures),
  }))
}

const tous = computed(() => Object.fromEntries(QUAIS.map(({ id }) => [id, joursDuQuai(id)])))
const quai = computed(() => QUAIS.find((q) => q.id === etat.quaiId))
const jours = computed(() => tous.value[etat.quaiId])
const jour = computed(() => jours.value.find((j) => j.date === etat.date) ?? jours.value[0] ?? null)

/** Quais avec leur niveau du jour choisi, pour la carte. */
const quaisCarte = computed(() =>
  QUAIS.map((q) => {
    const risque = tous.value[q.id].find((j) => j.date === jour.value?.date)?.risque
    return { ...q, tone: risque?.tone ?? null, rang: risque?.rang ?? -1, niveau: risque?.label ?? 'inconnu' }
  })
)

async function charger() {
  if (etat.chargement) return
  etat.chargement = true
  try {
    etat.previsions = await chargerMer(QUAIS)
    etat.maj = Date.now()
    etat.erreur = false
  } catch (erreur) {
    console.error(erreur)
    etat.erreur = true
  } finally {
    etat.chargement = false
  }
}

/** À appeler régulièrement : avance l'heure et recharge des données trop vieilles. */
function actualiser() {
  maintenant.value = heureActuelle()
  if (!etat.maj || Date.now() - etat.maj > FRAICHEUR) return charger()
}

function choisirQuai(id) {
  etat.quaiId = id
  etat.info = null
}

async function quaiLePlusProche() {
  try {
    const { coords } = await getPositionActuelle()
    const { lieu, distance } = trouverPlusProche(QUAIS, coords.latitude, coords.longitude)
    if (distance > 200) {
      etat.info = 'Aucun quai suivi à moins de 200 km. Choisissez-en un dans la liste.'
      return
    }
    etat.quaiId = lieu.id
    etat.info = `Quai le plus proche de vous, à ${Math.round(distance)} km.`
  } catch (erreur) {
    etat.info = `${getMessageErreurGeolocalisation(erreur)} Choisissez un quai dans la liste.`
  }
}

export function useMer() {
  return { etat, quai, jours, jour, quaisCarte, charger, actualiser, choisirQuai, quaiLePlusProche, nommerJour }
}
