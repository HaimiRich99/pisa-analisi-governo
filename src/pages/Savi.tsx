import { createContext, Fragment, useContext, useMemo, useState, type ReactNode } from "react";
import { Bars, Chart, collectCharts, HBars, Heat } from "../components/Chart";
import { DataTable } from "../components/DataTable";
import { Chips, Fact, FilterGroup, FilterPanel, Icon, PersonLink, Section, Select, YearRange } from "../components/ui";
import { useData } from "../data/store";
import { computeCircles, defaultWindow, isNobile, saviYears } from "../lib/circles";
import { downloadText, downloadZip } from "../lib/export";
import { countBy, num, pct, span, topEntries } from "../lib/format";
import { CERCHI, CERCHIO_DESCR, CERCHIO_NOME, QUARTIERE_SLOT, QUARTIERI, seriesVar, type Cerchio } from "../lib/labels";
import { saviReport } from "../lib/report";

const ORD = (c: Cerchio) => `var(--ord-${CERCHI.indexOf(c)})`;

/* ---------- Stato condiviso tra i capitoli dei Savi ---------- */
function useSaviState() {
  const data = useData();
  const allYears = useMemo(() => saviYears(data), [data]);
  const [years, setYears] = useState<string[]>(allYears.map(String));
  const ys = useMemo(() => years.map(Number).sort((a, b) => a - b), [years]);
  const [win, setWin] = useState<[number, number]>(() => defaultWindow(allYears));
  const res = useMemo(() => computeCircles(data, ys, win), [data, ys, win]);
  const sedute = useMemo(() => {
    const per = new Map<number, { datate: Set<string>; att: number; persone: Set<string> }>();
    for (const a of data.sav) {
      if (a.y == null || !ys.includes(a.y)) continue;
      const e = per.get(a.y) ?? per.set(a.y, { datate: new Set(), att: 0, persone: new Set() }).get(a.y)!;
      e.att++;
      if (a.p) e.persone.add(a.p);
      if (a.d && !a.d.endsWith("-nd")) e.datate.add(a.d);
    }
    return [...per.entries()].sort((a, b) => a[0] - b[0]);
  }, [data, ys]);
  const assidui = useMemo(() => {
    const m = new Map<string, { n: number; anni: Set<number> }>();
    for (const a of data.sav) {
      if (!a.p || a.y == null || !ys.includes(a.y)) continue;
      const e = m.get(a.p) ?? m.set(a.p, { n: 0, anni: new Set() }).get(a.p)!;
      e.n++;
      e.anni.add(a.y);
    }
    return [...m.entries()].sort((a, b) => b[1].n - a[1].n);
  }, [data, ys]);
  return { allYears, years, setYears, ys, win, setWin, res, sedute, assidui };
}
const SaviCtx = createContext<ReturnType<typeof useSaviState> | null>(null);
export const useSavi = () => useContext(SaviCtx)!;
export function SaviProvider({ children }: { children: ReactNode }) {
  return <SaviCtx.Provider value={useSaviState()}>{children}</SaviCtx.Provider>;
}

export function SaviFilters({ side }: { side?: boolean }) {
  const data = useData();
  const s = useSavi();
  const [busy, setBusy] = useState(false);
  const anzYears = useMemo(() => data.anz.map((a) => a.y!).filter(Boolean), [data]);
  const def = useMemo(() => defaultWindow(s.allYears), [s.allYears]);
  const zip = async () => {
    setBusy(true);
    try {
      const charts = await collectCharts(document.getElementById("contenuto")!);
      await downloadZip("savi_cerchi.zip", [{ name: "report.md", content: saviReport(data, s.ys, s.win) }, ...charts.map((c) => ({ name: `grafici/${c.name}`, content: c.content }))]);
    } finally { setBusy(false); }
  };
  const active = Number(s.years.length !== s.allYears.length) + Number(s.win[0] !== def[0] || s.win[1] !== def[1]);
  return (
    <FilterPanel
      side={side}
      title="Che cosa confrontare"
      summary={<>{num(s.res.savi.size)} Savi e {num(s.res.anziani.size)} Anziani</>}
      active={active}
      onReset={() => { s.setYears(s.allYears.map(String)); s.setWin(def); }}
      actions={<>
        <button type="button" className="btn" onClick={() => downloadText("report_savi.md", saviReport(data, s.ys, s.win))}><Icon name="download" /> Report (.md)</button>
        <button type="button" className="btn" onClick={zip} disabled={busy}><Icon name="download" /> {busy ? "Preparazione…" : "Report e grafici (ZIP)"}</button>
      </>}
    >
      <FilterGroup label="Commissioni dei Savi" wide hint="Gli anni in cui si riunirono le commissioni; il numero indica le presenze. Togli un anno per escluderlo.">
        <Chips label="" options={s.allYears.map(String)} value={s.years} onChange={(v) => v.length && s.setYears(v)} counts={Object.fromEntries(s.sedute.map(([y, e]) => [String(y), e.att]))} />
      </FilterGroup>
      <FilterGroup label="Anziani da confrontare" hint="Gli Anziani in carica in questi anni. Di default dal decennio della prima commissione alla fine del decennio dell'ultima, come nella versione precedente.">
        <YearRange label="Anni" min={Math.min(...anzYears)} max={Math.max(...anzYears) + 10} value={s.win} onChange={s.setWin} />
      </FilterGroup>
    </FilterPanel>
  );
}

