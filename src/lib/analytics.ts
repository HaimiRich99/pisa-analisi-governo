/**
 * Porting fedele degli algoritmi dell'app Streamlit (app.py):
 *  - compute_turnover_metrics  -> rolling()
 *  - confronto per finestre    -> cohorts()
 *  - analisi di ricorrenza     -> recurrence()
 *  - indice di concentrazione  -> concentration()
 * La parita' con il Python e' verificata da tests/analytics.test.ts sui fixture generati da pipeline/build.py.
 */
import type { Att } from "../data/types";

export type Unit = "p" | "nf" | "fk" | "q" | "prof" | "sett";

export const UNIT_LABEL: Record<Unit, { label: string; singular: string; plural: string }> = {
  p: { label: "Persona (ID)", singular: "persona", plural: "persone" },
  nf: { label: "Nome come nella fonte", singular: "nome", plural: "nomi" },
  fk: { label: "Famiglia", singular: "famiglia", plural: "famiglie" },
  q: { label: "Quartiere", singular: "quartiere", plural: "quartieri" },
  prof: { label: "Mestiere", singular: "mestiere", plural: "mestieri" },
  sett: { label: "Settore professionale", singular: "settore", plural: "settori" },
};

export function unitKey(a: Att, u: Unit): string | null {
  const v = a[u];
  return v == null || v === "" ? null : String(v);
}

export function inYears(rows: Att[], start: number, end: number) {
  return rows.filter((a) => a.y != null && a.y >= start && a.y <= end);
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);

export interface RollingResult {
  avgTurnover: number;
  avgSteps: number | null;
  pctOverlapStart: number;
  startMandate: number;
  endMandate: number;
  start: Set<string>;
  end: Set<string>;
  shared: Set<string>;
  top: [string, number][];
  series: { mandato: number; ricambio: number }[];
}

