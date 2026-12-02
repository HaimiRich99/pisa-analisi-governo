import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Chips, FilterGroup, FilterPanel, FonteTag, Icon, PageHead, PersonLink, Select, Tabs, YearRange } from "../components/ui";
import { useData } from "../data/store";
import type { Fonte, Persona } from "../data/types";
import { countBy, num, span, topEntries } from "../lib/format";
import { FONTE_NOME, FONTE_SLOT, FONTI, QUARTIERI, ruoloLabel, seriesVar } from "../lib/labels";
import { attLabel, attWhen } from "../lib/persona";
import { searchPersone, type Tolleranza } from "../lib/search";
import { Famiglie } from "./Famiglie";

type Vista = "cerca" | "famiglie";
type Ordine = "pertinenza" | "attestazioni" | "anno" | "nome";
const PAGE = 20;
const TOL_HINT: Record<Tolleranza, string> = {
  esatta: "Solo parole intere, come le hai scritte.",
  normale: "Riconosce parole iniziate e piccoli refusi (Bertalotti, Bartalotti).",
  ampia: "Accetta grafie molto diverse: più risultati, alcuni da verificare.",
};

/** Il cercatore: un nome, il piu' completo possibile, e la lista asciutta delle attestazioni di ogni persona trovata. */
export function Persone() {
  const data = useData();
  const [sp, setSp] = useSearchParams();
  const vista = (sp.get("vista") as Vista) || "cerca";
  const q = sp.get("q") ?? "";
  const set = (patch: Record<string, string | null>) => {
    const n = new URLSearchParams(sp);
    for (const [k, v] of Object.entries(patch)) (v ? n.set(k, v) : n.delete(k));
    setSp(n, { replace: true });
  };

  return (
    <>
      <PageHead
        title="Persone"
        lede="Scrivi un nome il più completo possibile: la ricerca riconosce titoli, patronimici e varianti latine e volgari, e restituisce le persone già identificate con tutte le loro attestazioni."
      >
        <div className="row">
          <Link className="btn" to="/confronta"><Icon name="compare" /> Confronta due persone</Link>
        </div>
      </PageHead>
      <Tabs<Vista> label="Persone o famiglie" value={vista} onChange={(v) => set({ vista: v === "cerca" ? null : v })} tabs={[{ id: "cerca", label: "Cerca una persona" }, { id: "famiglie", label: "Sfoglia le famiglie" }]} />
      {vista === "famiglie" ? <Famiglie embedded /> : <Cercatore q={q} setQ={(v) => set({ q: v || null })} />}
      {vista === "cerca" && !q && <p className="muted small" style={{ marginTop: "1rem" }}>{num(data.persone.length)} persone identificate in {FONTI.length - 1} fonti con ID.</p>}
    </>
  );
}

