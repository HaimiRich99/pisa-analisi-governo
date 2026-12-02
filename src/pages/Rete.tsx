import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { DataTable } from "../components/DataTable";
import { forceLayout, Network, type NetEdge, type NetNode } from "../components/Network";
import { PersonPicker } from "../components/PersonPicker";
import { Chips, DocLink, Fact, FilterGroup, FilterPanel, FonteTag, Icon, PageHead, Select, YearRange } from "../components/ui";
import { useData, useLazy, type Data } from "../data/store";
import type { Att, Fonte } from "../data/types";
import { num, span } from "../lib/format";
import { FONTE_NOME, FONTE_SLOT, QUARTIERE_SLOT, QUARTIERI, seriesVar } from "../lib/labels";
import { attLabel } from "../lib/persona";

type Gruppo = "parti" | "notai" | "testimoni";
type ColorBy = "cariche" | "quartiere" | "profilo";
type Modo = "intera" | "personale";
const FONTI_RETE: Fonte[] = ["DIPL", "A39", "A145"];
const GRUPPO_NOME: Record<Gruppo, string> = { parti: "Parti dell'atto", notai: "Notai e cancellieri", testimoni: "Testimoni" };

function gruppo(a: Att): Gruppo {
  const main = a.cat?.[0];
  if (main === "Notariato e redazione" || (!a.cat && /notai|cancellier|rogante/i.test(a.r ?? ""))) return "notai";
  if (main === "Testimonianza" || (!a.cat && /^testimon/i.test(a.r ?? ""))) return "testimoni";
  return "parti";
}

const PROFILI = ["Popolo", "Nobili", "Clero", "Donne", "Altro"] as const;
function profilo(p?: string) {
  if (!p) return "Altro";
  if (/donna/i.test(p)) return "Donne";
  if (/clero|religios/i.test(p)) return "Clero";
  if (/nobil|signor/i.test(p)) return "Nobili";
  if (/popolo/i.test(p)) return "Popolo";
  return "Altro";
}

function palette(by: ColorBy): { label: string; color: string }[] {
  if (by === "cariche") return [{ label: "Con cariche di governo (Anzianato o Savi)", color: "var(--series-1)" }, { label: "Senza cariche di governo", color: "var(--muted-mark)" }];
  if (by === "quartiere") return [...QUARTIERI.map((q) => ({ label: q, color: seriesVar(QUARTIERE_SLOT[q]) })), { label: "Non indicato", color: "var(--muted-mark)" }];
  return PROFILI.map((p, i) => ({ label: p, color: p === "Altro" ? "var(--muted-mark)" : seriesVar(i + 1) }));
}
function colorOf(data: Data, id: string, by: ColorBy) {
  const p = data.P.get(id);
  if (by === "cariche") return p?.fonti?.some((f) => f === "ANZ" || f === "SAV") ? "var(--series-1)" : "var(--muted-mark)";
  if (by === "quartiere") return p?.q ? seriesVar(QUARTIERE_SLOT[p.q]) : "var(--muted-mark)";
  const g = profilo(p?.prof);
  return g === "Altro" ? "var(--muted-mark)" : seriesVar(PROFILI.indexOf(g) + 1);
}

