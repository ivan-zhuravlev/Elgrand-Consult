// Values worked out from two parameters the unit gives. Only plain arithmetic; any assumption is
// spelled out next to the chart.

import type { ParamInfo } from "./api";

interface S {
  t: number[];
  v: number[];
}

/// Injector duty, %: injection time × engine speed / 1200 — the time one injector is open per
/// two crankshaft turns. Holds for sequential injection (one opening per cycle); the E50 manual
/// does not say which mode VG33E uses, so the app calls it an estimate.
export const DUTY: Record<string, string> = { inj_duty_b1: "inj_b1", inj_duty_b2: "inj_b2" };

export function injDuty(rpm: S | undefined, inj: S | undefined): S | null {
  if (!rpm || !inj || rpm.t.length === 0 || inj.t.length === 0) return null;
  const out: S = { t: [], v: [] };
  let j = 0;
  for (let i = 0; i < inj.t.length; i++) {
    while (j + 1 < rpm.t.length && rpm.t[j + 1] <= inj.t[i]) j++;
    if (rpm.t[j] > inj.t[i]) continue;
    out.t.push(inj.t[i]);
    out.v.push(Math.max(0, (inj.v[i] * rpm.v[j]) / 1200));
  }
  return out;
}

/// Duty params that can be worked out from what this unit gives.
export function dutyParams(params: { id: string }[]): ParamInfo[] {
  const has = (id: string) => params.some((p) => p.id === id);
  if (!has("rpm")) return [];
  return Object.entries(DUTY)
    .filter(([, inj]) => has(inj))
    .map(([id]) => ({ id, unit: "%", evidence: null, fast: true, bits: [], refs: [] }));
}

/// Adds duty series to a list of series that has engine speed and injection times.
export function withDuty<T extends S & { id: string; unit: string }>(series: T[]): T[] {
  const rpm = series.find((s) => s.id === "rpm");
  const extra: T[] = [];
  for (const [id, inj] of Object.entries(DUTY)) {
    const d = injDuty(rpm, series.find((s) => s.id === inj));
    if (d && d.t.length) extra.push({ ...(series[0] as T), id, unit: "%", t: d.t, v: d.v });
  }
  return extra.length ? [...series, ...extra] : series;
}
