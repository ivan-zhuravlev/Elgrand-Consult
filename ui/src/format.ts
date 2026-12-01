const DECIMALS: Record<string, number> = {
  inj_duty_b1: 1,
  inj_duty_b2: 1,
  maf_b1: 2,
  maf_b2: 2,
  o2_b1: 2,
  o2_b2: 2,
  battery: 2,
  tps: 2,
  inj_b1: 2,
  inj_b2: 2,
  aac: 1,
  at_tps: 2,
  at_fluid: 2,
  at_battery: 2,
  at_line_pressure: 1,
};

/// A/T selector codes ([PLMS]).
const LEVER: Record<number, string> = { 0x80: "D", 0x81: "2", 0x82: "1", 0x83: "N/P", 0x87: "R" };

export function formatValue(id: string, v: number | undefined): string {
  if (v === undefined || Number.isNaN(v)) return "—";
  if (id === "at_lever") return LEVER[v] ?? `0x${v.toString(16).toUpperCase()}`;
  return v.toFixed(DECIMALS[id] ?? 0);
}

export function bitsOf(v: number | undefined): boolean[] {
  const b = v ?? 0;
  return Array.from({ length: 8 }, (_, i) => ((b >> (7 - i)) & 1) === 1);
}

export function hex(v: number): string {
  return v.toString(16).toUpperCase().padStart(2, "0");
}

export function clock(ms: number): string {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/// Marks the program itself writes into recordings, shown in the UI language.
export function localizeMarks<R extends { marks: { t: number; text: string }[] }>(rec: R, names: Record<string, string>): R {
  if (!rec.marks.some((m) => m.text in names)) return rec;
  return { ...rec, marks: rec.marks.map((m) => (m.text in names ? { ...m, text: names[m.text] } : m)) };
}
