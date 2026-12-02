import { useState } from "react";
import { PageHead, Section } from "../components/ui";
import { useData, type Data } from "../data/store";
import { downloadCsv, downloadXlsx, downloadZip, toCsv, type Cell } from "../lib/export";
import { num } from "../lib/format";
import { FONTE_DESCR, FONTE_NOME, FONTI, ruoloLabel } from "../lib/labels";
import { anzianatoReport } from "../lib/report";

function tables(data: Data) {
  const persone = {
    name: "persone",
    columns: ["id", "nome", "famiglia", "profilo_sociale", "quartiere", "serie_origine", "anno_min", "anno_max", "n_attestazioni", "fonti", "id_riuniti", "varianti", "criterio_id"],
    rows: data.persone.map((p) => [p.id, p.nome, p.fam, p.prof, p.q, p.serie, p.a0, p.a1, p.n, (p.fonti ?? []).join(","), (p.alias ?? []).join(","), (p.var ?? []).join(" | "), p.crit] as Cell[]),
  };
  const attestazioni = {
    name: "attestazioni",
    columns: ["id_persona", "fonte", "documento", "ruolo", "categoria", "categorie", "parentela", "citato", "nome_fonte", "anno", "data", "quartiere", "famiglia", "mestiere", "settore", "profilo_sociale", "ufficio"],
    rows: data.att.map((a) => [a.p, a.f, a.d, a.f === "ANZ" ? ruoloLabel(a.r) : a.r, (a.cat ?? []).join(","), (a.cats ?? []).join(","), (a.kin ?? []).join(","), a.cit ? "sì" : "", a.nf, a.y, a.f === "ANZ" ? `${a.mesi ?? ""} ${a.anno ?? ""}`.trim() : a.data, a.q, a.fam, a.prof, a.sett, a.ps, a.uff] as Cell[]),
  };
  const documenti = {
    name: "documenti",
    columns: ["id", "fonte", "titolo", "anno", "data", "serie_fondo", "tipologia", "regesto", "link_icar", "n_persone"],
    rows: data.docs.map((d) => [d.id, d.f, d.tit, d.y, d.data, d.serie, d.tipo, d.reg, d.link, d.n] as Cell[]),
  };
  const famiglie = {
    name: "famiglie",
    columns: ["chiave", "nome", "persone", "attestazioni", "anno_min", "anno_max", "grafie", "profilo_politico"],
    rows: data.famiglie.map((f) => [f.k, f.nome, f.persone.length, f.tot, f.a0, f.a1, (f.grafie ?? []).join(" | "), f.profilo] as Cell[]),
  };
  return { persone, attestazioni, documenti, famiglie };
}

const PROMPT = (data: Data) => `# Contesto per l'analisi con un assistente AI

Sei un assistente di ricerca per uno storico che studia il governo del Comune di Pisa nel Trecento (${data.meta.anni[0]}-${data.meta.anni[1]}).
Nei file allegati trovi un database prosopografico unificato:

- persone.csv: una riga per persona. "id" è un identificativo stabile assegnato dal ricercatore; "id_riuniti" elenca gli ID secondari
  della stessa persona (es. un notaio che è stato anche anziano). Il prefisso dell'ID indica la serie di prima attestazione
  (01_ 002_ 0003_ 00004_ = Anzianato di Ponte, Medio, Foriporta, Kinzica; 1_ 11_ 111_ = cancellieri, notai, cancellieri maggiori;
  2_ ... 22222_ = Savi; 3_ = Comune A 39; 4_ = Comune A 145; 5_ = Diplomatico).
- attestazioni.csv: una riga per ogni volta che una persona compare in una fonte, con ruolo, data e documento.
- documenti.csv: collegi bimestrali degli Anziani, sedute dei Savi, carte dei registri, pergamene (con regesto e link all'immagine ICAR).
- famiglie.csv: casate con grafie riunite e profilo politico.

Fonti:
${FONTI.map((f) => `- ${FONTE_NOME[f]}: ${FONTE_DESCR[f]}`).join("\n")}

Regole di lavoro:
1. Conta le persone per "id", mai per nome: le varianti grafiche sono già riunite.
2. Gli anni sono quelli indicati nelle fonti; per alcune registrazioni esiste anche l'anno in stile pisano (indicato nella data).
3. Distingui le persone presenti in un atto da quelle solo citate (colonna "citato").
4. Quando fai affermazioni, indica il documento (colonna "documento") così che il ricercatore possa verificarlo.
5. Se un dato non c'è, dillo: non integrare con conoscenze esterne senza segnalarlo.
`;

export function Esporta() {
  const data = useData();
  const [busy, setBusy] = useState<string | null>(null);
  const run = async (k: string, fn: () => Promise<void> | void) => {
    setBusy(k);
    try { await fn(); } finally { setBusy(null); }
  };
  const t = tables(data);
  const list = Object.values(t);
  return (
    <>
      <PageHead title="Esporta i dati" lede="Scarica le tabelle unificate per lavorarci in Excel, in Python o con un assistente AI. Ogni tabella dell'app ha anche i suoi pulsanti di esportazione, che rispettano i filtri scelti." />
      <Section title="Tabelle">
        <ul className="list panel">
          {list.map((x) => (
            <li key={x.name} className="row" style={{ justifyContent: "space-between" }}>
              <span><strong>{x.name}</strong> <span className="muted">{num(x.rows.length)} righe, {x.columns.length} colonne</span></span>
              <span className="row">
                <button type="button" className="btn" onClick={() => downloadCsv(x.name, x.columns, x.rows)}>CSV</button>
                <button type="button" className="btn" disabled={busy === x.name} onClick={() => run(x.name, () => downloadXlsx(x.name, [x]))}>Excel</button>
              </span>
            </li>
          ))}
        </ul>
      </Section>
      <Section title="Pacchetti">
        <div className="grid-2">
          <div className="panel stack">
            <h3>Tutto in un file Excel</h3>
            <p className="muted">Un foglio per tabella.</p>
            <button type="button" className="btn btn--primary" disabled={busy === "xlsx"} onClick={() => run("xlsx", () => downloadXlsx("pisa_prosopografia", list))}>{busy === "xlsx" ? "Preparazione…" : "Scarica Excel completo"}</button>
          </div>
          <div className="panel stack">
            <h3>Pacchetto per un assistente AI</h3>
            <p className="muted">Le quattro tabelle in CSV, un report di sintesi dell'Anzianato e un prompt con il contesto e le regole di lettura dei dati.</p>
            <button type="button" className="btn btn--primary" disabled={busy === "zip"} onClick={() => run("zip", () => downloadZip("pisa_contesto_ai.zip", [
              ...list.map((x) => ({ name: `${x.name}.csv`, content: toCsv(x.columns, x.rows) })),
              { name: "prompt.md", content: PROMPT(data) },
              { name: "report_anzianato.md", content: anzianatoReport(data, { range: [Math.min(...data.anz.map((a) => a.y ?? 9999)), Math.max(...data.anz.map((a) => a.y ?? 0))], roles: ["priore", "anziano #1", "anziano #2"], unit: "p", step: 6, block: 5 }) },
            ]))}>{busy === "zip" ? "Preparazione…" : "Scarica ZIP"}</button>
          </div>
        </div>
      </Section>
    </>
  );
}
