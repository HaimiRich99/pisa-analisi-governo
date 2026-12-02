import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Bars, Chart, collectCharts, HBars, HStack, Lines } from "../components/Chart";
import { DataTable } from "../components/DataTable";
import { Timeline } from "../components/Timeline";
import { Chips, Fact, FilterGroup, FilterPanel, Icon, PersonLink, Section, Select, YearRange } from "../components/ui";
import { useData, type Data } from "../data/store";
import type { Att } from "../data/types";
import {
  cohorts, concentration, crosstab, cumulativeByYear, inYears, recurrence, RECURRENCE_BINS, rolling, serviceCounts, UNIT_LABEL, type Unit,
} from "../lib/analytics";
import { downloadText, downloadZip } from "../lib/export";
import { countBy, dec, num, pct, span, topEntries } from "../lib/format";
import { RUOLI_ANZ, RUOLO_SLOT, ruoloLabel, seriesVar, type RuoloAnz } from "../lib/labels";
import { timelineFor } from "../lib/persona";
import { anzianatoReport } from "../lib/report";

const STEPS = [3, 6, 12, 18, 24, 30, 36, 42, 48, 54, 60, 90, 120, 150, 180];
const stepLabel = (s: number) => (s === 3 ? "6 mesi (3 consigli)" : `${s / 6} ${s === 6 ? "anno" : "anni"} (${s} consigli)`);

export function labelFor(data: Data, u: Unit, k: string) {
  if (u === "p") return data.P.get(k)?.nome ?? k;
  if (u === "fk") return data.F.get(k)?.nome ?? k;
  return k;
}

/* ---------- Stato condiviso tra i capitoli dell'Anzianato ---------- */
interface AnzState {
  range: [number, number]; setRange: (r: [number, number]) => void; yMin: number; yMax: number;
  roles: RuoloAnz[]; setRoles: (r: RuoloAnz[]) => void;
  unit: Unit; setUnit: (u: Unit) => void; step: number; setStep: (s: number) => void; block: number; setBlock: (b: number) => void;
  ft: Att[]; fr: Att[];
}
const AnzCtx = createContext<AnzState | null>(null);
export const useAnz = () => useContext(AnzCtx)!;

export function AnzProvider({ children }: { children: ReactNode }) {
  const data = useData();
  const ys = useMemo(() => data.anz.map((a) => a.y).filter((y): y is number => y != null), [data]);
  const yMin = Math.min(...ys), yMax = Math.max(...ys);
  const [range, setRange] = useState<[number, number]>([yMin, yMax]);
  const [roles, setRoles] = useState<RuoloAnz[]>(["priore", "anziano #1", "anziano #2"]);
  const [unit, setUnit] = useState<Unit>("p");
  const [step, setStep] = useState(3);
  const [block, setBlock] = useState(5);
  const ft = useMemo(() => inYears(data.anz, range[0], range[1]), [data, range]);
  const fr = useMemo(() => ft.filter((a) => a.r && (roles as string[]).includes(a.r)), [ft, roles]);
  return <AnzCtx.Provider value={{ range, setRange, yMin, yMax, roles, setRoles, unit, setUnit, step, setStep, block, setBlock, ft, fr }}>{children}</AnzCtx.Provider>;
}

export const DEFAULT_ROLES: RuoloAnz[] = ["priore", "anziano #1", "anziano #2"];

