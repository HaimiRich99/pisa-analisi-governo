# Pisa, governo e società (1339–1402)

App statica per la prosopografia del Comune di Pisa: Anzianato, Consiglio dei Savi, registri Comune A 39 / A 145, pergamene del Diplomatico e schede di cancelleria A 66-70. È pensata per GitHub Pages: niente server, i dati vengono elaborati in Python al momento del build.

## Cosa contiene

Quattro sezioni nella testata, più i dati nel piè di pagina.

| Sezione | Cosa fa |
|---|---|
| Persone | Il cercatore: risultati con filtri (fonte, periodo, quartiere, profilo sociale), tolleranza delle grafie (esatta, normale, ampia), attestazioni espandibili; famiglie; confronto tra due persone. Ogni persona ha la sua scheda con timeline a fasce, attestazioni con link ICAR, co-presenze, famiglia, varianti |
| Archivio | Ricerca a faccette su documenti (full-text, fonte, fondo, tipologia, periodo) e attestazioni (categoria di ruolo, parentela, citati, profilo sociale); pagina di ogni documento |
| Analisi | Sette capitoli, ognuno una domanda con il risultato calcolato sui filtri scelti: famiglie al potere, mestieri, distribuzione delle cariche, ricambio (rolling, coorti, ricorrenza, concentrazione), classifiche, cerchi di potere dei Savi, commissioni. Report .md, grafici esportabili in PNG/SVG, legenda cliccabile, vista tabella |
| Rete | Esploratore delle co-presenze (Diplomatico, Comune A 39, A 145): filtri per fonte, periodo, ruoli che contano come legame, legame minimo; colori per cariche, quartiere o profilo; selezione senza cambiare pagina, rete personale con layout ricalcolato |
| Piè di pagina | Qualità dei dati, Esporta (CSV, Excel, ZIP per un assistente AI), Guida e metodo |

## Struttura

```
data/sources/        fonti (consegne Gemini con ID + estratti delle fonti storiche)
pipeline/            import_sources.py, build.py, ruoli.py (Python)
public/data/         JSON generati dal build (non versionati)
src/                 app React + TypeScript (grafici SVG propri, nessuna libreria di charting)
tests/               test di parità: le metriche TypeScript = quelle Python di app.py
.github/workflows/   build e pubblicazione su GitHub Pages
```

## Comandi

Servono Python 3.11+ e Node 20+.

```bash
pip install -r pipeline/requirements.txt
npm ci

npm run data      # python pipeline/build.py: unisce e valida le fonti, genera public/data/*.json
npm run dev       # sviluppo su http://localhost:5173
npm test          # test di parità con gli algoritmi Python
npm run build     # controllo dei tipi + build statico in dist/
```

## Aggiornare i dati

1. Copia la nuova consegna nel repo:
   `python pipeline/import_sources.py --gemini "../Id comune pisano"`
   (aggiungi `--legacy "../app streamlit"` solo per reimportare le fonti storiche).
2. `npm run data`. Se una colonna attesa manca, il build si ferma con un messaggio chiaro.
3. Commit e push su `main`: la GitHub Action ricostruisce dati e sito e pubblica.

Per correggere a mano la categoria di un ruolo del Diplomatico: `data/sources/mappings/ruoli_override.csv` (`ruolo_originale;categoria_manuale`).

## Pubblicazione su GitHub Pages

Nel repository: **Settings → Pages → Source: GitHub Actions**. Il routing usa l'hash (`#/persona/01_0379`), quindi il sito funziona in qualunque sottocartella senza configurazione.
