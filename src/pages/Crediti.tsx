import { Link } from "react-router-dom";
import { PageHead } from "../components/ui";
import { useData } from "../data/store";
import { num } from "../lib/format";

export function Crediti() {
  const { meta } = useData();
  const data = meta.generato.split(" ")[0].split("-").reverse().join("/");
  return (
    <>
      <PageHead
        title="Crediti"
        lede={`Questo strumento riunisce e mette in relazione le fonti sul governo di Pisa nel Trecento: ${num(meta.attestazioni)} attestazioni di ${num(meta.persone)} persone, dal ${meta.anni[0]} al ${meta.anni[1]}.`}
      />

      <div className="credits">
        <section className="credit">
          <span className="credit__role">Ricercatore</span>
          <h2 className="credit__name">Gennaro Agrippa</h2>
          <p>Ricerca storica, schedatura delle fonti (Anzianato, Consiglio dei Savi, registri del Comune, pergamene del Diplomatico) e identificazione delle persone che vi compaiono.</p>
        </section>
        <section className="credit">
          <span className="credit__role">Data Scientist</span>
          <h2 className="credit__name">Enrico Santoro</h2>
          <p>Modello dei dati, elaborazione e analisi, progettazione e sviluppo dell'applicazione.</p>
        </section>
      </div>

      <section className="notice" aria-labelledby="uso">
        <h2 id="uso">Uso e citazione</h2>
        <p>
          Dati, identificazioni e analisi sono il risultato di un lavoro di ricerca in corso. Ogni uso, riproduzione o citazione, anche parziale,
          va concordato preventivamente con gli autori.
        </p>
      </section>

      <section className="section prose">
        <h2 style={{ marginBottom: "0.75rem" }}>Come citare, dopo aver concordato l'uso</h2>
        <p className="cite">Gennaro Agrippa, Enrico Santoro, <em>Pisa, governo e società. Prosopografia del Comune, {meta.anni[0]}–{meta.anni[1]}</em>, versione dei dati del {data}.</p>
        <p style={{ marginTop: "0.75rem" }} className="muted">Per una persona o un documento conviene indicare anche il suo identificativo (per esempio <span className="idcode">01_0379</span> o <span className="idcode">ALL03825</span>), che resta stabile tra un aggiornamento e l'altro.</p>
      </section>

      <section className="section prose">
        <h2 style={{ marginBottom: "0.75rem" }}>Fonti</h2>
        <p>
          Archivio di Stato di Pisa: registri del Comune (serie A), elenchi dell'Anzianato e del Consiglio dei Savi, pergamene del Diplomatico.
          Le immagini delle pergamene si consultano sull'archivio digitale ICAR del Ministero della cultura, collegato da ogni scheda documento.
        </p>
        <p>Come sono costruiti i dati è spiegato nella <Link to="/guida">Guida e metodo</Link>.</p>
      </section>
    </>
  );
}
