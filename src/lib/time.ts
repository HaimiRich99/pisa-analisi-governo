import type { Att } from "../data/types";

const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
const ABBR = MESI.map((m) => m.slice(0, 3));

export function monthIndex(text?: string): number | null {
  if (!text) return null;
  const t = text.toLowerCase();
  // il primo mese che compare nel testo ("dicembre - gennaio" -> dicembre)
  let best: [number, number] | null = null;
  MESI.forEach((m, i) => {
    const p = t.indexOf(m);
    if (p >= 0 && (!best || p < best[0])) best = [p, i];
  });
  if (best) return (best as [number, number])[1];
  const m = /\b(gen|feb|mar|apr|mag|giu|lug|ago|set|ott|nov|dic)\b/.exec(t);
  return m ? ABBR.indexOf(m[1]) : null;
}

/** Posizione sull'asse del tempo (anno frazionario) e se la data e' precisa. */
export function attTime(a: Att): { x: number; precise: boolean } | null {
  if (a.y == null) return null;
  if (a.f === "ANZ") {
    const mi = monthIndex(a.mesi);
    return { x: a.y + (mi ?? 0) / 12, precise: mi != null };
  }
  if (a.f === "SAV" && a.d) {
    const m = /^SAV-(\d{4})-(\d{2})-(\d{2})$/.exec(a.d);
    if (m) return { x: +m[1] + (+m[2] - 1) / 12 + +m[3] / 366, precise: true };
    return { x: a.y + 0.5, precise: false };
  }
  const mi = monthIndex(a.data);
  const day = a.data ? /\b(\d{1,2})\b/.exec(a.data.replace(/1[2-4]\d\d/g, "")) : null;
  if (mi != null) return { x: a.y + mi / 12 + (day ? +day[1] / 366 : 0.04), precise: true };
  return { x: a.y + 0.5, precise: false };
}