export function SaviCerchi() {
  const data = useData();
  const { res, win, ys } = useSavi();
  const [sel, setSel] = useState<Cerchio>("C2");
  const quartiereOf = (p: string) => data.P.get(p)?.q ?? "Non indicato";
  const qs = [...QUARTIERI, "Non indicato"];
  const qColor = (q: string) => (q === "Non indicato" ? "var(--muted-mark)" : seriesVar(QUARTIERE_SLOT[q]));
  return (
    <>
      <div className="facts" style={{ marginBottom: "2rem" }}>
        {CERCHI.map((c) => (
          <button key={c} type="button" className="fact fact--card" aria-pressed={sel === c} onClick={() => setSel(c)} title={CERCHIO_DESCR[c]}>
            <span className="fact__v"><span className="tag__dot" style={{ background: ORD(c), width: 12, height: 12, display: "inline-block", marginRight: 8, verticalAlign: "middle" }} />{num(res.cerchi[c].length)}</span>
            <span className="fact__l">{c}: {CERCHIO_NOME[c]}</span>
          </button>
        ))}
      </div>
      <div className="grid-2">
        <Chart
          hint="Clic su una barra o su una scheda qui sopra per vedere i membri del cerchio."
          title="Quante persone in ogni cerchio"
          table={{ columns: ["Cerchio", "Descrizione", "Persone"], rows: CERCHI.map((c) => [c, CERCHIO_NOME[c], res.cerchi[c].length]) }}
        >
          <Bars categories={CERCHI.map((c) => `${c}`)} showValues series={CERCHI.map((c, i) => ({ name: CERCHIO_NOME[c], color: ORD(c), values: CERCHI.map((_, j) => (i === j ? res.cerchi[c].length : 0)) }))} onClick={(i) => setSel(CERCHI[i])} />
        </Chart>
        <Chart
          title="Da quali quartieri vengono"
          sub="Quartiere di origine dell'ID"
          legend={qs.map((q) => ({ label: q, color: qColor(q) }))}
          table={{ columns: ["Cerchio", ...qs], rows: CERCHI.map((c) => [c, ...qs.map((q) => res.cerchi[c].filter((p) => quartiereOf(p) === q).length)]) }}
        >
          <Bars categories={[...CERCHI]} series={qs.map((q) => ({ name: q, color: qColor(q), values: CERCHI.map((c) => res.cerchi[c].filter((p) => quartiereOf(p) === q).length) }))} />
        </Chart>
      </div>
      <dl className="kv section" style={{ marginTop: "1.5rem" }}>
        {CERCHI.map((c) => <Fragment key={c}><dt><span className="tag"><span className="tag__dot" style={{ background: ORD(c) }} />{c}</span></dt><dd>{CERCHIO_DESCR[c]}</dd></Fragment>)}
      </dl>

      <Section title={`Chi c'è nel cerchio ${sel}`} desc={CERCHIO_DESCR[sel]} actions={<Select<Cerchio> label="Cerchio" value={sel} onChange={setSel} options={CERCHI.map((c) => ({ value: c, label: `${c}: ${CERCHIO_NOME[c]} (${res.cerchi[c].length})` }))} />}>
        <div className="split">
          <DataTable
            rows={res.cerchi[sel].map((id) => data.P.get(id)!).filter(Boolean)}
            filename={`cerchio_${sel}`}
            initialSort={{ key: "n", desc: true }}
            pageSize={15}
            columns={[
              { key: "nome", label: "Persona", get: (p) => p.nome ?? p.id, render: (p) => <PersonLink id={p.id} /> },
              { key: "fam", label: "Famiglia", get: (p) => p.fam ?? null },
              { key: "q", label: "Quartiere", get: (p) => p.q ?? null },
              { key: "nob", label: "Nobile", get: (p) => (isNobile(data, p.id) ? "Sì" : "No") },
              { key: "sav", label: "Presenze nei Savi", get: (p) => (data.attByP.get(p.id) ?? []).filter((a) => a.f === "SAV" && a.y != null && ys.includes(a.y)).length, num: true },
              { key: "anz", label: "Cariche negli Anziani", get: (p) => (data.attByP.get(p.id) ?? []).filter((a) => a.f === "ANZ" && a.y != null && a.y >= win[0] && a.y <= win[1]).length, num: true },
              { key: "n", label: "Attestazioni totali", get: (p) => p.n, num: true },
            ]}
          />
          {(() => {
            const fams = topEntries(countBy(res.cerchi[sel], (p) => data.P.get(p)?.fam)).slice(0, 12);
            return fams.length ? (
              <Chart title={`Famiglie dominanti in ${sel}`} table={{ columns: ["Famiglia", "Persone"], rows: fams }}>
                <HBars labels={fams.map(([f]) => f)} values={fams.map(([, n]) => n)} color={ORD(sel)} />
              </Chart>
            ) : <p className="muted">Nessuna famiglia indicata.</p>;
          })()}
        </div>
      </Section>
    </>
  );
}

