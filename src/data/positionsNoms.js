import { senegalRegionsFromSvg } from './regionsFromSvg'

// Petites régions : nom déplacé pour ne pas toucher les frontières. Celui de
// Dakar, trop petite, est écrit en mer.
const AJUSTEMENTS = {
  SNDK: { x: 34, y: 322 },
  SNZG: { x: 216, y: 612 },
  SNSE: { x: 330, y: 588 },
  SNKL: { x: 278, y: 468 },
  SNFK: { x: 210, y: 383 },
  SNDB: { x: 262, y: 329 },
}

export const NOMS = senegalRegionsFromSvg.map(({ id, name, cx, cy }) => ({
  id,
  name,
  ...(AJUSTEMENTS[id] ?? { x: cx, y: cy }),
  petit: id in AJUSTEMENTS && id !== 'SNDK',
  enMer: id === 'SNDK',
}))

// Projection calée sur les points de référence fournis dans sn.svg.
export const positionSurCarte = ({ lat, lon }) => ({
  x: 90.9 + (lon + 17.2281) * 147.65,
  y: 669.2 - (lat - 12.5249) * 152.5,
})

// Partie de la carte montrée aux pêcheurs : la côte et la mer.
export const CADRE_COTE = { gauche: -110, haut: 50, droite: 330, bas: 725 }
