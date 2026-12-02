/**
 * Grafici SVG leggeri, scritti per questa app (nessuna libreria esterna).
 * Regole: segni sottili, griglia a linea sottile, legenda per >= 2 serie, tooltip al passaggio,
 * vista tabella sempre disponibile, colori solo da token CSS (funzionano in chiaro e in scuro).
 */
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "./ui";

export interface ChartTable { columns: string[]; rows: (string | number | null)[][] }
export interface Series { name: string; color: string; values: number[] }

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(640);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(240, Math.floor(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

function niceTicks(max: number, n = 5) {
  if (max <= 0) return [0, 1];
  const raw = max / n, mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const out: number[] = [];
  for (let t = 0; t <= max + step * 0.001; t += step) out.push(Math.round(t * 1000) / 1000);
  if (out[out.length - 1] < max) out.push(out[out.length - 1] + step);
  return out;
}
const fmt = (v: number) => v.toLocaleString("it-IT", { maximumFractionDigits: 1 });

interface Tip { x: number; y: number; title: string; lines: { color?: string; text: string }[] }
function Tooltip({ tip, w }: { tip: Tip | null; w: number }) {
  if (!tip) return null;
  return (
    <div className="tooltip" style={{ left: Math.min(tip.x + 14, w - 230), top: tip.y + 12 }}>
      <strong>{tip.title}</strong>
      {tip.lines.map((l, i) => (
        <div key={i} className="row" style={{ gap: 6 }}>
          {l.color && <span className="legend__sw" style={{ background: l.color }} />}
          <span>{l.text}</span>
        </div>
      ))}
    </div>
  );
}

/** Serie nascoste dalla legenda: lette da Bars e Lines. */
const Hidden = createContext<Set<string>>(new Set());
const useVisible = (series: Series[]) => {
  const h = useContext(Hidden);
  return h.size ? series.filter((s) => !h.has(s.name)) : series;
};

/** Esporta l'SVG del grafico risolvendo variabili CSS e stili, cosi' il file e' autonomo. */
export async function exportChart(root: HTMLElement | null, name: string, kind: "svg" | "png") {
  const svg = root?.querySelector("svg");
  if (!svg) return;
  const css = getComputedStyle(document.documentElement);
  const clone = svg.cloneNode(true) as SVGSVGElement;
  const w = svg.clientWidth || Number(svg.getAttribute("width")), h = svg.clientHeight || Number(svg.getAttribute("height"));
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.setAttribute("width", String(w));
  clone.setAttribute("height", String(h));
  const ink2 = css.getPropertyValue("--ink-2").trim(), ink = css.getPropertyValue("--ink").trim();
  const style = document.createElementNS("http://www.w3.org/2000/svg", "style");
  style.textContent = `text{font-family:'Alegreya Sans',sans-serif;font-size:12px;fill:${ink2}} .ax--label,.ax--v{fill:${ink}} .ax--label{font-size:13px}`;
  clone.insertBefore(style, clone.firstChild);
  const bg = document.createElementNS("http://www.w3.org/2000/svg", "rect");
  bg.setAttribute("width", "100%"); bg.setAttribute("height", "100%"); bg.setAttribute("fill", css.getPropertyValue("--surface").trim());
  clone.insertBefore(bg, style.nextSibling);
  const text = new XMLSerializer().serializeToString(clone).replace(/var\((--[\w-]+)\)/g, (_, v) => css.getPropertyValue(v).trim());
  const file = name.replace(/[^\w-]+/g, "_").slice(0, 60) || "grafico";
  const blob = new Blob([text], { type: "image/svg+xml" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  if (kind === "svg") {
    a.href = url; a.download = `${file}.svg`; a.click();
  } else {
    const img = new Image();
    await new Promise((r) => { img.onload = r; img.src = url; });
    const c = document.createElement("canvas");
    c.width = w * 2; c.height = h * 2;
    const g = c.getContext("2d")!;
    g.scale(2, 2);
    g.drawImage(img, 0, 0);
    a.href = c.toDataURL("image/png"); a.download = `${file}.png`; a.click();
  }
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** Cornice comune: titolo, legenda (cliccabile), grafico o tabella, esportazione come immagine. */
export function Chart({ title, sub, legend, table, actions, children, hint }: {
  title: ReactNode; sub?: ReactNode; legend?: { label: string; color: string }[]; table?: ChartTable; actions?: ReactNode; children: ReactNode; hint?: ReactNode;
}) {
  const [showTable, setShowTable] = useState(false);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const body = useRef<HTMLDivElement>(null);
  const name = typeof title === "string" ? title : "grafico";
  const toggle = (l: string) => setHidden((h) => { const n = new Set(h); if (n.has(l)) n.delete(l); else n.add(l); return n; });
  return (
    <figure className="chart">
      <figcaption className="chart__head">
        <span className="stack" style={{ gap: 2 }}>
          <span className="chart__title">{title}</span>
          {sub && <span className="chart__sub">{sub}</span>}
        </span>
        <span className="chart__tools">
          {actions}
          {table && (
            <button type="button" className="btn btn--ghost" onClick={() => setShowTable((s) => !s)} aria-pressed={showTable}>
              <Icon name={showTable ? "chart" : "table"} /> {showTable ? "Grafico" : "Tabella"}
            </button>
          )}
          {!showTable && (
            <>
              <button type="button" className="btn btn--ghost" onClick={() => exportChart(body.current, name, "png")} title="Scarica come immagine PNG"><Icon name="download" /> PNG</button>
              <button type="button" className="btn btn--ghost" onClick={() => exportChart(body.current, name, "svg")} title="Scarica come immagine vettoriale SVG">SVG</button>
            </>
          )}
        </span>
      </figcaption>
      {legend && legend.length > 1 && !showTable && (
        <div className="legend" role="group" aria-label="Serie: clic per nascondere o mostrare" title="Clic su una voce per nasconderla o mostrarla">
          {legend.map((l) => (
            <button key={l.label} type="button" className="legend__item" aria-pressed={!hidden.has(l.label)} onClick={() => toggle(l.label)}>
              <span className="legend__sw" style={{ background: l.color }} />{l.label}
            </button>
          ))}
        </div>
      )}
      {showTable && table ? (
        <div className="table-wrap" style={{ maxHeight: 420, overflowY: "auto" }}>
          <table className="table">
            <thead><tr>{table.columns.map((c, i) => <th key={c + i} className={i ? "num" : undefined}>{c}</th>)}</tr></thead>
            <tbody>{table.rows.map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j} className={j && typeof v === "number" ? "num" : undefined}>{typeof v === "number" ? fmt(v) : v}</td>)}</tr>)}</tbody>
          </table>
        </div>
      ) : <div ref={body}><Hidden.Provider value={hidden}>{children}</Hidden.Provider></div>}
      {hint && !showTable && <p className="chart__hint">{hint}</p>}
    </figure>
  );
}

/** Barre verticali (impilate o affiancate). */
export function Bars({ categories, series, stacked = true, height = 320, showValues, onClick, ySuffix = "" }: {
  categories: string[]; series: Series[]; stacked?: boolean; height?: number; showValues?: boolean; onClick?: (i: number) => void; ySuffix?: string;
}) {
  const [ref, w] = useWidth<HTMLDivElement>();
  series = useVisible(series);
  const [tip, setTip] = useState<Tip | null>(null);
  const totals = categories.map((_, i) => (stacked ? series.reduce((s, x) => s + (x.values[i] ?? 0), 0) : Math.max(0, ...series.map((x) => x.values[i] ?? 0))));
  const ticks = niceTicks(Math.max(1, ...totals));
  const yMax = ticks[ticks.length - 1];
  const longest = Math.max(...categories.map((c) => c.length));
  const ml = 44, mr = 8, mt = showValues ? 18 : 8;
  const band = (w - ml - mr) / Math.max(1, categories.length);
  const rotate = longest * 6.5 > band;
  const mb = rotate ? Math.min(120, 14 + longest * 4.6) : 26;
  const ph = height - mt - mb;
  const sy = (v: number) => mt + ph - (v / yMax) * ph;
  const bw = Math.min(56, band * 0.68);
  return (
    <div ref={ref} style={{ position: "relative" }}>
      <svg width={w} height={height} role="img" className="svgchart">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={ml} x2={w - mr} y1={sy(t)} y2={sy(t)} stroke="var(--grid)" />
            <text x={ml - 6} y={sy(t) + 4} textAnchor="end" className="ax">{fmt(t)}{ySuffix}</text>
          </g>
        ))}
        {categories.map((c, i) => {
          const cx = ml + band * i + band / 2;
          let acc = 0;
          return (
            <g key={c + i} className={onClick ? "is-click" : undefined} onClick={() => onClick?.(i)}
              onMouseMove={(e) => setTip({ x: e.nativeEvent.offsetX, y: e.nativeEvent.offsetY, title: c, lines: series.filter((s) => s.values[i]).map((s) => ({ color: series.length > 1 ? s.color : undefined, text: `${series.length > 1 ? s.name + ": " : ""}${fmt(s.values[i])}${ySuffix}` })) })}
              onMouseLeave={() => setTip(null)}>
              <rect x={ml + band * i} y={mt} width={band} height={ph} fill="transparent" />
              {series.map((s, k) => {
                const v = s.values[i] ?? 0;
                if (!v) return null;
                if (stacked) {
                  const y0 = sy(acc + v), y1 = sy(acc);
                  acc += v;
                  return <rect key={k} className="bar-grow" style={{ animationDelay: `${i * 35}ms` }} x={cx - bw / 2} y={y0} width={bw} height={Math.max(0, y1 - y0 - (acc < totals[i] ? 2 : 0))} rx={acc >= totals[i] ? 3 : 0} fill={s.color} />;
                }
                const sw = bw / series.length;
                return <rect key={k} className="bar-grow" style={{ animationDelay: `${i * 35}ms` }} x={cx - bw / 2 + k * sw + 1} y={sy(v)} width={Math.max(1, sw - 2)} height={sy(0) - sy(v)} rx={3} fill={s.color} />;
              })}
              {showValues && totals[i] > 0 && <text x={cx} y={sy(totals[i]) - 5} textAnchor="middle" className="ax ax--v">{fmt(totals[i])}</text>}
              <text className="ax" textAnchor={rotate ? "end" : "middle"} transform={rotate ? `translate(${cx + 4},${mt + ph + 12}) rotate(-35)` : `translate(${cx},${mt + ph + 17})`}>{c}</text>
            </g>
          );
        })}
        <line x1={ml} x2={w - mr} y1={sy(0)} y2={sy(0)} stroke="var(--axis)" />
      </svg>
      <Tooltip tip={tip} w={w} />
    </div>
  );
}