export function SaviCommissioni() {
  const data = useData();
  const { sedute, assidui, res } = useSavi();
  const continuita = useMemo(() => sedute.map(([, ea], i) => sedute.map(([, eb], j) => (i === j || !ea.persone.size ? null : ([...ea.persone].filter((p) => eb.persone.has(p)).length / ea.persone.size) * 100))), [sedute]);
  return (
    <>
      <div className="facts" style={{ marginBottom: "2rem" }}>
        <Fact v={pct(assidui.length ? (assidui.filter(([, e]) => e.anni.size > 1).length / assidui.length) * 100 : 0)} l="dei Savi siede in più di una commissione" />
        <Fact v={num(assidui.filter(([, e]) => e.anni.size >= 4).length)} l="Savi presenti in quattro o più commissioni" />
        <Fact v={num(sedute.reduce((s, [, e]) => s + e.datate.size, 0))} l="sedute con data" />
      </div>
      <div className="grid-2">
        <Chart
          title="Presenze per commissione"
          legend={[{ label: "Presenze", color: "var(--series-1)" }, { label: "Sedute datate", color: "var(--series-2)" }]}
          table={{ columns: ["Anno", "Presenze", "Sedute datate", "Persone"], rows: sedute.map(([y, e]) => [y, e.att, e.datate.size, e.persone.size]) }}
        >
          <Bars stacked={false} categories={sedute.map(([y]) => String(y))} series={[
            { name: "Presenze", color: "var(--series-1)", values: sedute.map(([, e]) => e.att) },
            { name: "Sedute datate", color: "var(--series-2)", values: sedute.map(([, e]) => e.datate.size) },
          ]} />
        </Chart>
        <Chart
          title="Chi torna da una commissione all'altra"
          sub="Per ogni riga, la quota dei Savi di quell'anno presenti anche nell'anno della colonna"
          table={{ columns: ["Anno", ...sedute.map(([y]) => String(y))], rows: sedute.map(([y], i) => [y, ...continuita[i].map((v) => (v == null ? "–" : `${Math.round(v)}%`))]) }}
        >
          <Heat rows={sedute.map(([y]) => String(y))} cols={sedute.map(([y]) => String(y))} z={continuita} />
        </Chart>
      </div>
      <Section title="I Savi più assidui">
        <DataTable
          rows={assidui}
          filename="savi_assiduita"
          pageSize={15}
          columns={[
            { key: "nome", label: "Persona", get: ([p]) => data.P.get(p)?.nome ?? p, render: ([p]) => <PersonLink id={p} /> },
            { key: "fam", label: "Famiglia", get: ([p]) => data.P.get(p)?.fam ?? null },
            { key: "n", label: "Presenze", get: ([, e]) => e.n, num: true },
            { key: "anni", label: "Commissioni", get: ([, e]) => [...e.anni].sort().join(", ") },
            { key: "ncom", label: "N. commissioni", get: ([, e]) => e.anni.size, num: true },
            { key: "cer", label: "Cerchio", get: ([p]) => res.cerchioOf.get(p) ?? "fuori" },
            { key: "att", label: "Attività", get: ([p]) => span(data.P.get(p)?.a0, data.P.get(p)?.a1) },
          ]}
        />
      </Section>
    </>
  );
}
