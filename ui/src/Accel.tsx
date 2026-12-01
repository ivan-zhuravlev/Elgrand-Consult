// Acceleration timing from the unit's speed (0–60, 0–100, 60–100 km/h…). The crossing moments
// are interpolated between samples; the speed sensor is coarse, so results are a guide for
// comparing the same car before and after a repair, not a measurement.

import { useEffect, useRef, useState } from "react";

import type { Dict } from "./i18n";
import type { Series } from "./Live";
import { speedFactor, useSpeedCal } from "./speedCal";

const PRESETS: [number, number][] = [
  [0, 60],
  [0, 100],
  [60, 100],
  [80, 120],
];
const RESULTS_KEY = "ec.accel";
const GIVE_UP_MS = 60_000;

interface Result {
  at: string;
  from: number;
  to: number;
  seconds: number;
  speedK: number;
}

function loadResults(): Result[] {
  try {
    const raw = localStorage.getItem(RESULTS_KEY);
    return raw ? (JSON.parse(raw) as Result[]) : [];
  } catch {
    return [];
  }
}

/// Time at which the line between two samples crosses `v`.
const cross = (t0: number, v0: number, t1: number, v1: number, v: number) => (v1 === v0 ? t1 : t0 + ((v - v0) / (v1 - v0)) * (t1 - t0));

type Phase = { kind: "idle" } | { kind: "armed" } | { kind: "ready" } | { kind: "running"; start: number } | { kind: "done"; seconds: number };

interface Props {
  t: Dict;
  history: Map<string, Series>;
  latest: Record<string, number>;
  now: number;
  live: boolean;
  recordingFile: string | null;
  onMark(text: string): void;
  onStart(): void;
}

