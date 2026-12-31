import assert from 'node:assert/strict'
import { afterEach, beforeEach, test } from 'node:test'
import meteo from '../netlify/functions/meteo.mjs'

const CLE = 'cle-secrete-de-test'
const fetchOrigine = globalThis.fetch
const erreurOrigine = console.error
let appels
let journal

const appeler = (query, options) => meteo(new Request(`http://localhost/api/meteo${query}`, options))
const simuler = (reponse) => {
  globalThis.fetch = async (url) => {
    appels.push(new URL(url))
    return reponse(new URL(url))
  }
}

beforeEach(() => {
  appels = []
  journal = []
  console.error = (...args) => journal.push(args.join(' '))
  delete process.env.VITE_OPENWEATHER_API_KEY
  process.env.OPENWEATHER_API_KEY = CLE
  simuler((url) => Response.json({ chemin: url.pathname }))
})
afterEach(() => {
  globalThis.fetch = fetchOrigine
  console.error = erreurOrigine
})

test('renvoie la météo et les prévisions, sans la clé', async () => {
  const reponse = await appeler('?region=SNDK')
  const texte = await reponse.text()
  assert.equal(reponse.status, 200)
  assert.deepEqual(JSON.parse(texte), {
    actuel: { chemin: '/data/2.5/weather' },
    previsions: { chemin: '/data/2.5/forecast' },
  })
  assert.ok(appels.every((url) => url.searchParams.get('appid') === CLE && url.searchParams.get('lat') === '14.6937'))
  assert.ok(!(texte + JSON.stringify([...reponse.headers])).includes(CLE))
  assert.match(reponse.headers.get('netlify-cdn-cache-control'), /max-age=600/)
})

test('refuse une région inconnue ou absente sans appeler OpenWeatherMap', async () => {
  for (const query of ['', '?region=PARIS', '?region=__proto__', '?region=constructor', '?lat=48&lon=2']) {
    assert.equal((await appeler(query)).status, 400, query)
  }
  assert.equal(appels.length, 0)
})

test('refuse les autres méthodes', async () => {
  assert.equal((await appeler('?region=SNDK', { method: 'POST' })).status, 405)
})

test('clé absente', async () => {
  delete process.env.OPENWEATHER_API_KEY
  const reponse = await appeler('?region=SNDK')
  assert.equal(reponse.status, 500)
  assert.deepEqual(await reponse.json(), { code: 'missing_api_key' })
})

test("les erreurs ne sont pas mises en cache et ne montrent ni la clé ni le détail d'origine", async () => {
  for (const [statut, code] of [[401, 'unauthorized'], [404, 'not_found'], [429, 'rate_limit'], [500, 'api_error']]) {
    simuler(() => Response.json({ message: `Invalid API key ${CLE}` }, { status: statut }))
    const reponse = await appeler('?region=SNDK')
    assert.equal(reponse.status, 502)
    assert.equal(reponse.headers.get('cache-control'), 'no-store')
    assert.deepEqual(await reponse.json(), { code })
  }
  simuler((url) => { throw new TypeError(`échec ${url}`) })
  assert.deepEqual(await (await appeler('?region=SNDK')).json(), { code: 'api_error' })
  assert.ok(!journal.join().includes(CLE))
})
