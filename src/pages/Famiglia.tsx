import { useMemo } from "react";
import { Link, useParams } from "react-router-dom";
import { Bars, Chart } from "../components/Chart";
import { DataTable } from "../components/DataTable";
import { Block, Fact, FonteTag, PersonLink } from "../components/ui";
import { useData } from "../data/store";
import type { Fonte } from "../data/types";
import { num, span } from "../lib/format";
import { FONTE_NOME, FONTE_SLOT, FONTI, QUARTIERE_SLOT, QUARTIERI, RUOLI_ANZ, RUOLO_SLOT, ruoloLabel, seriesVar } from "../lib/labels";
import { NotFound } from "./NotFound";

export function Famiglia() {
  const { k = "" } = useParams();
  const data = useData();
  const f = data.F.get(k);
  const membri = useMemo(() => (f ? f.persone.map((id) => data.P.get(id)!).filter(Boolean) : []), [f, data]);
  const atts = useMemo(() => (f ? data.att.filter((a) => (a.fk ?? (a.p ? data.P.get(a.p)?.fk : undefined)) === f.k) : []), [f, data]);

  const decadi = useMemo(() => {
    const ys = atts.map((a) => a.y).filter((y): y is number => y != null);
    if (!ys.length) return null;
    const d0 = Math.floor(Math.min(...ys) / 10) * 10, d1 = Math.floor(Math.max(...ys) / 10) * 10;
    const labels: string[] = [];
    for (let d = d0; d <= d1; d += 10) labels.push(`${d}-${d + 9}`);
    const fonti = FONTI.filter((x) => atts.some((a) => a.f === x));
    const series = fonti.map((x) => labels.map((_, i) => atts.filter((a) => a.f === x && a.y != null && Math.floor(a.y / 10) * 10 === d0 + i * 10).length));
    return { labels, fonti, series };
  }, [atts]);

  const ruoliQ = useMemo(() => {
    const anz = atts.filter((a) => a.f === "ANZ");
    return RUOLI_ANZ.map((r) => ({ r, vals: [...QUARTIERI, "—"].map((q) => anz.filter((a) => a.r === r && (a.q ?? "—") === q).length) })).filter((x) => x.vals.some(Boolean));
  }, [atts]);

  if (!f) return <NotFound what={`la famiglia "${k}"`} />;
  return (
    <>
      <header className="persona-head">
        <nav className="crumbs" aria-label="Percorso"><Link to="/persone?vista=famiglie">Famiglie</Link><span aria-hidden="true">/</span><span>{f.nome}</span></nav>
        <h1 className="persona-head__name">{f.nome}</h1>
        <p className="page-head__lede">{num(membri.length)} persone identificate e {num(f.tot)} attestazioni, {span(f.a0, f.a1)}.{f.qprinc ? ` Quartiere principale: ${f.qprinc}.` : ""}</p>
      </header>

      <div className="layout-detail">
        <div>
          <Block title="Esponenti" desc="Ordinati per numero di attestazioni. Clic su un nome per la sua scheda.">
            <DataTable
              rows={membri}
              filename={`famiglia_${f.k}`}
              initialSort={{ key: "n", desc: true }}
              columns={[
                { key: "nome", label: "Persona", get: (p) => p.nome ?? p.id, render: (p) => <PersonLink id={p.id} /> },
                { key: "anni", label: "Anni", get: (p) => span(p.a0, p.a1) },
                { key: "q", label: "Quartiere", get: (p) => p.q ?? null, render: (p) => p.q ? <span className="tag"><span className="tag__dot" style={{ background: seriesVar(QUARTIERE_SLOT[p.q] ?? 8) }} />{p.q}</span> : null },
                { key: "ruoli", label: "Cariche e ruoli", get: (p) => [...new Set((data.attByP.get(p.id) ?? []).map((a) => (a.f === "ANZ" ? ruoloLabel(a.r) : a.f === "SAV" ? "Savio" : null)).filter(Boolean))].join(", ") },
                { key: "n", label: "Attestazioni", get: (p) => p.n, num: true },
              ]}
            />
          </Block>
          {(decadi || ruoliQ.length > 0) && (
            <Block title="La famiglia nel tempo e nei quartieri">
              <div className="stack" style={{ gap: "2.5rem" }}>
                {decadi && (
                  <Chart
                    title="Attestazioni per decennio"
                    sub="Divise per fonte"
                    legend={decadi.fonti.map((x) => ({ label: FONTE_NOME[x], color: seriesVar(FONTE_SLOT[x]) }))}
                    table={{ columns: ["Decennio", ...decadi.fonti.map((x) => FONTE_NOME[x])], rows: decadi.labels.map((l, i) => [l, ...decadi.series.map((s) => s[i])]) }}
                  >
                    <Bars categories={decadi.labels} series={decadi.fonti.map((x, i) => ({ name: FONTE_NOME[x], color: seriesVar(FONTE_SLOT[x]), values: decadi.series[i] }))} />
                  </Chart>
                )}
                {ruoliQ.length > 0 && (
                  <Chart
                    title="Cariche nell'Anzianato per quartiere"
                    legend={ruoliQ.map((x) => ({ label: ruoloLabel(x.r), color: seriesVar(RUOLO_SLOT[x.r]) }))}
                    table={{ columns: ["Ruolo", ...QUARTIERI, "Senza quartiere"], rows: ruoliQ.map((x) => [ruoloLabel(x.r), ...x.vals]) }}
                  >
                    <Bars categories={[...QUARTIERI, "Senza quartiere"]} series={ruoliQ.map((x) => ({ name: ruoloLabel(x.r), color: seriesVar(RUOLO_SLOT[x.r]), values: x.vals }))} />
                  </Chart>
                )}
              </div>
            </Block>
          )}
        </div>

        <aside className="sticky-col">
          <div className="card">
            <div className="card__sec">
              <div className="facts">
                <Fact v={num(membri.length)} l="persone" />
                <Fact v={num(f.tot)} l="attestazioni" />
              </div>
            </div>
            <div className="card__sec">
              <h3>Nelle fonti</h3>
              {(Object.entries(f.nAtt) as [Fonte, number][]).map(([x, n]) => (
                <div key={x} className="row" style={{ justifyContent: "space-between" }}><FonteTag f={x} /><span className="num">{num(n)}</span></div>
              ))}
            </div>
            {f.profilo && (
              <div className="card__sec">
                <h3>Profilo politico</h3>
                <p className="small">{f.profilo}</p>
              </div>
            )}
            {f.fasi && Object.keys(f.fasi).length > 0 && (
              <div className="card__sec">
                <h3>Presenza per fase politica</h3>
                {Object.entries(f.fasi).map(([fase, v]) => <div key={fase} className="row small" style={{ justifyContent: "space-between" }}><span>{fase}</span><strong>{v}</strong></div>)}
                <span className="small muted">Stima del ricercatore</span>
              </div>
            )}
            {f.grafie && f.grafie.length > 1 && (
              <div className="card__sec">
                <h3>Grafie riunite</h3>
                <p className="small">{f.grafie.join(", ")}</p>
              </div>
            )}
            {f.esponenti && (
              <div className="card__sec">
                <h3>Esponenti principali (sintesi del ricercatore)</h3>
                <p className="small">{f.esponenti}</p>
              </div>
            )}
          </div>
        </aside>
      </div>
    </>
  );
}