export function Accel({ t, history, latest, now, live, recordingFile, onMark, onStart }: Props) {
  const A = t.accel;
  const cal = useSpeedCal();
  const k = speedFactor(cal);
  const [range, setRange] = useState<[number, number]>([0, 100]);
  const [custom, setCustom] = useState({ from: "", to: "" });
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [results, setResults] = useState<Result[]>(loadResults);
  // Last sample time already looked at.
  const seen = useRef(0);

  const [from, to] = range;
  const speed = latest.speed;

  // Walk the samples that came in since the last render.
  useEffect(() => {
    if (phase.kind === "idle" || phase.kind === "done") return;
    const s = history.get("speed");
    if (!s || s.t.length < 2) return;
    let p: Phase = phase;
    for (let i = 1; i < s.t.length; i++) {
      if (s.t[i] <= seen.current) continue;
      const [t0, v0, t1, v1] = [s.t[i - 1], s.v[i - 1], s.t[i], s.v[i]];
      if (p.kind === "armed" && v1 <= from + (from === 0 ? 0.5 : 0)) p = { kind: "ready" };
      else if (p.kind === "ready" && v0 <= from && v1 > from) p = { kind: "running", start: from === 0 ? t0 : cross(t0, v0, t1, v1, from) };
      else if (p.kind === "running") {
        if (v1 >= to) {
          const seconds = Math.round((cross(t0, v0, t1, v1, to) - p.start) / 10) / 100;
          p = { kind: "done", seconds };
          const r: Result = { at: new Date().toISOString(), from, to, seconds, speedK: k };
          setResults((list) => {
            const next = [r, ...list].slice(0, 50);
            try {
              localStorage.setItem(RESULTS_KEY, JSON.stringify(next));
            } catch {
              // Storage unavailable: the result stays on screen until the program closes.
            }
            return next;
          });
          if (recordingFile) onMark(A.mark(from, to, seconds.toFixed(2)));
          break;
        }
        // Lifted off or gave up: back to waiting.
        if (v1 < from - 5 || t1 - p.start > GIVE_UP_MS) p = { kind: "armed" };
      }
    }
    seen.current = s.t[s.t.length - 1];
    if (p !== phase) setPhase(p);
  });

  const arm = () => {
    const s = history.get("speed");
    seen.current = s && s.t.length ? s.t[s.t.length - 1] : 0;
    setPhase({ kind: "armed" });
  };

  const choose = (r: [number, number]) => {
    setRange(r);
    setPhase({ kind: "idle" });
  };

  const cf = parseFloat(custom.from);
  const ct = parseFloat(custom.to);
  const customOk = Number.isFinite(cf) && Number.isFinite(ct) && cf >= 0 && ct > cf && ct <= 250;
  const best = (f: number, tt: number) => results.filter((r) => r.from === f && r.to === tt).reduce<number | null>((b, r) => (b === null || r.seconds < b ? r.seconds : b), null);

  const elapsed = phase.kind === "running" ? (now - phase.start) / 1000 : null;
  const pct = speed === undefined ? 0 : Math.max(0, Math.min(100, ((speed - from) / (to - from)) * 100));

  return (
    <div className="accel">
      <h2>{A.title}</h2>
      <p className="fine unverified">{A.warning}</p>
      {k !== 1 && <p className="fine">{A.corrected(k.toFixed(3))}</p>}

      <div className="seg accel-presets">
        {PRESETS.map(([f, tt]) => (
          <button key={`${f}-${tt}`} className={from === f && to === tt ? "on" : ""} onClick={() => choose([f, tt])}>
            {f}–{tt}
          </button>
        ))}
        <span className="accel-custom">
          <input value={custom.from} inputMode="numeric" placeholder={A.from} onChange={(e) => setCustom({ ...custom, from: e.target.value })} />
          –
          <input value={custom.to} inputMode="numeric" placeholder={A.to} onChange={(e) => setCustom({ ...custom, to: e.target.value })} />
          <button className="secondary small" disabled={!customOk} onClick={() => choose([cf, ct])}>
            {A.set}
          </button>
        </span>
      </div>

      <div className={`accel-card ${phase.kind}`}>
        <div className="accel-speed">
          <b className="num">{speed === undefined ? "—" : speed.toFixed(0)}</b> km/h
        </div>
        <div className="accel-bar">
          <i style={{ width: `${phase.kind === "running" || phase.kind === "done" ? (phase.kind === "done" ? 100 : pct) : 0}%` }} />
        </div>
        <div className="accel-state">
          {!live ? (
            <button className="primary" onClick={onStart}>
              ▶ {t.start}
            </button>
          ) : phase.kind === "idle" ? (
            <button className="primary" onClick={arm}>
              {A.arm(from, to)}
            </button>
          ) : phase.kind === "armed" ? (
            <span>{from === 0 ? A.stopFirst : A.slowTo(from)}</span>
          ) : phase.kind === "ready" ? (
            <span className="go">{A.go(from, to)}</span>
          ) : phase.kind === "running" ? (
            <span className="num big">{elapsed?.toFixed(1)} s</span>
          ) : (
            <>
              <span className="num big">{phase.seconds.toFixed(2)} s</span>
              <button className="secondary" onClick={arm}>
                {A.again}
              </button>
            </>
          )}
          {(phase.kind === "armed" || phase.kind === "ready" || phase.kind === "running") && (
            <button className="link" onClick={() => setPhase({ kind: "idle" })}>
              {t.cancel}
            </button>
          )}
        </div>
      </div>

      {results.length > 0 && (
        <table className="accel-results">
          <thead>
            <tr>
              <th>{A.when}</th>
              <th>km/h</th>
              <th>{A.time}</th>
              <th>{A.best}</th>
            </tr>
          </thead>
          <tbody>
            {results.slice(0, 15).map((r) => (
              <tr key={r.at}>
                <td>{new Date(r.at).toLocaleString()}</td>
                <td>
                  {r.from}–{r.to}
                  {r.speedK !== 1 && <small> ×{r.speedK.toFixed(3)}</small>}
                </td>
                <td className="num">{r.seconds.toFixed(2)} s</td>
                <td>{best(r.from, r.to) === r.seconds ? "★" : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="fine">{A.how}</p>
    </div>
  );
}
