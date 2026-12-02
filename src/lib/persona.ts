import type { Data } from "../data/store";
import type { Att, Fonte } from "../data/types";
import type { TlItem } from "../components/Timeline";
import { FONTE_NOME, FONTE_SLOT, FONTI, ruoloLabel, seriesVar } from "./labels";
import { attTime } from "./time";

/** Descrizione breve e leggibile di un'attestazione ("Priore, Ponte", "Testimone", "Savio di Kinzica"). */
export function attLabel(a: Att): string {
  switch (a.f) {
    case "ANZ":
      return [ruoloLabel(a.r), a.q].filter(Boolean).join(", ");
    case "SAV":
      return a.q ? `Savio per ${a.q}` : "Savio";
    case "A39":
      return [a.r, a.uff].filter(Boolean).join(": ");
    case "A145":
      return [a.r, a.uff && a.uff !== a.fun ? a.uff : null].filter(Boolean).join(": ");
    default:
      return a.r ?? "";
  }
}

export function attWhen(a: Att): string {
  if (a.f === "ANZ") return [a.mesi, a.anno].filter(Boolean).join(" ");
  return a.data ?? (a.y ? String(a.y) : "data non indicata");
}

export function attWhere(data: Data, a: Att): string {
  const d = a.d ? data.D.get(a.d) : undefined;
  if (!d) return "";
  if (a.f === "ANZ") return `Mandato ${d.m}`;
  if (a.f === "SAV") return d.tit;
  if (a.f === "DIPL") return `${d.serie ?? ""}, ${d.id}`;
  return d.tit;
}

export function timelineFor(_data: Data, atts: Att[], prefix = ""): { items: TlItem[]; lanes: { id: string; label: string }[] } {
  const fonti = FONTI.filter((f) => atts.some((a) => a.f === f));
  const items: TlItem[] = [];
  atts.forEach((a, i) => {
    const t = attTime(a);
    if (!t) return;
    items.push({
      key: `${prefix}${i}`,
      x: t.x,
      lane: `${prefix}${a.f}`,
      color: seriesVar(FONTE_SLOT[a.f]),
      precise: t.precise,
      kind: a.f === "ANZ" ? "bar" : "dot",
      hollow: !t.precise || a.cit,
      title: attLabel(a) || FONTE_NOME[a.f],
      sub: `${attWhen(a)}${a.cit ? " (citato)" : ""}`,
      href: a.d ? `/documento/${encodeURIComponent(a.d)}` : undefined,
    });
  });
  return { items, lanes: fonti.map((f) => ({ id: `${prefix}${f}`, label: FONTE_NOME[f] })) };
}

/** Documenti in cui la persona compare insieme ad altre (stesso collegio, seduta datata, carta o pergamena). */
export function copresenze(data: Data, pid: string) {
  const out = new Map<string, { n: number; docs: Set<string>; fonti: Set<Fonte> }>();
  for (const a of data.attByP.get(pid) ?? []) {
    if (!a.d || a.d.endsWith("-nd")) continue;
    for (const b of data.attByD.get(a.d) ?? []) {
      if (!b.p || b.p === pid) continue;
      const e = out.get(b.p) ?? out.set(b.p, { n: 0, docs: new Set(), fonti: new Set() }).get(b.p)!;
      if (!e.docs.has(a.d)) {
        e.docs.add(a.d);
        e.n++;
        e.fonti.add(a.f);
      }
    }
  }
  return [...out.entries()].sort((x, y) => y[1].n - x[1].n);
}

export function sharedDocs(data: Data, a: string, b: string) {
  const da = new Set((data.attByP.get(a) ?? []).map((x) => x.d).filter((d): d is string => !!d && !d.endsWith("-nd")));
  return [...new Set((data.attByP.get(b) ?? []).map((x) => x.d).filter((d): d is string => !!d && da.has(d)))];
}
