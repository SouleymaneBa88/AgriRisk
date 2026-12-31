import { onBeforeUnmount, ref, watch } from 'vue'

/** Fait défiler un nombre jusqu'à sa valeur. Affiche null si la valeur manque. */
export function useCompteur(source, duree = 700) {
  const affiche = ref(source() ?? null)
  let image = 0
  let fin = 0

  watch(
    source,
    (cible) => {
      cancelAnimationFrame(image)
      clearTimeout(fin)
      if (!Number.isFinite(cible) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        affiche.value = cible ?? null
        return
      }
      const debut = performance.now()
      const avancer = () => {
        const t = Math.min(1, (performance.now() - debut) / duree)
        affiche.value = t === 1 ? cible : cible * (1 - (1 - t) ** 3)
        if (t < 1) image = requestAnimationFrame(avancer)
      }
      avancer()
      // Même si l'animation est interrompue, la vraie valeur finit par s'afficher.
      fin = setTimeout(() => {
        cancelAnimationFrame(image)
        affiche.value = cible
      }, duree + 100)
    },
    { immediate: true }
  )

  onBeforeUnmount(() => {
    cancelAnimationFrame(image)
    clearTimeout(fin)
  })
  return affiche
}