/** Filtri comuni ai capitoli dell'Anzianato: periodo e cariche; in fondo riepilogo e download. */
export function AnzFilters({ side }: { side?: boolean }) {
  const data = useData();
  const s = useAnz();
  const [busy, setBusy] = useState(false);
  const report = () => downloadText(`report_anzianato_${s.range[0]}-${s.range[1]}.md`, anzianatoReport(data, s));
  const zip = async () => {
    setBusy(true);
    try {
      const root = document.getElementById("contenuto")!;
      const charts = await collectCharts(root);
      await downloadZip(`anzianato_${s.range[0]}-${s.range[1]}.zip`, [{ name: "report.md", content: anzianatoReport(data, s) }, ...charts.map((c) => ({ name: `grafici/${c.name}`, content: c.content }))]);
    } finally { setBusy(false); }
  };
  const persone = new Set(s.fr.map((a) => a.p).filter(Boolean)).size;
  const active = Number(s.range[0] !== s.yMin || s.range[1] !== s.yMax) + Number(s.roles.join() !== DEFAULT_ROLES.join());
  return (
    <FilterPanel
      side={side}
      title="Che cosa contare"
      summary={<>{num(s.fr.length)} cariche di {num(persone)} persone</>}
      active={active}
      onReset={() => { s.setRange([s.yMin, s.yMax]); s.setRoles(DEFAULT_ROLES); }}
      actions={<>
        <button type="button" className="btn" onClick={report}><Icon name="download" /> Report (.md)</button>
        <button type="button" className="btn" onClick={zip} disabled={busy}><Icon name="download" /> {busy ? "Preparazione…" : "Report e grafici (ZIP)"}</button>
      </>}
    >
      <FilterGroup label="Periodo" hint="Vale per tutti i capitoli dell'Anzianato: cambiandolo si aggiornano testi, grafici e tabelle.">
        <YearRange label="Anni" min={s.yMin} max={s.yMax} value={s.range} onChange={s.setRange} />
      </FilterGroup>
      <FilterGroup label="Cariche da contare" wide hint="Il collegio vero e proprio è formato da priori e anziani; cancellieri e notai si possono aggiungere.">
        <Chips<RuoloAnz> label="" options={RUOLI_ANZ} value={s.roles} onChange={s.setRoles} render={ruoloLabel} colors={Object.fromEntries(RUOLI_ANZ.map((r) => [r, seriesVar(RUOLO_SLOT[r])]))} />
      </FilterGroup>
    </FilterPanel>
  );
}

export function AnzFacts() {
  const { fr } = useAnz();
  const k = useMemo(() => ({
    att: fr.length, persone: new Set(fr.map((a) => a.p).filter(Boolean)).size, nomi: new Set(fr.map((a) => a.nf).filter(Boolean)).size,
    fam: new Set(fr.map((a) => a.fk).filter(Boolean)).size, mandati: new Set(fr.map((a) => a.m)).size,
  }), [fr]);
  return (
    <div className="facts" style={{ marginBottom: "2rem" }}>
      <Fact v={num(k.att)} l="cariche ricoperte" />
      <Fact v={num(k.persone)} l={`persone, scritte in ${num(k.nomi)} modi diversi`} />
      <Fact v={num(k.fam)} l="famiglie" />
      <Fact v={num(k.mandati)} l="collegi bimestrali" />
    </div>
  );
}

