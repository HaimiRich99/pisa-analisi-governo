import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { DataTable } from "../components/DataTable";
import { Chips, FilterGroup, FilterPanel, PageHead } from "../components/ui";
import { useData } from "../data/store";
import type { Famiglia, Fonte } from "../data/types";
import { num, span } from "../lib/format";
import { FONTE_NOME, FONTI } from "../lib/labels";

export function Famiglie({ embedded }: { embedded?: boolean }) {
  const { famiglie } = useData();
  const [min, setMin] = useState<("2+" | "5+" | "tutte")[]>(["2+"]);
  const [fonti, setFonti] = useState<Fonte[]>([]);
  const rows = useMemo(() => {
    const m = min[0] === "5+" ? 5 : min[0] === "2+" ? 2 : 1;
    return famiglie.filter((f) => f.persone.length >= m && fonti.every((x) => (f.nAtt[x] ?? 0) > 0));
  }, [famiglie, min, fonti]);
  return (
    <>
      {embedded ? (
        <p className="muted" style={{ marginBottom: "1rem", maxWidth: "68ch" }}>Le casate come risultano dalle fonti, con le grafie latine e volgari riunite (Alliata e Agliata, Bertalotti e Bartalocti). Il profilo politico viene dalle note del ricercatore, dove disponibile.</p>
      ) : (
        <PageHead title="Famiglie" lede="Le casate come risultano dalle fonti, con le grafie latine e volgari riunite (Alliata e Agliata, Bertalotti e Bartalocti). Il profilo politico viene dalle note del ricercatore, dove disponibile." />
      )}
      <div className="layout-search">
      <aside className="sticky-col">
      <FilterPanel side title="Filtra le famiglie" summary={<>{num(rows.length)} famiglie</>} active={Number(min[0] !== "2+") + Number(fonti.length > 0)} onReset={() => { setMin(["2+"]); setFonti([]); }}>
        <FilterGroup label="Persone identificate" hint="Molte famiglie hanno un solo esponente noto: di default si mostrano quelle con almeno due.">
          <Chips label="" options={["tutte", "2+", "5+"] as const} value={min} onChange={setMin} multiple={false} render={(o) => (o === "tutte" ? "Tutte" : `Almeno ${o.replace("+", "")}`)} />
        </FilterGroup>
        <FilterGroup label="Presenti nelle fonti" hint="Con più fonti scelte, restano le famiglie attestate in tutte.">
          <Chips<Fonte> label="" options={FONTI.filter((f) => f !== "CANC")} value={fonti} onChange={setFonti} render={(f) => FONTE_NOME[f]} />
        </FilterGroup>
      </FilterPanel>
      </aside>
      <div>
      <div className="results-head"><h2>{num(rows.length)} famiglie</h2></div>
      <p className="hint" style={{ marginBottom: "0.5rem" }}>Clic sul nome di una famiglia per la sua scheda; clic sull'intestazione di una colonna per ordinare.</p>
      <DataTable<Famiglia>
        rows={rows}
        filename="famiglie"
        initialSort={{ key: "tot", desc: true }}
        columns={[
          { key: "nome", label: "Famiglia", get: (f) => f.nome, render: (f) => <Link className="person-name" to={`/famiglia/${encodeURIComponent(f.k)}`}>{f.nome}</Link> },
          { key: "persone", label: "Persone", get: (f) => f.persone.length, num: true },
          { key: "tot", label: "Attestazioni", get: (f) => f.tot, num: true },
          ...(["ANZ", "SAV", "DIPL"] as Fonte[]).map((x) => ({ key: x, label: FONTE_NOME[x], get: (f: Famiglia) => f.nAtt[x] ?? 0, num: true })),
          { key: "anni", label: "Anni", get: (f) => span(f.a0, f.a1) },
          { key: "profilo", label: "Profilo politico", get: (f) => f.profilo ?? null },
        ]}
      />
      </div>
      </div>
    </>
  );
}
