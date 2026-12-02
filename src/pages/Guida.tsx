import { Link } from "react-router-dom";
import { PageHead, Section } from "../components/ui";
import { useData } from "../data/store";
import { num } from "../lib/format";
import { FONTE_DESCR, FONTE_NOME, FONTI } from "../lib/labels";

export function Guida() {
  const { meta } = useData();
  return (
    <>
      <PageHead title="Guida e metodo" lede="Come sono costruiti i dati e come leggerli." />
      <div className="prose">
        <Section title="Le fonti">
          <ul className="list">
            {FONTI.map((f) => (
              <li key={f}>
                <strong>{FONTE_NOME[f]}</strong>: {FONTE_DESCR[f]}.{" "}
                <span className="muted">{num(meta.fonti[f].attestazioni)} attestazioni, {num(meta.fonti[f].documenti)} documenti.</span>
              </li>
            ))}
          </ul>
        </Section>
        <Section title="Le persone e i loro ID">
          <p>
            Ogni persona ha un identificativo stabile assegnato nella schedatura. Il prefisso indica dove la persona compare per la prima volta:
            01, 002, 0003 e 00004 per l'Anzianato di Ponte, Medio, Foriporta e Kinzica; 1, 11 e 111 per cancellieri, notai e cancellieri maggiori
            degli Anziani; da 2 a 22222 per i Savi; 3 e 4 per i registri Comune A 39 e A 145; 5 per il Diplomatico.
          </p>
          <p>
            Quando una persona ricompare in un'altra fonte conserva il suo ID. Chi ha due identità istituzionali (per esempio anziano e notaio
            degli Anziani) ha un ID secondario: l'app le riunisce in un'unica scheda e mostra entrambi i codici.
          </p>
          <p>
            Per questo le analisi contano persone e non grafie: <em>Ser Nicola Bonconti</em>, <em>Nicola Bonconti</em> e <em>Ser Niccolò Bonconti</em> sono
            la stessa persona. Ogni scheda riporta il criterio con cui le attestazioni sono state ricondotte allo stesso individuo.
          </p>
        </Section>
        <Section title="La ricerca dei nomi">
          <p>
            La ricerca ignora titoli e particelle (ser, messer, del fu, de) e riconduce alla stessa forma le varianti latine e volgari dei nomi di battesimo
            (Iohannes e Giovanni, Petrus e Piero) e delle principali casate (Alliata e Agliata, Bertalotti e Bartalocti). Tollera piccoli errori di
            battitura. Premi <span className="kbd">Ctrl K</span> o <span className="kbd">/</span> da qualunque pagina.
          </p>
        </Section>
        <Section title="Ruoli negli atti privati">
          <p>
            Nelle pergamene il ruolo originale è conservato com'è. Per poter filtrare, ogni ruolo è ricondotto a una o più categorie (compravendita,
            credito, notariato, testimonianza, dote…), con l'indicazione del legame familiare e di chi è solo citato (defunti, confinanti).
            La categoria principale viene dalla prima parte del ruolo, che nelle schede indica la funzione nell'atto.
          </p>
        </Section>
        <Section title="Le analisi">
          <p>
            Ricambio, finestre di anni, ricorrenza e concentrazione riproducono gli algoritmi della precedente applicazione; un test automatico verifica che
            diano gli stessi risultati. Nell'Anzianato puoi scegliere l'unità: persona (ID), nome come nella fonte, famiglia o quartiere.
          </p>
          <p>
            I cerchi di potere dei Savi seguono la definizione originale (C0-C4), ma il legame tra un Savio e un Anziano si basa sull'ID e non
            sulla somiglianza del nome.
          </p>
          <p>Le date sono quelle delle fonti. Alcune registrazioni indicano anche l'anno in stile pisano; i documenti senza anno non compaiono nelle cronologie. Vedi <Link to="/qualita">Qualità dei dati</Link>.</p>
        </Section>
        <Section title="Aggiornare i dati">
          <p>
            I dati vengono ricostruiti dai file di schedatura a ogni pubblicazione. I controlli di qualità sono nella pagina dedicata; le tabelle
            complete si scaricano da <Link to="/esporta">Esporta</Link>. Ultimo aggiornamento: {meta.generato}.
          </p>
        </Section>
      </div>
    </>
  );
}