export function AnzFamiglie() {
  const { fr, range } = useAnz();
  const data = useData();
  const famCounts = useMemo(() => topEntries(countBy(fr, (a) => a.fk)), [fr]);
  const [picked, setPicked] = useState<string[] | null>(null);
  const top20 = famCounts.slice(0, 20).map(([k]) => k);
  const top8 = (picked ?? famCounts.slice(0, 10).map(([k]) => k)).filter((k) => famCounts.some(([x]) => x === k)).slice(0, 12);
  const cum = useMemo(() => cumulativeByYear(fr, "fk", top8, range[0], range[1]), [fr, top8.join(), range]);
  const years = Array.from({ length: range[1] - range[0] + 1 }, (_, i) => range[0] + i);
  const [fam, setFam] = useState("");
  const selFam = fam || top8[0] || "";
  const famRows = useMemo(() => fr.filter((a) => a.fk === selFam).sort((a, b) => (a.m ?? 0) - (b.m ?? 0)), [fr, selFam]);
  const members = useMemo(() => topEntries(countBy(famRows, (a) => a.p)), [famRows]);
  const [pers, setPers] = useState("");
  const selP = members.some(([p]) => p === pers) ? pers : members[0]?.[0] ?? "";
  const tl = useMemo(() => timelineFor(data, famRows.filter((a) => a.p === selP)), [data, famRows, selP]);
  const byRole = topEntries(countBy(famRows, (a) => ruoloLabel(a.r)));
  const byQ = topEntries(countBy(famRows, (a) => a.q));
  const persRows = famRows.filter((a) => a.p === selP);
  const persMest = [...new Set(persRows.map((a) => a.prof).filter(Boolean))];
  const famName = (k: string) => data.F.get(k)?.nome ?? k;

  return (
    <>
      <FilterPanel summary={<><strong>{top8.length}</strong> famiglie nel grafico</>} active={picked ? 1 : 0} onReset={() => setPicked(null)}>
        <FilterGroup label="Famiglie da confrontare" wide hint="All'inizio ci sono le dieci più presenti nel periodo. Clic su un nome per toglierlo o aggiungerlo, fino a dodici. Il numero indica le cariche.">
          <Chips label="" options={top20} value={top8} onChange={(v) => setPicked(v.slice(-12))} render={famName} colors={Object.fromEntries(top8.map((k, i) => [k, seriesVar(i + 1)]))} counts={Object.fromEntries(famCounts.slice(0, 20))} />
        </FilterGroup>
      </FilterPanel>
      <Chart
        title="Ascesa delle famiglie"
        sub={`Cariche cumulate anno per anno, ${range[0]}–${range[1]}. Clic sulla legenda per nascondere una famiglia.`}
        legend={top8.map((k, i) => ({ label: data.F.get(k)?.nome ?? k, color: seriesVar(i + 1) }))}
        table={{ columns: ["Anno", ...top8.map((k) => data.F.get(k)?.nome ?? k)], rows: years.map((y, i) => [y, ...top8.map((k) => cum.get(k)![i])]) }}
      >
        <Lines x={years} xLabel={(v) => String(v)} height={380} series={top8.map((k, i) => ({ name: data.F.get(k)?.nome ?? k, color: seriesVar(i + 1), values: cum.get(k) ?? [] }))} />
      </Chart>
      <Section title="Una famiglia da vicino" desc="Scegli una casata: come si distribuiscono le sue cariche e chi le ha ricoperte, in ordine cronologico.">
        <div className="split">
          <div className="stack">
            <Select label="Famiglia" value={selFam} onChange={(v) => { setFam(v); setPers(""); }} options={famCounts.slice(0, 300).map(([k, n]) => ({ value: k, label: `${famName(k)} (${n})` }))} />
            <DataTable
              rows={famRows}
              filename={`anzianato_${selFam}_cronologia`}
              pageSize={12}
              searchable={false}
              columns={[
                { key: "m", label: "Mandato", get: (a) => a.m ?? null, num: true },
                { key: "when", label: "Bimestre", get: (a) => `${a.mesi ?? ""} ${a.anno ?? ""}`.trim() },
                { key: "p", label: "Persona", get: (a) => data.P.get(a.p ?? "")?.nome ?? a.nf ?? null, render: (a) => <PersonLink id={a.p} name={a.p ? undefined : a.nf} /> },
                { key: "r", label: "Carica", get: (a) => ruoloLabel(a.r) },
                { key: "q", label: "Quartiere", get: (a) => a.q ?? null },
                { key: "prof", label: "Mestiere", get: (a) => a.prof ?? null },
              ]}
            />
          </div>
          <aside className="panel stack">
            <div className="facts">
              <Fact v={num(famRows.length)} l="cariche" />
              <Fact v={num(members.length)} l="persone" />
            </div>
            <div>
              <h4>Per carica</h4>
              {byRole.map(([r, n]) => <div key={r} className="row" style={{ justifyContent: "space-between" }}><span>{r}</span><span className="num muted">{n} ({pct((n / famRows.length) * 100)})</span></div>)}
            </div>
            <div>
              <h4>Per quartiere</h4>
              {byQ.map(([q, n]) => <div key={q} className="row" style={{ justifyContent: "space-between" }}><span>{q}</span><span className="num muted">{n} ({pct((n / famRows.length) * 100)})</span></div>)}
            </div>
            <p><Link to={`/famiglia/${encodeURIComponent(selFam)}`}>Scheda completa della famiglia {famName(selFam)}</Link></p>
          </aside>
        </div>
      </Section>
      {members.length > 0 && (
        <Section title="Un esponente nel dettaglio" desc="Le sue cariche nell'Anzianato nel periodo scelto. La scheda persona mostra anche le altre fonti.">
          <div className="stack">
            <Select label="Persona" value={selP} onChange={setPers} options={members.map(([p, n]) => ({ value: p, label: `${data.P.get(p)?.nome ?? p} (${n})` }))} />
            <p className="muted">Mestiere: {persMest.length ? persMest.join(", ") : "non indicato"}. <Link to={`/persona/${encodeURIComponent(selP)}`}>Apri la scheda completa</Link></p>
            <div className="panel"><Timeline items={tl.items} lanes={tl.lanes} range={[range[0] - 1, range[1] + 1]} /></div>
            <DataTable rows={persRows} searchable={false} filename={`anzianato_${selP}`} pageSize={10} columns={[
              { key: "when", label: "Bimestre", get: (a) => `${a.mesi ?? ""} ${a.anno ?? ""}`.trim() },
              { key: "r", label: "Carica", get: (a) => ruoloLabel(a.r) },
              { key: "q", label: "Quartiere", get: (a) => a.q ?? null },
              { key: "nf", label: "Nome nella fonte", get: (a) => a.nf ?? null },
            ]} />
          </div>
        </Section>
      )}
      <details className="more">
        <summary>Tutte le famiglie del periodo ({num(famCounts.length)})</summary>
        <DataTable
          rows={famCounts}
          filename="anzianato_famiglie"
          initialSort={{ key: "n", desc: true }}
          columns={[
            { key: "fam", label: "Famiglia", get: ([k]) => famName(k), render: ([k]) => <Link to={`/famiglia/${encodeURIComponent(k)}`}>{famName(k)}</Link> },
            { key: "n", label: "Cariche", get: ([, n]) => n, num: true },
            { key: "p", label: "Persone", get: ([k]) => new Set(fr.filter((a) => a.fk === k).map((a) => a.p)).size, num: true },
            { key: "pri", label: "Priori", get: ([k]) => fr.filter((a) => a.fk === k && a.r === "priore").length, num: true },
          ]}
        />
      </details>
    </>
  );
}

