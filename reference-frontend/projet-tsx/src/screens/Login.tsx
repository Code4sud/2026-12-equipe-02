import { useState, type FormEvent } from 'react'

/* TODO BACKEND : POST /api/auth/login { identifiant, motDePasse } → session + magasin courant.
   Comptes créés par l'administrateur · 5 échecs : blocage 15 min. */
export function Login() {
  const [ident, setIdent] = useState('M.Rossi_MAG_01')
  const [mdp, setMdp] = useState('demo-pass-2026')
  const [voir, setVoir] = useState(false)

  const submit = (e: FormEvent) => {
    e.preventDefault()
    window.location.hash = '/accueil'
  }

  const etapes = [
    'Vous connectez avec l\'identifiant donné par votre magasin.',
    'Vous cherchez une pièce : l\'outil vérifie votre stock, puis les autres magasins.',
    'Vous confirmez : la demande attend une validation avant le bon de sortie.',
  ]
  const securite = [
    'Mot de passe hashé, jamais stocké en clair.',
    'Cloisonnement par magasin : vous ne voyez que le vôtre.',
    'Journal des accès sur chaque action sensible.',
    'Validation humaine avant tout mouvement de pièce.',
  ]

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '2.5rem 1rem' }}>

      <div className="fade-in" style={{ display: 'flex', alignItems: 'center', gap: '.75rem', marginBottom: '2rem' }}>
        <span style={{ width: 44, height: 44, borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--on-state)', fontWeight: 700, fontSize: '1.125rem', background: 'var(--accent)', flexShrink: 0 }}>S</span>
        <div>
          <h1 style={{ fontSize: '1.25rem', fontWeight: 700, margin: 0 }}>STOCK-IA</h1>
          <p className="muted-fg" style={{ fontSize: '.75rem', margin: '.25rem 0 0' }}>Gestion mutualisée des pièces détachées · SGAMI Sud</p>
        </div>
      </div>

      <div className="login-grid" style={{ width: '100%', maxWidth: 896 }}>

        <form className="cardx fade-in d1" onSubmit={submit} style={{ padding: '1.5rem' }}>
          <h2 style={{ fontWeight: 600, margin: 0 }}>Se connecter</h2>
          <p className="muted-fg" style={{ margin: '.25rem 0 0', fontSize: '.875rem' }}>Session réservée au personnel des magasins et à l'administration.</p>

          <div style={{ marginTop: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div>
              <label htmlFor="ident" style={{ display: 'block', fontWeight: 500, fontSize: '.875rem' }}>Identifiant</label>
              <input id="ident" className="login-input" style={{ marginTop: '.35rem' }} type="text" placeholder="ex : M.Rossi_MAG_01" value={ident} onChange={e => setIdent(e.target.value)} />
            </div>
            <div>
              <label htmlFor="mdp" style={{ display: 'block', fontWeight: 500, fontSize: '.875rem' }}>Mot de passe</label>
              <div style={{ display: 'flex', gap: '.5rem', marginTop: '.35rem' }}>
                <input id="mdp" className="login-input" type={voir ? 'text' : 'password'} placeholder="Votre mot de passe" value={mdp} onChange={e => setMdp(e.target.value)} />
                <button type="button" className="btn btn-ghost" style={{ flexShrink: 0 }} onClick={() => setVoir(v => !v)}>{voir ? 'Masquer' : 'Voir'}</button>
              </div>
            </div>
            <button type="submit" className="btn btn-primary" style={{ width: '100%' }}>Se connecter</button>
            <p className="muted-fg" style={{ margin: 0, fontSize: '.75rem' }}>Comptes créés par l'administrateur · 5 échecs : blocage 15 min</p>
          </div>
        </form>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <section className="cardx fade-in d2" style={{ padding: '1.25rem' }}>
            <h2 style={{ fontWeight: 600, margin: 0, fontSize: '1rem' }}>Première visite ?</h2>
            <ol style={{ margin: '.75rem 0 0', padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '.5rem', fontSize: '.875rem' }}>
              {etapes.map((t, i) => (
                <li key={i} style={{ display: 'flex', gap: '.6rem' }}>
                  <span className="step-num" style={{ width: 24, height: 24, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '.75rem', flexShrink: 0 }}>{i + 1}</span>
                  <span>{t}</span>
                </li>
              ))}
            </ol>
          </section>

          <section className="cardx fade-in d3" style={{ padding: '1.25rem' }}>
            <h2 style={{ fontWeight: 600, margin: 0, fontSize: '1rem' }}>Sécurité</h2>
            <ul className="muted-fg" style={{ margin: '.75rem 0 0', padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '.5rem', fontSize: '.875rem' }}>
              {securite.map(t => (
                <li key={t} style={{ display: 'flex', gap: '.5rem' }}><span>·</span><span>{t}</span></li>
              ))}
            </ul>
          </section>
        </div>

      </div>

      <p className="muted-fg" style={{ marginTop: '2rem', fontSize: '.75rem' }}>Hackathon Code4Sud × Oreus · équipe 06 · maquette navigable</p>
    </div>
  )
}