function Cercatore({ q, setQ }: { q: string; setQ: (v: string) => void }) {
  const data = useData();
  const [y0, y1] = data.meta.anni;
  const [tol, setTol] = useState<Tolleranza>("normale");
  const [fonti, setFonti] = useState<Fonte[]>([]);
  const [range, setRange] = useState<[number, number]>([y0, y1]);
  const [quart, setQuart] = useState<string[]>([]);
  const [prof, setProf] = useState("");
  const [ordine, setOrdine] = useState<Ordine>("pertinenza");
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState<string | null>(null);

  const hits = useMemo(() => (q.trim() ? searchPersone(data, q, 400, tol) : []), [data, q, tol]);
  const base = useMemo(() => hits.map((h) => ({ p: data.P.get(h.id)!, score: h.score })).filter((x) => x.p), [hits, data]);
  const rows = useMemo(() => {
    const r = base.filter(({ p }) =>
      fonti.every((f) => p.fonti?.includes(f)) &&
      (p.a0 == null || (p.a1! >= range[0] && p.a0 <= range[1])) &&
      (!quart.length || (p.q && quart.includes(p.q))) &&
      (!prof || p.prof === prof));
    const by: Record<Ordine, (a: { p: Persona; score: number }, b: { p: Persona; score: number }) => number> = {
      pertinenza: (a, b) => b.score - a.score,
      attestazioni: (a, b) => b.p.n - a.p.n,
      anno: (a, b) => (a.p.a0 ?? 9999) - (b.p.a0 ?? 9999),
      nome: (a, b) => (a.p.nome ?? "").localeCompare(b.p.nome ?? "", "it"),
    };
    return [...r].sort(by[ordine]);
  }, [base, fonti, range, quart, prof, ordine]);
  const profOpts = useMemo(() => topEntries(countBy(base.map((x) => x.p), (p) => p.prof)).slice(0, 20), [base]);
  const fonteCounts = useMemo(() => Object.fromEntries(FONTI.map((f) => [f, base.filter((x) => x.p.fonti?.includes(f)).length])) as Record<Fonte, number>, [base]);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const cur = Math.min(page, pages - 1);

  return (
    <div className="stack" style={{ gap: "1.5rem" }}>
      <form className="hero-search" role="search" onSubmit={(e) => e.preventDefault()}>
        <span className="hero-search__icon"><Icon name="search" /></span>
        <input className="input" type="search" autoFocus value={q} placeholder="Scrivi un nome, es. Filippo di Pardo Santoro" aria-label="Nome da cercare" onChange={(e) => { setQ(e.target.value); setPage(0); setOpen(null); }} />
      </form>
      {q.trim() && (
        <div className="layout-search">
          <aside className="sticky-col">
          <FilterPanel
            side
            title="Affina la ricerca"
            summary={<>{num(rows.length)} risultati</>}
            active={Number(tol !== "normale") + Number(fonti.length > 0) + Number(range[0] !== y0 || range[1] !== y1) + Number(quart.length > 0) + Number(!!prof)}
            onReset={() => { setTol("normale"); setFonti([]); setRange([y0, y1]); setQuart([]); setProf(""); }}
          >
            <FilterGroup label="Grafia del nome" hint={TOL_HINT[tol]}>
              <span className="segmented" role="group" aria-label="Tolleranza delle grafie">
                {(["esatta", "normale", "ampia"] as Tolleranza[]).map((t) => <button key={t} type="button" aria-pressed={tol === t} onClick={() => setTol(t)}>{t[0].toUpperCase() + t.slice(1)}</button>)}
              </span>
            </FilterGroup>
            <FilterGroup label="Periodo di attività" hint="Persone con almeno un'attestazione nel periodo.">
              <YearRange label="Anni" min={y0} max={y1} value={range} onChange={setRange} />
            </FilterGroup>
            <FilterGroup label="Ordine" hint="Pertinenza mette prima chi corrisponde meglio al nome scritto.">
              <Select<Ordine> label="" value={ordine} onChange={setOrdine} options={[{ value: "pertinenza", label: "Pertinenza" }, { value: "attestazioni", label: "Numero di attestazioni" }, { value: "anno", label: "Prima attestazione" }, { value: "nome", label: "Nome" }]} />
            </FilterGroup>
            <FilterGroup label="Presenti nelle fonti" hint="Con più fonti scelte, restano le persone che compaiono in tutte.">
              <Chips<Fonte> label="" options={FONTI.filter((f) => f !== "CANC" && fonteCounts[f])} value={fonti} onChange={setFonti} render={(f) => FONTE_NOME[f]} counts={fonteCounts} colors={Object.fromEntries(FONTI.map((f) => [f, seriesVar(FONTE_SLOT[f])]))} />
            </FilterGroup>
            <FilterGroup label="Quartiere e ceto">
              <Chips label="" options={QUARTIERI} value={quart} onChange={setQuart} />
              {profOpts.length > 1 && <Select label="" value={prof} onChange={setProf} options={[{ value: "", label: "Tutti i profili sociali" }, ...profOpts.map(([s, n]) => ({ value: s, label: `${s} (${n})` }))]} />}
            </FilterGroup>
          </FilterPanel>
          </aside>
          <div>
          <div className="results-head">
            <h2>{rows.length === 0 ? "Nessuna persona trovata" : `${num(rows.length)} ${rows.length === 1 ? "persona" : "persone"} per «${q}»`}</h2>
            {rows.length > 0 && <span className="small muted">Pagina {cur + 1} di {pages}</span>}
          </div>
          {rows.length === 0
            ? <p className="muted">Prova con il solo cognome, togli un filtro o scegli una tolleranza più ampia nella colonna a sinistra.</p>
            : <p className="hint">Clic sul nome per la scheda completa; «Mostra le attestazioni» apre qui l'elenco asciutto, documento per documento.</p>}
          <ul className="list">
            {rows.slice(cur * PAGE, cur * PAGE + PAGE).map(({ p }) => {
              const atts = [...(data.attByP.get(p.id) ?? [])].sort((a, b) => (a.y ?? 9999) - (b.y ?? 9999));
              const isOpen = open === p.id;
              const anzRuoli = [...new Set(atts.filter((a) => a.f === "ANZ").map((a) => ruoloLabel(a.r)))];
              return (
                <li key={p.id} className="result">
                  <span className="result__title"><PersonLink id={p.id} /></span>
                  <span className="result__meta">
                    <span>{span(p.a0, p.a1)}</span>
                    {p.fk && <Link to={`/famiglia/${encodeURIComponent(p.fk)}`}>{p.fam}</Link>}
                    {p.q && <span>{p.q}</span>}
                    {(p.fonti ?? []).map((f) => <FonteTag key={f} f={f} />)}
                    <span className="idcode">{p.id}</span>
                  </span>
                  <span className="result__snip">
                    {num(p.n)} attestazioni{anzRuoli.length ? `; nell'Anzianato: ${anzRuoli.join(", ")}` : ""}.{" "}
                    <button type="button" className="linkbtn" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : p.id)}>
                      {isOpen ? "Nascondi le attestazioni" : "Mostra le attestazioni"}
                    </button>
                  </span>
                  {isOpen && (
                    <ol className="list small" style={{ marginTop: "0.4rem", paddingLeft: "1rem", borderLeft: "2px solid var(--line)" }}>
                      {atts.map((a, i) => (
                        <li key={i} style={{ padding: "0.3rem 0" }}>
                          <strong>{attLabel(a) || FONTE_NOME[a.f]}</strong> <span className="muted">{attWhen(a)}, {FONTE_NOME[a.f]}</span>{" "}
                          {a.d && <Link to={`/documento/${encodeURIComponent(a.d)}`}>{data.D.get(a.d)?.tit}</Link>}
                          {a.nf && <span className="muted"> «{a.nf}»</span>}
                        </li>
                      ))}
                    </ol>
                  )}
                </li>
              );
            })}
          </ul>
          {pages > 1 && (
            <div className="pager" style={{ marginTop: "1rem" }}>
              <button type="button" className="btn" disabled={cur === 0} onClick={() => setPage(cur - 1)}>Precedenti</button>
              <span className="num">Pagina {cur + 1} di {pages}</span>
              <button type="button" className="btn" disabled={cur >= pages - 1} onClick={() => setPage(cur + 1)}>Successive</button>
            </div>
          )}
          </div>
        </div>
      )}
    </div>
  );
}