export function AnzProfessioni() {
  const { fr } = useAnz();
  const profCounts = useMemo(() => topEntries(countBy(fr, (a) => a.prof)), [fr]);
  const top10 = profCounts.slice(0, 10).map(([k]) => k);
  const ct = useMemo(() => crosstab(fr, (a) => a.prof, (a) => a.r), [fr]);
  const roles = RUOLI_ANZ.filter((r) => fr.some((a) => a.r === r));
  const ident = fr.filter((a) => a.prof).length;
  const settori = topEntries(countBy(fr, (a) => a.sett));
  const [tuttiSettori, setTuttiSettori] = useState(false);
  const profili = (["priore", "anziano #1", "anziano #2"] as const).filter((r) => roles.includes(r)).map((r) => {
    const xs = fr.filter((a) => a.r === r);
    const id = xs.filter((a) => a.prof).length;
    return { r, n: xs.length, id, top: topEntries(countBy(xs, (a) => a.prof)).slice(0, 3) };
  });
  const SETT = 7;
  const settShown = tuttiSettori ? settori : settori.slice(0, SETT);
  return (
    <>
      <section className="panel profili" aria-label="Mestieri per carica">
        <div className="profili__lead">
          <Fact big v={pct(fr.length ? (ident / fr.length) * 100 : 0)} l={`delle cariche ha un mestiere indicato (${num(ident)} su ${num(fr.length)})`} />
        </div>
        {profili.map((t) => (
          <div key={t.r} className="profili__col">
            <h3>{ruoloLabel(t.r)}{t.r === "anziano #2" && <span className="profili__note">il seggio delle Arti</span>}</h3>
            <span className="small muted">mestiere indicato in {pct(t.n ? (t.id / t.n) * 100 : 0)} dei casi</span>
            <ol className="minibars">
              {t.top.map(([p, n]) => (
                <li key={p}>
                  <span className="minibars__label" title={p}>{p}</span>
                  <span className="minibars__val">{pct(t.id ? (n / t.id) * 100 : 0)}</span>
                  <span className="minibars__track"><span style={{ width: `${t.id ? (n / t.top[0][1]) * 100 : 0}%`, background: seriesVar(RUOLO_SLOT[t.r]) }} /></span>
                </li>
              ))}
            </ol>
          </div>
        ))}
      </section>
      <p className="hint" style={{ marginTop: "0.5rem" }}>Per ogni carica i tre mestieri più frequenti, in percentuale sulle cariche con mestiere indicato.</p>

      <div className="block">
        <Chart
          title="I dieci mestieri più frequenti, per carica"
          sub="Grafie latine e volgari riunite con il glossario del ricercatore (Vinaio e Vinarius contano insieme)"
          legend={roles.map((r) => ({ label: ruoloLabel(r), color: seriesVar(RUOLO_SLOT[r]) }))}
          table={{ columns: ["Mestiere", ...roles.map(ruoloLabel), "Totale"], rows: profCounts.slice(0, 30).map(([p, n]) => [p, ...roles.map((r) => ct.get(p)?.get(r) ?? 0), n]) }}
        >
          <HStack labels={top10} series={roles.map((r) => ({ name: ruoloLabel(r), color: seriesVar(RUOLO_SLOT[r]), values: top10.map((p) => ct.get(p)?.get(r) ?? 0) }))} />
        </Chart>
      </div>

      <div className="block">
        <Chart
          title="Settori professionali"
          sub={`I mestieri raggruppati per settore. ${num(fr.filter((a) => a.sett).length)} cariche hanno un mestiere presente nel glossario; gli altri restano con la grafia della fonte.`}
          table={{ columns: ["Settore", "Cariche"], rows: settori }}
          actions={settori.length > SETT && (
            <button type="button" className="btn btn--ghost" onClick={() => setTuttiSettori((x) => !x)}>{tuttiSettori ? `Solo i primi ${SETT}` : `Mostra tutti (${settori.length})`}</button>
          )}
        >
          <HBars labels={settShown.map(([s]) => s)} values={settShown.map(([, n]) => n)} color="var(--data)" />
        </Chart>
      </div>
    </>
  );
}

