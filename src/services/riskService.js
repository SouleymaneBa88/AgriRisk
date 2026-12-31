import { estNombre, evaluer, expliquer, interpoler, nombre } from './outilsRisque.js'

/**
 * Risque agricole, à partir des créneaux de 3 heures d'OpenWeatherMap :
 * { t, temp, ressenti, humidite, rafale (km/h), pluie (mm en 3 h), code }.
 *
 * Seuils indicatifs, à faire valider par un agronome ou l'ANACIM.
 */
const SEUILS = {
  chaleur: [[32, 0], [36, 25], [40, 50], [44, 75], [50, 100]],
  averse: [[8, 0], [20, 25], [35, 50], [60, 75], [90, 100]],
  pluie: [[5, 0], [20, 25], [40, 50], [80, 75], [120, 100]],
  rafales: [[30, 0], [45, 25], [60, 50], [80, 75], [100, 100]],
  // L'air sec et l'humidité fatiguent les cultures sans danger immédiat : ils ne
  // dépassent pas le niveau modéré, sinon l'alerte serait permanente en saison sèche.
  airSec: [[10, 40], [20, 25], [30, 0]],
  humidite: [[5, 0], [10, 25], [18, 45]],
}

// Codes OpenWeatherMap : 200 à 232 pour les orages.
const ORAGES_FORTS = [202, 212, 221, 232]
const estOrage = (code) => code >= 200 && code < 300

function scoreOrage(code) {
  if (!estNombre(code)) return null
  if (!estOrage(code)) return 0
  return ORAGES_FORTS.includes(code) ? 80 : 65
}

const DANGERS = [
  { id: 'chaleur', label: 'Chaleur ressentie', requis: true, score: (c) => interpoler(SEUILS.chaleur, c.ressenti), valeur: (c) => `${nombre(c.ressenti)} °C` },
  { id: 'rafales', label: 'Rafales', requis: true, score: (c) => interpoler(SEUILS.rafales, c.rafale), valeur: (c) => `${nombre(c.rafale)} km/h` },
  { id: 'orage', label: 'Orage', requis: true, score: (c) => scoreOrage(c.code), valeur: (c) => (estOrage(c.code) ? 'Prévu' : 'Non prévu') },
  { id: 'averse', label: 'Averse', score: (c) => interpoler(SEUILS.averse, c.pluie), valeur: (c) => `${nombre(c.pluie, 1)} mm en 3 h` },
  { id: 'airSec', label: 'Air sec', score: (c) => interpoler(SEUILS.airSec, c.humidite), valeur: (c) => `${nombre(c.humidite)} % d'humidité` },
]

/**
 * Évalue une journée au champ. `actuel` est le relevé du moment : il compte pour
 * les dangers, mais pas dans les cumuls, qui portent sur les créneaux prévus.
 */
export function evaluerChamp(creneaux, actuel = null) {
  const pluie = creneaux.reduce((total, c) => total + (c.pluie ?? 0), 0)
  const heuresHumides = creneaux.filter((c) => c.humidite >= 90 && c.temp >= 20 && c.temp <= 32).length * 3
  const cumuls = creneaux.length
    ? [
        { id: 'pluie', label: 'Pluie cumulée', value: interpoler(SEUILS.pluie, pluie), valeur: `${nombre(pluie)} mm`, heure: null },
        { id: 'humidite', label: 'Air très humide', value: interpoler(SEUILS.humidite, heuresHumides), valeur: `${heuresHumides} h`, heure: null },
      ]
    : []
  return evaluer(DANGERS, actuel ? [actuel, ...creneaux] : creneaux, cumuls)
}

export function explicationChamp(risque) {
  if (!risque || risque.score === null) {
    return 'Il manque des données de température, de vent ou de ciel. Le niveau ne peut pas être calculé.'
  }
  return expliquer(risque)
}

const CONSEILS = {
  chaleur: ['Travaillez tôt le matin et arrêtez aux heures chaudes.', "Prévoyez de l'eau et de l'ombre pour les personnes et les animaux."],
  orage: ['Quittez le champ dès le premier tonnerre.', 'Ne vous abritez pas sous un arbre isolé.'],
  averse: ["Reportez les semis et l'épandage d'engrais.", "Dégagez les rigoles pour évacuer l'eau."],
  pluie: ["Dégagez les rigoles pour évacuer l'eau.", 'Mettez récoltes, semences et engrais au sec, en hauteur.'],
  rafales: ['Attachez les bâches et tuteurez les jeunes plants.', "Ne pulvérisez pas et n'allumez pas de feu."],
  airSec: ['Arrosez tôt le matin ou en fin de journée.', "N'allumez pas de feu près des cultures."],
  humidite: ['Inspectez les feuilles : les champignons se développent vite.', 'Évitez de mouiller le feuillage en arrosant.'],
}

export function conseilsChamp(risque) {
  if (!risque || risque.score === null) return []
  // Du danger le plus fort au plus faible.
  const conseils = risque.facteurs.filter((f) => f.value >= 25).flatMap((f) => CONSEILS[f.id])
  return conseils.length ? [...new Set(conseils)].slice(0, 4) : ['Bon moment pour les travaux courants.']
}