export function Rete() {
  const data = useData();
  const pos = useLazy("rete");
  const [sp, setSp] = useSearchParams();
  const selected = sp.get("p");
  const select = (id: string | null) => {
    const n = new URLSearchParams(sp);
    if (id) n.set("p", id); else n.delete("p");
    setSp(n, { replace: true });
  };
  const [y0, y1] = data.meta.anni;
  const [fonti, setFonti] = useState<Fonte[]>(["DIPL"]);
  const [range, setRange] = useState<[number, number]>([y0, y1]);
  const [senzaAnno, setSenzaAnno] = useState(true);
  const [gruppi, setGruppi] = useState<Gruppo[]>(["parti", "notai", "testimoni"]);
  const [minW, setMinW] = useState("1");
  const [by, setBy] = useState<ColorBy>("cariche");
  const [modo, setModo] = useState<Modo>(selected ? "personale" : "intera");
  const [depth, setDepth] = useState<"1" | "2">("1");

  /* Grafo filtrato: un legame per ogni coppia di persone presenti nello stesso documento. */
  const graph = useMemo(() => {
    const docsUsed = data.docs.filter((d) => fonti.includes(d.f) && (d.y == null ? senzaAnno : d.y >= range[0] && d.y <= range[1]));
    const edges = new Map<string, { a: string; b: string; docs: string[] }>();
    for (const d of docsUsed) {
      const ps = [...new Set((data.attByD.get(d.id) ?? []).filter((a) => a.p && !a.cit && gruppi.includes(gruppo(a))).map((a) => a.p!))].sort();
      for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
        const k = `${ps[i]}|${ps[j]}`;
        (edges.get(k) ?? edges.set(k, { a: ps[i], b: ps[j], docs: [] }).get(k)!).docs.push(d.id);
      }
    }
    const w = Number(minW);
    const list = [...edges.values()].filter((e) => e.docs.length >= w);
    const adj = new Map<string, Map<string, string[]>>();
    for (const e of list) {
      (adj.get(e.a) ?? adj.set(e.a, new Map()).get(e.a)!).set(e.b, e.docs);
      (adj.get(e.b) ?? adj.set(e.b, new Map()).get(e.b)!).set(e.a, e.docs);
    }
    const strength = new Map([...adj.entries()].map(([k, m]) => [k, [...m.values()].reduce((s, x) => s + x.length, 0)]));
    return { list, adj, strength, nDocs: docsUsed.length };
  }, [data, fonti, range, senzaAnno, gruppi, minW]);

  const sel = selected && graph.adj.has(selected) ? selected : null;

  /* Nodi da disegnare: rete intera con posizioni precalcolate, o rete personale con layout ricalcolato. */
  const view = useMemo(() => {
    if (!pos) return null;
    const P = new Map(pos.nodi.map((n) => [n.id, n]));
    let ids: string[];
    if (modo === "personale" && sel) {
      const set = new Set([sel]);
      let frontier = [sel];
      for (let d = 0; d < Number(depth); d++) {
        const next: string[] = [];
        for (const f of frontier) for (const n of graph.adj.get(f)?.keys() ?? []) if (!set.has(n)) { set.add(n); next.push(n); }
        frontier = next;
      }
      ids = [...set].sort((a, b) => (a === sel ? -1 : b === sel ? 1 : (graph.strength.get(b) ?? 0) - (graph.strength.get(a) ?? 0))).slice(0, 260);
    } else ids = [...graph.adj.keys()];
    const idx = new Map(ids.map((id, i) => [id, i]));
    const edges: [number, number, number][] = [];
    for (const e of graph.list) if (idx.has(e.a) && idx.has(e.b)) edges.push([idx.get(e.a)!, idx.get(e.b)!, e.docs.length]);
    let xy = ids.map((id) => ({ x: P.get(id)?.x ?? Math.random(), y: P.get(id)?.y ?? Math.random() }));
    if (modo === "personale" && sel) xy = forceLayout(ids.length, edges, xy, 0);
    const neigh = sel ? graph.adj.get(sel) : undefined;
    // etichette: nella rete intera i nodi piu' connessi; nella rete personale i legami piu' forti con la persona scelta
    const top = new Set(modo === "personale" && neigh
      ? [...neigh.entries()].sort((a, b) => b[1].length - a[1].length).slice(0, 18).map(([id]) => id)
      : [...ids].sort((a, b) => (graph.strength.get(b) ?? 0) - (graph.strength.get(a) ?? 0)).slice(0, 14));
    // il riquadro della persona copre la destra del grafo: si disegna nella parte libera a sinistra
    const narrow = typeof window !== "undefined" && window.innerWidth <= 760;
    const fx = narrow ? 1 : 0.64;
    const nodes: NetNode[] = ids.map((id, i) => ({
      id, x: xy[i].x * fx, y: xy[i].y,
      r: Math.min(15, 2.6 + Math.sqrt(graph.strength.get(id) ?? 1) * 1.15),
      color: colorOf(data, id, by),
      label: data.P.get(id)?.nome ?? id,
      hot: id === sel,
      dim: !!sel && modo === "intera" && id !== sel && !neigh?.has(id),
      showLabel: top.has(id),
    }));
    const netEdges: NetEdge[] = edges.map(([a, b, w]) => [a, b, w, !!sel && (ids[a] === sel || ids[b] === sel)]);
    return { nodes, edges: netEdges };
  }, [pos, graph, modo, sel, depth, by, data]);

  const p = sel ? data.P.get(sel) : undefined;
  const vicini = sel ? [...(graph.adj.get(sel) ?? new Map()).entries()].sort((a, b) => b[1].length - a[1].length) : [];
  const atti = sel ? [...new Set(vicini.flatMap(([, d]) => d))] : [];
  const legend = palette(by);
  const hubs = useMemo(() => [...graph.strength.entries()].sort((a, b) => b[1] - a[1]), [graph]);

  return (
    <>
      <PageHead title="Rete" lede="Chi compare insieme negli stessi atti: contraenti, procuratori, testimoni, notai, ufficiali. Seleziona una persona per vedere i suoi legami e spostarti di vicino in vicino." />
      <div className="layout-search">
      <aside className="sticky-col">
      <FilterPanel
        side
        title="Che cosa mostrare"
        summary={<><strong>{num(view?.nodes.length ?? 0)}</strong> persone e <strong>{num(view?.edges.length ?? 0)}</strong> legami da {num(graph.nDocs)} documenti</>}
        active={Number(fonti.join() !== "DIPL") + Number(range[0] !== y0 || range[1] !== y1) + Number(gruppi.length !== 3) + Number(minW !== "1") + Number(!senzaAnno)}
        onReset={() => { setFonti(["DIPL"]); setRange([y0, y1]); setGruppi(["parti", "notai", "testimoni"]); setMinW("1"); setSenzaAnno(true); }}
      >
        <FilterGroup label="Da quali documenti" hint="Le pergamene del Diplomatico sono atti privati; i registri A 39 e A 145 sono elezioni e spese del Comune.">
          <Chips<Fonte> label="" options={FONTI_RETE} value={fonti} onChange={(v) => v.length && setFonti(v)} render={(f) => FONTE_NOME[f]} colors={Object.fromEntries(FONTI_RETE.map((f) => [f, seriesVar(FONTE_SLOT[f])]))} />
          <label className="row small"><input type="checkbox" checked={senzaAnno} onChange={(e) => setSenzaAnno(e.target.checked)} /> Includi i documenti senza anno</label>
        </FilterGroup>
        <FilterGroup label="Periodo" hint="Anno del documento.">
          <YearRange label="Anni" min={y0} max={y1} value={range} onChange={setRange} />
        </FilterGroup>
        <FilterGroup label="Chi crea un legame" hint="Due persone sono legate se partecipano allo stesso documento. Togli notai e testimoni per vedere solo chi contrae, presta, vende o arbitra.">
          <Chips<Gruppo> label="" options={["parti", "notai", "testimoni"]} value={gruppi} onChange={(v) => v.length && setGruppi(v)} render={(g) => GRUPPO_NOME[g]} />
        </FilterGroup>
        <FilterGroup label="Legame minimo" hint="Con 2 o 3 restano solo i rapporti ripetuti.">
          <Chips label="" options={["1", "2", "3"]} value={[minW]} onChange={(v) => setMinW(v[0])} multiple={false} render={(o) => (o === "1" ? "1 documento" : `${o} documenti`)} />
        </FilterGroup>
        <FilterGroup label="Colori dei punti" hint="Non cambia la rete, solo come leggerla.">
          <Select<ColorBy> label="" value={by} onChange={setBy} options={[{ value: "cariche", label: "Cariche di governo" }, { value: "quartiere", label: "Quartiere" }, { value: "profilo", label: "Profilo sociale" }]} />
        </FilterGroup>
      </FilterPanel>
      </aside>

      <div>
        <div className="stack" style={{ gap: "0.6rem" }}>
          <div className="row" style={{ justifyContent: "space-between" }}>
            <div className="row">
              <span className="segmented" role="group" aria-label="Vista">
                <button type="button" aria-pressed={modo === "intera"} onClick={() => setModo("intera")}>Rete intera</button>
                <button type="button" aria-pressed={modo === "personale"} disabled={!sel} onClick={() => setModo("personale")} title={sel ? undefined : "Seleziona prima una persona"}>Rete personale</button>
              </span>
              {modo === "personale" && sel && (
                <span className="segmented" role="group" aria-label="Profondità">
                  <button type="button" aria-pressed={depth === "1"} onClick={() => setDepth("1")}>Legami diretti</button>
                  <button type="button" aria-pressed={depth === "2"} onClick={() => setDepth("2")}>E i loro legami</button>
                </span>
              )}
            </div>
            <span className="small muted">{modo === "intera" ? "Tutta la rete con i filtri scelti" : "Solo la persona selezionata e i suoi legami"}</span>
          </div>
          <div className="legend">{legend.map((l) => <span key={l.label} className="legend__item"><span className="legend__sw" style={{ background: l.color, borderRadius: "50%" }} />{l.label}</span>)}</div>
          <div className="net-wrap">
          {view ? (
            <Network nodes={view.nodes} edges={view.edges} selected={sel} onSelect={(id) => { select(id); if (!id) setModo("intera"); }} resetKey={`${modo}-${sel ?? ""}-${depth}`} height={680} />
          ) : <p className="muted">Caricamento delle posizioni</p>}

        <aside className="net-overlay" aria-label="Persona selezionata">
          <div className="card__sec">
            <PersonPicker label="Cerca nella rete" value={sel ?? undefined} onChange={(id) => { select(id); setModo("personale"); }} />
            {selected && !sel && <p className="small warn">Questa persona non ha legami con i filtri attuali.</p>}
          </div>
          {p ? (
            <div className="card__sec">
              <div className="stack" style={{ gap: "0.3rem" }}>
                <h3 className="person-name">{p.nome}</h3>
                <span className="small muted">{span(p.a0, p.a1)}{p.fam ? `, ${p.fam}` : ""}{p.q ? `, ${p.q}` : ""}</span>
                <div className="row" style={{ gap: "0.3rem" }}>{(p.fonti ?? []).map((f) => <FonteTag key={f} f={f} short />)}</div>
              </div>
              <div className="facts" style={{ gap: "1rem 1.5rem" }}>
                <Fact v={num(vicini.length)} l="persone legate" />
                <Fact v={num(atti.length)} l="documenti in comune" />
              </div>
              <div className="row">
                <Link className="btn btn--primary" to={`/persona/${encodeURIComponent(p.id)}`}>Apri la scheda</Link>
                <Link className="btn" to={`/confronta?a=${encodeURIComponent(p.id)}`}><Icon name="compare" /> Confronta</Link>
              </div>
              <div>
                <h4 style={{ marginBottom: "0.3rem" }}>Legami, dal più forte</h4>
                <p className="small muted" style={{ marginBottom: "0.4rem" }}>Clic su un nome per spostarti su quella persona.</p>
                <ul className="neigh">
                  {vicini.slice(0, 40).map(([id, docs]) => (
                    <li key={id}>
                      <button type="button" onClick={() => select(id)} title={`${docs.length} documenti in comune`}>
                        <span className="person-name">{data.P.get(id)?.nome ?? id}</span><span className="neigh__n">{docs.length}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
              <details>
                <summary className="small" style={{ cursor: "pointer" }}>Documenti di questi legami ({atti.length})</summary>
                <ul className="list small">
                  {atti.slice(0, 60).map((d) => {
                    const a = (data.attByD.get(d) ?? []).find((x) => x.p === p.id);
                    return <li key={d}><DocLink id={d} /> <span className="muted">{data.D.get(d)?.data ?? ""}{a ? `, ${attLabel(a)}` : ""}</span></li>;
                  })}
                </ul>
              </details>
            </div>
          ) : (
            <div className="card__sec">
              <h3 style={{ fontFamily: "var(--font-name)", fontSize: "1.1rem", color: "var(--ink)" }}>Da dove iniziare</h3>
              <p className="small muted">Le persone con più legami sono spesso notai: il loro studio è un luogo d'incontro. Togli "Notai e cancellieri" dai legami per vedere solo chi contrae, presta, vende o arbitra.</p>
              <ul className="neigh">
                {hubs.slice(0, 12).map(([id, s]) => (
                  <li key={id}><button type="button" onClick={() => select(id)}><span className="person-name">{data.P.get(id)?.nome ?? id}</span><span className="neigh__n">{s}</span></button></li>
                ))}
              </ul>
            </div>
          )}
        </aside>
          </div>
          <p className="hint">Clic su una persona per selezionarla: i suoi legami compaiono nel riquadro sul grafo. Doppio clic per ingrandire; zoom con + e − o con Ctrl e la rotella; trascina per spostarti; clic sullo sfondo per togliere la selezione.</p>
        </div>
      </div>
      </div>

      <section className="block">
        <div className="block__head"><h2>Le persone della rete</h2><p>Con i filtri attuali, ordinate per forza dei legami (somma dei documenti condivisi). Clic su un nome per selezionarlo nel grafo.</p></div>
        <DataTable
          rows={hubs}
          filename="rete_persone"
          pageSize={15}
          initialSort={{ key: "s", desc: true }}
          columns={[
            { key: "nome", label: "Persona", get: ([id]) => data.P.get(id)?.nome ?? id, render: ([id]) => <button type="button" className="btn btn--ghost person-name" style={{ padding: 0 }} onClick={() => { select(id); window.scrollTo({ top: 0 }); }}>{data.P.get(id)?.nome ?? id}</button> },
            { key: "s", label: "Forza dei legami", get: ([, s]) => s, num: true },
            { key: "deg", label: "Persone legate", get: ([id]) => graph.adj.get(id)?.size ?? 0, num: true },
            { key: "gov", label: "Cariche di governo", get: ([id]) => (data.P.get(id)?.fonti?.some((f) => f === "ANZ" || f === "SAV") ? "Sì" : "No") },
            { key: "prof", label: "Profilo sociale", get: ([id]) => data.P.get(id)?.prof ?? null },
            { key: "anni", label: "Anni", get: ([id]) => span(data.P.get(id)?.a0, data.P.get(id)?.a1) },
          ]}
        />
      </section>
    </>
  );
}
