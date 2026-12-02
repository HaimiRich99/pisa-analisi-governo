import { useEffect, useRef, useState } from "react";
import { cssVar } from "../lib/theme";

export interface NetNode { id: string; x: number; y: number; r: number; color: string; label: string; dim?: boolean; hot?: boolean; showLabel?: boolean }
export type NetEdge = [number, number, number, boolean];

interface View { k: number; tx: number; ty: number }

/**
 * Grafo su canvas. Clic: seleziona (non cambia pagina). Doppio clic: centra e ingrandisce.
 * Rotella o pulsanti: zoom. Trascinamento: spostamento. Coordinate dei nodi in [0,1].
 */
export function Network({ nodes, edges, height = 620, onSelect, selected, resetKey }: {
  nodes: NetNode[]; edges: NetEdge[]; height?: number; onSelect: (id: string | null) => void; selected?: string | null; resetKey?: string;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const [w, setW] = useState(900);
  const [view, setView] = useState<View>({ k: 1, tx: 0, ty: 0 });
  const [hover, setHover] = useState<number | null>(null);
  const drag = useRef<{ x: number; y: number; tx: number; ty: number; moved: boolean } | null>(null);
  const pad = 28;

  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setW(Math.max(300, Math.floor(e.contentRect.width))));
    if (wrap.current) ro.observe(wrap.current);
    return () => ro.disconnect();
  }, []);
  useEffect(() => { setView({ k: 1, tx: 0, ty: 0 }); }, [resetKey]);

  // Rotella: scorre la pagina. Ctrl/Cmd + rotella (o pizzico sul trackpad): zoom del grafo.
  const [scrollHint, setScrollHint] = useState(false);
  const hintTimer = useRef<number | undefined>(undefined);
  const zoomRef = useRef<(f: number, x: number, y: number) => void>(() => {});
  useEffect(() => {
    const c = cv.current;
    if (!c) return;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const r = c.getBoundingClientRect();
        zoomRef.current(e.deltaY < 0 ? 1.18 : 1 / 1.18, e.clientX - r.left, e.clientY - r.top);
      } else {
        setScrollHint(true);
        window.clearTimeout(hintTimer.current);
        hintTimer.current = window.setTimeout(() => setScrollHint(false), 1300);
      }
    };
    c.addEventListener("wheel", onWheel, { passive: false });
    return () => c.removeEventListener("wheel", onWheel);
  }, []);

  const bx = (n: NetNode) => pad + n.x * (w - 2 * pad);
  const by = (n: NetNode) => pad + n.y * (height - 2 * pad);
  const px = (n: NetNode) => bx(n) * view.k + view.tx;
  const py = (n: NetNode) => by(n) * view.k + view.ty;
  const rad = (n: NetNode) => n.r * Math.min(2.2, Math.sqrt(view.k));

  const centerOn = (n: NetNode, k = Math.max(view.k, 2.6)) => setView({ k, tx: w / 2 - bx(n) * k, ty: height / 2 - by(n) * k });
  const zoomBy = (f: number, cx = w / 2, cy = height / 2) =>
    setView((v) => { const k = Math.min(16, Math.max(0.5, v.k * f)); const ff = k / v.k; return { k, tx: cx - (cx - v.tx) * ff, ty: cy - (cy - v.ty) * ff }; });
  zoomRef.current = zoomBy;

  useEffect(() => {
    const c = cv.current;
    if (!c) return;
    const dpr = window.devicePixelRatio || 1;
    c.width = w * dpr;
    c.height = height * dpr;
    const g = c.getContext("2d")!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, height);
    const ink = cssVar("var(--ink)"), edge = cssVar("var(--axis)"), surf = cssVar("var(--surface)"), accent = cssVar("var(--accent)"), dataCol = cssVar("var(--data)");
    const anyHot = edges.some((e) => e[3]);
    g.strokeStyle = edge;
    g.lineWidth = 0.7;
    g.globalAlpha = anyHot ? 0.18 : 0.45;
    g.beginPath();
    for (const [a, b, , hot] of edges) if (!hot) { g.moveTo(px(nodes[a]), py(nodes[a])); g.lineTo(px(nodes[b]), py(nodes[b])); }
    g.stroke();
    if (anyHot) {
      g.globalAlpha = 0.6;
      g.strokeStyle = dataCol;
      for (const [a, b, wgt, hot] of edges) {
        if (!hot) continue;
        g.lineWidth = Math.min(5, 0.8 + wgt * 0.6);
        g.beginPath(); g.moveTo(px(nodes[a]), py(nodes[a])); g.lineTo(px(nodes[b]), py(nodes[b])); g.stroke();
      }
    }
    const order = nodes.map((_, i) => i).sort((a, b) => Number(!!nodes[a].hot) - Number(!!nodes[b].hot) || Number(!nodes[a].dim) - Number(!nodes[b].dim));
    const colors = new Map<string, string>();
    const col = (c: string) => colors.get(c) ?? colors.set(c, cssVar(c)).get(c)!; // il canvas non risolve var(--x)
    for (const i of order) {
      const n = nodes[i];
      g.globalAlpha = n.dim ? 0.18 : 1;
      g.beginPath();
      g.arc(px(n), py(n), rad(n), 0, Math.PI * 2);
      g.fillStyle = col(n.color);
      g.fill();
      g.lineWidth = n.hot ? 3.5 : 1.2;
      g.strokeStyle = n.hot ? accent : surf;
      g.stroke();
    }
    g.globalAlpha = 1;
    g.font = "600 12px 'Alegreya Sans', sans-serif";
    g.textBaseline = "middle";
    // etichette senza sovrapposizioni: prima la selezione e il nodo sotto il mouse, poi gli altri dal piu' grande
    const placed: [number, number, number, number][] = [];
    const labelOrder = nodes.map((_, i) => i).filter((i) => (nodes[i].showLabel || nodes[i].hot || i === hover) && !nodes[i].dim)
      .sort((a, b) => Number(b === hover) - Number(a === hover) || Number(!!nodes[b].hot) - Number(!!nodes[a].hot) || nodes[b].r - nodes[a].r);
    for (const i of labelOrder) {
      const n = nodes[i];
      const x = px(n) + rad(n) + 4, y = py(n);
      if (x < -50 || x > w + 50 || y < 0 || y > height) continue;
      const t = n.label.length > 34 ? n.label.slice(0, 32) + "…" : n.label;
      const tw = g.measureText(t).width;
      const box: [number, number, number, number] = [x - 2, y - 8, x + tw + 2, y + 8];
      if (i !== hover && !n.hot && placed.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) continue;
      placed.push(box);
      g.lineWidth = 4; g.strokeStyle = surf; g.strokeText(t, x, y);
      g.fillStyle = ink; g.fillText(t, x, y);
    }
  }, [nodes, edges, w, height, view, hover]);

  const nearest = (mx: number, my: number) => {
    let best: number | null = null, bd = Infinity;
    nodes.forEach((n, i) => {
      if (n.dim) return;
      const d = (px(n) - mx) ** 2 + (py(n) - my) ** 2;
      const lim = Math.max(10, rad(n) + 4) ** 2;
      if (d < lim && d < bd) { bd = d; best = i; }
    });
    return best;
  };
  const pos = (e: { clientX: number; clientY: number }) => {
    const r = cv.current!.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top] as const;
  };
  const sel = selected ? nodes.findIndex((n) => n.id === selected) : -1;

  return (
    <div className="net-stage" ref={wrap}>
      <canvas
        ref={cv}
        style={{ height }}
        role="img"
        aria-label={`Rete di ${nodes.length} persone. L'elenco accessibile è nella tabella sotto.`}
        onPointerDown={(e) => { drag.current = { x: e.clientX, y: e.clientY, tx: view.tx, ty: view.ty, moved: false }; (e.target as HTMLElement).setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => {
          if (drag.current) {
            const dx = e.clientX - drag.current.x, dy = e.clientY - drag.current.y;
            if (Math.abs(dx) + Math.abs(dy) > 3) drag.current.moved = true;
            if (drag.current.moved) setView((v) => ({ ...v, tx: drag.current!.tx + dx, ty: drag.current!.ty + dy }));
          } else { const [mx, my] = pos(e); setHover(nearest(mx, my)); }
        }}
        onPointerUp={(e) => {
          const d = drag.current;
          drag.current = null;
          if (d && !d.moved) { const [mx, my] = pos(e); const i = nearest(mx, my); onSelect(i == null ? null : nodes[i].id); }
        }}
        onDoubleClick={(e) => { const [mx, my] = pos(e); const i = nearest(mx, my); if (i != null) centerOn(nodes[i], view.k * 1.8); }}
        onPointerLeave={() => setHover(null)}
      />
      <div className="net-scrollhint" data-show={scrollHint} aria-hidden="true">Tieni premuto Ctrl e usa la rotella per lo zoom</div>
      <div className="net-hud">
        <span />
        <div className="net-zoom" role="group" aria-label="Zoom">
          <button type="button" onClick={() => zoomBy(1.4)} aria-label="Ingrandisci">+</button>
          <button type="button" onClick={() => zoomBy(1 / 1.4)} aria-label="Riduci">−</button>
          <button type="button" onClick={() => setView({ k: 1, tx: 0, ty: 0 })} aria-label="Vista intera" title="Vista intera">⤢</button>
          {sel >= 0 && <button type="button" onClick={() => centerOn(nodes[sel])} aria-label="Centra sulla persona selezionata" title="Centra sulla selezione">◎</button>}
        </div>
      </div>
      {hover != null && !drag.current && (
        <div className="tooltip" style={{ left: Math.min(px(nodes[hover]) + 14, w - 240), top: py(nodes[hover]) + 12 }}>
          <strong>{nodes[hover].label}</strong>
          <span className="muted">Clic per selezionare, doppio clic per ingrandire</span>
        </div>
      )}
    </div>
  );
}

