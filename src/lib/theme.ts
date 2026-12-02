/** Risolve "var(--x)" nel valore calcolato (il canvas e l'esportazione SVG vogliono colori espliciti). */
export function cssVar(v: string) {
  const m = /^var\((--[\w-]+)\)$/.exec(v.trim());
  if (!m) return v;
  return getComputedStyle(document.documentElement).getPropertyValue(m[1]).trim() || v;
}
