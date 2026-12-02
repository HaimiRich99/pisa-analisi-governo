import { useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { PersonPicker } from "../components/PersonPicker";
import { Timeline } from "../components/Timeline";
import { DocLink, Empty, Fact, FamLink, FonteTag, PageHead, PersonLink, Section } from "../components/ui";
import { useData, type Data } from "../data/store";
import type { Persona } from "../data/types";
import { num, span } from "../lib/format";
import { FONTE_NOME, ruoloLabel } from "../lib/labels";
import { attLabel, attWhen, copresenze, sharedDocs, timelineFor } from "../lib/persona";
import { attTime } from "../lib/time";

function summary(data: Data, p: Persona) {
  const atts = data.attByP.get(p.id) ?? [];
  const ruoli = new Map<string, number>();
  for (const a of atts) {
    const k = a.f === "ANZ" ? ruoloLabel(a.r) : a.f === "SAV" ? "Savio" : a.f === "DIPL" ? (a.cat?.[0] ?? "Atto privato") : FONTE_NOME[a.f];
    ruoli.set(k, (ruoli.get(k) ?? 0) + 1);
  }
  const quartieri = new Set(atts.map((a) => a.q).filter(Boolean));
  return { atts, ruoli: [...ruoli.entries()].sort((a, b) => b[1] - a[1]), quartieri };
}

export function Confronta() {
  const data = useData();
  const [sp, setSp] = useSearchParams();
  const a = sp.get("a") ?? "", b = sp.get("b") ?? "";
  const pa = data.P.get(a), pb = data.P.get(b);
  const set = (k: "a" | "b", v: string) => {
    const n = new URLSearchParams(sp);
    n.set(k, v);
    setSp(n, { replace: true });
  };

  const cmp = useMemo(() => {
    if (!pa || !pb) return null;
    const sa = summary(data, pa), sb = summary(data, pb);
    const shared = sharedDocs(data, pa.id, pb.id);
    const ov0 = Math.max(pa.a0 ?? 0, pb.a0 ?? 0), ov1 = Math.min(pa.a1 ?? 0, pb.a1 ?? 0);
    const overlap = pa.a0 != null && pb.a0 != null && ov0 <= ov1 ? [ov0, ov1] : null;
    const ruoliComuni = sa.ruoli.map(([r]) => r).filter((r) => sb.ruoli.some(([x]) => x === r));
    const quartieriComuni = [...sa.quartieri].filter((q) => sb.quartieri.has(q));
    const ta = timelineFor(data, sa.atts, "a:"), tb = timelineFor(data, sb.atts, "b:");
    const lanes = [
      ...ta.lanes.map((l) => ({ ...l, label: `${(pa.nome ?? pa.id).split(" ").slice(0, 2).join(" ")}: ${l.label}` })),
      ...tb.lanes.map((l) => ({ ...l, label: `${(pb.nome ?? pb.id).split(" ").slice(0, 2).join(" ")}: ${l.label}` })),
    ];
    const sharedXs = shared.map((d) => {
      const at = (data.attByD.get(d) ?? []).find((x) => x.p === pa.id);
      return at ? attTime(at)?.x : undefined;
    }).filter((x): x is number => x != null);
    const commonPeople = (() => {
      const ca = new Map(copresenze(data, pa.id)), cb = new Map(copresenze(data, pb.id));
      return [...ca.keys()].filter((k) => cb.has(k) && k !== pa.id && k !== pb.id).map((k) => ({ id: k, n: ca.get(k)!.n + cb.get(k)!.n })).sort((x, y) => y.n - x.n).slice(0, 12);
    })();
    return { sa, sb, shared, overlap, ruoliComuni, quartieriComuni, items: [...ta.items, ...tb.items], lanes, sharedXs, commonPeople };
  }, [pa, pb, data]);

  return (
    <>
      <PageHead title="Confronta due persone" lede="Affianca due profili per distinguere omonimi o leggere carriere parallele: sovrapposizione cronologica, cariche e quartieri in comune, documenti in cui compaiono insieme." />
      <div className="compare-pick">
        <PersonPicker label="Prima persona" value={a} onChange={(v) => set("a", v)} />
        <PersonPicker label="Seconda persona" value={b} onChange={(v) => set("b", v)} />
      </div>
      {!cmp || !pa || !pb ? (
        <Empty title="Scegli due persone">Scrivi un nome in ciascun campo. Puoi arrivare qui anche dal pulsante "Confronta con…" di una scheda persona.</Empty>
      ) : (
        <>
          <div className="panel">
            <div className="facts">
              <Fact v={cmp.overlap ? `${cmp.overlap[0]}–${cmp.overlap[1]}` : "Nessuna"} l="Anni di attività in comune" />
              <Fact v={num(cmp.shared.length)} l="Documenti in cui compaiono insieme" />
              <div className="fact--text"><Fact v={cmp.ruoliComuni.length ? cmp.ruoliComuni.slice(0, 3).join(", ") : "Nessuno"} l="Ruoli in comune" /></div>
              <div className="fact--text"><Fact v={cmp.quartieriComuni.length ? cmp.quartieriComuni.join(", ") : "Nessuno"} l="Quartieri in comune" /></div>
            </div>
          </div>
          <Section title="Le due carriere sullo stesso asse" desc={cmp.sharedXs.length ? "Sopra l'asse la prima persona, sotto la seconda; in rosa gli anni dei documenti in cui compaiono insieme." : "Sopra l'asse la prima persona, sotto la seconda."}>
            <div className="panel"><Timeline items={cmp.items} lanes={cmp.lanes} sharedXs={cmp.sharedXs} topLabel={`Sopra: ${pa.nome ?? pa.id}`} bottomLabel={`Sotto: ${pb.nome ?? pb.id}`} /></div>
          </Section>
          <div className="compare section">
            {[{ p: pa, s: cmp.sa }, { p: pb, s: cmp.sb }].map(({ p, s }) => (
              <div key={p.id} className="compare__col panel">
                <h2><PersonLink id={p.id} /></h2>
                <p className="muted"><span className="idcode">{p.id}</span> {span(p.a0, p.a1)}, famiglia <FamLink k={p.fk} />{p.q ? `, ${p.q}` : ""}</p>
                <div className="row">{(p.fonti ?? []).map((f) => <FonteTag key={f} f={f} />)}</div>
                <h4>Ruoli</h4>
                <ul className="list">{s.ruoli.slice(0, 8).map(([r, n]) => <li key={r} className="row" style={{ justifyContent: "space-between" }}><span>{r}</span><span className="num muted">{n}</span></li>)}</ul>
                {p.crit && <p className="small muted">Criterio di identificazione: {p.crit}</p>}
              </div>
            ))}
          </div>
          {cmp.shared.length > 0 && (
            <Section title="Documenti in comune">
              <ul className="list panel">
                {cmp.shared.map((d) => {
                  const doc = data.D.get(d);
                  const ra = (data.attByD.get(d) ?? []).find((x) => x.p === pa.id), rb = (data.attByD.get(d) ?? []).find((x) => x.p === pb.id);
                  return (
                    <li key={d} className="result">
                      <span className="result__title"><DocLink id={d} /></span>
                      <span className="result__meta">
                        <span>{doc?.data ?? (ra ? attWhen(ra) : "")}</span>
                        {doc && <FonteTag f={doc.f} />}
                        <span>{pa.nome}: {ra ? attLabel(ra) : "?"}</span>
                        <span>{pb.nome}: {rb ? attLabel(rb) : "?"}</span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </Section>
          )}
          {cmp.commonPeople.length > 0 && (
            <Section title="Persone che compaiono con entrambi" desc="Indizio di ambienti comuni: stessi collegi, sedute o atti.">
              <div className="row">{cmp.commonPeople.map((x) => <span key={x.id} className="tag"><PersonLink id={x.id} /></span>)}</div>
            </Section>
          )}
          <p className="section"><Link to={`/confronta?a=${encodeURIComponent(pb.id)}&b=${encodeURIComponent(pa.id)}`}>Inverti le due persone</Link></p>
        </>
      )}
    </>
  );
}
