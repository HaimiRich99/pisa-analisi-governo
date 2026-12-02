import { DataTable } from "../components/DataTable";
import { Fact, PageHead, PersonLink, Section } from "../components/ui";
import { useData, useLazy } from "../data/store";
import { num, span } from "../lib/format";
import { FONTE_NOME } from "../lib/labels";
import type { Fonte } from "../data/types";

export function Qualita() {
  const data = useData();
  const q = useLazy("qualita");
  if (!q) return <><PageHead title="Qualità dei dati" /><p className="muted">Caricamento del report</p></>;
  return (
    <>
      <PageHead
        title="Qualità dei dati"
        lede="Controlli eseguiti a ogni aggiornamento. Non sono errori certi: sono i casi da rivedere nelle prossime consegne. Questa pagina è pensata per il ricercatore."
      />
      <div className="panel">
        <div className="facts">
          <Fact v={num(q.arco_lungo.length)} l="persone con attività oltre 25 anni" />
          <Fact v={num(q.nomi_piu_id.length)} l="stessi nomi con ID diversi" />
          <Fact v={num(q.alias_invertiti.length)} l="coppie di ID invertite" />
          <Fact v={num(q.celle_multi_id.length)} l="celle con più persone" />
          <Fact v={num(q.senza_id.length)} l="attestazioni senza ID" />
          <Fact v={num(q.ruoli_non_classificati.length)} l="ruoli non classificati" />
        </div>
      </div>

      <Section title="Carriere oltre 25 anni" desc="Possibili padri e figli omonimi riuniti sotto lo stesso ID. La Nota metodologica fissa la soglia a 20-25 anni.">
        <DataTable rows={q.arco_lungo} filename="qualita_arco_lungo" initialSort={{ key: "durata", desc: true }} columns={[
          { key: "nome", label: "Persona", get: (r) => r.nome ?? r.id, render: (r) => <PersonLink id={r.id} /> },
          { key: "id", label: "ID", get: (r) => r.id },
          { key: "anni", label: "Anni", get: (r) => span(r.a0, r.a1) },
          { key: "durata", label: "Durata", get: (r) => r.a1 - r.a0, num: true },
          { key: "fonti", label: "Fonti", get: (r) => r.fonti.map((f) => FONTE_NOME[f]).join(", ") },
        ]} />
      </Section>

      <Section title="Stesso nome, ID diversi" desc="Nell'Anzianato. Molti sono omonimi legittimi; alcuni possono essere agganci mancati.">
        <DataTable rows={q.nomi_piu_id} filename="qualita_nomi_piu_id" columns={[
          { key: "nome", label: "Nome nella fonte", get: (r) => r.nome },
          { key: "id", label: "Persone", get: (r) => r.id.join(", "), render: (r) => <span className="row">{r.id.map((i) => <span key={i} className="tag"><PersonLink id={i} /> <span className="muted">{i}</span></span>)}</span> },
          { key: "anni", label: "Anni", get: (r) => r.id.map((i) => span(data.P.get(i)?.a0, data.P.get(i)?.a1)).join(" / ") },
        ]} />
      </Section>

      <div className="grid-2 section">
        <div>
          <h2 style={{ marginBottom: "0.5rem" }}>ID primario e secondario invertiti</h2>
          <p className="muted" style={{ marginBottom: "0.75rem" }}>In file diversi la stessa coppia compare nei due versi. L'app usa come principale l'ID della serie più alta (Anzianato, poi notai, Savi, registri, Diplomatico).</p>
          <ul className="list panel">{q.alias_invertiti.map(([a, b]) => <li key={a + b}><span className="idcode">{a}</span> e <span className="idcode">{b}</span>: <PersonLink id={data.P.has(a) ? a : b} /></li>)}</ul>
        </div>
        <div>
          <h2 style={{ marginBottom: "0.5rem" }}>Documenti senza anno</h2>
          <p className="muted" style={{ marginBottom: "0.75rem" }}>Non compaiono nei filtri per periodo né nelle cronologie.</p>
          <ul className="list panel">{(Object.entries(q.documenti_senza_anno) as [Fonte, number][]).map(([f, n]) => <li key={f} className="row" style={{ justifyContent: "space-between" }}><span>{FONTE_NOME[f]}</span><span className="num">{n} su {num(data.meta.fonti[f].documenti)}</span></li>)}</ul>
        </div>
      </div>

      <Section title="Celle con più persone" desc="Nell'Anzianato alcune celle contengono due persone e due ID (es. cancellieri mensili). L'app le divide.">
        <DataTable rows={q.celle_multi_id} filename="qualita_celle_multi" searchable={false} pageSize={10} columns={[
          { key: "anno", label: "Anno", get: (r) => `${r.mesi} ${r.anno}` },
          { key: "ruolo", label: "Ruolo", get: (r) => r.ruolo },
          { key: "nome", label: "Testo della cella", get: (r) => r.nome },
          { key: "id", label: "ID", get: (r) => r.id.join(", ") },
        ]} />
      </Section>
    </>
  );
}
