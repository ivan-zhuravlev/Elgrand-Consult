// Automatic analysis of a recording: split it into engine states, check each against the
// E50 manual, and look at the warm-up. Only manual tolerances are judged; everything else is
// reported as a value. The thermostat finding is a heuristic and says so.

import type { LoadedRecording, ManualSegment, Series } from "./api";
import { o2Swings } from "./norms";

export type SegState = "keyOn" | "idle" | "rpm2000" | "driving";

export interface Segment {
  state: SegState;
  t0: number;
  t1: number;
  warm: boolean;
  /// Marked by the user.
  manual?: boolean;
}

export type Level = "ok" | "bad" | "info";

export interface Finding {
  level: Level;
  /// i18n key in `t.auto.findings` and its arguments.
  key: string;
  args: (string | number)[];
  page?: number;
  at?: [number, number];
  manual?: boolean;
}

export interface Warmup {
  start: number;
  end: number;
  max: number;
  /// ms from the first sample to 82 °C, if reached.
  toOpen: number | null;
  /// Coolant stopped rising below 80 °C with the engine running.
  plateau: number | null;
}

export interface Analysis {
  segments: Segment[];
  findings: Finding[];
  warmup: Warmup | null;
}

const MIN_SEGMENT_MS = 8000;
const THERMOSTAT_OPEN = 82; // manual p. 111
const PLATEAU_MS = 5 * 60_000;

