const nf = new Intl.NumberFormat("it-IT");
const pf = new Intl.NumberFormat("it-IT", { maximumFractionDigits: 1, minimumFractionDigits: 1 });

export const num = (n: number | null | undefined) => (n == null ? "–" : nf.format(n));
export const pct = (n: number | null | undefined) => (n == null || Number.isNaN(n) ? "–" : `${pf.format(n)}%`);
export const dec = (n: number | null | undefined, d = 2) =>
  n == null ? "–" : new Intl.NumberFormat("it-IT", { maximumFractionDigits: d, minimumFractionDigits: d }).format(n);

export function plural(n: number, one: string, many: string) {
  return `${num(n)} ${n === 1 ? one : many}`;
}

export function span(a0?: number, a1?: number) {
  if (a0 == null) return "anni non indicati";
  return a0 === a1 || a1 == null ? String(a0) : `${a0}–${a1}`;
}

export function countBy<T>(rows: T[], key: (r: T) => string | null | undefined) {
  const m = new Map<string, number>();
  for (const r of rows) {
    const k = key(r);
    if (k == null || k === "") continue;
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return m;
}

export function topEntries(m: Map<string, number>, n = Infinity) {
  return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "it")).slice(0, n);
}

export function uniq<T>(xs: Iterable<T>) {
  return [...new Set(xs)];
}

export function slug(s: string) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase();
}
