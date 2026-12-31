const URL_METEO = 'https://api.open-meteo.com/v1/forecast'
const URL_MER = 'https://marine-api.open-meteo.com/v1/marine'

// OpenWeatherMap ne donne pas les vagues : la mer vient d'Open-Meteo (sans clé,
// vent déjà en km/h).
const CHAMPS_METEO = {
  vent: 'wind_speed_10m',
  rafale: 'wind_gusts_10m',
  code: 'weather_code',
  visibilite: 'visibility',
}
const CHAMPS_MER = {
  vague: 'wave_height',
  houle: 'swell_wave_height',
  periodeHoule: 'swell_wave_period',
}

async function interroger(base, quais, champs) {
  const url = new URL(base)
  url.search = new URLSearchParams({
    latitude: quais.map((q) => q.lat).join(','),
    longitude: quais.map((q) => q.lon).join(','),
    hourly: Object.values(champs).join(','),
    forecast_days: 5,
    timezone: 'GMT',
    cell_selection: 'sea',
  })
  const reponse = await fetch(url, { signal: AbortSignal.timeout(20000) })
  if (!reponse.ok) throw new Error(`Open-Meteo a répondu ${reponse.status}`)

  const lieux = [await reponse.json()].flat()
  if (lieux.length !== quais.length) throw new Error('Réponse Open-Meteo incomplète')
  return lieux.map(({ hourly }) =>
    hourly.time.map((t, i) => {
      const heure = { t }
      for (const [cle, champ] of Object.entries(champs)) heure[cle] = hourly[champ]?.[i] ?? null
      return heure
    })
  )
}

/** Prévisions horaires de tous les quais : { idQuai: [heures] }. */
export async function chargerMer(quais) {
  const [meteo, mer] = await Promise.all([
    interroger(URL_METEO, quais, CHAMPS_METEO),
    interroger(URL_MER, quais, CHAMPS_MER),
  ])
  return Object.fromEntries(
    quais.map(({ id }, i) => {
      const vagues = new Map(mer[i].map((h) => [h.t, h]))
      const absent = { vague: null, houle: null, periodeHoule: null }
      return [id, meteo[i].map((h) => ({ ...h, ...(vagues.get(h.t) ?? absent) }))]
    })
  )
}