function valueAt(s: Series | undefined, t: number): number | undefined {
  if (!s || s.t.length === 0) return undefined;
  let lo = 0, hi = s.t.length - 1, ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (s.t[mid] <= t) {
      ans = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return ans >= 0 ? s.v[ans] : undefined;
}

function within(s: Series | undefined, t0: number, t1: number): number[] {
  if (!s) return [];
  const out: number[] = [];
  for (let i = 0; i < s.t.length; i++) if (s.t[i] >= t0 && s.t[i] <= t1) out.push(s.v[i]);
  return out;
}

// A long drive can exceed the JS argument limit when spreading samples into Math.max/min.
const minimum = (v: number[]) => v.reduce((a, b) => Math.min(a, b), Infinity);
const maximum = (v: number[]) => v.reduce((a, b) => Math.max(a, b), -Infinity);
const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;

function stateAt(rec: Record<string, Series | undefined>, t: number): SegState | null {
  const rpm = valueAt(rec.rpm, t);
  if (rpm === undefined) return null;
  if ((valueAt(rec.speed, t) ?? 0) > 3) return "driving";
  if (rpm === 0) return "keyOn";
  if (rpm >= 1800 && rpm <= 2200) return "rpm2000";
  const bits = valueAt(rec.bits_13, t);
  const closed = bits !== undefined ? (bits & 1) === 1 : (valueAt(rec.tps, t) ?? 1) < 0.7;
  if (rpm > 400 && rpm < 1100 && closed) return "idle";
  return null;
}

export function analyze(recording: LoadedRecording, manual: ManualSegment[] = []): Analysis {
  const by: Record<string, Series | undefined> = {};
  for (const s of recording.series) if (s.t.length > 0) by[s.id] = s;
  const findings: Finding[] = [];
  const rpm = by.rpm;
  if (!rpm) return { segments: [], findings, warmup: null };

  // Segments of one state, at least MIN_SEGMENT_MS long.
  const segments: Segment[] = [];
  let cur: { state: SegState | null; t0: number } = { state: null, t0: rpm.t[0] };
  const close = (t1: number) => {
    if (cur.state && t1 - cur.t0 >= MIN_SEGMENT_MS) {
      const coolant = within(by.coolant, cur.t0, t1);
      segments.push({ state: cur.state, t0: cur.t0, t1, warm: coolant.length > 0 && mean(coolant) >= 80 });
    }
  };
  for (const t of rpm.t) {
    const st = stateAt(by, t);
    if (st !== cur.state) {
      close(t);
      cur = { state: st, t0: t };
    }
  }
  close(rpm.t[rpm.t.length - 1]);
  for (const m of manual) {
    const coolant = within(by.coolant, m.t0, m.t1);
    segments.push({ ...m, warm: coolant.length > 0 && mean(coolant) >= 80, manual: true });
  }

  for (const seg of segments) {
    const at: [number, number] = [seg.t0, seg.t1];
    const before = findings.length;
    const tenths = (seg.t1 - seg.t0) / 10_000;
    if (seg.state === "idle") {
      const r = mean(within(rpm, seg.t0, seg.t1));
      if (seg.warm) findings.push({ level: r >= 700 && r <= 800 ? "ok" : "bad", key: "idleRpm", args: [Math.round(r)], page: 138, at });
      else findings.push({ level: "info", key: "idleRpmCold", args: [Math.round(r)], page: 138, at });
      const maf = within(by.maf_b1, seg.t0, seg.t1);
      if (maf.length) findings.push({ level: "info", key: "mafIdle", args: [mean(maf).toFixed(2)], page: 142, at });
    }
    if (seg.state === "rpm2000") {
      const maf = within(by.maf_b1, seg.t0, seg.t1);
      if (maf.length) findings.push({ level: "info", key: "maf2000", args: [mean(maf).toFixed(2)], page: 142, at });
    }
    if ((seg.state === "idle" || seg.state === "rpm2000") && seg.warm) {
      for (const [id, bank] of [["o2_b1", "0x09"], ["o2_b2", "0x0A"]] as const) {
        const v = within(by[id], seg.t0, seg.t1);
        if (v.length === 0) continue;
        const rate = o2Swings(v) / tenths;
        const lo = minimum(v), hi = maximum(v);
        // Manual: swings 0–0.3 ↔ 0.5–1 V (p. 142); at 2000 rpm at least 5 per 10 s (p. 139).
        const ok = lo <= 0.3 && hi >= 0.5 && (seg.state !== "rpm2000" || rate >= 5);
        findings.push({
          level: ok ? "ok" : "bad",
          key: seg.state === "idle" ? "o2Idle" : "o2At2000",
          args: [bank, lo.toFixed(2), hi.toFixed(2), rate.toFixed(1)],
          page: seg.state === "idle" ? 142 : 139,
          at,
        });
      }
    }
    if (seg.state === "keyOn") {
      const maf = within(by.maf_b1, seg.t0, seg.t1);
      if (maf.length) findings.push({ level: "info", key: "mafKeyOn", args: [mean(maf).toFixed(2)], page: 142, at });
      const tps = within(by.tps, seg.t0, seg.t1);
      if (tps.length) findings.push({ level: "info", key: "tpsKeyOn", args: [minimum(tps).toFixed(2), maximum(tps).toFixed(2)], page: 142, at });
    }
    if (seg.manual) for (let i = before; i < findings.length; i++) findings[i].manual = true;
  }

  // Warm-up and thermostat (opens at 82 °C, p. 111).
  let warmup: Warmup | null = null;
  const c = by.coolant;
  if (c && c.t.length > 1) {
    const start = c.v[0], end = c.v[c.v.length - 1], max = maximum(c.v);
    const idx = c.v.findIndex((v) => v >= THERMOSTAT_OPEN);
    const toOpen = idx >= 0 ? c.t[idx] - c.t[0] : null;
    let plateau: number | null = null;
    const last = c.t[c.t.length - 1];
    const running = within(rpm, last - PLATEAU_MS, last).every((r) => r > 400);
    if (toOpen === null && last - c.t[0] >= PLATEAU_MS && running && max < 80) {
      const recent = within(c, last - PLATEAU_MS, last);
      if (maximum(recent) - minimum(recent) < 1) plateau = mean(recent);
    }
    warmup = { start, end, max, toOpen, plateau };
    if (toOpen !== null) findings.push({ level: "ok", key: "warmReached", args: [Math.round(toOpen / 60_000 * 10) / 10], page: 111 });
    else if (plateau !== null) findings.push({ level: "bad", key: "warmPlateau", args: [Math.round(plateau)], page: 111 });
    else findings.push({ level: "info", key: "warmNotReached", args: [Math.round(start), Math.round(max)], page: 111 });
  }

  // Driving with no speed signal: in gear (not P/N), throttle open, engine pulling, speed 0.
  // P/N is bit 2 of register 13 — an assumption that matched the car (2026-12-02), so this is
  // reported as a sign, not a verdict. Code 14 is what the unit itself concludes.
  if (by.speed && by.bits_13) {
    let total = 0;
    let first: number | null = null;
    for (let i = 1; i < rpm.t.length; i++) {
      const t = rpm.t[i];
      const bits = valueAt(by.bits_13, t);
      const speed = valueAt(by.speed, t);
      if (bits === undefined || speed === undefined) continue;
      if (speed === 0 && (bits & 4) === 0 && (bits & 1) === 0 && rpm.v[i] > 1200) {
        total += Math.min(rpm.t[i] - rpm.t[i - 1], 1000);
        first ??= t;
      }
    }
    if (total >= 20_000 && first !== null) findings.push({ level: "bad", key: "speedMissing", args: [Math.round(total / 1000)], page: 143, at: [first, first + 1000] });
  }

  // Codes read during the recording.
  const last = recording.codes[recording.codes.length - 1];
  if (last) {
    findings.push(
      last.codes.length === 0
        ? { level: "ok", key: "codesNone", args: [], page: 138 }
        : { level: "bad", key: "codes", args: [last.codes.map((x) => x.code).join(", ")], page: 138 },
    );
  }
  if (recording.dropped && recording.dropped > 0) findings.push({ level: "info", key: "dropped", args: [recording.dropped] });

  return { segments, findings, warmup };
}