/** Barre orizzontali impilate: una riga per categoria, segmenti per serie (nomi lunghi leggibili per intero). */
export function HStack({ labels, series, onClick }: { labels: string[]; series: Series[]; onClick?: (i: number) => void }) {
  const [ref, w] = useWidth<HTMLDivElement>();
  series = useVisible(series);
  const [tip, setTip] = useState<Tip | null>(null);
  const rowH = 28;
  const lw = Math.min(Math.max(90, Math.max(...labels.map((l) => l.length)) * 6.8), w * 0.4);
  const totals = labels.map((_, i) => series.reduce((s, x) => s + (x.values[i] ?? 0), 0));
  const vmax = Math.max(1, ...totals);
  const pw = Math.min(w - lw - 56, 720);
  return (
    <div ref={ref} style={{ position: "relative" }}>
      <svg width={w} height={labels.length * rowH + 4} role="img" className="svgchart">
        {labels.map((l, i) => {
          let acc = 0;
          return (
            <g key={l + i} transform={`translate(0,${i * rowH})`} className={onClick ? "is-click" : undefined} onClick={() => onClick?.(i)}
              onMouseMove={(e) => setTip({ x: e.nativeEvent.offsetX, y: e.nativeEvent.offsetY, title: `${l}: ${fmt(totals[i])}`, lines: series.filter((s) => s.values[i]).map((s) => ({ color: s.color, text: `${s.name}: ${fmt(s.values[i])}` })) })}
              onMouseLeave={() => setTip(null)}>
              <rect x={0} y={0} width={w} height={rowH} fill="transparent" />
              <text x={lw - 8} y={rowH / 2 + 4} textAnchor="end" className="ax ax--label">{l.length > lw / 6.5 ? l.slice(0, Math.floor(lw / 6.5) - 1) + "…" : l}</text>
              {series.map((s, k) => {
                const v = s.values[i] ?? 0;
                if (!v) return null;
                const x = lw + (acc / vmax) * pw, bw = (v / vmax) * pw;
                acc += v;
                const last = acc >= totals[i];
                return <rect key={k} className="hbar-grow" style={{ animationDelay: `${i * 30}ms` }} x={x} y={6} width={Math.max(1, bw - (last ? 0 : 2))} height={rowH - 12} rx={last ? 3 : 0} fill={s.color} />;
              })}
              <text x={lw + (totals[i] / vmax) * pw + 6} y={rowH / 2 + 4} className="ax ax--v">{fmt(totals[i])}</text>
            </g>
          );
        })}
      </svg>
      <Tooltip tip={tip} w={w} />
    </div>
  );
}

