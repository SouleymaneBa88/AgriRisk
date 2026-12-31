import { evaluerChamp } from '@/services/riskService'

// Fonction Netlify (netlify/functions/meteo.mjs) : elle seule connaît la clé API.
const URL_METEO = '/api/meteo'

/**
 * Erreur métier utilisée pour convertir les erreurs OpenWeatherMap, réseau
 * ou configuration en codes faciles à afficher dans l'interface.
 */
export class ErreurApiMeteo extends Error {
  constructor(message, code, statusCode = null) {
    super(message)
    this.name = 'ErreurApiMeteo'
    this.code = code
    this.statusCode = statusCode
  }
}

/**
 * Charge la météo actuelle et les prévisions sur 5 jours d'une région.
 *
 * @param {object} region Région sélectionnée, avec au minimum id et name.
 * @returns {Promise<{weather: object, forecast: Array<object>}>}
 * @throws {ErreurApiMeteo} Si la région, le réseau ou le service météo échoue.
 */
export async function chargerMeteo(region) {
  let response
  try {
    response = await fetch(`${URL_METEO}?region=${encodeURIComponent(region.id)}`, {
      signal: AbortSignal.timeout(20000),
    })
  } catch {
    throw new ErreurApiMeteo('Service météo injoignable.', 'network_error')
  }

  let data = null
  try {
    data = await response.json()
  } catch {
    // Réponse illisible : traitée comme une erreur du service ci-dessous.
  }

  if (!response.ok || !data?.actuel) {
    throw new ErreurApiMeteo('Le service météo a répondu par une erreur.', data?.code ?? 'api_error', response.status)
  }

  return {
    weather: normaliserDonneesMeteo(data.actuel, region),
    forecast: normaliserPrevisionsMeteo(data.previsions),
  }
}

/**
 * Transforme une erreur technique en message clair pour l'utilisateur.
 *
 * @param {Error|ErreurApiMeteo} error Erreur capturée pendant le chargement météo.
 * @returns {string} Message prêt à afficher dans l'interface.
 */
export function getMessageErreurMeteo(error) {
  switch (error?.code) {
    case 'missing_api_key':
    case 'unauthorized':
      return 'Le service météo est mal configuré. Prévenez le responsable du site.'
    case 'not_found':
      return "Aucune donnée météo n'a été trouvée pour cette région."
    case 'rate_limit':
      return 'Trop de demandes ont été envoyées au service météo. Réessayez dans quelques minutes.'
    case 'network_error':
      return 'Impossible de charger la météo. Vérifiez votre connexion internet.'
    case 'invalid_region':
      return 'La région sélectionnée ne peut pas être utilisée pour charger la météo.'
    default:
      return 'Le service météo ne répond pas correctement. Réessayez dans quelques minutes.'
  }
}

/**
 * Adapte le format brut OpenWeatherMap au modèle de données utilisé par l'app.
 *
 * @param {object} data Réponse JSON OpenWeatherMap.
 * @param {object} region Région demandée.
 * @returns {object} Objet météo stable pour les composants Vue.
 */
function normaliserDonneesMeteo(data, region) {
  const weather = Array.isArray(data.weather) ? data.weather[0] : {}
  const windDeg = Number(data.wind?.deg)
  const windSpeed = msVersKmh(data.wind?.speed)

  return {
    creneau: enCreneau(data),
    id: data.id || `${region.id}-${Date.now()}`,
    regionId: region.id,
    regionName: region.name,
    regionCode: region.code,
    temp: arrondirNombre(data.main?.temp, 1),
    feelsLike: arrondirNombre(data.main?.feels_like, 1),
    humidity: toNullableNumber(data.main?.humidity),
    windSpeed: arrondirNombre(windSpeed, 1),
    windDeg: Number.isFinite(windDeg) ? windDeg : null,
    windDirection: getWindDirection(windDeg),
    pressure: toNullableNumber(data.main?.pressure),
    visibility: data.visibility ? `${Math.round(data.visibility / 1000)} km` : null,
    condition: weather.main || 'Inconnu',
    conditionFr: weather.description || weather.main || 'Inconnu',
    icon: weather.icon || '01d',
    iconUrl: `https://openweathermap.org/img/wn/${weather.icon || '01d'}@2x.png`,
    updatedAt: data.dt
      ? new Date(data.dt * 1000).toLocaleString('fr-SN', {
          dateStyle: 'medium',
          timeStyle: 'short',
        })
      : null,
    source: 'OpenWeatherMap',
  }
}

/**
 * Données utiles au calcul du risque, pour un relevé ou un créneau de 3 heures.
 */
function enCreneau(item) {
  const temp = toNullableNumber(item.main?.temp)
  return {
    t: new Date(item.dt * 1000).toISOString().slice(0, 16),
    temp,
    ressenti: toNullableNumber(item.main?.feels_like) ?? temp,
    humidite: toNullableNumber(item.main?.humidity),
    // Les rafales ne sont pas toujours fournies : on prend alors le vent moyen.
    rafale: toNullableNumber(msVersKmh(item.wind?.gust ?? item.wind?.speed)),
    // OpenWeatherMap n'envoie pas le champ rain quand il ne pleut pas.
    pluie: item.rain?.['3h'] ?? item.rain?.['1h'] ?? 0,
    code: toNullableNumber(item.weather?.[0]?.id),
  }
}

/**
 * Regroupe les créneaux de 3 h par jour. Le risque vient du pire créneau de la
 * journée : une moyenne effacerait un orage ou un pic de chaleur.
 */
function normaliserPrevisionsMeteo(data) {
  const parJour = new Map()

  for (const item of Array.isArray(data.list) ? data.list : []) {
    if (!item.dt) continue
    const creneau = enCreneau(item)
    const date = creneau.t.slice(0, 10)
    if (!parJour.has(date)) parJour.set(date, [])
    parJour.get(date).push(creneau)
  }

  return Array.from(parJour, ([date, creneaux]) => creerJour(date, creneaux)).slice(0, 5)
}

/**
 * Résumé d'une journée pour la courbe du dashboard.
 */
export function creerJour(date, creneaux, actuel = null) {
  const temperatures = [actuel, ...creneaux].map((c) => c?.temp).filter(Number.isFinite)
  return {
    date,
    label: new Date(date).toLocaleDateString('fr-FR', { weekday: 'short', timeZone: 'UTC' }),
    tempMax: temperatures.length ? Math.max(...temperatures) : null,
    creneaux,
    risk: evaluerChamp(creneaux, actuel),
  }
}

/**
 * Arrondit une valeur numérique et renvoie null si la valeur est invalide.
 */
function arrondirNombre(value, digits = 1) {
  const number = Number(value)

  if (!Number.isFinite(number)) {
    return null
  }

  return Number(number.toFixed(digits))
}

/**
 * OpenWeatherMap renvoie le vent en m/s (units=metric), alors que l'interface
 * et les seuils de risque sont en km/h.
 */
function msVersKmh(vitesse) {
  return Number(vitesse) * 3.6
}

/**
 * Convertit une valeur en nombre ou null pour éviter les NaN dans l'interface.
 */
function toNullableNumber(value) {
  if (value === null || value === undefined) return null
  const number = Number(value)
  return Number.isFinite(number) ? number : null
}

/**
 * Convertit un angle de vent en direction cardinale française simplifiée.
 */
function getWindDirection(degrees) {
  if (!Number.isFinite(degrees)) {
    return 'Variable'
  }

  const directions = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO']
  return directions[Math.round(degrees / 45) % 8]
}
