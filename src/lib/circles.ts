/**
 * Cerchi di potere (Consiglio dei Savi x Anzianato), stessa definizione di savi_process.py
 * ma con aggancio per ID invece del fuzzy matching sui nomi:
 *   C0 nobili solo nei Savi · C1 nobili in entrambi · C2 non nobili in entrambi
 *   C3 Anziani (non Savi) di una famiglia presente in C2 · C4 altri Anziani (non Savi)
 */
import type { Data } from "../data/store";
import type { Cerchio } from "./labels";

export function isNobile(data: Data, pid: string) {
  const p = data.P.get(pid);
  if (p?.prof && /nobil/i.test(p.prof)) return true;
  return (data.attByP.get(pid) ?? []).some((a) => a.f === "SAV" && a.ps && /nobil/i.test(a.ps));
}

export function saviYears(data: Data) {
  return [...new Set(data.sav.map((a) => a.y).filter((y): y is number => y != null))].sort((a, b) => a - b);
}

/** Finestra di default dell'app originale: dal decennio del primo anno dei Savi alla fine del decennio dell'ultimo. */
export function defaultWindow(years: number[]): [number, number] {
  if (!years.length) return [1370, 1380];
  return [Math.floor(years[0] / 10) * 10, Math.floor(years[years.length - 1] / 10) * 10 + 10];
}

export function computeCircles(data: Data, years: number[], window: [number, number]) {
  const ys = new Set(years);
  const S = new Set(data.sav.filter((a) => a.p && a.y != null && ys.has(a.y)).map((a) => a.p!));
  const A = new Set(data.anz.filter((a) => a.p && a.y != null && a.y >= window[0] && a.y <= window[1]).map((a) => a.p!));
  const out: Record<Cerchio, string[]> = { C0: [], C1: [], C2: [], C3: [], C4: [] };
  for (const p of S) {
    const nob = isNobile(data, p);
    if (A.has(p)) (nob ? out.C1 : out.C2).push(p);
    else if (nob) out.C0.push(p);
  }
  const famC2 = new Set(out.C2.map((p) => data.P.get(p)?.fk).filter(Boolean) as string[]);
  for (const p of A) {
    if (S.has(p)) continue;
    const fk = data.P.get(p)?.fk;
    (fk && famC2.has(fk) ? out.C3 : out.C4).push(p);
  }
  const cerchioOf = new Map<string, Cerchio>();
  (Object.keys(out) as Cerchio[]).forEach((c) => out[c].forEach((p) => cerchioOf.set(p, c)));
  // Savi non nobili e mai Anziani non rientrano in nessun cerchio (come nell'originale): li contiamo a parte.
  const fuori = [...S].filter((p) => !cerchioOf.has(p));
  return { cerchi: out, cerchioOf, fuori, savi: S, anziani: A };
}
