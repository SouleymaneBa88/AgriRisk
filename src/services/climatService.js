import { evaluerChamp } from '@/services/riskService'

const OPENWEATHER_BASE_URL = 'https://api.openweathermap.org/data/2.5/weather'
const OPENWEATHER_FORECAST_URL = 'https://api.openweathermap.org/data/2.5/forecast'

/**
 * Erreur métier utilisée pour convertir les erreurs OpenWeatherMap, réseau
 * ou configuration en codes faciles à afficher dans l'interface.
 */
export class ErreurApiMeteo extends Error {
  constructor(message, code, statusCode = null, details = null) {
    super(message)
    this.name = 'ErreurApiMeteo'
    this.code = code
    this.statusCode = statusCode
    this.details = details
  }
}

/**
 * Récupère la clé API OpenWeatherMap depuis les variables Vite.
 *
 * @returns {string} Clé API à utiliser dans les requêtes météo.
 * @throws {ErreurApiMeteo} Si la variable VITE_OPENWEATHER_API_KEY est absente.
 */
export function getOpenWeatherApiKey() {
  const apiKey = import.meta.env.VITE_OPENWEATHER_API_KEY

  if (!apiKey) {
    throw new ErreurApiMeteo(
      'La clé API OpenWeatherMap n\'est pas configurée.',
      'missing_api_key'
    )
  }

  return apiKey
}

/**
 * Charge la météo actuelle d'une région depuis OpenWeatherMap.
 *
 * @param {object} region Région sélectionnée, avec au minimum id, name, lat et lon.
 * @param {AbortSignal} [signal] Signal optionnel pour annuler la requête fetch.
 * @returns {Promise<object>} Données météo normalisées pour le dashboard.
 * @throws {ErreurApiMeteo} Si la région, la configuration ou l'appel API échoue.
 */
export async function fetchWeatherByRegion(region, signal) {
  if (!region?.lat || !region?.lon) {
    throw new ErreurApiMeteo('Cette région ne possède pas de coordonnées.', 'invalid_region')
  }

  const apiKey = getOpenWeatherApiKey()
  const url = new URL(OPENWEATHER_BASE_URL)

  url.searchParams.set('lat', region.lat)
  url.searchParams.set('lon', region.lon)
  url.searchParams.set('units', 'metric')
  url.searchParams.set('lang', 'fr')
  url.searchParams.set('appid', apiKey)

  try {
    const response = await fetch(url, { signal })

    if (!response.ok) {
      throw await creerErreurApiMeteo(response)
    }

    const data = await response.json()
    return normaliserDonneesMeteo(data, region)
  } catch (error) {
    if (error?.name === 'AbortError') {
      throw new ErreurApiMeteo('Le chargement météo a été annulé.', 'aborted')
    }

    if (error instanceof ErreurApiMeteo) {
      throw error
    }

    throw new ErreurApiMeteo(
      'Impossible de contacter OpenWeatherMap. Vérifiez votre connexion.',
      'network_error'
    )
  }
}

/**
 * Charge la prévision météo sur 5 jours et la regroupe en un point par jour.
 *
 * @param {object} region Région sélectionnée, avec au minimum id, name, lat et lon.
 * @param {AbortSignal} [signal] Signal optionnel pour annuler la requête fetch.
 * @returns {Promise<Array<object>>} Points journaliers pour la courbe du dashboard.
 */
export async function fetchForecastByRegion(region, signal) {
  if (!region?.lat || !region?.lon) {
    throw new ErreurApiMeteo('Cette région ne possède pas de coordonnées.', 'invalid_region')
  }

  const apiKey = getOpenWeatherApiKey()
  const url = new URL(OPENWEATHER_FORECAST_URL)

  url.searchParams.set('lat', region.lat)
  url.searchParams.set('lon', region.lon)
  url.searchParams.set('units', 'metric')
  url.searchParams.set('lang', 'fr')
  url.searchParams.set('appid', apiKey)

  try {
    const response = await fetch(url, { signal })

    if (!response.ok) {
      throw await creerErreurApiMeteo(response)
    }

    const data = await response.json()
    return normaliserPrevisionsMeteo(data)
  } catch (error) {
    if (error?.name === 'AbortError') {
      throw new ErreurApiMeteo('Le chargement météo a été annulé.', 'aborted')
    }

    if (error instanceof ErreurApiMeteo) {
      throw error
    }

    throw new ErreurApiMeteo(
      'Impossible de contacter OpenWeatherMap. Vérifiez votre connexion.',
      'network_error'
    )
  }
}

/**
 * Transforme une erreur technique en message clair pour l'utilisateur.
 *
 * @param {Error|ErreurApiMeteo} error Erreur capturée pendant le chargement météo.
 * @returns {string} Message prêt à afficher dans l'interface.
 */
export function getMessageErreurMeteo(error) {
  if (error?.name === 'AbortError') {
    return 'Le chargement météo a été annulé.'
  }

  switch (error?.code) {
    case 'missing_api_key':
      return 'La clé API OpenWeatherMap est manquante. Ajoutez VITE_OPENWEATHER_API_KEY dans .env.local.'
    case 'unauthorized':
    case 'forbidden':
      return 'La clé API OpenWeatherMap est invalide ou refusée.'
    case 'not_found':
      return 'Aucune donnée météo n\'a été trouvée pour cette région.'
    case 'rate_limit':
      return 'Trop de requêtes ont été envoyées à OpenWeatherMap. Réessayez plus tard.'
    case 'network_error':
      return 'Impossible de contacter OpenWeatherMap. Vérifiez votre connexion internet.'
    case 'invalid_region':
      return 'La région sélectionnée ne peut pas être utilisée pour charger la météo.'
    default:
      return error?.message || 'Une erreur inattendue est survenue pendant le chargement météo.'
  }
}

/**
 * Convertit une réponse HTTP OpenWeatherMap non réussie en ErreurApiMeteo.
 *
 * @param {Response} response Réponse fetch avec statut HTTP en erreur.
 * @returns {Promise<ErreurApiMeteo>} Erreur enrichie avec le statut et le payload API.
 */
async function creerErreurApiMeteo(response) {
  let payload = {}

  try {
    payload = await response.json()
  } catch {
    payload = {}
  }

  const status = response.status

  if (status === 401) {
    return new ErreurApiMeteo(
      'La clé API OpenWeatherMap est invalide ou refusée.',
      'unauthorized',
      status,
      payload
    )
  }

  if (status === 403) {
    return new ErreurApiMeteo(
      'L\'accès à OpenWeatherMap est refusé.',
      'forbidden',
      status,
      payload
    )
  }

  if (status === 404) {
    return new ErreurApiMeteo(
      'Aucune donnée météo n\'a été trouvée pour cette région.',
      'not_found',
      status,
      payload
    )
  }

  if (status === 429) {
    return new ErreurApiMeteo(
      'Trop de requêtes ont été envoyées à OpenWeatherMap.',
      'rate_limit',
      status,
      payload
    )
  }

  return new ErreurApiMeteo(
    payload.message || 'OpenWeatherMap a retourné une erreur inattendue.',
    'api_error',
    status,
    payload
  )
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
