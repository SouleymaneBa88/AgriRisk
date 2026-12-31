import { ref } from 'vue'

const CLE = 'agririsk:theme'
const systeme = window.matchMedia('(prefers-color-scheme: dark)')

function themeEnregistre() {
  try {
    return localStorage.getItem(CLE)
  } catch {
    return null
  }
}

// index.html a déjà posé le thème avant l'affichage, pour éviter un flash blanc.
const theme = ref(document.documentElement.dataset.theme === 'sombre' ? 'sombre' : 'clair')

function appliquer(valeur) {
  document.documentElement.dataset.theme = valeur
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', couleurTheme('--eau'))
  theme.value = valeur
}

appliquer(theme.value)

// Tant que la personne n'a rien choisi, on suit le réglage de l'appareil.
systeme.addEventListener('change', ({ matches }) => {
  if (!themeEnregistre()) appliquer(matches ? 'sombre' : 'clair')
})

/** Lit une couleur du thème, pour la courbe et la carte 3D qui n'utilisent pas le CSS. */
export function couleurTheme(nom) {
  return getComputedStyle(document.documentElement).getPropertyValue(nom).trim()
}

export function useTheme() {
  function basculerTheme() {
    const suivant = theme.value === 'sombre' ? 'clair' : 'sombre'
    appliquer(suivant)
    try {
      localStorage.setItem(CLE, suivant)
    } catch {
      // Stockage bloqué : le choix vaut pour cette visite.
    }
  }
  return { theme, basculerTheme }
}
