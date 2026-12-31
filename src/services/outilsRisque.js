/** Règles communes au risque agricole et au risque en mer. */

export const RISK_LEVELS = [
  { max: 24, label: 'Faible', tone: 'low' },
  { max: 49, label: 'Modéré', tone: 'medium' },
  { max: 74, label: 'Élevé', tone: 'high' },
  { max: 100, label: 'Critique', tone: 'critical' },
]

export function getRiskLevel(score) {
  return RISK_LEVELS.find((item) => score <= item.max) || RISK_LEVELS.at(-1)
}

export const estNombre = (v) => typeof v === 'number' && Number.isFinite(v)
export const nombre = (v, decimales = 0) => v.toLocaleString('fr-FR', { maximumFractionDigits: decimales })
export const heureCourte = (t) => `${Number(t.slice(11, 13))}\u00a0h`

/** Score d'une valeur d'après des paliers [valeur, score], interpolé entre deux paliers. */
export function interpoler(paliers, valeur) {
  if (!estNombre(valeur)) return null
  if (valeur <= paliers[0][0]) return paliers[0][1]
  for (let i = 1; i < paliers.length; i++) {
    const [x0, y0] = paliers[i - 1]
    const [x1, y1] = paliers[i]
    if (valeur <= x1) return y0 + ((valeur - x0) / (x1 - x0)) * (y1 - y0)
  }
  return paliers.at(-1)[1]
}

/** Score d'un moment, ou null si une donnée indispensable (requis) manque. */
export function scoreMoment(dangers, moment) {
  const scores = []
  for (const danger of dangers) {
    const score = danger.score(moment)
    if (score === null && danger.requis) return null
    if (score !== null) scores.push(score)
  }
  return Math.max(...scores)
}

/**
 * Évalue une suite de moments { t, ... }. Pour chaque danger on garde le pire
 * moment, puis le danger le plus fort fixe le niveau : jamais une moyenne.
 * `cumuls` ajoute des facteurs calculés sur toute la période.
 */
export function evaluer(dangers, moments, cumuls = []) {
  if (!moments.length) return null

  const facteurs = dangers.flatMap((danger) => {
    let pire = null
    for (const moment of moments) {
      const score = danger.score(moment)
      if (score !== null && (!pire || score > pire.value)) {
        pire = { id: danger.id, label: danger.label, value: score, valeur: danger.valeur(moment), heure: moment.t }
      }
    }
    return pire ? [pire] : []
  })
  const tous = [...facteurs, ...cumuls]
    .map((f) => ({ ...f, value: Math.round(f.value) }))
    .sort((a, b) => b.value - a.value)

  const incomplet = moments.some((moment) => scoreMoment(dangers, moment) === null)
  const max = tous[0]?.value ?? null
  // Donnée manquante : un danger avéré reste affiché, mais jamais un niveau rassurant.
  const score = max === null || (incomplet && max < 50) ? null : max
  const niveau = score === null ? null : getRiskLevel(score)

  return { score, tone: niveau?.tone ?? null, label: niveau?.label ?? null, rang: RISK_LEVELS.indexOf(niveau), facteurs: tous }
}

/** Phrase qui dit d'où vient le niveau. */
export function expliquer(risque) {
  const decrire = (f) =>
    `${f.label.toLowerCase()} ${f.valeur.toLowerCase().replace(/(\d) /g, '$1\u00a0')}${f.heure ? ` vers ${heureCourte(f.heure)}` : ''}`
  const [premier, second] = risque.facteurs
  if (premier.value === 0) return 'Aucun danger prévu.'
  if (risque.rang === 0) return `Aucun danger marqué. À suivre : ${decrire(premier)}.`
  return `Danger principal : ${decrire(premier)}${second?.value >= 25 ? `, puis ${decrire(second)}` : ''}.`
}
