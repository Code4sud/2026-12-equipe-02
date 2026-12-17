import { useState } from 'react'

/* TODO BACKEND : GET /api/previsions?magasin=&categorie=
   → { ref, nom, consoJour, dispo, couverture, m1, m3, m6, serie24: number[], fiab: 'Élevé'|'Moyen'|'Faible' } */
type Ligne = {
  nom: string; ref: string; conso: string; dispo: number; cov: string
  covTone?: string; m1: string; m3: string; m6: string
  points: string; stroke: string; aria: string
}
const LIGNES: Ligne[] = [
  { nom: 'NECESSAIRE FILTRE HUILE R1100 1150 RT', ref: '0110-00096', conso: '0,8', dispo: 0, cov: '0 j', covTone: 'var(--danger-fg)', m1: '24', m3: '72', m6: '144', points: '0,30 12,29 24,31 36,28 48,26 60,27 72,25 84,23 96,24 108,20 120,18 132,17 150,12', stroke: 'var(--accent)', aria: 'tendance en hausse' },
  { nom: 'GAINE FLEXIBLE D 10 PREMIUM', ref: '0001-00076', conso: '0,4', dispo: 15, cov: '37 j', covTone: 'var(--ok-fg)', m1: '12', m3: '36', m6: '72', points: '0,22 12,21 24,23 36,22 48,20 60,22 72,21 84,22 96,20 108,21 120,22 132,20 150,21', stroke: 'var(--ok)', aria: 'tendance stable' },
  { nom: 'Pièce Freinage', ref: '0130-00912', conso: '1,0', dispo: 1, cov: '1 j', covTone: 'var(--warn-fg)', m1: '30', m3: '90', m6: '180', points: '0,12 12,15 24,14 36,17 48,16 60,19 72,18 84,21 96,20 108,23 120,22 132,25 150,24', stroke: 'var(--warn)', aria: 'tendance en baisse' },
  { nom: 'Pièce Électricité', ref: '0160-00457', conso: '1,5', dispo: 2, cov: '1 j', covTone: 'var(--warn-fg)', m1: '45', m3: '135', m6: '270', points: '0,25 12,14 24,28 36,16 48,30 60,18 72,26 84,15 96,29 108,17 120,27 132,16 150,26', stroke: 'var(--muted)', aria: 'irrégulière' },
  { nom: 'Pièce Divers', ref: '0001-02289', conso: '1,2', dispo: 0, cov: '0 j', covTone: 'var(--danger-fg)', m1: '36', m3: '108', m6: '216', points: '0,32 12,30 24,31 36,29 48,27 60,28 72,24 84,22 96,23 108,19 120,16 132,14 150,10', stroke: 'var(--accent)', aria: 'tendance en hausse' },
  { nom: 'Pièce Moteur', ref: '0170-01185', conso: '0,5', dispo: 0, cov: '0 j', covTone: 'var(--danger-fg)', m1: '15', m3: '45', m6: '90', points: '0,24 12,25 24,23 36,24 48,22 60,23 72,24 84,22 96,23 108,24 120,22 132,23 150,23', stroke: 'var(--ok)', aria: 'faible et régulière' },
]

const colDispo = (d: number) => (d === 0 ? 'var(--danger-fg)' : d <= 2 ? 'var(--warn-fg)' : 'var(--ok-fg)')

export function Previsions() {
  const [magasin, setMagasin] = useState('Tous les magasins')
  const [categorie, setCategorie] = useState('Auto et moto')
  const [loading, setLoading] = useState(false)

  const reload = () => {
    setLoading(true)
    // TODO BACKEND : refetch selon magasin/categorie
    setTimeout(() => setLoading(false), 700)
  }

  return (
    <main style={{ maxWidth: 1280, margin: '0 auto', padding: '1.25rem 1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>

      <section className="cardx fade-in" style={{ padding: '1.25rem' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: '.75rem' }}>
          <div style={{ maxWidth: '13rem' }}>
            <label htmlFor="f-mag" className="muted-fg" style={{ display: 'block', marginBottom: '.25rem', fontSize: '.75rem', fontWeight: 600 }}>Magasin</label>
            <select id="f-mag" className="input" value={magasin} onChange={e => { setMagasin(e.target.value); reload() }}>
              <option>Tous les magasins</option><option>MAG_01</option><option>MAG_02</option><option>MAG_03</option>
            </select>
          </div>
          <div style={{ maxWidth: '13rem' }}>
            <label htmlFor="f-cat" className="muted-fg" style={{ display: 'block', marginBottom: '.25rem', fontSize: '.75rem', fontWeight: 600 }}>Catégorie</label>
            <select id="f-cat" className="input" value={categorie} onChange={e => { setCategorie(e.target.value); reload() }}>
              <option>Auto et moto</option><option>Auto</option><option>Moto</option>
            </select>
          </div>
          <span className="muted-fg" style={{ marginLeft: 'auto', fontSize: '.75rem' }}>Estimation par consommation moyenne des 24 derniers mois · fiabilité selon la régularité de la consommation.</span>
        </div>
      </section>

      <section className="cardx tbl-previsions fade-in d1" style={{ overflow: 'hidden' }}>
        {loading ? (
          <div style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '.75rem' }}>
            <div className="skel" /><div className="skel" /><div className="skel" /><div className="skel" />
          </div>
        ) : (
          <div>
            <div className="thead">
              <span>Pièce</span><span>Conso / jour</span><span>Dispo</span><span>Couverture</span><span>1 mois</span><span>3 mois</span><span>6 mois</span><span>Tendance 24 mois</span>
            </div>
            {LIGNES.map(l => (
              <div key={l.ref} className="trow">
                <div><b>{l.nom}</b> <span className="mono muted-fg" style={{ fontSize: '.75rem' }}>{l.ref}</span></div>
                <span className="num" data-label="Conso / jour">{l.conso}</span>
                <b className="num" data-label="Dispo" style={{ color: colDispo(l.dispo) }}>{l.dispo}</b>
                <span className="num" data-label="Couverture" style={{ color: l.covTone, fontWeight: 700 }}>{l.cov}</span>
                <span className="num" data-label="1 mois">{l.m1}</span>
                <span className="num" data-label="3 mois">{l.m3}</span>
                <span className="num" data-label="6 mois">{l.m6}</span>
                <span data-label="Tendance 24 mois">
                  <svg className="spark" role="img" aria-label={`Consommation mensuelle sur 24 mois, ${l.aria}`} viewBox="0 0 150 40">
                    <polyline fill="none" stroke={l.stroke} strokeWidth="1.8" points={l.points} />
                  </svg>
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      <p className="muted-fg" style={{ fontSize: '.75rem', maxWidth: '70ch' }}>
        Fiabilité de l'estimation : <span className="badge badge-ok">Élevé</span> consommation régulière · <span className="badge badge-accent">Moyen</span> quelques variations · <span className="badge badge-neutral">Faible</span> consommation irrégulière. Les estimations 1 / 3 / 6 mois sont des besoins prévisionnels en unités.
      </p>
    </main>
  )
}