/** Barre orizzontali (classifiche). */
export function HBars({ labels, values, color = "var(--series-1)", onClick, suffix = "" }: { labels: string[]; values: number[]; color?: string; onClick?: (i: number) => void; suffix?: string }) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const rowH = 24;
  const lw = Math.min(Math.max(90, Math.max(...labels.map((l) => l.length)) * 6.6), w * 0.45);
  const vmax = Math.max(1, ...values);
  const pw = Math.min(w - lw - 56, 680); // barre non oltre 680px: restano leggibili anche a tutta larghezza
  return (
    <div ref={ref}>
      <svg width={w} height={labels.length * rowH + 4} role="img" className="svgchart">
        {labels.map((l, i) => (
          <g key={l + i} transform={`translate(0,${i * rowH})`} style={{ cursor: onClick ? "pointer" : undefined }} onClick={() => onClick?.(i)}>
            <title>{`${l}: ${fmt(values[i])}${suffix}`}</title>
            <text x={lw - 8} y={rowH / 2 + 4} textAnchor="end" className="ax ax--label">{l.length > lw / 6.4 ? l.slice(0, Math.floor(lw / 6.4) - 1) + "…" : l}</text>
            <rect className="hbar-grow" style={{ animationDelay: `${i * 30}ms` }} x={lw} y={5} width={Math.max(2, (values[i] / vmax) * pw)} height={rowH - 10} rx={3} fill={color} />
            <text x={lw + Math.max(2, (values[i] / vmax) * pw) + 6} y={rowH / 2 + 4} className="ax ax--v">{fmt(values[i])}{suffix}</text>
          </g>
        ))}
      </svg>
    </div>
  );
}

