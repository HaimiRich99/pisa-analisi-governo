import MiniSearch from "minisearch";
import type { Data } from "../data/store";
import { configureVariants, processTerm, tokenize } from "./normalize";

export interface Hit {
  kind: "persona" | "famiglia" | "documento";
  id: string;
  score: number;
}

const opts = { tokenize, processTerm };

let built: Data | null = null;
let persone: MiniSearch | null = null;
let famiglie: MiniSearch | null = null;
let documenti: MiniSearch | null = null;

function ensure(data: Data) {
  if (built === data && persone && famiglie) return;
  configureVariants(data.meta.varianti_nomi);
  persone = new MiniSearch({ fields: ["nome", "var", "fam", "id"], idField: "id", ...opts });
  persone.addAll(data.persone.map((p) => ({ id: p.id, nome: p.nome ?? "", var: (p.var ?? []).join(" | "), fam: p.fam ?? "" })));
  famiglie = new MiniSearch({ fields: ["nome", "grafie"], idField: "k", ...opts });
  famiglie.addAll(data.famiglie.map((f) => ({ k: f.k, nome: f.nome, grafie: (f.grafie ?? []).join(" ") })));
  documenti = null;
  built = data;
}

function docsIndex(data: Data) {
  ensure(data);
  if (!documenti) {
    documenti = new MiniSearch({ fields: ["tit", "reg", "serie", "attori", "tipo", "id", "data"], idField: "id", ...opts });
    documenti.addAll(data.docs.map((d) => ({ id: d.id, tit: d.tit, reg: d.reg ?? "", serie: d.serie ?? "", attori: d.attori ?? "", tipo: d.tipo ?? "", data: d.data ?? "" })));
  }
  return documenti;
}

/** Tolleranza della ricerca: "esatta" solo parole intere, "normale" prefissi e piccoli refusi, "ampia" grafie molto diverse. */
export type Tolleranza = "esatta" | "normale" | "ampia";
const FUZZY: Record<Tolleranza, (t: string) => number | boolean> = {
  esatta: () => 0,
  normale: (t) => (t.length > 4 ? 0.2 : 0),
  ampia: (t) => (t.length > 3 ? 0.34 : 0.2),
};

function run(ix: MiniSearch, q: string, boost: Record<string, number>, tol: Tolleranza = "normale") {
  const base = { prefix: tol !== "esatta", fuzzy: FUZZY[tol], boost };
  let r = ix.search(q, { ...base, combineWith: "AND" });
  if (r.length === 0) r = ix.search(q, { ...base, combineWith: "OR" });
  return r;
}

export function searchPersone(data: Data, q: string, limit = 50, tol: Tolleranza = "normale"): Hit[] {
  ensure(data);
  if (!q.trim()) return [];
  const exact = data.P.get(q.trim());
  const r = run(persone!, q, { nome: 3, fam: 1.5, var: 1, id: 2 }, tol).slice(0, limit).map((x) => ({ kind: "persona" as const, id: String(x.id), score: x.score }));
  return exact ? [{ kind: "persona", id: exact.id, score: 999 }, ...r.filter((h) => h.id !== exact.id)] : r;
}

export function searchFamiglie(data: Data, q: string, limit = 20): Hit[] {
  ensure(data);
  if (!q.trim()) return [];
  return run(famiglie!, q, { nome: 2 }).slice(0, limit).map((x) => ({ kind: "famiglia" as const, id: String(x.id), score: x.score }));
}

export function searchDocumenti(data: Data, q: string, limit = 200): Hit[] {
  if (!q.trim()) return [];
  const exact = data.D.get(q.trim());
  const r = run(docsIndex(data), q, { tit: 2, id: 3, reg: 1 }).slice(0, limit).map((x) => ({ kind: "documento" as const, id: String(x.id), score: x.score }));
  return exact ? [{ kind: "documento", id: exact.id, score: 999 }, ...r.filter((h) => h.id !== exact.id)] : r;
}
