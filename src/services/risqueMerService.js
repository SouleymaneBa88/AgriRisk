import { estNombre, evaluer, expliquer, heureCourte, interpoler, nombre, scoreMoment } from './outilsRisque.js'

/**
 * Risque en mer. Chaque danger est noté de 0 à 100, heure par heure, et le plus
 * fort fixe le niveau. Ce n'est jamais une moyenne : des vagues de 3 m restent
 * dangereuses même sans vent.
 *
 * Seuils indicatifs, à faire valider par un météorologue ou des pêcheurs.
 * Paliers [valeur mesurée, score], avec interpolation entre deux paliers.
 */
const SEUILS = {
  vagues: [[0.8, 0], [1.5, 25], [2, 50], [2.5, 75], [3.5, 100]],
  vent: [[15, 0], [25, 25], [35, 50], [45, 75], [60, 100]],
  rafales: [[25, 0], [38, 25], [50, 50], [62, 75], [80, 100]],
  visibilite: [[1, 75], [2, 50], [5, 25], [10, 0]],
}

function scoreOrage(code) {
  if (!estNombre(code)) return null
  if (code < 95) return 0
  return code > 95 ? 95 : 85
}

// Houle longue : elle déferle fort sur la barre, même quand le large paraît calme.
function scoreBarre({ houle, periodeHoule }) {
  if (!estNombre(houle) || !estNombre(periodeHoule)) return null
  if (houle >= 2 && periodeHoule >= 16) return 75
  if (houle >= 1.5 && periodeHoule >= 14) return 50
  if (houle >= 1.2 && periodeHoule >= 13) return 25
  return 0
}

// requis : sans cette donnée, aucun niveau rassurant n'est annoncé.
const DANGERS = [
  { id: 'vagues', label: 'Vagues', requis: true, score: (h) => interpoler(SEUILS.vagues, h.vague), valeur: (h) => `${nombre(h.vague, 1)} m` },
  { id: 'vent', label: 'Vent', requis: true, score: (h) => interpoler(SEUILS.vent, h.vent), valeur: (h) => `${nombre(h.vent)} km/h` },
  { id: 'rafales', label: 'Rafales', score: (h) => interpoler(SEUILS.rafales, h.rafale), valeur: (h) => `${nombre(h.rafale)} km/h` },
  { id: 'barre', label: 'Houle sur la barre', score: scoreBarre, valeur: (h) => `${nombre(h.houle, 1)} m, ${nombre(h.periodeHoule)} s` },
  { id: 'orage', label: 'Orage', requis: true, score: (h) => scoreOrage(h.code), valeur: (h) => (h.code >= 95 ? 'Prévu' : 'Non prévu') },
  {
    id: 'visibilite',
    label: 'Visibilité',
    score: (h) => (estNombre(h.visibilite) ? interpoler(SEUILS.visibilite, h.visibilite / 1000) : null),
    valeur: (h) => (h.visibilite >= 10000 ? '10 km ou plus' : `${nombre(h.visibilite / 1000, 1)} km`),
  },
]

/** Score d'une heure, ou null si une donnée indispensable manque. */
export const scoreHeure = (heure) => scoreMoment(DANGERS, heure)

/** Évalue les heures à venir d'une journée. */
export const evaluerMer = (heures) => evaluer(DANGERS, heures)

const VERDICTS = ['Conditions calmes pour sortir', 'Sortez avec prudence', 'Sortie déconseillée', 'Restez à terre']

export function verdictMer(risque) {
  return VERDICTS[risque?.rang] ?? "Impossible d'évaluer le risque"
}

export function explicationMer(risque) {
  if (!risque || risque.score === null) {
    return "Il manque des données de vagues, de vent ou de ciel. Ne partez pas sur la foi de cette page : demandez l'avis du quai."
  }
  return expliquer(risque)
}

const CONSEILS = {
  vagues: 'Allégez la charge et restez près de la côte.',
  vent: 'Gardez assez de carburant pour rentrer face au vent.',
  rafales: 'Arrimez les filets et le matériel avant de partir.',
  barre: 'Observez plusieurs séries de vagues avant de franchir la barre.',
  visibilite: 'Emportez GPS, lampe et sifflet, et évitez les routes des navires.',
}

export function conseilsMer(risque) {
  if (!risque || risque.score === null) return []
  // À partir du niveau élevé, aucun conseil ne suppose que l'on part.
  if (risque.rang >= 2) {
    return [
      'Reportez la sortie, même courte.',
      'Prévenez les équipages déjà en mer et suivez leur retour.',
      "Montez les pirogues et le matériel hors d'atteinte des vagues.",
    ]
  }
  const actifs = risque.facteurs.filter((f) => f.value >= 25).map((f) => CONSEILS[f.id])
  return [...actifs, 'Portez le gilet, même par mer calme.', 'Dites à quelqu’un à terre votre heure de retour.'].filter(Boolean).slice(0, 4)
}

/** Premier créneau d'au moins 4 heures sous le score donné, dans une même journée. */
function premierCreneau(jours, max) {
  for (const { date, heures } of jours) {
    let suite = []
    for (const heure of [...heures, null]) {
      const score = heure && scoreHeure(heure)
      if (heure && score !== null && score < max) {
        suite.push(heure)
        continue
      }
      if (suite.length >= 4) {
        const fin = Number(suite.at(-1).t.slice(11, 13)) + 1
        return { date, debut: heureCourte(suite[0].t), fin: fin === 24 ? 'minuit' : `${fin}\u00a0h` }
      }
      suite = []
    }
  }
  return null
}

export function prochainCreneau(jours, nommer) {
  const phrase = (c) => `${nommer(c.date)}, de ${c.debut} à ${c.fin}`
  const calme = premierCreneau(jours, 25)
  if (calme) return `Premier créneau calme : ${phrase(calme)}. Vérifiez l'état de la mer avant de partir.`
  const modere = premierCreneau(jours, 50)
  if (modere) return `Aucun créneau calme de 4 heures. Le premier à risque modéré : ${phrase(modere)}.`
  return 'Aucun créneau de 4 heures sous le niveau élevé sur les jours prévus.'
}