export function AnzCariche() {
  const { fr } = useAnz();
  const data = useData();
  const top = topEntries(countBy(fr, (a) => a.fk)).slice(0, 10).map(([k]) => k);
  const ct = useMemo(() => crosstab(fr, (a) => a.fk, (a) => a.r), [fr]);
  const roles = RUOLI_ANZ.filter((r) => fr.some((a) => a.r === r));
  const names = top.map((k) => data.F.get(k)?.nome ?? k);
  return (
    <>
      <Chart
        title="Come si distribuiscono le cariche nelle dieci famiglie principali"
        legend={roles.map((r) => ({ label: ruoloLabel(r), color: seriesVar(RUOLO_SLOT[r]) }))}
        table={{ columns: ["Famiglia", ...roles.map(ruoloLabel)], rows: top.map((k, i) => [names[i], ...roles.map((r) => ct.get(k)?.get(r) ?? 0)]) }}
      >
        <Bars height={400} categories={names} series={roles.map((r) => ({ name: ruoloLabel(r), color: seriesVar(RUOLO_SLOT[r]), values: top.map((k) => ct.get(k)?.get(r) ?? 0) }))} />
      </Chart>
      <Section title="Quartieri e cariche" desc="Quante cariche esprime ciascun quartiere, per ruolo.">
        <DataTable
          rows={topEntries(countBy(fr, (a) => a.q))}
          searchable={false}
          filename="anzianato_quartieri"
          columns={[
            { key: "q", label: "Quartiere", get: ([q]) => q },
            ...roles.map((r) => ({ key: r, label: ruoloLabel(r), get: ([q]: [string, number]) => fr.filter((a) => a.q === q && a.r === r).length, num: true })),
            { key: "n", label: "Totale", get: ([, n]) => n, num: true },
            { key: "p", label: "Persone diverse", get: ([q]) => new Set(fr.filter((a) => a.q === q).map((a) => a.p)).size, num: true },
          ]}
        />
      </Section>
    </>
  );
}

type Sub = "rolling" | "coorti" | "ricorrenza" | "concentrazione";
const METODO_HINT: Record<Sub, string> = {
  rolling: "Quanti soggetti di un consiglio sono nuovi rispetto a quello di un certo tempo prima.",
  coorti: "Divide il periodo in finestre di anni e misura quanti volti nuovi ha ogni finestra rispetto alla precedente.",
  ricorrenza: "Quante volte gli stessi soggetti tornano in carica nel periodo.",
  concentrazione: "Quanto le cariche si concentrano in poche mani (indice di Gini e curva di Lorenz).",
};

