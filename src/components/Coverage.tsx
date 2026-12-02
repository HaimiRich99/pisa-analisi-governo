import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useData } from "../data/store";
import type { Fonte } from "../data/types";
import { FONTE_NOME, FONTI } from "../lib/labels";

const BINS = [1, 3, 10, 30, 100];
const binOf = (n: number) => (n <= 0 ? -1 : BINS.findLastIndex((b) => n >= b));
const BIN_LABEL = ["1-2", "3-9", "10-29", "30-99", "100+"];

/** Copertura delle fonti per anno: un corso per fonte, intensita' = numero di attestazioni (rampa sequenziale a una tinta). */
export function Coverage() {
  const { meta, docs } = useData();
  const nav = useNavigate();
  const wrap = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(900);
  const [tip, setTip] = useState<{ x: number; y: number; t: string } | null>(null);
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(320, e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const [y0, y1] = meta.anni;
  const years = y1 - y0 + 1;
  const counts = useMemo(() => {
    const c: Record<Fonte, Record<string, number>> = { ...meta.copertura };
    const canc: Record<string, number> = {};
    for (const d of docs) if (d.f === "CANC" && d.y) canc[d.y] = (canc[d.y] ?? 0) + 1;
    c.CANC = canc;
    return c;
  }, [meta, docs]);

  const narrow = w < 600;
  const lw = narrow ? 0 : 150;
  const laneH = 20, gap = narrow ? 18 : 6;
  const cw = (w - lw) / years;
  const h = FONTI.length * (laneH + gap) + 24 + (narrow ? 14 : 0);
  const ticks = [];
  for (let t = Math.ceil(y0 / 10) * 10; t <= y1; t += 10) ticks.push(t);

  return (
    <div className="coverage" ref={wrap} style={{ position: "relative" }}>
      <svg height={h} role="img" aria-label="Copertura delle fonti per anno">
        {FONTI.map((f, i) => {
          const y = (narrow ? 14 : 0) + i * (laneH + gap);
          return (
            <g key={f}>
              <text x={narrow ? 0 : 0} y={narrow ? y - 4 : y + 14} className="tl-lane-label">{FONTE_NOME[f]}</text>
              <rect x={lw} y={y} width={w - lw} height={laneH} fill="var(--band-2)" rx={2} />
              {Array.from({ length: years }, (_, k) => {
                const yr = y0 + k;
                const n = counts[f]?.[yr] ?? 0;
                const b = binOf(n);
                if (b < 0) return null;
                return (
                  <rect
                    key={yr}
                    className="cell"
                    x={lw + k * cw + 0.5}
                    y={y}
                    width={Math.max(1, cw - 1)}
                    height={laneH}
                    fill={`var(--seq-${b + 1})`}
                    tabIndex={0}
                    aria-label={`${FONTE_NOME[f]}, ${yr}: ${n} ${f === "CANC" ? "schede" : "attestazioni"}`}
                    onMouseEnter={(e) => setTip({ x: e.nativeEvent.offsetX, y: e.nativeEvent.offsetY, t: `${FONTE_NOME[f]}, ${yr}: ${n.toLocaleString("it-IT")} ${f === "CANC" ? "schede" : "attestazioni"}` })}
                    onMouseLeave={() => setTip(null)}
                    onClick={() => nav(`/archivio?fonte=${f}&da=${yr}&a=${yr}`)}
                    onKeyDown={(e) => e.key === "Enter" && nav(`/archivio?fonte=${f}&da=${yr}&a=${yr}`)}
                  />
                );
              })}
            </g>
          );
        })}
        <g className="tl-axis">
          {ticks.map((t) => <text key={t} x={lw + (t - y0 + 0.5) * cw} y={h - 6} textAnchor="middle">{t}</text>)}
        </g>
      </svg>
      <div className="legend" style={{ marginTop: 4 }}>
        <span>Attestazioni per anno:</span>
        {BIN_LABEL.map((l, i) => <span key={l} className="legend__item"><span className="legend__sw" style={{ background: `var(--seq-${i + 1})` }} />{l}</span>)}
      </div>
      {tip && <div className="tooltip" style={{ left: Math.min(tip.x + 12, w - 240), top: tip.y + 14 }}>{tip.t}</div>}
    </div>
  );
}
