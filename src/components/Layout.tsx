import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { useData } from "../data/store";
import { CommandPalette } from "./CommandPalette";
import { ErrorBoundary } from "./ErrorBoundary";
import { Icon } from "./ui";

/** Quattro destinazioni, ognuna con le pagine che ne fanno parte (per evidenziare la voce giusta). */
const NAV = [
  { to: "/persone", label: "Persone", match: ["/persone", "/persona/", "/famiglia", "/confronta"] },
  { to: "/archivio", label: "Archivio", match: ["/archivio", "/documento/"] },
  { to: "/analisi", label: "Analisi", match: ["/analisi"] },
  { to: "/rete", label: "Rete", match: ["/rete"] },
];


export function Brand() {
  return (
    <svg className="brand__mark" viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="6" fill="var(--pisa)" />
      <path d="M14 5h4v7h7v4h-7v11h-4V16H7v-4h7z" fill="#fff" />
      <circle cx="9" cy="7.5" r="1.6" fill="#fff" /><circle cx="23" cy="7.5" r="1.6" fill="#fff" />
      <circle cx="9" cy="20.5" r="1.6" fill="#fff" /><circle cx="23" cy="20.5" r="1.6" fill="#fff" />
    </svg>
  );
}

export function Layout({ children }: { children: ReactNode }) {
  const { meta } = useData();
  const [palette, setPalette] = useState(false);
  const [menu, setMenu] = useState(false);
  const loc = useLocation();

  // graffe obbligatorie: scrollTo nei browser recenti restituisce una Promise, che React scambierebbe per la funzione di pulizia
  useEffect(() => {
    setMenu(false);
    window.scrollTo(0, 0);
  }, [loc.pathname]);
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      const typing = t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable);
      if ((e.key === "k" && (e.ctrlKey || e.metaKey)) || (e.key === "/" && !typing)) {
        e.preventDefault();
        setPalette(true);
      }
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);

  const active = (m: string[]) => m.some((p) => loc.pathname === p || loc.pathname.startsWith(p.endsWith("/") ? p : `${p}/`) || loc.pathname === p);

  return (
    <>
      <a className="sr-only" href="#contenuto" onClick={(e) => { e.preventDefault(); document.getElementById("contenuto")?.focus(); }}>Vai al contenuto</a>
      <header className="masthead">
        <div className="masthead__inner">
          <Link to="/" className="brand" aria-label="Pagina iniziale">
            <Brand />
            <span className="brand__name">Pisa, governo e società<span className="brand__sub">Prosopografia del Comune, {meta.anni[0]}–{meta.anni[1]}</span></span>
          </Link>
          <nav className="mainnav" data-open={menu} aria-label="Sezioni">
            {NAV.map((n) => <Link key={n.to} to={n.to} aria-current={active(n.match) ? "page" : undefined}>{n.label}</Link>)}
          </nav>
          <div className="masthead__tools">
            <button type="button" className="search-trigger" onClick={() => setPalette(true)} aria-label="Cerca in tutto l'archivio">
              <Icon name="search" /> <span className="search-trigger__label">Cerca persone, famiglie, documenti</span>
              <span className="kbd" aria-hidden="true">Ctrl K</span>
            </button>
            <button type="button" className="icon-btn menu-btn" onClick={() => setMenu((m) => !m)} aria-label="Menu" aria-expanded={menu}>
              <Icon name="menu" />
            </button>
          </div>
        </div>
      </header>
      <main id="contenuto" className="page" tabIndex={-1}>
        <ErrorBoundary resetKey={loc.pathname + loc.search}><div className="route-fade" key={loc.pathname}>{children}</div></ErrorBoundary>
      </main>
      <footer className="footer">
        <div className="footer__inner">
          <nav className="footer__links" aria-label="Dati e documentazione">
            <Link to="/qualita">Qualità dei dati</Link>
            <Link to="/esporta">Esporta i dati</Link>
            <Link to="/guida">Guida e metodo</Link>
            <Link to="/crediti">Crediti e citazione</Link>
          </nav>
          <span className="footer__meta">
            A cura di Gennaro Agrippa ed Enrico Santoro. Uso e citazione da concordare con gli autori. Dati aggiornati al {meta.generato.split(" ")[0].split("-").reverse().join("/")}.
          </span>
        </div>
      </footer>
      <CommandPalette open={palette} onClose={() => setPalette(false)} />
    </>
  );
}