export function AnzRicambio() {
  const { ft, roles, range, unit, setUnit, step, setStep, block, setBlock } = useAnz();
  const data = useData();
  const [sub, setSub] = useState<Sub>("rolling");
  const nav = useNavigate();
  const u = UNIT_LABEL[unit];
  const L = (k: string) => labelFor(data, unit, k);
  const roll = useMemo(() => (sub === "rolling" ? rolling(data.anz, ft, roles, step, unit) : null), [sub, data, ft, roles, step, unit]);
  const coh = useMemo(() => (sub === "coorti" ? cohorts(ft, roles, unit, range[0], range[1], block) : null), [sub, ft, roles, unit, range, block]);
  const sc = useMemo(() => serviceCounts(ft, roles, unit), [ft, roles, unit]);
  const rec = useMemo(() => recurrence(sc), [sc]);
  const con = useMemo(() => concentration(sc), [sc]);
  const mLabel = (m: number) => {
    const d = data.D.get(`ANZ-${m}`);
    return d ? `${m}. ${d.data}` : `Mandato ${m}`;
  };

  return (
    <>
      <FilterPanel>
        <FilterGroup label="Metodo" wide hint={METODO_HINT[sub]}>
          <span className="segmented" role="group" aria-label="Metodo di misura">
            {([["rolling", "Consiglio dopo consiglio"], ["coorti", "Finestre di anni"], ["ricorrenza", "Ritorni al potere"], ["concentrazione", "Concentrazione"]] as [Sub, string][]).map(([id, l]) => (
              <button key={id} type="button" aria-pressed={sub === id} onClick={() => setSub(id)}>{l}</button>
            ))}
          </span>
        </FilterGroup>
        <FilterGroup label="Chi conta come soggetto" hint="Persona (ID) riunisce le varianti di nome; le altre unità misurano il ricambio di grafie, famiglie o quartieri.">
          <Select<Unit> label="" value={unit} onChange={setUnit} options={(["p", "nf", "fk", "q"] as Unit[]).map((x) => ({ value: x, label: UNIT_LABEL[x].label }))} />
        </FilterGroup>
        {sub === "rolling" && (
          <FilterGroup label="Distanza tra i consigli confrontati" hint="Ogni consiglio dura due mesi: 3 consigli sono sei mesi.">
            <Select label="" value={String(step)} onChange={(v) => setStep(+v)} options={STEPS.map((x) => ({ value: String(x), label: stepLabel(x) }))} />
          </FilterGroup>
        )}
        {sub === "coorti" && (
          <FilterGroup label={`Ampiezza delle finestre: ${block} anni`} hint="Si confronta ogni finestra con la precedente.">
            <input type="range" min={2} max={10} value={block} onChange={(e) => setBlock(+e.target.value)} aria-label="Ampiezza delle finestre in anni" />
          </FilterGroup>
        )}
      </FilterPanel>
      {unit === "nf" && <p className="note" style={{ marginBottom: "1rem" }}>Con "nome come nella fonte" ogni grafia conta come un soggetto diverso: è il calcolo della vecchia app. Confrontalo con "Persona (ID)" per vedere quanto le varianti gonfiavano il ricambio.</p>}

      {sub === "rolling" && roll && (
        <>
          <p className="warn" style={{ marginBottom: "1rem" }}>
            Tra un consiglio e il successivo il ricambio resta vicino al 100% per il divieto di rielezione immediata (contumacia) e per i pochi seggi
            rispetto agli eleggibili. Per le dinamiche di medio periodo usa un intervallo più lungo o le finestre di anni.
          </p>
          <div className="panel">
            <div className="facts">
              <Fact v={pct(roll.avgTurnover)} l={`ricambio medio (${u.plural} nuovi rispetto a ${stepLabel(step).split(" (")[0]} prima)`} />
              <Fact v={roll.avgSteps == null ? "–" : `${dec(roll.avgSteps, 1)} consigli`} l={roll.avgSteps == null ? "ricambio completo mai raggiunto" : `per un ricambio completo, circa ${dec(roll.avgSteps * 2, 0)} mesi`} />
              <Fact v={pct(roll.pctOverlapStart)} l={`del primo consiglio presente anche nell'ultimo (${roll.shared.size})`} />
            </div>
          </div>
          <div className="section">
            <Chart
              title="Ricambio consiglio per consiglio"
              sub={`Quota di ${u.plural} nuovi in ogni consiglio rispetto a quello di ${stepLabel(step).split(" (")[0]} prima`}
              table={{ columns: ["Consiglio", "Ricambio %"], rows: roll.series.map((s) => [mLabel(s.mandato), Math.round(s.ricambio * 10) / 10]) }}
            >
              <Lines x={roll.series.map((s) => s.mandato)} xLabel={(v) => mLabel(Number(v))} yMax={100} ySuffix="%" series={[{ name: "Ricambio", color: "var(--series-1)", values: roll.series.map((s) => s.ricambio) }]} />
            </Chart>
          </div>
          <div className="grid-2 section">
            <Chart
              title={`Le dieci ${u.plural === "persone" ? "persone" : u.plural} più presenti`}
              table={{ columns: [u.singular, "Cariche"], rows: roll.top.slice(0, 30).map(([k, n]) => [L(k), n]) }}
            >
              <HBars labels={roll.top.slice(0, 10).map(([k]) => L(k))} values={roll.top.slice(0, 10).map(([, n]) => n)} onClick={unit === "p" ? (i) => nav(`/persona/${encodeURIComponent(roll.top[i][0])}`) : undefined} />
            </Chart>
            <div className="stack">
              <div className="panel stack" style={{ gap: "0.4rem" }}>
                <h4>Primo consiglio: {mLabel(roll.startMandate)}</h4>
                <p className="small">{[...roll.start].map(L).join(", ") || "Nessuno"}</p>
              </div>
              <div className="panel stack" style={{ gap: "0.4rem" }}>
                <h4>Ultimo consiglio: {mLabel(roll.endMandate)}</h4>
                <p className="small">{[...roll.end].map(L).join(", ") || "Nessuno"}</p>
              </div>
              <div className="panel stack" style={{ gap: "0.4rem" }}>
                <h4>In entrambi</h4>
                <p className="small">{[...roll.shared].map(L).join(", ") || "Nessuno"}</p>
              </div>
            </div>
          </div>
        </>
      )}

      {sub === "coorti" && coh && (
        <>
          {coh.pairs.length === 0 ? <p className="warn">Il periodo è troppo breve per due finestre successive di {block} anni: allarga il periodo in alto.</p> : (
            <div className="split">
              <Chart
                title={`Ricambio tra finestre di ${block} anni`}
                sub={`Quota di ${u.plural} della finestra mai apparse nella precedente`}
                table={{ columns: ["Confronto", "Ricambio %"], rows: coh.pairs.map((p) => [p.label, Math.round(p.ricambio * 10) / 10]) }}
              >
                <Lines x={coh.pairs.map((p) => p.label)} yMax={100} ySuffix="%" markers series={[{ name: "Ricambio", color: "var(--series-1)", values: coh.pairs.map((p) => p.ricambio) }]} />
              </Chart>
              <div className="panel stack">
                <Fact big v={pct(coh.avg)} l="ricambio medio tra finestre" />
                <p className="small">
                  Passando da una finestra di {block} anni alla successiva, circa il {pct(coh.avg)} dei soggetti è nuovo; il {pct(100 - (coh.avg ?? 0))} è
                  continuità, cioè persone già attive nella finestra precedente. Se questo valore è molto più basso del ricambio consiglio per consiglio,
                  il governo era in mano a un nucleo stabile che si alternava nei seggi.
                </p>
              </div>
            </div>
          )}
        </>
      )}

      {sub === "ricorrenza" && (
        <div className="split">
          <div className="stack">
            <Chart
              title={`Quante volte ${u.plural === "persone" ? "le persone tornano" : `i soggetti (${u.plural}) tornano`} in carica`}
              sub={`${range[0]}–${range[1]}`}
              table={{ columns: ["Frequenza", u.plural], rows: RECURRENCE_BINS.map((b, i) => [b, rec.bins[i]]) }}
            >
              <Bars categories={RECURRENCE_BINS} showValues series={[{ name: u.plural, color: "var(--series-1)", values: rec.bins }]} />
            </Chart>
            <DataTable rows={sc.slice(0, 100)} filename="ricorrenza" searchable={false} pageSize={10} columns={[{ key: "k", label: u.singular, get: ([k]) => L(k), render: ([k]) => (unit === "p" ? <PersonLink id={k} /> : L(k)) }, { key: "n", label: "Cariche", get: ([, n]) => n, num: true }]} />
          </div>
          <div className="panel stack">
            <Fact big v={pct(rec.rate)} l={`delle ${num(rec.unique)} ${u.plural} ha ricoperto più di una carica`} />
            <p className="small">Se le classi "3-4 volte" e "5+ volte" sono popolate, esiste un ceto politico professionale che aggira il divieto di rielezione tornando in carica appena scade la contumacia.</p>
          </div>
        </div>
      )}

      {sub === "concentrazione" && (
        <div className="split">
          <Chart
            title="Curva di concentrazione delle cariche"
            sub={`Quota cumulata di cariche detenuta dal x% più attivo delle ${u.plural}`}
            table={{ columns: [`% ${u.plural}`, "% cariche"], rows: con.lorenz.filter((_, i) => i % Math.max(1, Math.floor(con.lorenz.length / 40)) === 0).map((p) => [Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10]) }}
          >
            <Lines height={380} x={con.lorenz.map((p) => p.x)} xSuffix="%" xLabel={(v) => `il ${Number(v).toLocaleString("it-IT", { maximumFractionDigits: 1 })}% più attivo detiene`} yMax={100} ySuffix="%" fill diagonal series={[{ name: "Cariche", color: "var(--series-1)", values: con.lorenz.map((p) => p.y) }]} />
          </Chart>
          <div className="panel stack">
            <Fact big v={dec(con.gini, 3)} l="indice di Gini (0 = rotazione perfetta, 1 = monopolio)" />
            <Fact v={pct(con.top10Share)} l={`delle cariche al 10% più attivo delle ${u.plural}`} />
          </div>
        </div>
      )}
    </>
  );
}