/** Linee (asse x numerico o per categorie), con crosshair, tooltip su tutte le serie e zoom: trascina per ingrandire. */
export function Lines({ x: xAll, series: seriesAll, height = 320, yMax: yMaxIn, ySuffix = "", xSuffix = "", markers, fill, diagonal, xLabel }: {
  x: (number | string)[]; series: Series[]; height?: number; yMax?: number; ySuffix?: string; xSuffix?: string; markers?: boolean; fill?: boolean; diagonal?: boolean; xLabel?: (v: number | string, i: number) => string;
}) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const visible = useVisible(seriesAll);
  const [hi, setHi] = useState<number | null>(null);
  const [dom, setDom] = useState<[number, number] | null>(null);
  const [brush, setBrush] = useState<[number, number] | null>(null);
  useEffect(() => { setDom(null); }, [xAll.length]);
  const [i0, i1] = dom ?? [0, xAll.length - 1];
  const x = xAll.slice(i0, i1 + 1);
  const series = visible.map((s) => ({ ...s, values: s.values.slice(i0, i1 + 1) }));
  const numeric = x.every((v) => typeof v === "number");
  const ticks = niceTicks(yMaxIn ?? Math.max(1, ...series.flatMap((s) => s.values)));
  const yMax = yMaxIn ?? ticks[ticks.length - 1];
  const yt = yMaxIn ? niceTicks(yMaxIn).filter((t) => t <= yMaxIn) : ticks;
  const ml = 44, mr = 12, mt = 8;
  const longest = numeric ? 4 : Math.max(...x.map((v) => String(v).length));
  const rotate = !numeric && longest * 6 > (w - ml) / Math.max(1, x.length);
  const mb = rotate ? Math.min(110, 14 + longest * 4.6) : 26;
  const ph = height - mt - mb;
  const xs = numeric ? (x as number[]) : x.map((_, i) => i);
  const x0 = Math.min(...xs), x1 = Math.max(...xs);
  const sx = (v: number) => ml + (x1 === x0 ? 0.5 : (v - x0) / (x1 - x0)) * (w - ml - mr);
  const sy = (v: number) => mt + ph - (Math.min(v, yMax) / yMax) * ph;
  const path = (vals: number[]) => vals.map((v, i) => `${i ? "L" : "M"}${sx(xs[i]).toFixed(1)},${sy(v).toFixed(1)}`).join("");
  const xticks = numeric ? niceTicks(x1 - x0, Math.max(2, Math.floor(w / 110))).map((t) => x0 + t).filter((t) => t <= x1) : xs;
  const label = (v: number | string, i: number) => (xLabel ? xLabel(v, i) : `${typeof v === "number" ? fmt(v) : v}${xSuffix}`);
  const nearestIdx = (px: number) => { let best = 0; xs.forEach((v, i) => { if (Math.abs(sx(v) - px) < Math.abs(sx(xs[best]) - px)) best = i; }); return best; };
  const canZoom = xAll.length > 6;
  return (
    <div ref={ref} style={{ position: "relative" }}>
      {dom && <button type="button" className="btn zoom-reset" onClick={() => setDom(null)}>Reimposta lo zoom</button>}
      <svg width={w} height={height} role="img" className="svgchart" style={{ cursor: canZoom ? "crosshair" : undefined }}
        onMouseDown={(e) => { if (canZoom) setBrush([e.nativeEvent.offsetX, e.nativeEvent.offsetX]); }}
        onMouseMove={(e) => {
          const px = e.nativeEvent.offsetX;
          if (brush) setBrush([brush[0], px]);
          setHi(nearestIdx(px));
        }}
        onMouseUp={() => {
          if (brush && Math.abs(brush[1] - brush[0]) > 12) {
            const a = nearestIdx(Math.min(...brush)), b = nearestIdx(Math.max(...brush));
            if (b - a >= 1) setDom([i0 + a, i0 + b]);
          }
          setBrush(null);
        }}
        onDoubleClick={() => setDom(null)}
        onMouseLeave={() => { setHi(null); setBrush(null); }}>
        {yt.map((t) => (
          <g key={t}>
            <line x1={ml} x2={w - mr} y1={sy(t)} y2={sy(t)} stroke="var(--grid)" />
            <text x={ml - 6} y={sy(t) + 4} textAnchor="end" className="ax">{fmt(t)}{ySuffix}</text>
          </g>
        ))}
        {xticks.map((t, i) => (
          <text key={i} className="ax" textAnchor={rotate ? "end" : "middle"} transform={rotate ? `translate(${sx(t) + 4},${mt + ph + 12}) rotate(-35)` : `translate(${sx(t)},${mt + ph + 17})`}>
            {numeric ? `${fmt(t)}${xSuffix}` : String(x[i])}
          </text>
        ))}
        <line x1={ml} x2={w - mr} y1={sy(0)} y2={sy(0)} stroke="var(--axis)" />
        {diagonal && !dom && <line x1={sx(x0)} y1={sy(0)} x2={sx(x1)} y2={sy(yMax)} stroke="var(--axis)" />}
        {fill && series[0] && <path d={`${path(series[0].values)}L${sx(xs[xs.length - 1])},${sy(0)}L${sx(xs[0])},${sy(0)}Z`} fill={series[0].color} opacity={0.12} />}
        {series.map((s) => <path key={s.name} className="line-draw" pathLength={1} d={path(s.values)} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" />)}
        {markers && series.map((s) => s.values.map((v, i) => <circle key={s.name + i} cx={sx(xs[i])} cy={sy(v)} r={4} fill={s.color} stroke="var(--surface)" strokeWidth={2} />))}
        {brush && <rect className="brush" x={Math.min(...brush)} y={mt} width={Math.abs(brush[1] - brush[0])} height={ph} />}
        {hi != null && !brush && hi < xs.length && (
          <g pointerEvents="none">
            <line x1={sx(xs[hi])} x2={sx(xs[hi])} y1={mt} y2={mt + ph} stroke="var(--ink-3)" />
            {series.map((s) => <circle key={s.name} cx={sx(xs[hi])} cy={sy(s.values[hi])} r={4.5} fill={s.color} stroke="var(--surface)" strokeWidth={2} />)}
          </g>
        )}
      </svg>
      {hi != null && !brush && hi < xs.length && (
        <Tooltip w={w} tip={{
          x: sx(xs[hi]), y: 10, title: label(x[hi], i0 + hi),
          lines: [...series].sort((a, b) => b.values[hi] - a.values[hi]).slice(0, 12).map((s) => ({ color: series.length > 1 ? s.color : undefined, text: `${series.length > 1 ? s.name + ": " : ""}${fmt(s.values[hi])}${ySuffix}` })),
        }} />
      )}
      {canZoom && <p className="chart__hint">Passa sopra per leggere i valori. Trascina sul grafico per ingrandire un intervallo, doppio clic per tornare alla vista intera.</p>}
    </div>
  );
}

/** Mappa di calore con rampa sequenziale a una tinta (valori 0-max). */
export function Heat({ rows, cols, z, max = 100, suffix = "%" }: { rows: string[]; cols: string[]; z: (number | null)[][]; max?: number; suffix?: string }) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const lw = 48, top = 22;
  const cw = (w - lw) / Math.max(1, cols.length), ch = Math.min(42, cw * 0.8);
  const step = (v: number) => Math.min(5, Math.floor((v / max) * 5) + 1);
  return (
    <div ref={ref}>
      <svg width={w} height={top + rows.length * ch + 4} role="img" className="svgchart">
        {cols.map((c, j) => <text key={c} x={lw + j * cw + cw / 2} y={14} textAnchor="middle" className="ax">{c}</text>)}
        {rows.map((r, i) => (
          <g key={r}>
            <text x={lw - 8} y={top + i * ch + ch / 2 + 4} textAnchor="end" className="ax">{r}</text>
            {cols.map((c, j) => {
              const v = z[i][j];
              const s = v == null ? 0 : step(v);
              return (
                <g key={c}>
                  <title>{v == null ? `${r}` : `dei Savi del ${r}, il ${fmt(v)}${suffix} torna nel ${c}`}</title>
                  <rect x={lw + j * cw + 1} y={top + i * ch + 1} width={cw - 2} height={ch - 2} rx={2} fill={v == null ? "var(--band-2)" : `var(--seq-${s})`} />
                  {v != null && <text x={lw + j * cw + cw / 2} y={top + i * ch + ch / 2 + 4} textAnchor="middle" className="ax" style={{ fill: s >= 4 ? "var(--surface)" : "var(--ink)" }}>{Math.round(v)}</text>}
                </g>
              );
            })}
          </g>
        ))}
      </svg>
    </div>
  );
}

