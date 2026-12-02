export type Fonte = "ANZ" | "SAV" | "A39" | "A145" | "DIPL" | "CANC";

export interface Persona {
  id: string;
  nome?: string;
  fk?: string;
  fam?: string;
  prof?: string;
  q?: string;
  serie?: string;
  var?: string[];
  fonti?: Fonte[];
  a0?: number;
  a1?: number;
  n: number;
  crit?: string;
  cursus?: string;
  alias?: string[];
  mest?: string[];
  cap?: string[];
  flags?: string[];
}

export interface Att {
  p?: string;
  f: Fonte;
  d?: string;
  r?: string;
  nf?: string;
  nn?: string;
  y?: number;
  q?: string;
  m?: number;
  mesi?: string;
  anno?: string;
  fk?: string;
  fam?: string;
  prof?: string;
  profo?: string;
  sett?: string;
  ps?: string;
  data?: string;
  note?: string;
  uff?: string;
  crit?: string;
  rap?: string;
  fun?: string;
  cat?: string[];
  cats?: string[];
  kin?: string[];
  cit?: boolean;
  cap?: string;
  mest?: string;
}

export interface Doc {
  id: string;
  f: Fonte;
  tit: string;
  y?: number;
  data?: string;
  serie?: string;
  tipo?: string;
  reg?: string;
  link?: string;
  link2?: string;
  car?: string;
  ogg?: string;
  uff?: string;
  dur?: string;
  blocco?: string;
  notag?: string;
  seg?: string;
  attori?: string;
  m?: number;
  datata?: boolean;
  n: number;
}

export interface Testo {
  tr?: string;
  trad?: string;
  note?: string;
  rifl?: string;
  form?: string;
}

export interface Famiglia {
  k: string;
  nome: string;
  persone: string[];
  nAtt: Partial<Record<Fonte, number>>;
  tot: number;
  q?: Record<string, number>;
  a0?: number;
  a1?: number;
  grafie?: string[];
  profilo?: string;
  stima?: string;
  fasi?: Record<string, string>;
  qprinc?: string;
  esponenti?: string;
}

export interface Meta {
  generato: string;
  fonti: Record<Fonte, { nome: string; attestazioni: number; documenti: number }>;
  persone: number;
  attestazioni: number;
  documenti: number;
  famiglie: number;
  anni: [number, number];
  incroci: Record<string, number>;
  copertura: Record<Fonte, Record<string, number>>;
  varianti_nomi: { famiglie: Record<string, string[]>; nomi: Record<string, string> };
}

export interface Rete {
  nodi: { id: string; x: number; y: number; s: number; pub: boolean }[];
  archi: [number, number, number][];
}

export interface Qualita {
  celle_multi_id: { mandato: number; anno: string; mesi: string; ruolo: string; nome: string; id: string[] }[];
  senza_id: { fonte: string; mandato: number; anno: string; ruolo: string; nome: string }[];
  ruoli_non_classificati: { ruolo: string; n: number }[];
  arco_lungo: { id: string; nome?: string; a0: number; a1: number; fonti: Fonte[] }[];
  quartieri_multipli: { id: string; nome?: string }[];
  nomi_piu_id: { nome: string; id: string[]; nomi: (string | null)[] }[];
  alias_invertiti: [string, string][];
  documenti_senza_anno: Partial<Record<Fonte, number>>;
}
