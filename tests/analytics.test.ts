import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Att } from "../src/data/types";
import { cohorts, concentration, inYears, recurrence, rolling, serviceCounts, type Unit } from "../src/lib/analytics";

// Fixture prodotti da pipeline/build.py, che riimplementa in Python la logica di app.py.
const att: Att[] = JSON.parse(readFileSync("public/data/attestazioni.json", "utf8"));
const cases: {
  params: { start: number; end: number; roles: string[]; step: number; unit: Unit; block: number };
  rolling: { avgTurnover: number; avgSteps: number | null; pctOverlapStart: number; nShared: number };
  cohorts: { values: number[]; avg: number | null };
  recurrence: { unique: number; rate: number; bins: number[] };
  concentration: { gini: number; top10Share: number };
}[] = JSON.parse(readFileSync("tests/fixtures/parity.json", "utf8"));

const anz = att.filter((a) => a.f === "ANZ");

describe("parità con gli algoritmi dell'app Streamlit", () => {
  for (const c of cases) {
    const { start, end, roles, step, unit, block } = c.params;
    const label = `${start}-${end} · ${roles.join("+")} · passo ${step} · unità ${unit}`;
    const ft = inYears(anz, start, end);

    it(`ricambio rolling (${label})`, () => {
      const r = rolling(anz, ft, roles, step, unit)!;
      expect(r.avgTurnover).toBeCloseTo(c.rolling.avgTurnover, 9);
      if (c.rolling.avgSteps == null) expect(r.avgSteps).toBeNull();
      else expect(r.avgSteps!).toBeCloseTo(c.rolling.avgSteps, 9);
      expect(r.pctOverlapStart).toBeCloseTo(c.rolling.pctOverlapStart, 9);
      expect(r.shared.size).toBe(c.rolling.nShared);
    });

    it(`coorti (${label}, blocchi ${block})`, () => {
      const r = cohorts(ft, roles, unit, start, end, block);
      expect(r.pairs.map((p) => p.ricambio)).toHaveLength(c.cohorts.values.length);
      r.pairs.forEach((p, i) => expect(p.ricambio).toBeCloseTo(c.cohorts.values[i], 9));
    });

    it(`ricorrenza e concentrazione (${label})`, () => {
      const sc = serviceCounts(ft, roles, unit);
      const rec = recurrence(sc);
      expect(rec.unique).toBe(c.recurrence.unique);
      expect(rec.rate).toBeCloseTo(c.recurrence.rate, 9);
      expect(rec.bins).toEqual(c.recurrence.bins);
      const con = concentration(sc);
      expect(con.gini).toBeCloseTo(c.concentration.gini, 9);
      expect(con.top10Share).toBeCloseTo(c.concentration.top10Share, 9);
    });
  }
});