/** Layout a forze per sottografi piccoli (rete personale), calcolato nel browser. */
export function forceLayout(n: number, edges: [number, number, number][], seed: { x: number; y: number }[], center?: number) {
  const pos = seed.map((p) => ({ ...p }));
  const k = Math.sqrt(1 / Math.max(1, n)) * 0.9;
  let t = 0.08;
  for (let it = 0; it < 220; it++) {
    const dx = new Float64Array(n), dy = new Float64Array(n);
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      let ex = pos[i].x - pos[j].x, ey = pos[i].y - pos[j].y;
      const d2 = Math.max(1e-6, ex * ex + ey * ey), f = (k * k) / d2;
      ex *= f; ey *= f;
      dx[i] += ex; dy[i] += ey; dx[j] -= ex; dy[j] -= ey;
    }
    for (const [a, b, w] of edges) {
      const ex = pos[a].x - pos[b].x, ey = pos[a].y - pos[b].y;
      const d = Math.sqrt(ex * ex + ey * ey) + 1e-6, f = (d / k) * Math.sqrt(w) * 0.6;
      dx[a] -= (ex / d) * f * k; dy[a] -= (ey / d) * f * k; dx[b] += (ex / d) * f * k; dy[b] += (ey / d) * f * k;
    }
    for (let i = 0; i < n; i++) {
      dx[i] -= (pos[i].x - 0.5) * 0.08; dy[i] -= (pos[i].y - 0.5) * 0.08;
      const l = Math.sqrt(dx[i] * dx[i] + dy[i] * dy[i]) + 1e-9, m = Math.min(l, t);
      pos[i].x += (dx[i] / l) * m; pos[i].y += (dy[i] / l) * m;
    }
    if (center != null) { pos[center].x = 0.5; pos[center].y = 0.5; }
    t *= 0.985;
  }
  const xs = pos.map((p) => p.x), ys = pos.map((p) => p.y);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const s = Math.max(x1 - x0, y1 - y0) || 1;
  return pos.map((p) => ({ x: 0.5 + (p.x - (x0 + x1) / 2) / s, y: 0.5 + (p.y - (y0 + y1) / 2) / s }));
}
