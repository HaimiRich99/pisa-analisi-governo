import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

export interface TlItem {
  x: number;
  lane: string;
  color: string;
  precise: boolean;
  kind: "bar" | "dot";
  hollow?: boolean;
  title: string;
  sub?: string;
  href?: string;
  key: string;
}

/**
 * Carriera come istogramma a unità: una colonna per anno, un quadratino per attestazione,
 * colorato per fonte e impilato. Le attestazioni con data solo annuale o semplici citazioni sono vuote.
 * Con due persone (lane con prefisso "a:" e "b:") la seconda è disegnata sotto l'asse, a specchio.
 */
export function Timeline({ items, lanes, range, sharedXs, topLabel, bottomLabel }: {
  items: TlItem[];
  lanes: { id: string; label: string }[];
  range?: [number, number];
  sharedXs?: number[];
  topLabel?: string;
  bottomLabel?: string;
  laneH?: number;
  labelW?: number;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(800);
  const [tip, setTip] = useState<{ x: number; y: number; it: TlItem } | null>(null);
  const nav = useNavigate();

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(300, e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const mirrored = lanes.some((l) => l.id.startsWith("b:"));
  const laneOrder = useMemo(() => new Map(lanes.map((l, i) => [l.id, i])), [lanes]);

  const { y0, y1, cols, maxUp, maxDown } = useMemo(() => {
    const ys = items.map((i) => Math.floor(i.x));
    let a = range ? range[0] : ys.length ? Math.min(...ys) - 1 : 1340;
    let b = range ? range[1] : ys.length ? Math.max(...ys) + 1 : 1400;
    if (b - a < 8) { const pad = Math.ceil((8 - (b - a)) / 2); a -= pad; b += pad; }
    const cols = new Map<number, { up: TlItem[]; down: TlItem[] }>();
    for (const it of items) {
      const y = Math.floor(it.x);
      if (y < a || y > b) continue;
      const c = cols.get(y) ?? cols.set(y, { up: [], down: [] }).get(y)!;
      (mirrored && it.lane.startsWith("b:") ? c.down : c.up).push(it);
    }
    const byLane = (p: TlItem, q: TlItem) => (laneOrder.get(p.lane) ?? 0) - (laneOrder.get(q.lane) ?? 0) || p.x - q.x;
    for (const c of cols.values()) { c.up.sort(byLane); c.down.sort(byLane); }
    const vals = [...cols.values()];
    return { y0: a, y1: b, cols, maxUp: Math.max(1, ...vals.map((c) => c.up.length)), maxDown: mirrored ? Math.max(1, ...vals.map((c) => c.down.length)) : 0 };
  }, [items, range, mirrored, laneOrder]);

  const n = y1 - y0 + 1;
  const ml = 8, mr = 8;
  const colW = (w - ml - mr) / n;
  const cellBase = Math.max(3, Math.min(12, Math.floor(colW - 2)));
  const maxStack = Math.max(maxUp, maxDown);
  const cell = Math.max(3, Math.min(cellBase, Math.floor(180 / maxStack)));
  const gap = cell >= 6 ? 2 : 1;
  const unit = cell + gap;
  const axisH = 24;
  const upH = maxUp * unit + 6;
  const downH = mirrored ? maxDown * unit + 6 : 0;
  const base = 6 + upH;
  const h = base + axisH + downH + 4;
  const cx = (y: number) => ml + (y - y0) * colW + colW / 2;
  const step = n > 50 ? 10 : n > 24 ? 5 : n > 12 ? 2 : 1;
  const ticks: number[] = [];
  for (let t = Math.ceil(y0 / step) * step; t <= y1; t += step) ticks.push(t);
  const shared = new Set((sharedXs ?? []).map((x) => Math.floor(x)));
  const legend = useMemo(() => {
    const m = new Map<string, string>();
    for (const l of lanes) {
      const name = l.label.includes(": ") ? l.label.split(": ").slice(1).join(": ") : l.label;
      const it = items.find((i) => i.lane === l.id);
      if (it && !m.has(name)) m.set(name, it.color);
    }
    return [...m.entries()];
  }, [lanes, items]);
  const animKey = `${items.length}-${y0}-${y1}`;

  const square = (it: TlItem, i: number, y: number, k: number, down: boolean) => {
    const x = cx(y) - cell / 2;
    const top = down ? base + axisH + k * unit : base - (k + 1) * unit;
    const hollow = !!it.hollow;
    return (
      <rect
        key={it.key}
        className="tl-cell"
        style={{ animationDelay: `${Math.min(900, (y - y0) * 14 + k * 18)}ms` }}
        x={x + (hollow ? 0.75 : 0)}
        y={top + (hollow ? 0.75 : 0)}
        width={cell - (hollow ? 1.5 : 0)}
        height={cell - (hollow ? 1.5 : 0)}
        rx={Math.min(2.5, cell / 4)}
        fill={hollow ? "var(--surface)" : it.color}
        stroke={hollow ? it.color : "none"}
        strokeWidth={hollow ? 1.5 : 0}
        tabIndex={0}
        role={it.href ? "link" : undefined}
        aria-label={`${y}: ${it.title}${it.sub ? `, ${it.sub}` : ""}`}
        onMouseEnter={() => setTip({ x: cx(y), y: down ? top + cell + 6 : top - 6, it })}
        onMouseLeave={() => setTip(null)}
        onFocus={() => setTip({ x: cx(y), y: top, it })}
        onBlur={() => setTip(null)}
        onClick={() => it.href && nav(it.href)}
        onKeyDown={(e) => { if (e.key === "Enter" && it.href) nav(it.href); }}
        data-i={i}
      />
    );
  };

  return (
    <div className="timeline" ref={wrap}>
      <div className="legend" style={{ marginBottom: 6 }}>
        {legend.map(([l, c]) => <span key={l} className="legend__item"><span className="legend__sw" style={{ background: c }} />{l}</span>)}
        <span className="legend__item"><span className="legend__sw" style={{ background: "var(--surface)", boxShadow: "inset 0 0 0 1.5px var(--ink-3)" }} />data solo annuale o citazione</span>
      </div>
      <svg height={h} role="img" aria-label="Attestazioni per anno, colorate per fonte" key={animKey}>
        {[...shared].map((y) => <rect key={`s${y}`} x={cx(y) - colW / 2} y={2} width={colW} height={h - 6} fill="var(--accent-soft)" rx={2} />)}
        {ticks.map((t) => <line key={`g${t}`} x1={cx(t)} x2={cx(t)} y1={4} y2={h - 4} stroke="var(--grid)" />)}
        <rect x={ml} y={base + 2} width={w - ml - mr} height={axisH - 4} fill="var(--band-2)" rx={2} />
        <g className="tl-axis">
          {ticks.map((t) => <text key={t} x={cx(t)} y={base + axisH / 2 + 4} textAnchor="middle">{t}</text>)}
        </g>
        {[...cols.entries()].map(([y, c]) => (
          <g key={y}>
            {c.up.map((it, k) => square(it, k, y, k, false))}
            {c.down.map((it, k) => square(it, k, y, k, true))}
          </g>
        ))}
        {mirrored && topLabel && <text className="tl-side" x={ml} y={14}>{topLabel}</text>}
        {mirrored && bottomLabel && <text className="tl-side" x={ml} y={h - 8}>{bottomLabel}</text>}
      </svg>
      {items.some((i) => i.href) && (
        <p className="chart__hint">
          Ogni quadratino è un'attestazione, impilata nell'anno in cui cade{mirrored ? "; sopra la prima persona, sotto la seconda, in rosa gli anni dei documenti in comune" : ""}. Passa sopra per i dettagli, clic per aprire il documento.
        </p>
      )}
      {tip && (
        <div className="tooltip" style={{ left: Math.max(4, Math.min(tip.x - 40, w - 250)), top: tip.y, transform: "translateY(-100%)" }}>
          <strong>{tip.it.title}</strong>
          {tip.it.sub && <span className="muted">{tip.it.sub}</span>}
          {!tip.it.precise && <div className="small muted">Data nota solo per anno</div>}
        </div>
      )}
    </div>
  );
}
