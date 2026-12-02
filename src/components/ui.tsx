import { useEffect, useId, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import type { Fonte } from "../data/types";
import { useData } from "../data/store";
import { FONTE_NOME, FONTE_SLOT, seriesVar } from "../lib/labels";

export function Icon({ name }: { name: "search" | "menu" | "sun" | "moon" | "auto" | "download" | "external" | "compare" | "table" | "chart" | "close" }) {
  const p: Record<string, ReactNode> = {
    search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>,
    menu: <path d="M4 7h16M4 12h16M4 17h16" />,
    sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>,
    moon: <path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5Z" />,
    auto: <><circle cx="12" cy="12" r="8" /><path d="M12 4v16" /><path d="M12 4a8 8 0 0 1 0 16Z" fill="currentColor" /></>,
    download: <path d="M12 4v11m0 0-4-4m4 4 4-4M5 20h14" />,
    external: <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />,
    compare: <path d="M8 4v16M16 4v16M4 8h4M16 16h4" />,
    table: <path d="M4 5h16v14H4zM4 10h16M10 10v9" />,
    chart: <path d="M5 19V9M12 19V5M19 19v-7" />,
    close: <path d="M6 6l12 12M18 6 6 18" />,
  };
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {p[name]}
    </svg>
  );
}

export function PageHead({ title, lede, crumbs, children }: { title: ReactNode; lede?: ReactNode; crumbs?: ReactNode; children?: ReactNode }) {
  return (
    <header className="page-head">
      {crumbs && <nav className="crumbs" aria-label="Percorso">{crumbs}</nav>}
      <h1>{title}</h1>
      {lede && <p className="page-head__lede">{lede}</p>}
      {children}
    </header>
  );
}

export function Section({ title, desc, actions, children, id }: { title: ReactNode; desc?: ReactNode; actions?: ReactNode; children: ReactNode; id?: string }) {
  return (
    <section className="section" id={id} aria-labelledby={id ? `${id}-t` : undefined}>
      <div className="section__head">
        <div className="stack" style={{ gap: "0.35rem" }}>
          <h2 id={id ? `${id}-t` : undefined}>{title}</h2>
          {desc && <p>{desc}</p>}
        </div>
        {actions && <div className="row">{actions}</div>}
      </div>
      {children}
    </section>
  );
}

