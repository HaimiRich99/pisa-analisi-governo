import type { Data } from "../data/store";
import { cohorts, concentration, inYears, recurrence, RECURRENCE_BINS, rolling, serviceCounts, UNIT_LABEL, type Unit } from "./analytics";
import { computeCircles } from "./circles";
import { countBy, dec, pct, topEntries } from "./format";
import { CERCHI, CERCHIO_NOME, ruoloLabel } from "./labels";

function table(cols: string[], rows: (string | number)[][]) {
  return [`| ${cols.join(" | ")} |`, `| ${cols.map(() => "---").join(" | ")} |`, ...rows.map((r) => `| ${r.join(" | ")} |`)].join("\n");
}

export function anzianatoReport(data: Data, o: { range: [number, number]; roles: string[]; unit: Unit; step: number; block: number }) {
  const ft = inYears(data.anz, o.range[0], o.range[1]);
  const fr = ft.filter((a) => a.r && o.roles.includes(a.r));
  const L = (u: Unit, k: string) => (u === "p" ? data.P.get(k)?.nome ?? k : u === "fk" ? data.F.get(k)?.nome ?? k : k);
  const fam = topEntries(countBy(fr, (a) => a.fk)).slice(0, 20);
  const prof = topEntries(countBy(fr, (a) => a.prof)).slice(0, 20);
  const pers = topEntries(countBy(fr, (a) => a.p)).slice(0, 20);
  const u = UNIT_LABEL[o.unit];
  const roll = rolling(data.anz, ft, o.roles, o.step, o.unit);
  const coh = cohorts(ft, o.roles, o.unit, o.range[0], o.range[1], o.block);
  const sc = serviceCounts(ft, o.roles, o.unit);
  const rec = recurrence(sc);
  const con = concentration(sc);
  const ident = fr.filter((a) => a.prof).length;

  return `# Anzianato di Pisa, ${o.range[0]}-${o.range[1]}

*Report generato il ${new Date().toLocaleDateString("it-IT")} dai dati aggiornati al ${data.meta.generato}.*
*Cariche considerate: ${o.roles.map(ruoloLabel).join(", ")}. Le persone sono contate per ID, con le varianti di nome già riunite.*

## 1. Quadro generale

- Cariche ricoperte: ${fr.length}
- Persone identificate: ${new Set(fr.map((a) => a.p).filter(Boolean)).size} (grafie diverse nella fonte: ${new Set(fr.map((a) => a.nf).filter(Boolean)).size})
- Famiglie: ${new Set(fr.map((a) => a.fk).filter(Boolean)).size}
- Collegi bimestrali: ${new Set(fr.map((a) => a.m)).size}
- Cariche con mestiere indicato: ${ident} (${pct(fr.length ? (ident / fr.length) * 100 : 0)})

## 2. Famiglie più rappresentate

${table(["Famiglia", "Cariche", "Persone"], fam.map(([k, n]) => [L("fk", k), n, new Set(fr.filter((a) => a.fk === k).map((a) => a.p)).size]))}

## 3. Persone con più cariche

${table(["Persona", "ID", "Cariche"], pers.map(([k, n]) => [L("p", k), k, n]))}

## 4. Mestieri

${table(["Mestiere", "Cariche"], prof)}

## 5. Ricambio (unità: ${u.label.toLowerCase()})

${roll ? `- Ricambio medio confrontando ogni consiglio con quello ${o.step} consigli prima: ${pct(roll.avgTurnover)}
- Consigli necessari in media per un ricambio completo: ${roll.avgSteps == null ? "mai raggiunto" : `${dec(roll.avgSteps, 1)} (circa ${dec(roll.avgSteps * 2, 0)} mesi)`}
- Sovrapposizione tra primo e ultimo consiglio: ${pct(roll.pctOverlapStart)} (${roll.shared.size} in comune)` : "Dati insufficienti."}

### Finestre di ${o.block} anni

${coh.pairs.length ? `Ricambio medio: ${pct(coh.avg)}\n\n${table(["Confronto", "Ricambio"], coh.pairs.map((p) => [p.label, pct(p.ricambio)]))}` : "Periodo troppo breve per due finestre successive."}

### Ritorni al potere

- ${u.plural} con più di una carica: ${pct(rec.rate)} di ${rec.unique}

${table(["Frequenza", u.plural], RECURRENCE_BINS.map((b, i) => [b, rec.bins[i]]))}

### Concentrazione

- Indice di Gini: ${dec(con.gini, 4)}
- Quota di cariche del 10% più attivo: ${pct(con.top10Share)}
`;
}

export function saviReport(data: Data, years: number[], window: [number, number]) {
  const { cerchi, fuori } = computeCircles(data, years, window);
  const L = (id: string) => data.P.get(id)?.nome ?? id;
  const sections = CERCHI.map((c) => {
    const fams = topEntries(countBy(cerchi[c], (p) => data.P.get(p)?.fam)).slice(0, 10);
    return `### ${c}: ${CERCHIO_NOME[c]} (${cerchi[c].length})

Famiglie principali: ${fams.map(([f, n]) => `${f} (${n})`).join(", ") || "nessuna"}

${cerchi[c].length <= 60 ? cerchi[c].map((p) => `- ${L(p)} (${p})`).join("\n") : `${cerchi[c].slice(0, 60).map((p) => `- ${L(p)} (${p})`).join("\n")}\n- … e altri ${cerchi[c].length - 60}`}`;
  });
  return `# Consiglio dei Savi e cerchi di potere

*Report generato il ${new Date().toLocaleDateString("it-IT")}. Anni dei Savi: ${years.join(", ")}. Finestra dell'Anzianato: ${window[0]}-${window[1]}.*
*Aggancio tra Savi e Anziani per ID persona (non per somiglianza dei nomi).*

## Dimensione dei cerchi

${table(["Cerchio", "Descrizione", "Persone"], CERCHI.map((c) => [c, CERCHIO_NOME[c], cerchi[c].length]))}

Savi non nobili mai attestati nell'Anzianato della finestra (fuori dai cerchi): ${fuori.length}

## Membri

${sections.join("\n\n")}
`;
}