/** Raccoglie tutti i grafici visibili in un elemento e li restituisce come PNG e SVG (per lo ZIP dei report). */
export async function collectCharts(root: HTMLElement): Promise<{ name: string; content: Blob }[]> {
  const css = getComputedStyle(document.documentElement);
  const out: { name: string; content: Blob }[] = [];
  const figs = [...root.querySelectorAll("figure.chart")];
  let i = 0;
  for (const fig of figs) {
    const svg = fig.querySelector("svg.svgchart") as SVGSVGElement | null;
    if (!svg) continue;
    i++;
    const title = (fig.querySelector(".chart__title")?.textContent ?? `grafico ${i}`).replace(/[^\wÀ-ſ -]+/g, "").trim().replace(/\s+/g, "_").slice(0, 60);
    const w = svg.clientWidth, h = svg.clientHeight;
    const clone = svg.cloneNode(true) as SVGSVGElement;
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    clone.setAttribute("width", String(w)); clone.setAttribute("height", String(h));
    const style = document.createElementNS("http://www.w3.org/2000/svg", "style");
    style.textContent = `text{font-family:'Alegreya Sans',sans-serif;font-size:12px;fill:${css.getPropertyValue("--ink-2")}}`;
    clone.insertBefore(style, clone.firstChild);
    const bg = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    bg.setAttribute("width", "100%"); bg.setAttribute("height", "100%"); bg.setAttribute("fill", "#ffffff");
    clone.insertBefore(bg, style.nextSibling);
    const text = new XMLSerializer().serializeToString(clone).replace(/var\((--[\w-]+)\)/g, (_, v) => css.getPropertyValue(v).trim());
    const svgBlob = new Blob([text], { type: "image/svg+xml" });
    out.push({ name: `${String(i).padStart(2, "0")}_${title}.svg`, content: svgBlob });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    await new Promise((r) => { img.onload = r; img.src = url; });
    const c = document.createElement("canvas");
    c.width = w * 3; c.height = h * 3;
    const g = c.getContext("2d")!;
    g.scale(3, 3); g.drawImage(img, 0, 0);
    const png = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), "image/png"));
    out.push({ name: `${String(i).padStart(2, "0")}_${title}.png`, content: png });
    URL.revokeObjectURL(url);
  }
  return out;
}
