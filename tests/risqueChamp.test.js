import assert from 'node:assert/strict'
import { test } from 'node:test'
import { conseilsChamp, evaluerChamp, explicationChamp } from '../src/services/riskService.js'

const normal = { temp: 27, ressenti: 29, humidite: 55, rafale: 18, pluie: 0, code: 800 }
const journee = (modif = () => ({})) =>
  Array.from({ length: 8 }, (_, i) => ({ t: `2026-08-10T${String(i * 3).padStart(2, '0')}:00`, ...normal, ...modif(i) }))
const premier = (r) => r.facteurs[0].id

test('journée normale : risque faible', () => {
  const r = evaluerChamp(journee())
  assert.equal(r.tone, 'low')
  assert.deepEqual(conseilsChamp(r), ['Bon moment pour les travaux courants.'])
})

test('un seul créneau de forte chaleur suffit', () => {
  const r = evaluerChamp(journee((i) => (i === 5 ? { ressenti: 45 } : {})))
  assert.equal(r.tone, 'critical')
  assert.match(explicationChamp(r), /chaleur ressentie 45\s°c vers 15\sh/)
})

test('orages', () => {
  assert.equal(evaluerChamp(journee((i) => (i === 6 ? { code: 211 } : {}))).tone, 'high')
  assert.equal(evaluerChamp(journee((i) => (i === 6 ? { code: 202 } : {}))).tone, 'critical')
})

test('averse forte et pluie répartie sur la journée', () => {
  assert.equal(premier(evaluerChamp(journee((i) => (i === 2 ? { pluie: 35 } : {})))), 'averse')
  const reguliere = evaluerChamp(journee(() => ({ pluie: 7 })))
  assert.equal(premier(reguliere), 'pluie')
  assert.equal(reguliere.tone, 'high')
})

test("l'air sec ou humide ne dépasse jamais le niveau modéré", () => {
  assert.equal(evaluerChamp(journee(() => ({ humidite: 5 }))).tone, 'medium')
  assert.equal(evaluerChamp(journee(() => ({ humidite: 98 }))).tone, 'medium')
})

test('le relevé actuel compte, même sans créneau restant', () => {
  const actuel = { t: '2026-08-10T22:40', ...normal, code: 202 }
  assert.equal(evaluerChamp([], actuel).tone, 'critical')
  assert.equal(evaluerChamp(journee(), actuel).tone, 'critical')
})

test('donnée indispensable manquante : jamais de niveau rassurant', () => {
  for (const cle of ['ressenti', 'rafale', 'code']) {
    const r = evaluerChamp(journee((i) => (i === 3 ? { [cle]: null } : {})))
    assert.equal(r.score, null)
    assert.match(explicationChamp(r), /manque/)
  }
  assert.equal(evaluerChamp(journee((i) => (i === 3 ? { rafale: null } : { ressenti: 46 }))).tone, 'critical')
})

test('chaque danger actif a un conseil', () => {
  for (const modif of [{ ressenti: 47 }, { rafale: 90 }, { code: 211 }, { pluie: 50 }, { humidite: 8 }, { humidite: 96 }]) {
    const conseils = conseilsChamp(evaluerChamp(journee(() => modif)))
    assert.ok(conseils.length && conseils.every(Boolean))
  }
})
