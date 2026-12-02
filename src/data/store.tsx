import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Att, Doc, Famiglia, Meta, Persona, Qualita, Rete, Testo } from "./types";

export interface Data {
  meta: Meta;
  persone: Persona[];
  att: Att[];
  docs: Doc[];
  famiglie: Famiglia[];
  P: Map<string, Persona>;
  D: Map<string, Doc>;
  F: Map<string, Famiglia>;
  attByP: Map<string, Att[]>;
  attByD: Map<string, Att[]>;
  docIndex: Map<string, number>;
  anz: Att[];
  sav: Att[];
}

const base = import.meta.env.BASE_URL;

async function getJson<T>(name: string): Promise<T> {
  const r = await fetch(`${base}data/${name}`);
  if (!r.ok) throw new Error(`Impossibile caricare data/${name} (HTTP ${r.status}). Hai eseguito "python pipeline/build.py"?`);
  return r.json() as Promise<T>;
}

export function indexData(meta: Meta, persone: Persona[], att: Att[], docs: Doc[], famiglie: Famiglia[]): Data {
  // il build omette i campi vuoti: ripristina i default dove il codice si aspetta liste e conteggi
  for (const f of famiglie) {
    f.persone ??= [];
    f.nAtt ??= {};
    f.tot ??= 0;
  }
  for (const d of docs) d.n ??= 0;
  for (const p of persone) p.n ??= 0;
  const P = new Map(persone.map((p) => [p.id, p]));
  const D = new Map(docs.map((d) => [d.id, d]));
  const F = new Map(famiglie.map((f) => [f.k, f]));
  const docIndex = new Map(docs.map((d, i) => [d.id, i]));
  const attByP = new Map<string, Att[]>();
  const attByD = new Map<string, Att[]>();
  for (const a of att) {
    if (a.p) (attByP.get(a.p) ?? attByP.set(a.p, []).get(a.p)!).push(a);
    if (a.d) (attByD.get(a.d) ?? attByD.set(a.d, []).get(a.d)!).push(a);
  }
  return {
    meta, persone, att, docs, famiglie, P, D, F, attByP, attByD, docIndex,
    anz: att.filter((a) => a.f === "ANZ"),
    sav: att.filter((a) => a.f === "SAV"),
  };
}

const Ctx = createContext<Data | null>(null);

export function DataProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    Promise.all([
      getJson<Meta>("meta.json"),
      getJson<Persona[]>("persone.json"),
      getJson<Att[]>("attestazioni.json"),
      getJson<Doc[]>("documenti.json"),
      getJson<Famiglia[]>("famiglie.json"),
    ])
      .then(([m, p, a, d, f]) => setData(indexData(m, p, a, d, f)))
      .catch((e: Error) => setError(e.message));
  }, []);
  if (error)
    return (
      <div className="boot boot--error" role="alert">
        <h1>I dati non sono disponibili</h1>
        <p>{error}</p>
      </div>
    );
  if (!data)
    return (
      <div className="boot" aria-live="polite">
        <div className="boot__bands" aria-hidden="true"><span /><span /><span /><span /></div>
        <p>Caricamento di persone, attestazioni e documenti</p>
      </div>
    );
  return <Ctx.Provider value={data}>{children}</Ctx.Provider>;
}

export function useData(): Data {
  const d = useContext(Ctx);
  if (!d) throw new Error("useData fuori da DataProvider");
  return d;
}

/** Dati secondari caricati solo quando servono (testi lunghi, rete, report qualita'). */
function lazy<T>(name: string) {
  let p: Promise<T> | null = null;
  return () => (p ??= getJson<T>(name));
}
const loaders = {
  testi: lazy<Record<string, Testo>>("testi.json"),
  rete: lazy<Rete>("rete.json"),
  qualita: lazy<Qualita>("qualita.json"),
};

export function useLazy<K extends keyof typeof loaders>(k: K): Awaited<ReturnType<(typeof loaders)[K]>> | null {
  const [v, setV] = useState<Awaited<ReturnType<(typeof loaders)[K]>> | null>(null);
  useEffect(() => {
    let alive = true;
    loaders[k]().then((x) => alive && setV(x as Awaited<ReturnType<(typeof loaders)[K]>>));
    return () => {
      alive = false;
    };
  }, [k]);
  return v;
}
