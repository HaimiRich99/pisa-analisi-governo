import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Coverage } from "../components/Coverage";
import { FonteTag, Icon, PersonLink, Section } from "../components/ui";
import { useData } from "../data/store";
import { num, span } from "../lib/format";
import { searchFamiglie, searchPersone } from "../lib/search";

export function Home() {
  const data = useData();
  const { meta, persone, famiglie } = data;
  const nav = useNavigate();
  const [q, setQ] = useState("");

  const hits = useMemo(() => (q.trim().length >= 2 ? searchPersone(data, q, 8).map((h) => data.P.get(h.id)!).filter(Boolean) : []), [q, data]);
  const famHits = useMemo(() => (q.trim().length >= 2 ? searchFamiglie(data, q, 3).map((h) => data.F.get(h.id)!).filter(Boolean) : []), [q, data]);

  const crossers = useMemo(
    () => [...persone].filter((p) => (p.fonti?.length ?? 0) >= 4).sort((a, b) => (b.fonti!.length - a.fonti!.length) || b.n - a.n).slice(0, 8),
    [persone],
  );
  const fonti = Object.values(meta.fonti).filter((f) => f.attestazioni > 0).length;

  return (
    <>
      <div className="hero">
        <h1 className="hero__title">Chi governava Pisa nel Trecento</h1>
        <p className="hero__lede">
          {num(meta.attestazioni)} attestazioni di {num(meta.persone)} persone in {fonti} fonti, dal {meta.anni[0]} al {meta.anni[1]}: collegi degli
          Anziani, sedute dei Savi, registri del Comune e pergamene private. Ogni persona ha un identificativo, quindi le sue varianti di nome
          sono già riunite.
        </p>
        <form
          className="hero-search"
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            if (hits[0]) nav(`/persona/${encodeURIComponent(hits[0].id)}`);
            else if (q.trim()) nav(`/persone?q=${encodeURIComponent(q.trim())}`);
          }}
        >
          <span className="hero-search__icon"><Icon name="search" /></span>
          <input className="input" type="search" autoFocus placeholder="Filippo di Pardo Santoro, Gambacorta, ALL03825…" aria-label="Cerca una persona o una famiglia" value={q} onChange={(e) => setQ(e.target.value)} />
        </form>
        <p className="hint">Scrivi un nome, anche parziale o in latino, una famiglia o una segnatura. Con Invio si apre la prima persona trovata.</p>
        {q.trim().length >= 2 && (
          <div className="hero-results panel">
            {hits.length === 0 && famHits.length === 0 ? (
              <p className="muted">
                Nessuna persona con questo nome. <Link to={`/archivio?q=${encodeURIComponent(q.trim())}`}>Cerca "{q.trim()}" nel testo dei documenti</Link>.
              </p>
            ) : (
              <ul className="list">
                {famHits.map((f) => (
                  <li key={f.k} className="result">
                    <span className="result__title"><Link to={`/famiglia/${encodeURIComponent(f.k)}`}>Famiglia {f.nome}</Link></span>
                    <span className="result__meta">{f.persone.length} persone, {num(f.tot)} attestazioni, {span(f.a0, f.a1)}</span>
                  </li>
                ))}
                {hits.map((p) => (
                  <li key={p.id} className="result">
                    <span className="result__title"><PersonLink id={p.id} /></span>
                    <span className="result__meta">
                      <span>{span(p.a0, p.a1)}</span>
                      <span>{p.fam ?? "famiglia non indicata"}</span>
                      <span>{num(p.n)} attestazioni</span>
                      {(p.fonti ?? []).map((f) => <FonteTag key={f} f={f} />)}
                    </span>
                  </li>
                ))}
                <li className="row"><Link to={`/persone?q=${encodeURIComponent(q.trim())}`}>Tutti i risultati, con filtri</Link><Link to={`/archivio?q=${encodeURIComponent(q.trim())}`}>Cerca "{q.trim()}" nel testo dei documenti</Link></li>
              </ul>
            )}
          </div>
        )}
      </div>

      <div className="paths section" style={{ marginTop: "1.5rem" }}>
        <div className="path">
          <h3><Link to="/persone">Seguire una persona</Link></h3>
          <p className="muted">Tutte le attestazioni di un individuo, dall'Anzianato agli atti privati, con le varianti del nome già riunite e il confronto tra due profili.</p>
        </div>
        <div className="path">
          <h3><Link to="/archivio">Leggere i documenti</Link></h3>
          <p className="muted">Pergamene, registri e collegi bimestrali, con regesti, trascrizioni e collegamento all'immagine dell'originale.</p>
        </div>
        <div className="path">
          <h3><Link to="/analisi">Rispondere a una domanda</Link></h3>
          <p className="muted">Quali famiglie dominavano, quanto ruotava il potere, chi sedeva sia tra i Savi sia tra gli Anziani, chi faceva affari con chi.</p>
        </div>
      </div>

      <Section id="copertura" title="Che cosa coprono le fonti" desc="Ogni fascia è una fonte; più scuro significa più attestazioni in quell'anno. Fai clic su un anno per aprire i documenti.">
        <div className="panel"><Coverage /></div>
      </Section>

      <div className="grid-2 section">
        <section>
          <h2 style={{ marginBottom: "0.75rem" }}>Presenti in quattro o più fonti</h2>
          <p className="muted" style={{ marginBottom: "0.75rem" }}>
            {num(meta.incroci["2"])} persone compaiono in almeno due fonti, {num(meta.incroci["4"])} in quattro o più: carriere che attraversano
            governo, uffici e affari privati.
          </p>
          <ul className="list">
            {crossers.map((p) => (
              <li key={p.id} className="result">
                <span className="result__title"><PersonLink id={p.id} /></span>
                <span className="result__meta"><span>{span(p.a0, p.a1)}</span><span>{num(p.n)} attestazioni</span>{(p.fonti ?? []).map((f) => <FonteTag key={f} f={f} short />)}</span>
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h2 style={{ marginBottom: "0.75rem" }}>Le famiglie più attestate</h2>
          <p className="muted" style={{ marginBottom: "0.75rem" }}>Conteggio su tutte le fonti, con le grafie già riunite.</p>
          <ul className="list">
            {famiglie.slice(0, 8).map((f) => (
              <li key={f.k} className="row" style={{ justifyContent: "space-between" }}>
                <Link to={`/famiglia/${encodeURIComponent(f.k)}`} className="person-name">{f.nome}</Link>
                <span className="small muted num">{f.persone.length} persone, {num(f.tot)} attestazioni</span>
              </li>
            ))}
          </ul>
          <p style={{ marginTop: "0.75rem" }}><Link to="/persone?vista=famiglie">Tutte le famiglie</Link></p>
        </section>
      </div>
    </>
  );
}
