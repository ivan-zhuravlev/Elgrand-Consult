// Judging live values against the E50 manual's reference values (docs/e50-reference.md).
// Only tolerances (`range`) and O2 switching are judged; "approximately" values are shown
// for comparison only.

import type { EngineState, Reference } from "./api";
import type { Series } from "./Live";

export type Verdict = "ok" | "bad" | "wait" | "cold" | "otherState" | "info";

const WINDOW_MS = 10_000;

const STATE_RPM: Record<EngineState, [number, number]> = {
  keyOn: [0, 0],
  idle: [400, 1100],
  rpm2000: [1800, 2200],
};

export function engineState(latest: Record<string, number>): EngineState | null {
  const rpm = latest.rpm;
  if (rpm === undefined) return null;
  if (rpm === 0) return "keyOn";
  if (rpm >= 1800 && rpm <= 2200) return "rpm2000";
  const closed = latest.bits_13 !== undefined ? (latest.bits_13 & 1) === 1 : (latest.tps ?? 1) < 0.7;
  if (rpm > 400 && rpm < 1100 && closed) return "idle";
  return null;
}

export function isWarm(latest: Record<string, number>): boolean {
  return (latest.coolant ?? 0) >= 80;
}

/// Values of `s` in the last `ms`, or null if the history is shorter than that.
function windowOf(s: Series | undefined, now: number, ms: number): number[] | null {
  if (!s || s.t.length === 0 || now - s.t[0] < ms) return null;
  const out: number[] = [];
  for (let i = s.t.length - 1; i >= 0 && s.t[i] >= now - ms; i--) out.push(s.v[i]);
  return out;
}

export function verdict(
  ref: Reference,
  latest: Record<string, number>,
  history: Map<string, Series>,
  now: number,
): Verdict {
  if (ref.expect.kind === "about") return "info";
  if (engineState(latest) !== ref.state) return "otherState";
  if (ref.warm && !isWarm(latest)) return "cold";
  const v = latest[ref.param];
  if (v === undefined) return "wait";
  if (ref.expect.kind === "range") return v >= ref.expect.min && v <= ref.expect.max ? "ok" : "bad";

  // Switching: the engine must have stayed in this state for the whole window.
  const rpm = windowOf(history.get("rpm"), now, WINDOW_MS);
  const vals = windowOf(history.get(ref.param), now, WINDOW_MS);
  if (!rpm || !vals) return "wait";
  const [lo, hi] = STATE_RPM[ref.state];
  if (rpm.some((r) => r < lo || r > hi)) return "wait";
  const min = Math.min(...vals), max = Math.max(...vals);
  return min <= ref.expect.lowMax && max >= ref.expect.highMin ? "ok" : "bad";
}