/** Anima un numero (formato italiano, es. "10.159") da zero al valore, una volta sola. */
function CountUp({ text }: { text: string }) {
  const target = Number(text.replace(/\./g, ""));
  const [n, setN] = useState(() => (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? target : 0));
  useEffect(() => {
    if (n === target) return;
    let raf = 0;
    const t0 = performance.now(), dur = 700;
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / dur);
      setN(Math.round(target * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);
  return <>{n.toLocaleString("it-IT")}</>;
}

export function Fact({ v, l, big }: { v: ReactNode; l: ReactNode; big?: boolean }) {
  const animated = typeof v === "string" && /^\d{1,3}(\.\d{3})*$|^\d+$/.test(v);
  return (
    <div className={`fact${big ? " fact--big" : ""}`}>
      <span className="fact__v">{animated ? <CountUp text={v as string} /> : v}</span>
      <span className="fact__l">{l}</span>
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty" role="status">
      <h3>{title}</h3>
      {children && <p>{children}</p>}
    </div>
  );
}

export function FonteTag({ f, short }: { f: Fonte; short?: boolean }) {
  return (
    <span className="tag" title={FONTE_NOME[f]}>
      <span className="tag__dot" style={{ background: seriesVar(FONTE_SLOT[f]) }} />
      {short ? f : FONTE_NOME[f]}
    </span>
  );
}

export function PersonLink({ id, name }: { id?: string | null; name?: string | null }) {
  const { P } = useData();
  if (!id) return <span>{name ?? "persona non identificata"}</span>;
  const p = P.get(id);
  return (
    <Link className="person-name" to={`/persona/${encodeURIComponent(id)}`}>
      {name ?? p?.nome ?? id}
    </Link>
  );
}

export function FamLink({ k, name }: { k?: string | null; name?: string | null }) {
  const { F } = useData();
  if (!k) return <span className="muted">famiglia non indicata</span>;
  return <Link to={`/famiglia/${encodeURIComponent(k)}`}>{name ?? F.get(k)?.nome ?? k}</Link>;
}

export function DocLink({ id, children }: { id?: string | null; children?: ReactNode }) {
  const { D } = useData();
  if (!id) return null;
  return <Link to={`/documento/${encodeURIComponent(id)}`}>{children ?? D.get(id)?.tit ?? id}</Link>;
}

export function Chips<T extends string>({ options, value, onChange, label, multiple = true, render, counts, colors }: {
  options: readonly T[];
  value: T[];
  onChange: (v: T[]) => void;
  label: string;
  multiple?: boolean;
  render?: (o: T) => ReactNode;
  counts?: Partial<Record<T, number>>;
  colors?: Partial<Record<T, string>>;
}) {
  const id = useId();
  return (
    <div className="field" role="group" aria-labelledby={label ? id : undefined} aria-label={label ? undefined : "Opzioni"}>
      {label && <span id={id}>{label}</span>}
      <div className="chips">
        {options.map((o) => {
          const on = value.includes(o);
          return (
            <button
              key={o}
              type="button"
              className="chip"
              aria-pressed={on}
              onClick={() => onChange(multiple ? (on ? value.filter((x) => x !== o) : [...value, o]) : [o])}
            >
              {colors?.[o] && <span className="chip__dot" style={{ background: colors[o] }} />}
              {render ? render(o) : o}
              {counts?.[o] != null && <span className="chip__n">{counts[o]}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function YearRange({ min, max, value, onChange, label = "Periodo" }: { min: number; max: number; value: [number, number]; onChange: (v: [number, number]) => void; label?: string }) {
  const [a, b] = value;
  const pct = (x: number) => ((x - min) / Math.max(1, max - min)) * 100;
  return (
    <div className="range">
      <div className="range__label">
        <span>{label}</span>
        <span className="range__val">{a}–{b}</span>
      </div>
      <div className="range__track">
        <div className="range__fill" style={{ left: `${pct(a)}%`, width: `${pct(b) - pct(a)}%` }} />
        <input type="range" min={min} max={max} value={a} aria-label={`${label}: anno iniziale`} onChange={(e) => onChange([Math.min(+e.target.value, b), b])} />
        <input type="range" min={min} max={max} value={b} aria-label={`${label}: anno finale`} onChange={(e) => onChange([a, Math.max(+e.target.value, a)])} />
      </div>
    </div>
  );
}

export function Select<T extends string>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: { value: T; label: string }[] }) {
  return (
    <label className="field">
      {label && <span>{label}</span>}
      <select aria-label={label || undefined} className="select" value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange, label }: { tabs: { id: T; label: string }[]; value: T; onChange: (t: T) => void; label: string }) {
  return (
    <div className="tabs" role="tablist" aria-label={label}>
      {tabs.map((t) => (
        <button key={t.id} role="tab" type="button" className="tab" aria-selected={value === t.id} onClick={() => onChange(t.id)}>
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function Highlight({ text, terms, max }: { text: string; terms: string[]; max?: number }) {
  let t = text;
  if (max && t.length > max) {
    const low = t.toLowerCase();
    const first = terms.map((x) => low.indexOf(x)).filter((i) => i >= 0).sort((a, b) => a - b)[0] ?? 0;
    const start = Math.max(0, first - Math.floor(max / 3));
    t = (start > 0 ? "… " : "") + t.slice(start, start + max) + (start + max < text.length ? " …" : "");
  }
  if (!terms.length) return <>{t}</>;
  const re = new RegExp(`(${terms.map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "gi");
  const parts = t.split(re);
  return <>{parts.map((p, i) => (i % 2 ? <mark key={i}>{p}</mark> : p))}</>;
}

/**
 * Pannello dei filtri: gruppi con titolo e didascalia, riepilogo dei risultati e azzeramento.
 * side: colonna verticale a sinistra dei risultati, richiudibile (aperta su schermi larghi).
 */
export function FilterPanel({ children, summary, active = 0, onReset, actions, side, title = "Filtri" }: {
  children: ReactNode; summary?: ReactNode; active?: number; onReset?: () => void; actions?: ReactNode; side?: boolean; title?: string;
}) {
  const [open, setOpen] = useState(() => typeof window === "undefined" || window.innerWidth > 980);
  const status = (
    <>
      {summary}
      {active > 0 && <>{summary ? ". " : ""}{active === 1 ? "1 filtro attivo" : `${active} filtri attivi`}</>}
    </>
  );
  if (side) {
    return (
      <details className="fpanel fpanel--side" open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
        <summary>
          <span className="fpanel__title">{title}</span>
          <span className="fpanel__status" aria-live="polite">{status}</span>
        </summary>
        {active > 0 && onReset && <div className="fgroup" style={{ paddingBottom: 0 }}><button type="button" className="linkbtn small" onClick={onReset}>Azzera i filtri</button></div>}
        <div className="fpanel__grid">{children}</div>
        {actions && <div className="fpanel__foot"><span className="fpanel__actions">{actions}</span></div>}
      </details>
    );
  }
  return (
    <section className="fpanel" aria-label={title}>
      <div className="fpanel__grid">{children}</div>
      {(summary || onReset || actions) && (
        <div className="fpanel__foot">
          <span aria-live="polite">
            {status}
            {active > 0 && onReset && <>. <button type="button" className="linkbtn" onClick={onReset}>Azzera i filtri</button></>}
          </span>
          {actions && <span className="fpanel__actions">{actions}</span>}
        </div>
      )}
    </section>
  );
}

/** Blocco di contenuto con intestazione: separa le parti di una pagina. */
export function Block({ title, desc, actions, children, id }: { title: ReactNode; desc?: ReactNode; actions?: ReactNode; children: ReactNode; id?: string }) {
  return (
    <section className="block" id={id}>
      <div className="block__head">
        <h2>{title}</h2>
        {actions && <span className="row">{actions}</span>}
        {desc && <p>{desc}</p>}
      </div>
      {children}
    </section>
  );
}

export function FilterGroup({ label, hint, children, wide }: { label: string; hint?: ReactNode; children: ReactNode; wide?: boolean }) {
  const id = useId();
  return (
    <div className={`fgroup${wide ? " fgroup--wide" : ""}`} role="group" aria-labelledby={id}>
      <span className="fgroup__label" id={id}>{label}</span>
      {children}
      {hint && <span className="fgroup__hint">{hint}</span>}
    </div>
  );
}

export function Hint({ children }: { children: ReactNode }) {
  return <p className="hint">{children}</p>;
}
