import { useMemo, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { DataTable } from "../components/DataTable";
import { Chips, DocLink, FilterGroup, FilterPanel, FonteTag, Highlight, Icon, PageHead, PersonLink, Select, Tabs, YearRange } from "../components/ui";
import { useData } from "../data/store";
import type { Att, Fonte } from "../data/types";
import { countBy, num, topEntries } from "../lib/format";
import { FONTE_NOME, FONTE_SLOT, FONTI, QUARTIERI, seriesVar } from "../lib/labels";
import { highlightTerms } from "../lib/normalize";
import { attLabel, attWhen } from "../lib/persona";
import { searchDocumenti } from "../lib/search";

type Mode = "documenti" | "attestazioni";
const PAGE = 25;

interface Shared { q: string; fonti: Fonte[]; range: [number, number]; base: ReactNode; baseActive: number; resetBase: () => void }

export function Archivio() {
  const data = useData();
  const [sp, setSp] = useSearchParams();
  const [y0, y1] = data.meta.anni;
  const mode = (sp.get("vista") as Mode) || "documenti";
  const fonti = (sp.get("fonte")?.split(",").filter(Boolean) ?? []) as Fonte[];
  const range: [number, number] = [Number(sp.get("da") ?? y0), Number(sp.get("a") ?? y1)];
  const q = sp.get("q") ?? "";
  const update = (patch: Record<string, string | null>) => {
    const n = new URLSearchParams(sp);
    for (const [k, v] of Object.entries(patch)) (v == null || v === "" ? n.delete(k) : n.set(k, v));
    setSp(n, { replace: true });
  };
  const base = (
    <>
      <FilterGroup label="Testo" hint={mode === "documenti" ? "Cerca in titoli, regesti, segnature e date. Le grafie latine e volgari dei nomi sono equivalenti." : "Cerca nel nome come compare nella fonte (es. Bartholomeus, Ser Piero)."}>
        <input className="input" type="search" value={q} placeholder={mode === "documenti" ? "es. prestanze, Bibbona, ALL03825" : "es. Gambacorta"} aria-label="Testo da cercare" onChange={(e) => update({ q: e.target.value || null })} />
      </FilterGroup>
      <FilterGroup label="Periodo" hint="Anno del documento.">
        <YearRange label="Anni" min={y0} max={y1} value={range} onChange={(v) => update({ da: v[0] === y0 ? null : String(v[0]), a: v[1] === y1 ? null : String(v[1]) })} />
      </FilterGroup>
      <FilterGroup label="Fonte" hint="Nessuna selezione significa tutte le fonti.">
        <Chips<Fonte> label="" options={FONTI} value={fonti} onChange={(v) => update({ fonte: v.join(",") || null })} render={(f) => FONTE_NOME[f]} colors={Object.fromEntries(FONTI.map((f) => [f, seriesVar(FONTE_SLOT[f])]))} />
      </FilterGroup>
    </>
  );
  const baseActive = Number(!!q) + Number(fonti.length > 0) + Number(range[0] !== y0 || range[1] !== y1);
  const shared: Shared = { q, fonti, range, base, baseActive, resetBase: () => update({ q: null, fonte: null, da: null, a: null }) };

  return (
    <>
      <PageHead title="Archivio" lede="Tutti i documenti e tutte le attestazioni, con filtri combinabili. Cerca un argomento nei regesti o elenca chi, in quali atti, ha avuto un certo ruolo." />
      <Tabs<Mode> label="Che cosa cercare" value={mode} onChange={(m) => update({ vista: m === "documenti" ? null : m })} tabs={[{ id: "documenti", label: "Documenti" }, { id: "attestazioni", label: "Attestazioni di persone" }]} />
      {mode === "documenti" ? <Documenti {...shared} /> : <Attestazioni {...shared} />}
    </>
  );
}

function Documenti({ q, fonti, range, base, baseActive, resetBase }: Shared) {
  const data = useData();
  const [serie, setSerie] = useState("");
  const [tipo, setTipo] = useState("");
  const [conPersone, setConPersone] = useState(false);
  const [senzaAnno, setSenzaAnno] = useState(true);
  const [page, setPage] = useState(0);
  const terms = useMemo(() => highlightTerms(q), [q]);

  const hits = useMemo(() => {
    const h = q.trim() ? searchDocumenti(data, q, 2000).map((x) => data.D.get(x.id)!).filter(Boolean) : data.docs;
    return h.filter((d) => (!fonti.length || fonti.includes(d.f)) && (d.y == null ? senzaAnno : d.y >= range[0] && d.y <= range[1]));
  }, [data, q, fonti, range, senzaAnno]);
  const serieOpts = useMemo(() => topEntries(countBy(hits, (d) => d.serie)), [hits]);
  const tipoOpts = useMemo(() => topEntries(countBy(hits, (d) => d.tipo)).slice(0, 40), [hits]);
  const rows = hits.filter((d) => (!serie || d.serie === serie) && (!tipo || d.tipo === tipo) && (!conPersone || d.n > 0));
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const cur = Math.min(page, pages - 1);
  const active = baseActive + Number(!!serie) + Number(!!tipo) + Number(conPersone) + Number(!senzaAnno);

  return (
    <div className="layout-search">
      <aside className="sticky-col">
      <FilterPanel
        side
        title="Filtra i documenti"
        summary={<>{num(rows.length)} documenti</>}
        active={active}
        onReset={() => { resetBase(); setSerie(""); setTipo(""); setConPersone(false); setSenzaAnno(true); setPage(0); }}
      >
        {base}
        <FilterGroup label="Serie o fondo" hint="I fondi archivistici per le pergamene, i registri per le altre fonti.">
          <Select label="" value={serie} onChange={(v) => { setSerie(v); setPage(0); }} options={[{ value: "", label: "Tutti" }, ...serieOpts.map(([s, n]) => ({ value: s, label: `${s} (${n})` }))]} />
        </FilterGroup>
        <FilterGroup label="Tipologia" hint="Come la classifica la schedatura.">
          <Select label="" value={tipo} onChange={(v) => { setTipo(v); setPage(0); }} options={[{ value: "", label: "Tutte" }, ...tipoOpts.map(([s, n]) => ({ value: s, label: `${s.length > 60 ? s.slice(0, 58) + "…" : s} (${n})` }))]} />
        </FilterGroup>
        <FilterGroup label="Altro">
          <label className="row small"><input type="checkbox" checked={conPersone} onChange={(e) => setConPersone(e.target.checked)} /> Solo documenti con persone identificate</label>
          <label className="row small"><input type="checkbox" checked={senzaAnno} onChange={(e) => setSenzaAnno(e.target.checked)} /> Includi i documenti senza anno</label>
        </FilterGroup>
      </FilterPanel>
      </aside>
      <div>
      <div className="results-head">
        <h2>{rows.length ? `${num(rows.length)} documenti${q ? ` per «${q}»` : ""}` : "Nessun documento"}</h2>
        {pages > 1 && <span className="small muted">Pagina {cur + 1} di {pages}</span>}
      </div>
      {rows.length === 0 ? (
        <p className="muted">Allarga il periodo, togli un filtro o prova un'altra parola nella colonna a sinistra.</p>
      ) : (
        <>
          <p className="hint" style={{ marginBottom: "0.5rem" }}>Clic sul titolo per aprire il documento con il regesto, le persone e il collegamento all'immagine.</p>
          <ul className="list">
            {rows.slice(cur * PAGE, cur * PAGE + PAGE).map((d) => (
              <li key={d.id} className="result">
                <span className="result__title"><Link to={`/documento/${encodeURIComponent(d.id)}`}><Highlight text={d.tit} terms={terms} /></Link></span>
                <span className="result__meta">
                  <FonteTag f={d.f} />
                  <span>{d.data ?? (d.y ? String(d.y) : "senza data")}</span>
                  {d.serie && d.f === "DIPL" && <span>{d.serie}</span>}
                  {d.tipo && d.f !== "DIPL" && <span>{d.tipo}</span>}
                  {d.n > 0 && <span>{d.n} persone</span>}
                  {d.link && <a href={d.link} target="_blank" rel="noreferrer">Immagine su ICAR <Icon name="external" /></a>}
                </span>
                {d.reg && <span className="result__snip"><Highlight text={d.reg} terms={terms} max={260} /></span>}
              </li>
            ))}
          </ul>
        </>
      )}
      {pages > 1 && (
        <div className="pager" style={{ marginTop: "1.5rem" }}>
          <button type="button" className="btn" disabled={cur === 0} onClick={() => setPage(cur - 1)}>Precedenti</button>
          <span className="num">Pagina {cur + 1} di {pages}</span>
          <button type="button" className="btn" disabled={cur >= pages - 1} onClick={() => setPage(cur + 1)}>Successive</button>
        </div>
      )}
      </div>
    </div>
  );
}

function Attestazioni({ q, fonti, range, base, baseActive, resetBase }: Shared) {
  const data = useData();
  const [cats, setCats] = useState<string[]>([]);
  const [kin, setKin] = useState<string[]>([]);
  const [cit, setCit] = useState<("tutti" | "presenti" | "citati")[]>(["tutti"]);
  const [quart, setQuart] = useState<string[]>([]);
  const [prof, setProf] = useState("");
  const [ident, setIdent] = useState<("tutte" | "con ID" | "senza ID")[]>(["tutte"]);

  const pool = useMemo(() => {
    const t = q.trim().toLowerCase();
    return data.att.filter((a) => (!fonti.length || fonti.includes(a.f)) && a.y != null && a.y >= range[0] && a.y <= range[1] && (!t || (a.nf ?? "").toLowerCase().includes(t) || (a.nn ?? "").toLowerCase().includes(t)));
  }, [data, q, fonti, range]);
  const catCounts = useMemo(() => Object.fromEntries(topEntries(countBy(pool.flatMap((a) => a.cats ?? []), (x) => x))), [pool]);
  const kinCounts = useMemo(() => Object.fromEntries(topEntries(countBy(pool.flatMap((a) => a.kin ?? []), (x) => x))), [pool]);
  const profOpts = useMemo(() => topEntries(countBy(pool, (a) => a.ps ?? (a.p ? data.P.get(a.p)?.prof : undefined))).slice(0, 25), [pool, data]);
  const rows = pool.filter((a) =>
    (!cats.length || cats.every((c) => a.cats?.includes(c))) &&
    (!kin.length || kin.some((k) => a.kin?.includes(k))) &&
    (cit[0] === "tutti" || (cit[0] === "citati" ? a.cit : !a.cit)) &&
    (!quart.length || (a.q && quart.includes(a.q))) &&
    (!prof || (a.ps ?? (a.p ? data.P.get(a.p)?.prof : undefined)) === prof) &&
    (ident[0] === "tutte" || (ident[0] === "con ID" ? !!a.p : !a.p)));
  const active = baseActive + Number(cats.length > 0) + Number(kin.length > 0) + Number(cit[0] !== "tutti") + Number(quart.length > 0) + Number(!!prof) + Number(ident[0] !== "tutte");

  return (
    <div className="layout-search">
      <aside className="sticky-col">
      <FilterPanel
        side
        title="Filtra le attestazioni"
        summary={<>{num(rows.length)} attestazioni</>}
        active={active}
        onReset={() => { resetBase(); setCats([]); setKin([]); setCit(["tutti"]); setQuart([]); setProf(""); setIdent(["tutte"]); }}
      >
        {base}
        <FilterGroup label="Ruolo nell'atto" hint="Categorie ricavate dai ruoli delle pergamene. Se ne scegli più d'una, valgono tutte insieme (es. Compravendita e Tutela).">
          <Chips label="" options={Object.keys(catCounts)} value={cats} onChange={setCats} counts={catCounts} />
        </FilterGroup>
        <FilterGroup label="Legame familiare" hint="Basta uno dei legami scelti.">
          <Chips label="" options={Object.keys(kinCounts)} value={kin} onChange={setKin} counts={kinCounts} />
        </FilterGroup>
        <FilterGroup label="Presenza" hint="I citati sono nominati nell'atto ma non vi partecipano (defunti, confinanti).">
          <Chips label="" options={["tutti", "presenti", "citati"] as const} value={cit} onChange={setCit} multiple={false} render={(o) => ({ tutti: "Tutti", presenti: "Presenti", citati: "Solo citati" })[o]} />
        </FilterGroup>
        <FilterGroup label="Quartiere">
          <Chips label="" options={QUARTIERI} value={quart} onChange={setQuart} />
        </FilterGroup>
        <FilterGroup label="Ceto e identificazione" hint="Profilo sociale indicato nella schedatura.">
          <Select label="" value={prof} onChange={setProf} options={[{ value: "", label: "Tutti i profili" }, ...profOpts.map(([s, n]) => ({ value: s, label: `${s} (${n})` }))]} />
          <Chips label="" options={["tutte", "con ID", "senza ID"] as const} value={ident} onChange={setIdent} multiple={false} render={(o) => ({ tutte: "Tutte", "con ID": "Persone identificate", "senza ID": "Non identificate" })[o]} />
        </FilterGroup>
      </FilterPanel>
      </aside>
      <div>
      <div className="results-head"><h2>{num(rows.length)} attestazioni</h2></div>
      <DataTable<Att>
        rows={rows}
        filename="attestazioni_filtrate"
        pageSize={30}
        columns={[
          { key: "y", label: "Anno", get: (a) => a.y ?? null, num: true },
          { key: "persona", label: "Persona", get: (a) => (a.p ? data.P.get(a.p)?.nome ?? a.p : a.nf ?? null), render: (a) => <PersonLink id={a.p} name={a.p ? undefined : a.nf} /> },
          { key: "nf", label: "Nome nella fonte", get: (a) => a.nf ?? null },
          { key: "ruolo", label: "Ruolo", get: (a) => attLabel(a) },
          { key: "cat", label: "Categoria", get: (a) => (a.cat ?? []).join(", ") || null },
          { key: "f", label: "Fonte", get: (a) => FONTE_NOME[a.f] },
          { key: "when", label: "Data", get: (a) => attWhen(a) },
          { key: "doc", label: "Documento", get: (a) => a.d ?? null, render: (a) => <DocLink id={a.d} /> },
        ]}
      />
      </div>
    </div>
  );
}
