// Speed correction for wheels and tyres that differ from the stock ones, or a factor taken
// from comparing Consult speed with GPS. Applied wherever the app shows speed.

import { useSyncExternalStore } from "react";

export interface SpeedCal {
  /// "tyres": factor from two sizes; "factor": entered or taken from the GPS check; "off".
  mode: "off" | "tyres" | "factor";
  stock: string;
  current: string;
  factor: number;
}

const KEY = "ec.speedCal";
const OFF: SpeedCal = { mode: "off", stock: "", current: "", factor: 1 };

function load(): SpeedCal {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...OFF, ...(JSON.parse(raw) as SpeedCal) } : OFF;
  } catch {
    return OFF;
  }
}

let cal = load();
const subs = new Set<() => void>();

export function setSpeedCal(next: SpeedCal) {
  cal = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Storage unavailable: lasts until the program closes.
  }
  subs.forEach((f) => f());
}

export function useSpeedCal(): SpeedCal {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => cal,
  );
}

/// Outer diameter in mm of a tyre written as "215/65R16" (also "215/65 R16", "215/65-16").
export function tyreDiameter(size: string): number | null {
  const m = size.trim().match(/^(\d{3})\s*\/\s*(\d{2,3})\s*(?:Z?R|-|\s)\s*(\d{2})(?:\.\d)?/i);
  if (!m) return null;
  const [w, ar, rim] = [Number(m[1]), Number(m[2]), Number(m[3])];
  return rim * 25.4 + (2 * w * ar) / 100;
}

/// The factor that turns the speed the unit reports into the real speed (1 = no change).
export function speedFactor(c: SpeedCal): number {
  if (c.mode === "factor") return Number.isFinite(c.factor) && c.factor > 0.5 && c.factor < 1.5 ? c.factor : 1;
  if (c.mode === "tyres") {
    const a = tyreDiameter(c.stock);
    const b = tyreDiameter(c.current);
    // A bigger wheel turns fewer times per km: the unit under-reads by the ratio of diameters.
    return a && b ? b / a : 1;
  }
  return 1;
}
