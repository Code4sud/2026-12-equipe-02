import { useState } from 'react'

/* TODO BACKEND : GET /api/ruptures → 32 références en rupture, triées par criticité puis couverture.
   « Traiter » préremplit la demande sur la référence. */
type Ligne = { nom: string; ref: string; cat: string; dispo: number; conso: string; cov: string; covTone?: string; delai: string; secu: number; crit: string; cls: string }
const LIGNES: Ligne[] = [
  { nom: 'NECESSAIRE FILTRE HUILE R1100 1150 RT', ref: '0110-00096', cat: 'Moto', dispo: 0, conso: '0,8', cov: '0 j', covTone: 'var(--danger-fg)', delai: '4 j', secu: 3, crit: 'Critique', cls: 'badge-danger' },
  { nom: 'Pièce Divers', ref: '0001-02289', cat: 'Auto', dispo: 0, conso: '1,2', cov: '0 j', covTone: 'var(--danger-fg)', delai: '7 j', secu: 5, crit: 'Critique', cls: 'badge-danger' },
  { nom: 'Pièce Moteur', ref: '0170-01185', cat: 'Auto', dispo: 0, conso: '0,5', cov: '0 j', covTone: 'var(--danger-fg)', delai: '6 j', secu: 2, crit: 'Critique', cls: 'badge-danger' },
  { nom: 'Pièce Électricité', ref: '0160-00457', cat: 'Moto', dispo: 2, conso: '1,5', cov: '1 j', covTone: 'var(--warn-fg)', delai: '5 j', secu: 4, crit: 'Élevé', cls: 'badge-warn' },
  { nom: 'Pièce Freinage', ref: '0130-00912', cat: 'Auto', dispo: 1, conso: '1,0', cov: '1 j', covTone: 'var(--warn-fg)', delai: '4 j', secu: 3, crit: 'Élevé', cls: 'badge-warn' },
  { nom: 'Pièce Divers', ref: '0001-01147', cat: 'Auto', dispo: 3, conso: '0,4', cov: '7 j', delai: '10 j', secu: 2, crit: 'Modéré', cls: 'badge-neutral' },
]

export function Ruptures() {
  const [crit, setCrit] = useState('Toutes')
  const [cat, setCat] = useState('Auto et moto')
  const [loading, setLoading] = useState(false)

  const flash = () => {
    setLoading(true)
    setTimeout(() => setLoading(false), 700)
  }

  const visibles = LIGNES.filter(l =>
    (crit === 'Toutes' || l.crit === crit) &&
    (cat === 'Auto et moto' || l.cat === cat),
  )

  return (
    <main style={{ maxWidth: 1280, margin: '0 auto', padding: '1.25rem 1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>

      <section aria-label="Ruptures par criticité" className="kpi-3 fade-in">
        <div className="cardx" style={{ padding: '1rem' }}>
          <span className="muted-fg" style={{ fontSize: '.75rem', fontWeight: 500 }}>Critique</span>
          <p className="num" style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--danger-fg)', margin: 0 }}>32</p>
          <span className="badge badge-danger">bloquante</span>
        </div>
        <div className="cardx" style={{ padding: '1rem' }}>
          <span className="muted-fg" style={{ fontSize: '.75rem', fontWeight: 500 }}>Élevé</span>
          <p className="num" style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--warn-fg)', margin: 0 }}>1</p>
          <span className="badge badge-warn">à surveiller</span>
        </div>
        <div className="cardx" style={{ padding: '1rem' }}>
          <span className="muted-fg" style={{ fontSize: '.75rem', fontWeight: 500 }}>Modéré</span>
          <p className="num" style={{ fontSize: '1.5rem', fontWeight: 700, margin: 0 }}>0</p>
          <span className="badge badge-neutral">rien cette semaine</span>
        </div>
      </section>

      <section className="cardx fade-in d1" style={{ padding: '1.25rem' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: '.75rem' }}>
          <div style={{ maxWidth: '13rem' }}>
            <label htmlFor="f-crit" className="muted-fg" style={{ display: 'block', marginBottom: '.25rem', fontSize: '.75rem', fontWeight: 600 }}>Criticité</label>
            <select id="f-crit" className="input" value={crit} onChange={e => { setCrit(e.target.value); flash() }}>
              <option>Toutes</option><option>Critique</option><option>Élevé</option><option>Modéré</option>
            </select>
          </div>
          <div style={{ maxWidth: '13rem' }}>
            <label htmlFor="f-cat" className="muted-fg" style={{ display: 'block', marginBottom: '.25rem', fontSize: '.75rem', fontWeight: 600 }}>Catégorie</label>
            <select id="f-cat" className="input" value={cat} onChange={e => { setCat(e.target.value); flash() }}>
              <option>Auto et moto</option><option>Auto</option><option>Moto</option>
            </select>
          </div>
          <span className="muted-fg" style={{ marginLeft: 'auto', fontSize: '.75rem' }}>32 références en rupture · tri par criticité puis couverture</span>
        </div>
      </section>

      <section className="cardx tbl-ruptures fade-in d2" style={{ overflow: 'hidden' }}>
        {loading ? (
          <div style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '.75rem' }}>
            <div className="skel" /><div className="skel" /><div className="skel" /><div className="skel" />
          </div>
        ) : (
          <div>
            <div className="thead">
              <span>Pièce</span><span>Catégorie</span><span>Dispo</span><span>Conso / jour</span><span>Couverture</span><span>Délai fourn.</span><span>Sécurité</span><span>Criticité</span><span></span>
            </div>
            {visibles.map(l => (
              <div key={l.ref} className="trow">
                <div><b>{l.nom}</b> <span className="mono muted-fg" style={{ fontSize: '.75rem' }}>{l.ref}</span></div>
                <span data-label="Catégorie">{l.cat}</span>
                <b className="num" data-label="Dispo">{l.dispo}</b>
                <span className="num" data-label="Conso / jour">{l.conso}</span>
                <span className="num" data-label="Couverture" style={{ color: l.covTone, fontWeight: 700 }}>{l.cov}</span>
                <span className="num" data-label="Délai fourn.">{l.delai}</span>
                <span className="num" data-label="Sécurité">{l.secu}</span>
                <span data-label="Criticité"><span className={`badge ${l.cls}`}>{l.crit}</span></span>
                <a className="btn btn-primary" href="/#/demande">Traiter</a>
              </div>
            ))}
          </div>
        )}
      </section>

      <p className="muted-fg" style={{ fontSize: '.75rem', maxWidth: '70ch' }}>Couverture : jours restants avant rupture au rythme actuel. « Traiter » ouvre la demande préremplie sur la référence.</p>
    </main>
  )
}
