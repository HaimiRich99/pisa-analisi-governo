import { useMemo } from "react";
import { Link, useParams } from "react-router-dom";
import { Block, Fact, FonteTag, Icon, PersonLink } from "../components/ui";
import { useData, useLazy } from "../data/store";
import type { Att } from "../data/types";
import { FONTE_NOME, QUARTIERI, RUOLI_ANZ, ruoloLabel } from "../lib/labels";
import { num } from "../lib/format";
import { attLabel } from "../lib/persona";
import { NotFound } from "./NotFound";

function Actor({ a }: { a: Att }) {
  return (
    <li className="result">
      <span className="result__title"><PersonLink id={a.p} name={a.p ? undefined : a.nf} /></span>
      <span className="result__meta">
        <span>{attLabel(a)}</span>
        {a.cat?.map((c) => <span key={c} className="tag">{c}</span>)}
        {a.cit && <span className="tag tag--outline">citato, non presente</span>}
        {a.kin?.map((k) => <span key={k} className="tag tag--outline">{k}</span>)}
        {a.nf && a.p && <span>«{a.nf}»</span>}
      </span>
    </li>
  );
}

export function Documento() {
  const { id = "" } = useParams();
  const data = useData();
  const testi = useLazy("testi");
  const d = data.D.get(id);
  const atts = useMemo(() => data.attByD.get(id) ?? [], [data, id]);
  const idx = data.docIndex.get(id);
  const prev = idx != null ? data.docs[idx - 1] : undefined;
  const next = idx != null ? data.docs[idx + 1] : undefined;

  if (!d) return <NotFound what={`il documento ${id}`} />;
  const t = testi?.[d.id];
  // i documenti sono ordinati per fonte e anno: si scorre in ordine cronologico dentro la stessa fonte
  const sameSerie = (x?: typeof d) => x && x.f === d.f;

  const persone = atts.filter((a) => a.p).length;
  return (
    <>
      <header className="persona-head">
        <nav className="crumbs" aria-label="Percorso">
          <Link to="/archivio">Archivio</Link><span aria-hidden="true">/</span>
          <Link to={`/archivio?fonte=${d.f}`}>{FONTE_NOME[d.f]}</Link>
        </nav>
        <h1 className="persona-head__name">{d.tit}</h1>
        <p className="page-head__lede">{[d.data, d.tipo, d.serie && d.f === "DIPL" ? `fondo ${d.serie}` : null].filter(Boolean).join(", ")}</p>
      </header>

      <div className="layout-detail">
        <div>
          {d.reg && (
            <Block title="Regesto" desc="Il riassunto del documento come lo ha scritto lo schedatore.">
              <p className="text-block">{d.reg}</p>
            </Block>
          )}

          {d.f === "ANZ" && (
            <Block title="Il collegio" desc="Priori e anziani per quartiere, con cancellieri e notai del bimestre. Clic su un nome per la sua scheda.">
              <div className="collegio">
                {QUARTIERI.map((q) => (
                  <div key={q} className="collegio__q">
                    <h3>{q}</h3>
                    {RUOLI_ANZ.slice(0, 3).map((r) => atts.filter((a) => a.q === q && a.r === r).map((a, i) => (
                      <div key={`${r}${i}`}>
                        <div className="small muted">{ruoloLabel(r)}{a.prof ? `, ${a.prof}` : ""}</div>
                        <PersonLink id={a.p} name={a.nf} />
                      </div>
                    )))}
                  </div>
                ))}
              </div>
              <ul className="list" style={{ marginTop: "1rem" }}>
                {atts.filter((a) => !a.q).map((a, i) => <li key={i}><span className="muted">{ruoloLabel(a.r)}:</span> <PersonLink id={a.p} name={a.nf} /></li>)}
              </ul>
            </Block>
          )}

          {d.f === "SAV" && (
            <Block title={`Savi presenti (${atts.length})`} desc={d.datata ? "Divisi per quartiere. Clic su un nome per la sua scheda." : "Attestazioni note solo per anno: le persone non erano necessariamente presenti alla stessa seduta."}>
              <div className="collegio">
                {[...QUARTIERI, undefined].map((q) => {
                  const xs = atts.filter((a) => a.q === q);
                  if (!xs.length) return null;
                  return (
                    <div key={q ?? "nd"} className="collegio__q">
                      <h3>{q ?? "Quartiere non indicato"}</h3>
                      {xs.map((a, i) => <div key={i}><PersonLink id={a.p} name={a.nf} /></div>)}
                    </div>
                  );
                })}
              </div>
            </Block>
          )}

          {!["ANZ", "SAV"].includes(d.f) && atts.length > 0 && (
            <Block title={`Persone nel documento (${atts.length})`} desc="Con il ruolo nell'atto e il nome come è scritto nella fonte. Clic su un nome per la sua scheda.">
              <ul className="list">{atts.map((a, i) => <Actor key={i} a={a} />)}</ul>
            </Block>
          )}

          {t && (
            <Block title="Testo">
              <div className="stack">
                {t.note && <p className="note">{t.note}</p>}
                {t.tr && <><h3>Trascrizione</h3><p className="text-block">{t.tr}</p></>}
                {t.trad && <><h3>Traduzione</h3><p className="text-block">{t.trad}</p></>}
                {t.form && <><h3>Formulario</h3><p className="text-block">{t.form}</p></>}
                {t.rifl && <><h3>Riflessioni</h3><p className="text-block">{t.rifl}</p></>}
              </div>
            </Block>
          )}
        </div>

        <aside className="sticky-col">
          <div className="card">
            {(d.link || d.link2) && (
              <div className="card__sec card__actions">
                {d.link && <a className="btn btn--primary" href={d.link} target="_blank" rel="noreferrer">Vedi l'originale su ICAR <Icon name="external" /></a>}
                {d.link2 && <a className="btn" href={d.link2} target="_blank" rel="noreferrer">Altro collegamento <Icon name="external" /></a>}
              </div>
            )}
            <div className="card__sec">
              <div className="facts">
                <Fact v={num(atts.length)} l="menzioni" />
                <Fact v={num(persone)} l="persone identificate" />
              </div>
            </div>
            <div className="card__sec">
              <h3>Dati del documento</h3>
              <dl className="kv small">
                <dt>Fonte</dt><dd><FonteTag f={d.f} /></dd>
                {d.data && <><dt>Data</dt><dd>{d.data}</dd></>}
                {d.serie && <><dt>{d.f === "DIPL" ? "Fondo" : "Serie"}</dt><dd>{d.serie}</dd></>}
                {d.seg && <><dt>Segnatura</dt><dd>{d.seg}</dd></>}
                {d.car && <><dt>{d.f === "CANC" ? "Pagina" : "Carta"}</dt><dd>{d.car}</dd></>}
                {d.tipo && <><dt>Tipologia</dt><dd>{d.tipo}</dd></>}
                {d.blocco && <><dt>Blocco</dt><dd>{d.blocco}</dd></>}
                {d.uff && <><dt>Carica o ufficio</dt><dd>{d.uff}</dd></>}
                {d.dur && <><dt>Durata</dt><dd>{d.dur}</dd></>}
                {d.ogg && <><dt>Oggetto</dt><dd>{d.ogg}</dd></>}
              </dl>
            </div>
            {(d.attori || d.notag) && (
              <div className="card__sec">
                <h3>Note della schedatura</h3>
                {d.attori && <p className="small">Attori: {d.attori}</p>}
                {d.notag && <p className="small">{d.notag}</p>}
              </div>
            )}
            {(sameSerie(prev) || sameSerie(next)) && (
              <nav className="card__sec" aria-label="Documenti vicini">
                <h3>Nella stessa fonte, in ordine di data</h3>
                {sameSerie(prev) && <Link className="small" to={`/documento/${encodeURIComponent(prev!.id)}`}>Precedente: {prev!.tit}</Link>}
                {sameSerie(next) && <Link className="small" to={`/documento/${encodeURIComponent(next!.id)}`}>Successivo: {next!.tit}</Link>}
              </nav>
            )}
          </div>
        </aside>
      </div>
    </>
  );
}