/** @param all tutte le attestazioni ANZ; @param filtered quelle nella finestra di anni (definisce mandato iniziale e finale) */
export function rolling(all: Att[], filtered: Att[], roles: string[], step: number, unit: Unit): RollingResult | null {
  if (!roles.length || !filtered.length) return null;
  const ms = [...new Set(filtered.map((a) => a.m).filter((m): m is number => m != null))].sort((a, b) => a - b);
  if (!ms.length) return null;
  const sm = ms[0], em = ms[ms.length - 1];
  const rs = new Set(roles);
  const dr = all.filter((a) => a.r && rs.has(a.r));
  const byM = new Map<number, Set<string>>();
  const activeSet = new Set<number>();
  const counts = new Map<string, number>();
  for (const a of dr) {
    if (a.m == null) continue;
    const k = unitKey(a, unit);
    if (a.m >= sm && a.m <= em) {
      activeSet.add(a.m);
      if (k) counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    if (!k) continue;
    (byM.get(a.m) ?? byM.set(a.m, new Set()).get(a.m)!).add(k);
  }
  const active = [...activeSet].sort((a, b) => a - b);
  if (!active.length) return null;
  const members = (m: number) => byM.get(m) ?? new Set<string>();
  const turnovers: number[] = [];
  const series: { mandato: number; ricambio: number }[] = [];
  for (let i = 0; i + step < active.length; i++) {
    const a = members(active[i]), b = members(active[i + step]);
    if (a.size && b.size) {
      let nw = 0;
      for (const x of b) if (!a.has(x)) nw++;
      turnovers.push(nw / b.size);
      series.push({ mandato: active[i + step], ricambio: (nw / b.size) * 100 });
    }
  }
  const durations: number[] = [];
  for (let i = 0; i < active.length; i++) {
    const a = members(active[i]);
    if (!a.size) continue;
    for (let j = i + 1; j < active.length; j++) {
      const b = members(active[j]);
      if (!b.size) continue;
      let inter = false;
      for (const x of b) if (a.has(x)) { inter = true; break; }
      if (!inter) { durations.push(j - i); break; }
    }
  }
  const s = members(sm), e = members(em);
  const shared = new Set([...s].filter((x) => e.has(x)));
  const t = mean(turnovers);
  return {
    avgTurnover: t == null ? 0 : t * 100,
    avgSteps: mean(durations),
    pctOverlapStart: s.size ? (shared.size / s.size) * 100 : 0,
    startMandate: sm, endMandate: em, start: s, end: e, shared,
    top: [...counts.entries()].sort((a, b) => b[1] - a[1]),
    series,
  };
}

export interface CohortResult {
  blocks: { from: number; to: number; members: number }[];
  pairs: { label: string; ricambio: number }[];
  avg: number | null;
}

export function cohorts(filtered: Att[], roles: string[], unit: Unit, start: number, end: number, block: number): CohortResult {
  const rs = new Set(roles);
  const fr = filtered.filter((a) => a.r && rs.has(a.r));
  const blocks: [number, number][] = [];
  for (let y = start; y <= end; y += block) blocks.push([y, Math.min(y + block - 1, end)]);
  const mem = blocks.map(([b0, b1]) => new Set(fr.filter((a) => a.y! >= b0 && a.y! <= b1).map((a) => unitKey(a, unit)).filter((k): k is string => !!k)));
  const pairs: { label: string; ricambio: number }[] = [];
  for (let i = 0; i < blocks.length - 1; i++) {
    const a = mem[i], b = mem[i + 1];
    if (a.size && b.size) {
      let nw = 0;
      for (const x of b) if (!a.has(x)) nw++;
      pairs.push({ label: `${blocks[i][0]}-${blocks[i][1]} vs ${blocks[i + 1][0]}-${blocks[i + 1][1]}`, ricambio: (nw / b.size) * 100 });
    }
  }
  return {
    blocks: blocks.map(([from, to], i) => ({ from, to, members: mem[i].size })),
    pairs,
    avg: mean(pairs.map((p) => p.ricambio)),
  };
}

export function serviceCounts(filtered: Att[], roles: string[] | null, unit: Unit) {
  const rs = roles ? new Set(roles) : null;
  const m = new Map<string, number>();
  for (const a of filtered) {
    if (rs && !(a.r && rs.has(a.r))) continue;
    const k = unitKey(a, unit);
    if (k) m.set(k, (m.get(k) ?? 0) + 1);
  }
  return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

export const RECURRENCE_BINS = ["1 sola volta", "2 volte", "3-4 volte", "5+ volte"];

export function recurrence(counts: [string, number][]) {
  const bins = [0, 0, 0, 0];
  for (const [, c] of counts) {
    if (c <= 1) bins[0]++;
    else if (c === 2) bins[1]++;
    else if (c <= 4) bins[2]++;
    else if (c <= 100) bins[3]++;
  }
  const unique = counts.length;
  const more = counts.filter(([, c]) => c > 1).length;
  return { unique, rate: unique ? (more / unique) * 100 : 0, bins };
}

export function concentration(counts: [string, number][]) {
  const vals = counts.map(([, c]) => c);
  const n = vals.length;
  if (!n) return { gini: 0, top10Share: 0, lorenz: [] as { x: number; y: number }[] };
  const asc = [...vals].sort((a, b) => a - b);
  const total = asc.reduce((s, x) => s + x, 0);
  let acc = 0;
  asc.forEach((x, i) => (acc += (2 * (i + 1) - n - 1) * x));
  const gini = acc / (n * total);
  const desc = [...vals].sort((a, b) => b - a);
  const lorenz = [{ x: 0, y: 0 }];
  let cum = 0;
  desc.forEach((x, i) => {
    cum += x;
    lorenz.push({ x: ((i + 1) / n) * 100, y: (cum / total) * 100 });
  });
  const k = Math.max(1, Math.floor(n * 0.1));
  return { gini, top10Share: lorenz[k].y, lorenz };
}

/** Conteggio cumulativo per anno delle prime N chiavi (grafico "ascesa delle famiglie"). */
export function cumulativeByYear(rows: Att[], unit: Unit, keys: string[], start: number, end: number) {
  const ks = new Set(keys);
  const per = new Map<string, number[]>(keys.map((k) => [k, new Array(end - start + 1).fill(0)]));
  for (const a of rows) {
    const k = unitKey(a, unit);
    if (!k || !ks.has(k) || a.y == null || a.y < start || a.y > end) continue;
    per.get(k)![a.y - start]++;
  }
  for (const arr of per.values()) for (let i = 1; i < arr.length; i++) arr[i] += arr[i - 1];
  return per;
}

export function crosstab(rows: Att[], rowKey: (a: Att) => string | null | undefined, colKey: (a: Att) => string | null | undefined) {
  const m = new Map<string, Map<string, number>>();
  for (const a of rows) {
    const r = rowKey(a), c = colKey(a);
    if (!r || !c) continue;
    const inner = m.get(r) ?? m.set(r, new Map()).get(r)!;
    inner.set(c, (inner.get(c) ?? 0) + 1);
  }
  return m;
}
