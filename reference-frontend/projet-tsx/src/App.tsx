import type { ReactElement } from 'react'
import { Header, Sidebar, GuideFab } from './ui'
import { usePath } from './router'
import { useNavCleanup } from './navCleanup'
import { Login } from './screens/Login'
import { Accueil } from './screens/Accueil'
import { Demande } from './screens/Demande'
import { Ruptures } from './screens/Ruptures'
import { Dormants } from './screens/Dormants'
import { Previsions } from './screens/Previsions'
import { Assistant } from './screens/Assistant'
import { Validations } from './screens/Validations'

const routes: Record<string, () => ReactElement> = {
  '/login': Login,
  '/accueil': Accueil,
  '/demande': Demande,
  '/ruptures': Ruptures,
  '/dormants': Dormants,
  '/previsions': Previsions,
  '/assistant': Assistant,
  '/validations': Validations,
}

export function App() {
  useNavCleanup()
  const path = usePath()
  const Screen = routes[path] ?? Login
  const isLogin = path === '/login'

  return (
    <>
      {!isLogin && <Sidebar />}
      {!isLogin && <Header />}
      <Screen />
      {path === '/accueil' && (
        <GuideFab page="Accueil" step={0} total={4} next="/demande" />
      )}
      {path === '/demande' && (
        <GuideFab page="Demander une pièce" step={1} total={4} next="/ruptures" />
      )}
      {path === '/ruptures' && (
        <GuideFab page="Ruptures" step={2} total={4} next="/validations" />
      )}
      {path === '/validations' && (
        <GuideFab page="Validations" step={3} total={4} next="/accueil" nextLabel="Terminer" />
      )}
    </>
  )
}
