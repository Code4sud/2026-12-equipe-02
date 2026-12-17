/* TODO BACKEND : GET /api/accueil → les 5 KPI et les 4 cartes (valeurs démo = chiffres réels du projet). */
const KPIS = [
  { label: 'Valeur du stock', value: '434 976,99 €', note: '3 magasins', tone: undefined },
  { label: 'Unités disponibles', value: '5 546', note: 'toutes références', tone: undefined },
  { label: 'Ruptures critiques', value: '32', note: 'à traiter en priorité', tone: 'var(--danger-fg)' },
  { label: 'Stocks dormants > 12 mois', value: '643', note: '421 243,11 € immobilisés', tone: 'var(--warn-fg)' },
  { label: 'Économie possible', value: '367,03 €', note: 'transferts internes ce mois-ci', tone: 'var(--ok-fg)' },
]

const MAGASINS = [
  { nom: 'MAG_01', valeur: '182 340,28 €', barre: '100%' },
  { nom: 'MAG_03', valeur: '141 966,10 €', barre: '78%' },
  { nom: 'MAG_02', valeur: '110 670,61 €', barre: '61%' },
]

const PRIORITES = [
  { nom: 'NECESSAIRE FILTRE HUILE R1100 1150 RT', ref: '0110-00096', crit: 'Critique', cls: 'badge-danger' },
  { nom: 'Pièce Divers', ref: '0001-02289', crit: 'Critique', cls: 'badge-danger' },
  { nom: 'Pièce Moteur', ref: '0170-01185', crit: 'Critique', cls: 'badge-danger' },
  { nom: 'Pièce Électricité', ref: '0160-00457', crit: 'Élevé', cls: 'badge-warn' },
  { nom: 'Pièce Freinage', ref: '0130-00912', crit: 'Élevé', cls: 'badge-warn' },
]

const TRANSFERTS = [
  { nom: 'GAINE FLEXIBLE D 10 PREMIUM', ref: '0001-00076', det: 'MAG_03 → MAG_01 · 15,50 €' },
  { nom: 'Pièce Moteur', ref: '0170-01185', det: 'MAG_03 → MAG_01 · 15,50 €' },
  { nom: 'Pièce Électricité', ref: '0160-00457', det: 'MAG_02 → MAG_01 · 118,53 €' },
  { nom: 'Pièce Freinage', ref: '0130-00912', det: 'MAG_02 → MAG_03 · 217,50 €' },
]

const DORMANTS = [
  { nom: 'Pièce Divers', ref: '0001-00408', det: '938 u · 56 026,74 €' },
  { nom: 'Pièce Électricité', ref: '0160-00231', det: '412 u · 38 417,20 €' },
  { nom: 'Pièce Freinage', ref: '0130-00560', det: '205 u · 24 685,00 €' },
  { nom: 'Pièce Moteur', ref: '0170-00074', det: '96 u · 12 330,24 €' },
  { nom: 'Pièce Divers', ref: '0001-01147', det: '58 u · 8 452,19 €' },
]

export function Accueil() {
  return (
    <main style={{ maxWidth: 1280, margin: '0 auto', padding: '1.25rem 1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>

      <section aria-label="Chiffres clés" className="kpi-grid fade-in">
        {KPIS.map(k => (
          <div key={k.label} className="cardx" style={{ padding: '1rem' }}>
            <span className="muted-fg" style={{ fontSize: '.75rem', fontWeight: 500 }}>{k.label}</span>
            <div className="num" style={{ fontSize: '1.25rem', fontWeight: 700, color: k.tone }}>{k.value}</div>
            <span className="muted-fg num" style={{ fontSize: '.75rem' }}>{k.note}</span>
          </div>
        ))}
      </section>

      <div className="cards-2">

        <section className="cardx p-4 fade-in d1" style={{ padding: '1.25rem' }}>
          <h2 style={{ fontWeight: 600, margin: 0, fontSize: '1rem' }}>Valeur du stock par magasin</h2>
          <div style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '.75rem' }}>
            {MAGASINS.map(m => (
              <div key={m.nom}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '.25rem', fontSize: '.875rem' }}>
                  <b>{m.nom}</b><span className="num muted-fg">{m.valeur}</span>
                </div>
                <div style={{ width: '100%', height: 10, borderRadius: 999, background: 'var(--neutral-bg)' }}>
                  <div className="bar" style={{ width: m.barre }} />
                </div>
              </div>
            ))}
          </div>
          <p className="muted-fg" style={{ marginTop: '.75rem', fontSize: '.75rem' }}>MAG_01 porte la part la plus lourde : les transferts partent d'abord de ce magasin.</p>
        </section>

        <section className="cardx p-4 fade-in d1" style={{ padding: '1.25rem' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '.5rem' }}>
            <h2 style={{ fontWeight: 600, margin: 0, fontSize: '1rem' }}>À traiter en priorité</h2>
            <a href="/#/ruptures" className="btn btn-ghost">Voir les ruptures</a>
          </div>
          <div style={{ marginTop: '.75rem' }}>
            {PRIORITES.map(p => (
              <div key={p.ref} className="rowline">
                <span>{p.nom === p.ref ? p.nom : <><b>{p.nom}</b> <span className="mono muted-fg" style={{ fontSize: '.75rem' }}>{p.ref}</span></>}</span>
                <span className={`badge ${p.cls}`}>{p.crit}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="cardx p-4 fade-in d2" style={{ padding: '1.25rem' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '.5rem' }}>
            <h2 style={{ fontWeight: 600, margin: 0, fontSize: '1rem' }}>Transferts qui évitent une commande</h2>
            <span className="badge badge-ok num">367,03 € évités</span>
          </div>
          <div style={{ marginTop: '.75rem' }}>
            {TRANSFERTS.map(t => (
              <div key={t.ref} className="rowline">
                <span><b>{t.nom}</b> <span className="mono muted-fg" style={{ fontSize: '.75rem' }}>{t.ref}</span></span>
                <span className="num" style={{ whiteSpace: 'nowrap' }}>{t.det.split('·')[0]} · <b>{t.det.split('·')[1]}</b></span>
              </div>
            ))}
          </div>
          <p className="muted-fg" style={{ marginTop: '.75rem', fontSize: '.75rem' }}>4 transferts, total 367,03 € : chaque ligne remplace une commande fournisseur.</p>
        </section>

        <section className="cardx p-4 fade-in d2" style={{ padding: '1.25rem' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '.5rem' }}>
            <h2 style={{ fontWeight: 600, margin: 0, fontSize: '1rem' }}>Stocks qui dorment</h2>
            <a href="/#/dormants" className="btn btn-ghost">Voir tout</a>
          </div>
          <div style={{ marginTop: '.75rem' }}>
            {DORMANTS.map(d => (
              <div key={d.ref} className="rowline">
                <span>{d.nom} <span className="mono muted-fg" style={{ fontSize: '.75rem' }}>{d.ref}</span></span>
                <span className="num" style={{ whiteSpace: 'nowrap' }}>{d.det.split('·')[0]} · <b>{d.det.split('·')[1]}</b></span>
              </div>
            ))}
          </div>
          <p className="muted-fg" style={{ marginTop: '.75rem', fontSize: '.75rem' }}>Jamais sortis depuis plus de 12 mois : candidats à la redistribution vers un magasin actif.</p>
        </section>

      </div>

    </main>
  )
}
