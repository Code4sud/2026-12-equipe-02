import { useState, useEffect } from 'react'

/* Router minimal en mode hash (/#/accueil) : aucune dépendance externe.
   Le back peut remplacer les href par un router réel (react-router) sans toucher aux écrans. */
export function usePath(): string {
  const read = () => {
    const h = window.location.hash
    return h.startsWith('#/') ? h.slice(1) : '/login'
  }
  const [path, setPath] = useState(read)
  useEffect(() => {
    const onChange = () => setPath(read())
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return path
}

export function useLocation() {
  const path = usePath()
  return { path }
}

