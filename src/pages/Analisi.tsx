import { useMemo, type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { PageHead } from "../components/ui";
import { useData } from "../data/store";
import { cohorts, rolling, serviceCounts, UNIT_LABEL } from "../lib/analytics";
import { countBy, num, pct, topEntries } from "../lib/format";
import { AnzCariche, AnzClassifiche, AnzFacts, AnzFamiglie, AnzFilters, AnzProfessioni, AnzProvider, AnzRicambio, labelFor, useAnz } from "./Anzianato";
import { NotFound } from "./NotFound";
import { SaviCerchi, SaviCommissioni, SaviFilters, SaviProvider, useSavi } from "./Savi";

type Group = "Anzianato" | "Consiglio dei Savi";
interface Cap { id: string; group: Group; nav: string; q: string; method: string; Lead: () => ReactNode; Body: () => ReactNode }

const B = ({ children }: { children: ReactNode }) => <strong>{children}</strong>;

const CAPITOLI: Cap[] = [
  {
    id: "famiglie", group: "Anzianato", nav: "Famiglie al potere",
    q: "Quali famiglie dominavano il collegio?",
    method: "Conteggio delle cariche per famiglia nel periodo scelto, con la curva cumulata anno per anno. La famiglia è quella annotata nella fonte o, se manca, quella della persona.",
    Lead: () => {
      const { fr, range } = useAnz();
      const data = useData();
      const c = useMemo(() => topEntries(countBy(fr, (a) => a.fk)), [fr]);
      const top10 = c.slice(0, 10).reduce((s, [, n]) => s + n, 0);
      if (!c.length) return null;
      return <>Tra il {range[0]} e il {range[1]} le dieci famiglie più presenti hanno occupato <B>{pct((top10 / fr.length) * 100)}</B> delle {num(fr.length)} cariche. In testa c'è la famiglia <B>{data.F.get(c[0][0])?.nome}</B>, con {num(c[0][1])} cariche.</>;
    },
    Body: AnzFamiglie,
  },
  {
    id: "mestieri", group: "Anzianato", nav: "Mestieri",
    q: "Che mestiere facevano gli Anziani?",
    method: "Mestieri annotati accanto ai nomi, riuniti con il glossario del ricercatore (Vinaio e Vinarius, Tavernaio e Tabernarius contano insieme).",
    Lead: () => {
      const { fr } = useAnz();
      const withP = fr.filter((a) => a.prof);
      const top = topEntries(countBy(withP, (a) => a.prof))[0];
      const a2 = fr.filter((a) => a.r === "anziano #2");
      if (!top) return <>Nelle cariche scelte non è indicato alcun mestiere.</>;
      return <>Il mestiere è indicato per <B>{pct(fr.length ? (withP.length / fr.length) * 100 : 0)}</B> delle cariche; il più frequente è <B>{top[0]}</B> ({num(top[1])}). Tra gli Anziani #2, il seggio delle Arti, il mestiere compare nel {pct(a2.length ? (a2.filter((a) => a.prof).length / a2.length) * 100 : 0)} dei casi.</>;
    },
    Body: AnzProfessioni,
  },
  {
    id: "cariche", group: "Anzianato", nav: "Distribuzione delle cariche",
    q: "Come si ripartivano priorati e seggi?",
    method: "Incrocio tra famiglie e cariche (priore, anziano #1 e #2, cancellieri e notai) e tra quartieri e cariche.",
    Lead: () => {
      const { fr } = useAnz();
      const data = useData();
      const pri = fr.filter((a) => a.r === "priore");
      const fams = topEntries(countBy(pri, (a) => a.fk));
      if (!pri.length) return <>Il ruolo di priore non è tra le cariche considerate.</>;
      return <>I {num(pri.length)} priorati del periodo sono andati a <B>{num(fams.length)} famiglie</B>; la sola famiglia {data.F.get(fams[0]?.[0] ?? "")?.nome ?? "?"} ne ha espressi <B>{num(fams[0]?.[1] ?? 0)}</B>.</>;
    },
    Body: AnzCariche,
  },
  {
    id: "ricambio", group: "Anzianato", nav: "Ricambio nel tempo",
    q: "Quanto ruotava davvero il potere?",
    method: "Gli stessi quattro metodi della versione precedente (consiglio dopo consiglio, finestre di anni, ritorni al potere, concentrazione), verificati da test automatici. L'unità di analisi si sceglie sotto.",
    Lead: () => {
      const { ft, roles, unit, range } = useAnz();
      const data = useData();
      const r = useMemo(() => rolling(data.anz, ft, roles, 3, unit), [data, ft, roles, unit]);
      const c = useMemo(() => cohorts(ft, roles, unit, range[0], range[1], 5), [ft, roles, unit, range]);
      if (!r) return null;
      return <>Da un consiglio a quello di sei mesi dopo cambia <B>{pct(r.avgTurnover)}</B> delle {UNIT_LABEL[unit].plural}: è l'effetto del divieto di rielezione. Ma tra finestre di cinque anni i volti nuovi scendono a <B>{pct(c.avg)}</B>: un nucleo stabile si alternava nei seggi.</>;
    },
    Body: AnzRicambio,
  },
  {
    id: "classifiche", group: "Anzianato", nav: "Classifiche",
    q: "Chi ha ricoperto più cariche?",
    method: "Classifica libera per persona, nome come nella fonte, famiglia, quartiere, mestiere o settore.",
    Lead: () => {
      const { fr } = useAnz();
      const data = useData();
      const top = serviceCounts(fr, null, "p")[0];
      if (!top) return null;
      return <>La persona con più cariche nel periodo è <B>{labelFor(data, "p", top[0])}</B>, con {num(top[1])} presenze nel collegio.</>;
    },
    Body: AnzClassifiche,
  },
  {
    id: "cerchi", group: "Consiglio dei Savi", nav: "Cerchi di potere",
    q: "Chi contava davvero nel governo?",
    method: "Definizione dei cerchi C0-C4 della versione precedente, con il legame tra un Savio e un Anziano stabilito dall'ID e non dalla somiglianza del nome.",
    Lead: () => {
      const { res } = useSavi();
      const both = res.cerchi.C1.length + res.cerchi.C2.length;
      return <>Dei <B>{num(res.savi.size)} Savi</B> convocati nelle commissioni scelte, <B>{num(both)}</B> ({pct(res.savi.size ? (both / res.savi.size) * 100 : 0)}) hanno seduto anche tra gli Anziani: è il nucleo del ceto di governo.</>;
    },
    Body: SaviCerchi,
  },
  {
    id: "commissioni", group: "Consiglio dei Savi", nav: "Le commissioni",
    q: "Le commissioni dei Savi erano sempre le stesse persone?",
    method: "Presenze per anno, sedute con data e quota di Savi che ricompare da una commissione all'altra.",
    Lead: () => {
      const { assidui } = useSavi();
      const data = useData();
      const more = assidui.filter(([, e]) => e.anni.size > 1).length;
      const top = assidui[0];
      if (!top) return null;
      return <><B>{pct(assidui.length ? (more / assidui.length) * 100 : 0)}</B> dei Savi siede in più di una commissione. Il più assiduo è <B>{data.P.get(top[0])?.nome}</B>, con {num(top[1].n)} presenze in {top[1].anni.size} commissioni.</>;
    },
    Body: SaviCommissioni,
  },
];

const GROUPS: Group[] = ["Anzianato", "Consiglio dei Savi"];

export function Analisi() {
  return (
    <AnzProvider>
      <SaviProvider>
        <AnalisiInner />
      </SaviProvider>
    </AnzProvider>
  );
}

function AnalisiInner() {
  const { cap } = useParams();
  if (!cap) return <Indice />;
  const i = CAPITOLI.findIndex((c) => c.id === cap);
  if (i < 0) return <NotFound what={`il capitolo "${cap}"`} />;
  const c = CAPITOLI[i];
  const prev = CAPITOLI[i - 1], next = CAPITOLI[i + 1];
  return (
    <div className="analysis">
      <aside className="analysis__side">
        <LocalNav current={c.id} />
        {c.group === "Anzianato" ? <AnzFilters side /> : <SaviFilters side />}
      </aside>
      <article>
        <header className="chapter-head">
          <nav className="crumbs" aria-label="Percorso"><Link to="/analisi">Analisi</Link><span aria-hidden="true">/</span><span>{c.group}</span></nav>
          <h1 className="chapter-head__q">{c.q}</h1>
        </header>
        <div className="keyresult">
          <p className="lead" aria-live="polite"><c.Lead /></p>
        </div>
        <p className="method" style={{ margin: "0.5rem 0 2.5rem" }}>{c.method} I filtri sono nella colonna a sinistra.</p>
        <c.Body />
        <nav className="chapter-nav" aria-label="Capitoli vicini">
          {prev ? <Link to={`/analisi/${prev.id}`}><small>Capitolo precedente</small>{prev.q}</Link> : <span />}
          {next ? <Link to={`/analisi/${next.id}`} style={{ textAlign: "right" }}><small>Capitolo successivo</small>{next.q}</Link> : <span />}
        </nav>
      </article>
    </div>
  );
}

function LocalNav({ current }: { current: string }) {
  return (
    <nav className="localnav" aria-label="Capitoli dell'analisi">
      {GROUPS.map((g) => (
        <div key={g} className="localnav__group">
          <h2>{g}</h2>
          <ol>
            {CAPITOLI.filter((c) => c.group === g).map((c) => (
              <li key={c.id}><Link to={`/analisi/${c.id}`} aria-current={c.id === current ? "page" : undefined}>{c.nav}</Link></li>
            ))}
          </ol>
        </div>
      ))}
    </nav>
  );
}

function Indice() {
  return (
    <>
      <PageHead
        title="Analisi"
        lede="Sette domande sul governo di Pisa, ognuna con il suo capitolo. Ogni risposta si ricalcola sui filtri che scegli: periodo, cariche, commissioni dei Savi."
      />
      <AnzFacts />
      {GROUPS.map((g) => (
        <section key={g} className="section">
          <h2 style={{ marginBottom: "1.25rem" }}>{g}</h2>
          <div className="paths">
            {CAPITOLI.filter((c) => c.group === g).map((c) => (
              <div key={c.id} className="path">
                <h3><Link to={`/analisi/${c.id}`}>{c.q}</Link></h3>
                <p className="muted"><c.Lead /></p>
              </div>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
