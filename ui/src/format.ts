const DECIMALS: Record<string, number> = {
  maf_b1: 2,
  maf_b2: 2,
  o2_b1: 2,
  o2_b2: 2,
  battery: 2,
  tps: 2,
  inj_b1: 2,
  inj_b2: 2,
  aac: 1,
};

export function formatValue(id: string, v: number | undefined): string {
  if (v === undefined || Number.isNaN(v)) return "—";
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
