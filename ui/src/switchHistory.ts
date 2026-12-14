// Display only. The hypotheses below never enter the diagnostic rules or polling plan.
// See docs/protocol.md §6a for sources and E50 checks. A pin identifies a related circuit,
// not a conversion from a logic bit to volts. Bit 0 is the least significant bit.
export const signals = [
  { id: "bits_13", bit: 0, name: "throttle", pin: null, related: "tps" },
  { id: "bits_13", bit: 1, name: "start", pin: 43, related: "rpm" },
  { id: "bits_13", bit: 2, name: "neutral", pin: null, related: "rpm" },
  { id: "bits_13", bit: 3, name: "steering", pin: 34, related: "aac" },
  { id: "bits_13", bit: 4, name: "ac", pin: 46, related: "bits_1e" },
  { id: "bits_1e", bit: 7, name: "acRelay", pin: 9, related: "bits_13" },
  { id: "bits_1e", bit: 6, name: "pump", pin: 18, related: "rpm" },
  { id: "bits_1f", bit: 0, name: "egr", pin: 102, related: "rpm" },
  { id: "bits_21", bit: 7, name: "mix1", pin: null, related: "o2_b1" },
  { id: "bits_21", bit: 6, name: "mix2", pin: null, related: "o2_b2" },
] as const;

export type Signal = (typeof signals)[number];
export type Samples = { t: number[]; v: number[] };
export type Change = { from: number; to: number; value: number };
export interface Reading {
  signal: Signal;
  last: { t: number; byte: number } | null;
  changes: Change[];
  gaps: number;
}

// The slow group normally comes back every ~5–6 seconds. Do not equate long
// silences to stable switch states. Shorter gaps still bound, never date, a change.
const MAX_GAP_MS = 10_000;

export function switchHistory(
  series: ReadonlyMap<string, Samples>,
  breaks: readonly number[] = [],
  since = 0,
): Reading[] {
  const rows: Reading[] = [];
  for (const signal of signals) {
    const s = series.get(signal.id);
    if (!s) continue;
    const row: Reading = { signal, last: null, changes: [], gaps: 0 };
    let boundary = 0;
    for (let i = 0; i < s.t.length; i++) {
      const t = s.t[i], byte = s.v[i];
      if (!Number.isFinite(t) || t < since || !Number.isInteger(byte) || byte < 0 || byte > 255) {
        if (row.last) row.gaps++;
        row.last = null;
        continue;
      }
      const prev = row.last;
      while (boundary < breaks.length && prev && breaks[boundary] <= prev.t) boundary++;
      if (prev) {
        if (t < prev.t || t - prev.t > MAX_GAP_MS || breaks[boundary] <= t) row.gaps++;
        else if (((byte ^ prev.byte) >> signal.bit) & 1) {
          row.changes.push({ from: prev.t, to: t, value: (byte >> signal.bit) & 1 });
        }
        prev.t = t;
        prev.byte = byte;
      } else {
        row.last = { t, byte };
      }
    }
    rows.push(row);
  }
  return rows;
}
