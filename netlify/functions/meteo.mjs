import { REGIONS } from '../../src/data/regions.js'

const BASE = 'https://api.openweathermap.org/data/2.5'

export const config = { path: '/api/meteo' }

function repondre(corps, statut, entetes = { 'Cache-Control': 'no-store' }) {
  return Response.json(corps, { status: statut, headers: entetes })
}

/**
 * Codes d'erreur lus par climatService.js. Le détail renvoyé par OpenWeatherMap
 * n'est pas transmis au navigateur.
 */
function codeErreur(statut) {
  if (statut === 401 || statut === 403) return 'unauthorized'
  if (statut === 404) return 'not_found'
  if (statut === 429) return 'rate_limit'
  return 'api_error'
}

async function interroger(chemin, region, cle) {
  const url = new URL(`${BASE}/${chemin}`)
  url.search = new URLSearchParams({ lat: region.lat, lon: region.lon, units: 'metric', lang: 'fr', appid: cle })
  const reponse = await fetch(url, { signal: AbortSignal.timeout(8000) })
  if (!reponse.ok) throw Object.assign(new Error('OpenWeatherMap'), { statut: reponse.status })
  return reponse.json()
}

/**
 * GET /api/meteo?region=SNDK : météo actuelle et prévisions d'une région.
 * Seules les régions connues sont acceptées, pour que personne ne puisse se
 * servir de la clé pour un autre lieu.
 */
export default async function meteo(requete) {
  if (requete.method !== 'GET') return repondre({ code: 'method_not_allowed' }, 405, { Allow: 'GET' })

  const id = new URL(requete.url).searchParams.get('region')
  const region = REGIONS.find((r) => r.id === id)
  if (!region) return repondre({ code: 'invalid_region' }, 400)

  // L'ancien nom reste accepté le temps de renommer la variable sur Netlify.
  // Sans import.meta.env dans le code du site, Vite ne la publie plus.
  const cle = process.env.OPENWEATHER_API_KEY || process.env.VITE_OPENWEATHER_API_KEY
  if (!cle) return repondre({ code: 'missing_api_key' }, 500)

  try {
    const [actuel, previsions] = await Promise.all([
      interroger('weather', region, cle),
      interroger('forecast', region, cle),
    ])
    // Dix minutes en cache chez Netlify : le quota ne dépend plus du nombre de visiteurs.
    return repondre({ actuel, previsions }, 200, {
      'Cache-Control': 'public, max-age=0, must-revalidate',
      'Netlify-CDN-Cache-Control': 'public, durable, max-age=600',
      'Netlify-Vary': 'query=region',
    })
  } catch (erreur) {
    // Jamais l'erreur complète : elle pourrait contenir l'adresse avec la clé.
    console.error('OpenWeatherMap', region.id, erreur.statut ?? erreur.name)
    return repondre({ code: codeErreur(erreur.statut) }, 502)
  }
}
