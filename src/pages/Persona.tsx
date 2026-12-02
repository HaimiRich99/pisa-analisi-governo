import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { DataTable, type Column } from "../components/DataTable";
import { Timeline } from "../components/Timeline";
import { Block, Chips, DocLink, Empty, Fact, FamLink, FonteTag, Icon, PersonLink, Section, Tabs } from "../components/ui";
import { useData } from "../data/store";
import type { Att, Fonte } from "../data/types";
import { num, span } from "../lib/format";
import { FONTE_NOME, FONTE_SLOT, FONTI, ruoloLabel, seriesVar } from "../lib/labels";
import { attLabel, attWhen, attWhere, copresenze, timelineFor } from "../lib/persona";
import { NotFound } from "./NotFound";

type Tab = "attestazioni" | "copresenze" | "famiglia" | "dettagli";

export function Persona() {
  const { id = "" } = useParams();
  const data = useData();
  const p = data.P.get(id) ?? data.persone.find((x) => x.alias?.includes(id));
  const [tab, setTab] = useState<Tab>("attestazioni");
  const atts = useMemo(() => (p ? [...(data.attByP.get(p.id) ?? [])].sort((a, b) => (a.y ?? 9999) - (b.y ?? 9999)) : []), [p, data]);
  const [fonti, setFonti] = useState<Fonte[]>([]);
  const tl = useMemo(() => timelineFor(data, atts), [data, atts]);
  const cop = useMemo(() => (p ? copresenze(data, p.id) : []), [p, data]);
  const fam = p?.fk ? data.F.get(p.fk) : undefined;

  if (!p) return <NotFound what={`la persona con ID ${id}`} />;
  const shown = fonti.length ? atts.filter((a) => fonti.includes(a.f)) : atts;
  const counts = Object.fromEntries(FONTI.map((f) => [f, atts.filter((a) => a.f === f).length])) as Record<Fonte, number>;
  const ruoliAnz = [...new Set(atts.filter((a) => a.f === "ANZ").map((a) => ruoloLabel(a.r)))];

  const cols: Column<Att>[] = [
    { key: "y", label: "Anno", get: (a) => a.y ?? null, num: true },
    { key: "when", label: "Data", get: (a) => attWhen(a) },
    { key: "f", label: "Fonte", get: (a) => FONTE_NOME[a.f], render: (a) => <FonteTag f={a.f} /> },
    { key: "ruolo", label: "Ruolo", get: (a) => attLabel(a), render: (a) => <>{attLabel(a)}{a.cit && <span className="tag tag--outline" style={{ marginLeft: 6 }}>citato</span>}</> },
    { key: "nf", label: "Nome nella fonte", get: (a) => a.nf ?? null },
    { key: "doc", label: "Dove", get: (a) => attWhere(data, a), render: (a) => <DocLink id={a.d}>{attWhere(data, a)}</DocLink> },
    { key: "link", label: "Immagine", get: (a) => (a.d ? data.D.get(a.d)?.link ?? null : null), render: (a) => {
      const l = a.d ? data.D.get(a.d)?.link : undefined;
      return l ? <a href={l} target="_blank" rel="noreferrer">ICAR <Icon name="external" /></a> : null;
    } },
  ];

  return (
    <>
      <header className="persona-head">
        <nav className="crumbs" aria-label="Percorso"><Link to="/persone">Persone</Link><span aria-hidden="true">/</span><span>Scheda della persona</span></nav>
        <h1 className="persona-head__name">{p.nome ?? p.id}</h1>
        <p className="page-head__lede">
          {span(p.a0, p.a1)}{p.fk ? <>, famiglia <FamLink k={p.fk} /></> : ""}{p.q ? `, quartiere di ${p.q}` : ""}.{" "}
          Compare in {(p.fonti ?? []).length} {(p.fonti ?? []).length === 1 ? "fonte" : "fonti"} con {num(atts.length)} attestazioni.
        </p>
      </header>

      <div className="layout-detail">
      <div>
      <Block title="Carriera nel tempo" desc="Le attestazioni anno per anno, colorate per fonte: le colonne più alte sono gli anni di maggiore attività.">
        <div className="panel">
          {tl.items.length ? <Timeline items={tl.items} lanes={tl.lanes} /> : <p className="muted">Nessuna attestazione datata.</p>}
        </div>
      </Block>

      <div className="block">
        <Tabs<Tab>
          label="Sezioni della scheda"
          value={tab}
          onChange={setTab}
          tabs={[
            { id: "attestazioni", label: `Attestazioni (${atts.length})` },
            { id: "copresenze", label: `Con chi compare (${cop.length})` },
            { id: "famiglia", label: fam ? `Famiglia ${fam.nome}` : "Famiglia" },
            { id: "dettagli", label: "Varianti e dettagli" },
          ]}
        />
        {tab === "attestazioni" && (
          <div className="stack">
            <p className="hint">L'elenco completo, come un Ctrl-F su tutte le fonti. Clic su «Dove» per aprire il documento, su ICAR per vedere l'immagine dell'originale.</p>
            <Chips<Fonte> label="Mostra solo" options={FONTI.filter((f) => counts[f])} value={fonti} onChange={setFonti} render={(f) => FONTE_NOME[f]} counts={counts} colors={Object.fromEntries(FONTI.map((f) => [f, seriesVar(FONTE_SLOT[f])]))} />
            <DataTable rows={shown} columns={cols} filename={`attestazioni_${p.id}`} pageSize={30} />
          </div>
        )}
        {tab === "copresenze" && (
          cop.length === 0 ? <Empty title="Nessuna co-presenza">Questa persona non compare in documenti insieme ad altre persone identificate.</Empty> : (
            <DataTable
              rows={cop.slice(0, 300)}
              filename={`copresenze_${p.id}`}
              initialSort={{ key: "n", desc: true }}
              columns={[
                { key: "nome", label: "Persona", get: ([o]) => data.P.get(o)?.nome ?? o, render: ([o]) => <PersonLink id={o} /> },
                { key: "n", label: "Documenti in comune", get: ([, e]) => e.n, num: true },
                { key: "fonti", label: "Dove", get: ([, e]) => [...e.fonti].map((f) => FONTE_NOME[f]).join(", ") },
                { key: "anni", label: "Anni", get: ([o]) => span(data.P.get(o)?.a0, data.P.get(o)?.a1) },
                { key: "cmp", label: "", get: () => null, render: ([o]) => <Link to={`/confronta?a=${encodeURIComponent(p.id)}&b=${encodeURIComponent(o)}`}>Confronta</Link> },
              ]}
            />
          )
        )}
        {tab === "famiglia" && (
          fam ? (
            <div className="stack">
              <p className="muted">
                {fam.persone.length} persone della famiglia <Link to={`/famiglia/${encodeURIComponent(fam.k)}`}>{fam.nome}</Link>, {num(fam.tot)} attestazioni, {span(fam.a0, fam.a1)}.
                {fam.profilo && <> {fam.profilo}</>}
              </p>
              <DataTable
                rows={fam.persone.map((x) => data.P.get(x)!).filter(Boolean)}
                filename={`famiglia_${fam.k}`}
                initialSort={{ key: "n", desc: true }}
                columns={[
                  { key: "nome", label: "Esponente", get: (x) => x.nome ?? x.id, render: (x) => x.id === p.id ? <strong className="person-name">{x.nome}</strong> : <PersonLink id={x.id} /> },
                  { key: "anni", label: "Anni", get: (x) => span(x.a0, x.a1) },
                  { key: "fonti", label: "Fonti", get: (x) => (x.fonti ?? []).map((f) => FONTE_NOME[f]).join(", ") },
                  { key: "ruoli", label: "Cariche nell'Anzianato", get: (x) => [...new Set((data.attByP.get(x.id) ?? []).filter((a) => a.f === "ANZ").map((a) => ruoloLabel(a.r)))].join(", ") },
                  { key: "n", label: "Attestazioni", get: (x) => x.n, num: true },
                ]}
              />
            </div>
          ) : <Empty title="Famiglia non indicata">Le fonti non associano questa persona a una famiglia.</Empty>
        )}
        {tab === "dettagli" && (
          <div className="grid-2">
            <Section title="Grafie nelle fonti">
              {p.var?.length ? <ul className="list">{p.var.map((v) => <li key={v}>{v}</li>)}</ul> : <p className="muted">Una sola grafia.</p>}
            </Section>
            <Section title="Altre informazioni">
              <dl className="kv">
                {ruoliAnz.length > 0 && <><dt>Cariche nell'Anzianato</dt><dd>{ruoliAnz.join(", ")}</dd></>}
                {p.mest?.length ? <><dt>Mestieri e titoli</dt><dd>{p.mest.join(", ")}</dd></> : null}
                {p.cap?.length ? <><dt>Cappella</dt><dd>{p.cap.join(", ")}</dd></> : null}
                {p.cursus && <><dt>Cursus negli Anziani (nota dei Savi)</dt><dd>{p.cursus}</dd></>}
                <dt>Serie di prima attestazione</dt><dd>{p.serie}</dd>
                {p.alias?.length ? <><dt>ID riuniti</dt><dd>{p.alias.join(", ")} (ID secondari, es. per cariche notarili)</dd></> : null}
              </dl>
            </Section>
          </div>
        )}
      </div>
      </div>
      <aside className="sticky-col">
        <div className="card">
          <div className="card__sec">
            <div className="facts">
              <Fact v={num(atts.length)} l="attestazioni" />
              <Fact v={num((p.fonti ?? []).length)} l={(p.fonti ?? []).length === 1 ? "fonte" : "fonti"} />
              <Fact v={num(cop.length)} l="persone con cui compare" />
            </div>
          </div>
          <div className="card__sec">
            <h3>Identificazione</h3>
            <div className="row" style={{ gap: "0.35rem" }}>
              <span className="idcode" title="Identificativo stabile della persona">{p.id}</span>
              {p.alias?.map((x) => <span key={x} className="idcode" title="ID secondario riunito a questa persona">{x}</span>)}
            </div>
            {p.crit && <p className="small">{p.crit}</p>}
            {p.flags?.includes("arco>25") && <span className="tag tag--warn" title="Possibile omonimia generazionale">Attività oltre 25 anni: verificare</span>}
            {p.flags?.includes("quartieri") && <span className="tag tag--warn">Più quartieri nell'Anzianato</span>}
          </div>
          <div className="card__sec">
            <h3>Fonti</h3>
            <div className="row" style={{ gap: "0.35rem" }}>{(p.fonti ?? []).map((f) => <FonteTag key={f} f={f} />)}</div>
          </div>
          {(p.prof || p.mest?.length) ? (
            <div className="card__sec">
              <h3>Ceto e mestiere</h3>
              <p className="small">{[p.prof, ...(p.mest ?? []).slice(0, 4)].filter(Boolean).join(", ")}</p>
            </div>
          ) : null}
          <div className="card__sec card__actions">
            <Link className="btn btn--primary" to={`/confronta?a=${encodeURIComponent(p.id)}`}><Icon name="compare" /> Confronta con un'altra persona</Link>
            {cop.length > 0 && <Link className="btn" to={`/rete?p=${encodeURIComponent(p.id)}`}>Esplora i suoi legami nella rete</Link>}
            {p.fk && <Link className="btn" to={`/famiglia/${encodeURIComponent(p.fk)}`}>Vai alla famiglia {p.fam}</Link>}
          </div>
        </div>
      </aside>
      </div>
    </>
  );
}
