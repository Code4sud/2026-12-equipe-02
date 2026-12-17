import { useState } from 'react'

/* TODO BACKEND : recherche multi-niveaux (stock local / autres magasins / fournisseur).
   GET /api/pieces?q=... → { nom, ref, dispoLocal, cessiblesMagasin, magasin, zone, delai, prix, economie } */
const RESULTAT = {
  nom: 'NECESSAIRE FILTRE HUILE R1100 1150 RT',
  ref: '0110-00096',
  quantite: 4,
  stockLocal: 15,
  cessibles: 4,
  magasin: 'MAG_03',
  zone: 'ZONE_D',
  delai: 2,
  prix: '15,50 €',
  economie: '150,75 €',
}

export function Demande() {
  const [query, setQuery] = useState('filtre huile r1100')
  const [qty, setQty] = useState(4)

  const toValidations = () => { window.location.hash = '/validations' }

  return (
    <main className="main-cols2" style={{ maxWidth: 1280, margin: '0 auto', padding: '1.25rem 1.5rem' }}>
      {/* Colonne gauche : les 3 étapes */}
      <section style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>

        <div className="cardx p-4 fade-in" style={{ padding: '1.25rem' }}>
          <h2 className="font-heading text-base font-semibold" style={{ fontWeight: 600, margin: 0 }}>1 · Que cherchez-vous ?</h2>
          <input
            className="input"
            style={{ marginTop: '.75rem' }}
            type="text"
            placeholder="Nom de la pièce ou référence"
            value={query}
            onChange={e => setQuery(e.target.value)}
            aria-label="Recherche de pièce"
          />
          {/* TODO BACKEND : résultats classés depuis GET /api/pieces?q= */}
          <div>
            <div className="search-hit" style={{ borderColor: 'var(--ok)' }}>
              <span><b>{RESULTAT.nom}</b> <span className="mono muted-fg" style={{ fontSize: '.75rem' }}>{RESULTAT.ref}</span></span>
              <span className="muted-fg" style={{ fontSize: '.75rem' }}><span className="badge badge-ok">En stock ici</span> <b className="num">15 unités</b></span>
            </div>
            <div className="search-hit" style={{ borderColor: 'var(--accent)' }}>
              <span><b>{RESULTAT.nom}</b> <span className="mono muted-fg" style={{ fontSize: '.75rem' }}>{RESULTAT.ref}</span></span>
              <span className="muted-fg" style={{ fontSize: '.75rem' }}><span className="badge badge-accent">chez MAG_03</span> <b className="num">4 cessibles · 2 j</b></span>
            </div>
            <div className="search-hit">
              <span><b>FILTRE HUILE MOTO UNIVERSEL</b> <span className="mono muted-fg" style={{ fontSize: '.75rem' }}>0110-00214</span></span>
              <span className="muted-fg" style={{ fontSize: '.75rem' }}><span className="badge badge-neutral">sur commande fournisseur</span> délai 5 j</span>
            </div>
          </div>
        </div>

        <div className="cardx p-4 fade-in d1" style={{ padding: '1.25rem' }}>
          <h2 className="font-heading text-base font-semibold" style={{ fontWeight: 600, margin: 0 }}>2 · Combien en faut-il ?</h2>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginTop: '.75rem' }}>
            <input className="input num" type="number" value={qty} min={1} max={4} onChange={e => setQty(Number(e.target.value))} aria-label="Quantité demandée" style={{ maxWidth: '7rem' }} />
            <span className="muted-fg" style={{ fontSize: '.875rem' }}>{qty} demandées · {RESULTAT.cessibles} cessibles chez {RESULTAT.magasin}</span>
          </div>
        </div>

        <div className="cardx p-4 fade-in d1" style={{ padding: '1.25rem' }}>
          <h2 className="font-heading text-base font-semibold" style={{ fontWeight: 600, margin: 0 }}>3 · Pour quel magasin ?</h2>
          <select className="input" style={{ marginTop: '.75rem' }} aria-label="Magasin demandeur" defaultValue="MAG_01 · mon magasin">
            <option>MAG_01 · mon magasin</option>
            <option>MAG_02</option>
            <option>MAG_03</option>
          </select>
          {/* TODO BACKEND : lancer la recherche complète → alimente le verdict */}
          <button type="button" className="btn btn-primary" style={{ marginTop: '.75rem', width: '100%' }}>Trouver la pièce</button>
        </div>

        <div className="cardx p-4 fade-in d2" style={{ padding: '1.25rem' }}>
          <h2 className="font-heading text-base font-semibold" style={{ fontWeight: 600, margin: 0 }}>Les 3 niveaux de recherche</h2>
          <ol style={{ marginTop: '.75rem', display: 'flex', flexDirection: 'column', gap: '.5rem', fontSize: '.875rem', listStyle: 'none', padding: 0 }}>
            <li style={{ display: 'flex', gap: '.6rem' }}><span className="step-num" style={{ width: 24, height: 24, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '.75rem', flexShrink: 0 }}>1</span><span><b>Votre stock</b> : gratuit, immédiat.</span></li>
            <li style={{ display: 'flex', gap: '.6rem' }}><span className="step-num" style={{ width: 24, height: 24, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '.75rem', flexShrink: 0 }}>2</span><span><b>Autres magasins</b> : le plus proche, sans rupture.</span></li>
            <li style={{ display: 'flex', gap: '.6rem' }}><span className="step-num" style={{ width: 24, height: 24, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '.75rem', flexShrink: 0 }}>3</span><span><b>Fournisseurs</b> : si rien en stock.</span></li>
          </ol>
        </div>

      </section>

      {/* Colonne droite : verdict d'abord, détail ensuite */}
      <section style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>

        <div className="verdict verdict-ok fade-in" role="status">
          <p className="big" style={{ margin: 0 }}>Disponible chez {RESULTAT.magasin} ({RESULTAT.zone})</p>
          <p style={{ margin: 0, fontSize: '.875rem', fontWeight: 500 }}>{RESULTAT.delai} jour(s) · {RESULTAT.prix} · {RESULTAT.economie} d'économie</p>
        </div>

        <div className="cardx p-4 fade-in d1" style={{ padding: '1.25rem' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '.5rem' }}>
            <div>
              <h2 className="font-heading text-base font-semibold" style={{ fontWeight: 600, margin: 0 }}>{RESULTAT.nom}</h2>
              <p className="mono muted-fg" style={{ fontSize: '.75rem', margin: '.2rem 0 0' }}>{RESULTAT.ref} · MAG_01 · {qty} demandées</p>
            </div>
            <span className="badge badge-ok">chez {RESULTAT.magasin} · {RESULTAT.cessibles} cessibles · {RESULTAT.delai} j</span>
          </div>
          <div style={{ marginTop: '1rem' }}>
            <div className="step-row"><span style={{ fontWeight: 500 }}>Votre stock MAG_01</span><span className="badge badge-danger">insuffisant · 0 cessible</span></div>
            <div className="step-row"><span style={{ fontWeight: 500 }}>Autres magasins</span><span className="badge badge-ok">{RESULTAT.magasin} cède {RESULTAT.cessibles} · arrivée {RESULTAT.delai} j</span></div>
            <div className="step-row"><span style={{ fontWeight: 500 }}>Fournisseur</span><span className="badge badge-neutral">non nécessaire</span></div>
          </div>
        </div>

        <div className="ok-block fade-in d2">
          <p style={{ fontWeight: 700, margin: 0 }}>Confirmer cette demande ?</p>
          <p style={{ margin: '.25rem 0 0', fontSize: '.875rem' }}>{qty} unités de {RESULTAT.ref} partent de {RESULTAT.magasin} vers MAG_01 · arrivée en {RESULTAT.delai} jour(s).</p>
          {/* TODO BACKEND : POST /api/demandes → crée le bon partant, la demande attend une validation */}
          <button type="button" className="btn btn-primary" style={{ marginTop: '.75rem', width: '100%' }} onClick={toValidations}>Confirmer la demande</button>
          <p style={{ margin: '.5rem 0 0', fontSize: '.75rem', opacity: .8 }}>un bon part à l'origine, la demande attend une validation</p>
        </div>

        <div className="cardx p-4 fade-in d3" style={{ padding: '1.25rem' }}>
          <h2 className="font-heading text-base font-semibold" style={{ fontWeight: 600, margin: 0 }}>Si MAG_03 ne peut pas céder</h2>
          <div className="verdict verdict-warn" style={{ marginTop: '.75rem' }} role="status">
            <p className="big" style={{ margin: 0 }}>Sur commande fournisseur</p>
            <p style={{ margin: 0, fontSize: '.875rem', fontWeight: 500 }}>5 jour(s) · 19,90 € · 0 € d'économie</p>
          </div>
          <p className="muted-fg" style={{ marginTop: '.5rem', fontSize: '.75rem' }}>Le verdict reste en tête : disponible (vert), sur commande (orange), indisponible (rouge).</p>
        </div>

      </section>
    </main>
  )
}
