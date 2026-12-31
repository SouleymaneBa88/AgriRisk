import assert from 'node:assert/strict'
import { test } from 'node:test'
import { conseilsMer, evaluerMer, explicationMer, prochainCreneau, verdictMer } from '../src/services/risqueMerService.js'

const calme = { vent: 10, rafale: 15, code: 1, visibilite: 20000, vague: 0.6, houle: 0.4, periodeHoule: 8 }
const journee = (modif = () => ({}), date = '2026-08-10') =>
  Array.from({ length: 24 }, (_, i) => ({ t: `${date}T${String(i).padStart(2, '0')}:00`, ...calme, ...modif(i) }))

test('mer calme : risque faible', () => {
  assert.equal(evaluerMer(journee()).tone, 'low')
})

test('un seul danger fort suffit', () => {
  const r = evaluerMer(journee((i) => (i === 15 ? { vague: 3 } : {})))
  assert.equal(r.tone, 'critical')
  assert.equal(r.facteurs[0].id, 'vagues')
  assert.equal(verdictMer(r), 'Restez à terre')
  assert.match(explicationMer(r), /vagues 3\sm vers 15\sh/)
})

test('seuils des vagues', () => {
  const tone = (vague) => evaluerMer(journee(() => ({ vague }))).tone
  assert.deepEqual([1.4, 1.5, 2, 2.5].map(tone), ['low', 'medium', 'high', 'critical'])
})

test('orage et houle longue sont signalés par mer peu agitée', () => {
  assert.equal(evaluerMer(journee((i) => (i === 4 ? { code: 95 } : {}))).tone, 'critical')
  assert.equal(evaluerMer(journee(() => ({ vague: 1.6, houle: 1.6, periodeHoule: 15 }))).facteurs[0].id, 'barre')
})

test('donnée indispensable manquante : jamais de niveau rassurant', () => {
  for (const cle of ['vague', 'vent', 'code']) {
    const r = evaluerMer(journee((i) => (i === 10 ? { [cle]: null } : {})))
    assert.equal(r.score, null)
    assert.match(verdictMer(r), /Impossible/)
    assert.deepEqual(conseilsMer(r), [])
  }
  const danger = evaluerMer(journee((i) => (i === 10 ? { vague: null } : { vent: 50 })))
  assert.equal(danger.tone, 'critical')
})

test('mer dangereuse : aucun conseil ne suppose un départ', () => {
  const texte = conseilsMer(evaluerMer(journee(() => ({ vague: 2.2 })))).join(' ')
  assert.match(texte, /Reportez/)
  assert.doesNotMatch(texte, /près de la côte|avant de partir|gilet/)
})

test('prochain créneau', () => {
  const jours = [
    { date: '2026-08-10', heures: journee(() => ({ vague: 3 })) },
    { date: '2026-08-11', heures: journee((i) => (i < 5 ? { vague: 3 } : {}), '2026-08-11') },
  ]
  assert.match(prochainCreneau(jours, (d) => d), /calme : 2026-08-11, de 5\sh à minuit/)
  assert.match(prochainCreneau(jours.slice(0, 1), (d) => d), /Aucun créneau/)
})
