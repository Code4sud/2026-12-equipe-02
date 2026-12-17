import { useEffect } from 'react'
import { useLocation } from './router'

/* Jeux d'icônes inline : mêmes traits que la maquette HTML. */
export const IconHome = () => (
  <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6">
    <path d="M3 9.5 10 3.5l7 6M4.5 8.5v7h11v-7" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)
export const IconSearch = () => (
  <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6">
    <circle cx="9" cy="9" r="5.5" /><path d="m13 13 4 4" strokeLinecap="round" />
  </svg>
)
export const IconAlert = () => (
  <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6">
    <path d="M10 3.5 17.5 16h-15L10 3.5Z" strokeLinejoin="round" /><path d="M10 8v3.5M10 14h.01" strokeLinecap="round" />
  </svg>
)
export const IconMoon = () => (
  <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6">
    <path d="M10 2.5a5.3 5.3 0 0 0 7.5 7.5 7.5 7.5 0 1 1-7.5-7.5Z" strokeLinejoin="round" />
  </svg>
)
export const IconChart = () => (
  <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6">
    <path d="M4 4v11.5h12" strokeLinecap="round" strokeLinejoin="round" />
    <path d="m6.5 13 2.5-3 2 1.5 3.5-4.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)
export const IconChat = () => (
  <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6">
    <path d="M17.5 12.5a1.7 1.7 0 0 1-1.7 1.7H5.8l-3.3 3.3V4.2a1.7 1.7 0 0 1 1.7-1.7h11.7a1.7 1.7 0 0 1 1.7 1.7Z" strokeLinejoin="round" />
    <path d="M8.5 8.5h3.5" strokeLinecap="round" />
  </svg>
)
export const IconCheck = () => (
  <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6">
    <path d="m4 10.5 3.5 3.5L16 6.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)
export const IconLogout = () => (
  <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6">
    <path d="M12 4h4v12h-4M4 10h8m-3-3 3 3-3 3" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)
export const IconBurger = () => (
  <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8">
    <path d="M3 5h14M3 10h14M3 15h14" strokeLinecap="round" />
  </svg>
)

const items = [
  { to: '/accueil', label: 'Accueil', Icon: IconHome },
  { to: '/demande', label: 'Demander une pièce', Icon: IconSearch },
  { to: '/ruptures', label: 'Ruptures', Icon: IconAlert },
  { to: '/dormants', label: 'Stocks dormants', Icon: IconMoon },
  { to: '/previsions', label: 'Prévisions', Icon: IconChart },
  { to: '/assistant', label: 'Assistant', Icon: IconChat },
  { to: '/validations', label: 'Validations', Icon: IconCheck },
] as const

/* En-tête commun : marque, pastilles d'état, compte, Administration, Déconnexion.
   TODO BACKEND : compte connecté + magasin courant depuis la session, date des données. */
export function Header() {
  return (
    <header style={{ borderBottom: '1px solid var(--border)' }}>
      <div style={{ maxWidth: 1280, margin: '0 auto', padding: '.75rem 1.5rem', display: 'flex', flexWrap: 'wrap', alignItems: 'center', columnGap: '1rem', rowGap: '.5rem' }}>
        <button type="button" id="burger" className="btn-icon" aria-label="Ouvrir la navigation" onClick={() => document.body.classList.add('nav-open')}>
          <IconBurger />
        </button>
        <a href="/#/accueil" style={{ display: 'flex', alignItems: 'center', gap: '.6rem', textDecoration: 'none', color: 'var(--fg)', padding: '.5rem 0' }}>
          <span style={{ width: 36, height: 36, borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, flexShrink: 0, background: 'var(--accent)', color: 'var(--on-state)' }}>S</span>
          <h1 style={{ fontSize: '1.125rem', fontWeight: 700, margin: 0 }}>STOCK-IA</h1>
        </a>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '.35rem', margin: '0 auto' }}>
          <span className="pill">Données du 09/12/2026</span>
          <span className="pill num">10 240 lignes de stock</span>
          <span className="pill">magasin : <b className="mono">MAG_01</b></span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '.5rem', marginLeft: 'auto' }}>
          <span className="hide-sm" style={{ fontSize: '.875rem', fontWeight: 600 }}>M. Rossi</span>
          <a href="/#/validations" className="btn btn-ghost show-md">Administration</a>
          <a href="/#/login" className="btn btn-ghost">Déconnexion</a>
        </div>
      </div>
    </header>
  )
}

/* Barre latérale coulissante : masquée, glisse au survol du bord gauche (desktop),
   burger + tiroir avec fond assombri (mobile). */
export function Sidebar() {
  const { path } = useLocation()
  return (
    <>
      <a className="edge" href="#/" aria-label="Afficher la navigation" onClick={e => { e.preventDefault(); document.body.classList.add('nav-open') }} />
      <nav id="snav" aria-label="Navigation principale">
        <div className="brand" aria-hidden="true">S</div>
        {items.map(({ to, label, Icon }) => (
          <a key={to} href={`/#${to}`} aria-current={path === to ? 'page' : undefined} data-tip={label}>
            <Icon />
            <span>{label}</span>
          </a>
        ))}
        <a href="/#/login" data-tip="Déconnexion" style={{ marginTop: 'auto' }}>
          <IconLogout />
          <span>Déconnexion</span>
        </a>
      </nav>
      <div id="backdrop" onClick={() => document.body.classList.remove('nav-open')} />
    </>
  )
}

/* Tour guidé : carte flottante en bas, points de progression, fermable. */
export function GuideFab({ page, step, total, next, nextLabel }: {
  page: string; step: number; total: number; next?: string; nextLabel?: string
}) {
  const close = () => document.getElementById('guide')?.remove()
  return (
    <div className="guide-fab cardx fade-in" id="guide" style={{ padding: '.75rem', maxWidth: 320 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '.5rem' }}>
        <p style={{ fontSize: '.875rem', fontWeight: 600, margin: 0 }}>Tour guidé · {page}</p>
        <button type="button" aria-label="Fermer le tour guidé" className="btn btn-ghost" style={{ width: 44, height: 44, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0 }} onClick={close}>✕</button>
      </div>
      <p className="muted-fg" style={{ marginTop: '.25rem', marginBottom: 0, fontSize: '.75rem' }}>
        La navigation est à gauche : survolez le bord de l'écran (ou le burger sur mobile) pour l'ouvrir.
      </p>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '.5rem' }}>
        <div aria-label="Progression du tour" style={{ display: 'flex', gap: '.25rem' }}>
          {Array.from({ length: total }, (_, i) => (
            <span key={i} style={{ width: 8, height: 8, borderRadius: 999, background: i === step ? 'var(--accent)' : 'var(--border)' }} />
          ))}
        </div>
        {next && <a href={`/#${next}`} className="btn btn-primary">{nextLabel ?? 'Suivant'}</a>}
      </div>
    </div>
  )
}

/* Toasts : confirmation (vert) et erreur (rouge), en haut à droite. */
export function useToast() {
  useEffect(() => {
    const root = document.createElement('div')
    root.id = 'toasts'
    root.setAttribute('aria-live', 'polite')
    document.body.appendChild(root)
    return () => root.remove()
  }, [])
  return (msg: string, color: string = 'var(--ok)') => {
    const root = document.getElementById('toasts')
    if (!root) return
    const t = document.createElement('div')
    t.className = 'cardx'
    t.style.cssText = `padding:.75rem 1rem;font-size:.875rem;font-weight:600;border-color:${color};color:${color}`
    t.textContent = msg
    root.appendChild(t)
    setTimeout(() => t.remove(), 3500)
  }
}
