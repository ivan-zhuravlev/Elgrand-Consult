// Ignition timing in degrees. The unit sends the E50 timing register raw. For the VG33E it is shown
// as `70 − raw`: that fits every recording from the car (2026-12-01…12-13, about 100 000 frames —
// 15° at warm idle as in the manual, 0…50° over the whole range, the byte never above 70), but no
// timing light has confirmed it, so it carries a note. Each saved "timing" check pairs a raw value
// with degrees read by a timing light; with two or more different raw values a straight line
// `degrees = a·raw + b` is fitted, and the user can switch to it. Recordings keep raw frames, so old
// recordings are recomputed too.

import { useEffect, useState } from "react";

import { backend, type CheckRecord, type LoadedRecording, type ParamInfo, type Series } from "./api";
import type { Series as LiveSeries } from "./Live";

export interface TimingPoint {
  raw: number;
  degrees: number;
}

export interface TimingFit {
  a: number;
  b: number;
  points: TimingPoint[];
  /// Largest |measured − formula| over the points, degrees.
  maxResidual: number;
  /// The built-in VG33E formula, not from the user's timing-light points.
  assumed?: boolean;
}

/// `70 − raw` for the VG33E: fits the car's recordings, not checked with a timing light.
export const ASSUMED_VG33E: TimingFit = { a: -1, b: 70, points: [], maxResidual: 0, assumed: true };

export interface TimingCal {
  points: TimingPoint[];
  /// Two or more different raw values.
  fit: TimingFit | null;
  enabled: boolean;
}

const KEY = "ec.timingFormula";
/// Raw values closer than this count as the same point.
const SAME_RAW = 0.5;

export function timingPoints(checks: CheckRecord[]): TimingPoint[] {
  const out: TimingPoint[] = [];
  for (const c of checks) {
    if (c.check !== "timing" || !c.data || typeof c.data !== "object") continue;
    const d = c.data as Record<string, unknown>;
    if (typeof d.raw === "number" && typeof d.degrees === "number" && Number.isFinite(d.raw) && Number.isFinite(d.degrees))
      out.push({ raw: d.raw, degrees: d.degrees });
  }
  return out;
}

/// Least-squares line through the points, or null with fewer than two different raw values.
export function fitTiming(points: TimingPoint[]): TimingFit | null {
  if (points.length < 2) return null;
  const raws = points.map((p) => p.raw);
  if (Math.max(...raws) - Math.min(...raws) < SAME_RAW) return null;
  const n = points.length;
  const mx = raws.reduce((s, x) => s + x, 0) / n;
  const my = points.reduce((s, p) => s + p.degrees, 0) / n;
  let sxy = 0;
  let sxx = 0;
  for (const p of points) {
    sxy += (p.raw - mx) * (p.degrees - my);
    sxx += (p.raw - mx) ** 2;
  }
  const a = sxy / sxx;
  const b = my - a * mx;
  const maxResidual = Math.max(...points.map((p) => Math.abs(p.degrees - (a * p.raw + b))));
  return { a, b, points, maxResidual };
}

export function formulaText(f: TimingFit): string {
  if (f.assumed) return `${f.b} − raw`;
  const sign = f.b < 0 ? "−" : "+";
  return `${f.a.toFixed(3)} · raw ${sign} ${Math.abs(f.b).toFixed(1)}`;
}

function enabledSetting(): boolean {
  try {
    return localStorage.getItem(KEY) === "on";
  } catch {
    return false;
  }
}

// One shared copy of the saved checks; the Checks tab calls refreshTimingCal() after saving.
let checks: CheckRecord[] = [];
let enabled = enabledSetting();
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((f) => f());

export function refreshTimingCal(list?: CheckRecord[]) {
  if (list) {
    checks = list;
    notify();
    return;
  }
  backend.listChecks().then(
    (l) => {
      checks = l;
      notify();
    },
    () => undefined,
  );
}

export function setTimingCalEnabled(on: boolean) {
  enabled = on;
  try {
    localStorage.setItem(KEY, on ? "on" : "off");
  } catch {
    // Storage unavailable: lasts until the program closes.
  }
  notify();
}

function current(): TimingCal {
  const points = timingPoints(checks);
  return { points, fit: fitTiming(points), enabled };
}

export function useTimingCal(): TimingCal {
  const [cal, setCal] = useState(current);
  useEffect(() => {
    const f = () => setCal(current());
    listeners.add(f);
    if (checks.length === 0) refreshTimingCal();
    return () => {
      listeners.delete(f);
    };
  }, []);
  return cal;
}

/// The user's timing-light formula if switched on, or null.
export function activeFit(cal: TimingCal): TimingFit | null {
  return cal.enabled ? cal.fit : null;
}

/// The formula in use for a unit or recording of `engine`: the user's own if switched on, else
/// the built-in one for the VG33E, else none (timing stays raw).
export function fitFor(cal: TimingCal, engine: string | undefined): TimingFit | null {
  return activeFit(cal) ?? (engine === "VG33E" ? ASSUMED_VG33E : null);
}

const DEG = "°BTDC";
const map = (s: Series, f: TimingFit): Series => ({ ...s, unit: DEG, v: s.v.map((x) => f.a * x + f.b) });

/// Raw timing series converted with the formula; other series and non-raw timing are untouched.
/// Also scales speed by `speedK` (wheel and tyre correction, 1 = none).
export function calibrateRecording(rec: LoadedRecording, f: TimingFit | null, speedK = 1): LoadedRecording {
  const timing = f && rec.series.some((s) => s.id === "timing" && s.unit === "raw");
  if (!timing && speedK === 1) return rec;
  return {
    ...rec,
    series: rec.series.map((s) =>
      timing && s.id === "timing" && s.unit === "raw" ? map(s, f) : s.id === "speed" && speedK !== 1 ? { ...s, v: s.v.map((x) => x * speedK) } : s,
    ),
  };
}

export function calibrateParams(params: ParamInfo[], f: TimingFit | null): ParamInfo[] {
  if (!f) return params;
  return params.map((p) => (p.id === "timing" && p.unit === "raw" ? { ...p, unit: DEG, assumed: f.assumed } : p));
}

export function calibrateLive(
  latest: Record<string, number>,
  history: Map<string, LiveSeries>,
  f: TimingFit | null,
  speedK = 1,
): [Record<string, number>, Map<string, LiveSeries>] {
  const timing = f && latest.timing !== undefined;
  const speed = speedK !== 1 && latest.speed !== undefined;
  if (!timing && !speed) return [latest, history];
  const h = new Map(history);
  const out = { ...latest };
  if (timing) {
    const s = history.get("timing");
    if (s) h.set("timing", { ...s, v: s.v.map((x) => f.a * x + f.b) });
    out.timing = f.a * latest.timing + f.b;
  }
  if (speed) {
    const s = history.get("speed");
    if (s) h.set("speed", { ...s, v: s.v.map((x) => x * speedK) });
    out.speed = latest.speed * speedK;
  }
  return [out, h];
}
