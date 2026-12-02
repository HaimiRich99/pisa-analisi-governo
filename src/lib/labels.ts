import type { Fonte } from "../data/types";

export const FONTI: Fonte[] = ["ANZ", "SAV", "A39", "A145", "DIPL", "CANC"];

export const FONTE_NOME: Record<Fonte, string> = {
  ANZ: "Anzianato",
  SAV: "Consiglio dei Savi",
  A39: "Comune A 39",
  A145: "Comune A 145",
  DIPL: "Diplomatico",
  CANC: "Cancelleria A 66-70",
};

export const FONTE_DESCR: Record<Fonte, string> = {
  ANZ: "Collegi bimestrali di priori e anziani, con cancellieri e notai (1339-1392)",
  SAV: "Presenze nelle sedute delle commissioni dei Savi (1370-1392)",
  A39: "Elezioni e presentazioni di ufficiali del Comune",
  A145: "Spese ordinarie del Comune: beneficiari, camerari, creditori",
  DIPL: "Pergamene dell'Archivio di Stato di Pisa: atti privati con i loro attori",
  CANC: "Schede dei registri di cancelleria, consultabili per testo (senza ID persona)",
};

/** Slot della palette categoriale (fisso per entita', mai per rango). */
export const FONTE_SLOT: Record<Fonte, number> = { ANZ: 1, SAV: 2, A39: 3, A145: 4, DIPL: 5, CANC: 6 };

export const QUARTIERI = ["Ponte", "Medio", "Foriporta", "Kinzica"];
export const QUARTIERE_SLOT: Record<string, number> = { Ponte: 1, Medio: 2, Foriporta: 3, Kinzica: 4 };

export const RUOLI_ANZ = ["priore", "anziano #1", "anziano #2", "cancelliere anziani", "notaio anziani", "canc. maior"] as const;
export type RuoloAnz = (typeof RUOLI_ANZ)[number];
export const RUOLO_NOME: Record<string, string> = {
  priore: "Priore",
  "anziano #1": "Anziano #1",
  "anziano #2": "Anziano #2",
  "cancelliere anziani": "Cancelliere degli Anziani",
  "notaio anziani": "Notaio degli Anziani",
  "canc. maior": "Cancelliere maggiore",
  savio: "Savio",
};
export const RUOLO_SLOT: Record<string, number> = {
  priore: 1, "anziano #1": 2, "anziano #2": 3, "cancelliere anziani": 4, "notaio anziani": 5, "canc. maior": 6,
};

export const CERCHI = ["C0", "C1", "C2", "C3", "C4"] as const;
export type Cerchio = (typeof CERCHI)[number];
export const CERCHIO_NOME: Record<Cerchio, string> = {
  C0: "Nobili solo nei Savi",
  C1: "Nobili nei Savi e nell'Anzianato",
  C2: "Popolani nei Savi e nell'Anzianato",
  C3: "Anziani della stessa famiglia di C2",
  C4: "Altri Anziani del periodo",
};
export const CERCHIO_DESCR: Record<Cerchio, string> = {
  C0: "Savi di profilo nobile che non hanno mai seduto tra gli Anziani nella finestra scelta.",
  C1: "Savi di profilo nobile che hanno anche un'attestazione nell'Anzianato.",
  C2: "Savi non nobili che hanno ricoperto cariche nell'Anzianato: il nucleo del ceto di governo.",
  C3: "Anziani mai convocati tra i Savi, ma appartenenti a una famiglia del cerchio C2.",
  C4: "Anziani mai convocati tra i Savi e senza legami di famiglia con C2.",
};

export function ruoloLabel(r?: string) {
  return r ? (RUOLO_NOME[r] ?? r) : "";
}

export function seriesVar(slot: number) {
  return `var(--series-${slot})`;
}
