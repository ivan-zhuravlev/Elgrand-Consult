// Settings of the advanced section: extra registers to read, the user's formulas for raw
// registers, and the user's fast list. Only how the app reads and shows data changes; nothing
// is written to the unit.

import { useSyncExternalStore } from "react";

/// A formula the user gave a raw register: value = k × byte + b.
export interface Formula {
  name: string;
  k: number;
  b: number;
  unit: string;
}

export interface Advanced {
  /// Registers to read in addition to the profile's, as raw bytes.
  extraRegs: number[];
  formulas: Record<string, Formula>;
  /// The user's fast list; null = the profile's own.
  fast: string[] | null;
}

const KEY = "ec.advanced";
const EMPTY: Advanced = { extraRegs: [], formulas: {}, fast: null };

function load(): Advanced {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...EMPTY, ...(JSON.parse(raw) as Advanced) } : EMPTY;
  } catch {
    return EMPTY;
  }
}

let state = load();
const subs = new Set<() => void>();

export function getAdvanced(): Advanced {
  return state;
}

export function setAdvanced(next: Partial<Advanced>) {
  state = { ...state, ...next };
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // Storage unavailable: lasts until the program closes.
  }
  subs.forEach((f) => f());
}

export function useAdvanced(): Advanced {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => state,
  );
}

/// "3B 3d, 0x50" → [0x3B, 0x3D, 0x50]; null if something is not a register number.
/// F0 and FF are refused: they are also the start command and the frame byte.
export function parseRegs(text: string): number[] | null {
  const parts = text.split(/[\s,;]+/).filter(Boolean);
  const out: number[] = [];
  for (const p of parts) {
    const m = p.match(/^(?:0x)?([0-9a-f]{1,2})$/i);
    if (!m) return null;
    const r = parseInt(m[1], 16);
    if (r === 0xf0 || r === 0xff) return null;
    if (!out.includes(r)) out.push(r);
  }
  return out;
}

export const regId = (r: number) => `reg_${r.toString(16).toUpperCase().padStart(2, "0")}`;

/// Applies the user's formulas to live values.
export function formulaLive<S extends { t: number[]; v: number[] }>(
  latest: Record<string, number>,
  history: Map<string, S>,
  formulas: Record<string, Formula>,
): [Record<string, number>, Map<string, S>] {
  const ids = Object.keys(formulas).filter((id) => latest[id] !== undefined);
  if (ids.length === 0) return [latest, history];
  const out = { ...latest };
  const h = new Map(history);
  for (const id of ids) {
    const { k, b } = formulas[id];
    out[id] = k * latest[id] + b;
    const s = history.get(id);
    if (s) h.set(id, { ...s, v: s.v.map((x) => k * x + b) });
  }
  return [out, h];
}

/// Applies the user's formulas to a recording's raw registers.
export function formulaRecording<R extends { series: { id: string; unit: string; v: number[] }[] }>(rec: R, formulas: Record<string, Formula>): R {
  if (!rec.series.some((s) => formulas[s.id])) return rec;
  return {
    ...rec,
    series: rec.series.map((s) => {
      const f = formulas[s.id];
      return f ? { ...s, unit: f.unit, v: s.v.map((x) => f.k * x + f.b) } : s;
    }),
  };
}

/// Param list with the user's units on registers that have a formula.
export function formulaParams<P extends { id: string; unit: string }>(params: P[], formulas: Record<string, Formula>): P[] {
  return params.some((p) => formulas[p.id]) ? params.map((p) => (formulas[p.id] ? { ...p, unit: formulas[p.id].unit } : p)) : params;
}