export function AnzClassifiche() {
  const { fr } = useAnz();
  const data = useData();
  const [unit, setUnit] = useState<Unit>("p");
  const [n, setN] = useState(20);
  const nav = useNavigate();
  const counts = useMemo(() => serviceCounts(fr, null, unit), [fr, unit]);
  const top = counts.slice(0, n);
  const L = (k: string) => labelFor(data, unit, k);
  return (
    <>
      <FilterPanel summary={<><strong>{num(counts.length)}</strong> {UNIT_LABEL[unit].plural} in classifica</>}>
        <FilterGroup label="Classifica per" hint="Persona conta gli individui identificati; nome come nella fonte conta le grafie.">
          <Select<Unit> label="" value={unit} onChange={setUnit} options={(["p", "nf", "fk", "q", "prof", "sett"] as Unit[]).map((x) => ({ value: x, label: UNIT_LABEL[x].label }))} />
        </FilterGroup>
        <FilterGroup label={`Posizioni nel grafico: ${n}`} hint="La tabella accanto le elenca tutte.">
          <input type="range" min={5} max={100} step={5} value={n} onChange={(e) => setN(+e.target.value)} aria-label="Numero di posizioni" />
        </FilterGroup>
      </FilterPanel>
      <div className="grid-2">
        <Chart
          title={`Prime ${Math.min(n, top.length)} posizioni: ${UNIT_LABEL[unit].label.toLowerCase()}`}
          table={{ columns: [UNIT_LABEL[unit].singular, "Cariche"], rows: top.map(([k, c]) => [L(k), c]) }}
          hint={unit === "p" ? "Clic su una barra per aprire la scheda della persona." : undefined}
        >
          <HBars labels={top.map(([k]) => L(k))} values={top.map(([, c]) => c)} onClick={unit === "p" ? (i) => nav(`/persona/${encodeURIComponent(top[i][0])}`) : undefined} />
        </Chart>
        <DataTable
          rows={counts.map(([k, c], i) => ({ k, c, pos: i + 1 }))}
          filename={`classifica_${unit}`}
          pageSize={20}
          columns={[
            { key: "pos", label: "#", get: (r) => r.pos, num: true },
            { key: "k", label: UNIT_LABEL[unit].singular, get: (r) => L(r.k), render: (r) => (unit === "p" ? <PersonLink id={r.k} /> : unit === "fk" ? <Link to={`/famiglia/${encodeURIComponent(r.k)}`}>{L(r.k)}</Link> : L(r.k)) },
            { key: "c", label: "Cariche", get: (r) => r.c, num: true },
            ...(unit === "p" ? [{ key: "anni", label: "Anni", get: (r: { k: string }) => span(data.P.get(r.k)?.a0, data.P.get(r.k)?.a1) }] : []),
          ]}
        />
      </div>
    </>
  );
}
