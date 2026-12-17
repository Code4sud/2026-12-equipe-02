import { useEffect } from 'react'
import { usePath } from './router'

/* Ferme le tiroir mobile et remonte en haut à chaque navigation. */
export function useNavCleanup() {
  const path = usePath()
  useEffect(() => {
    document.body.classList.remove('nav-open')
    window.scrollTo(0, 0)
  }, [path])
}
