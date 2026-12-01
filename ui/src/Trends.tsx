// Long live charts: the user picks a few parameters and sees minutes of history at once,
// on top of the 30-second sparklines of the tiles.

import { useState } from "react";

import type { ParamInfo } from "./api";
import { Chart, type Lane } from "./Chart";
import { LiveBar, type LiveBarProps, type Series } from "./Live";
import { paramName } from "./i18n";

/// How much live history the app keeps for these charts.
export const LONG_HISTORY_MS = 15 * 60_000;
const WINDOWS = [1, 5, 10, 15];
const MAX = 6;
const PICK_KEY = "ec.trendParams";
const WINDOW_KEY = "ec.trendWindow";
const DEFAULT_PICK = ["rpm", "coolant", "o2_b1", "o2_b2"];

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function save(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage may be unavailable; the choice then lasts until the app closes.
  }
}

interface Props extends Omit<LiveBarProps, "started" | "legend"> {
  params: ParamInfo[];
  history: Map<string, Series>;
  marks: { t: number; text: string }[];
}

export function Trends(props: Props) {
  const { t, params, history, now, marks } = props;
  const chartable = params.filter((p) => p.unit !== "bits");
  const [pick, setPick] = useState<string[]>(() => load(PICK_KEY, DEFAULT_PICK));
  const [win, setWin] = useState<number>(() => load(WINDOW_KEY, 5));
  // Set when the user drags or zooms: the view stays put until "back to now".
  const [frozen, setFrozen] = useState<[number, number] | null>(null);

  const chosen = pick.filter((id) => chartable.some((p) => p.id === id)).slice(0, MAX);
  const toggle = (id: string) => {
    const next = chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id].slice(-MAX);
    setPick(next);
    save(PICK_KEY, next);
  };
  const chooseWindow = (m: number) => {
    setWin(m);
    save(WINDOW_KEY, m);
    setFrozen(null);
  };

  const winMs = win * 60_000;
  const duration = Math.max(now, winMs);
  const view: [number, number] = frozen ?? [Math.max(0, now - winMs), Math.max(now, winMs)];
  const lanes: Lane[] = chosen.map((id) => {
    const p = chartable.find((x) => x.id === id) as ParamInfo;
    const h = history.get(id) ?? { t: [], v: [] };
    return { series: { id, unit: p.unit, t: h.t, v: h.v }, name: paramName(t, id), unit: t.units[p.unit] ?? p.unit };
  });
  // Fit the charts into the window: the bars above take about 330 px.
  const laneHeight = Math.round(Math.min(360, Math.max(90, (window.innerHeight - 360) / Math.max(1, lanes.length))));
  const started = history.size > 0;

  return (
    <div className="live trends">
      <LiveBar {...props} started={started} />

      <div className="trend-controls">
        <div className="seg" role="group" aria-label={t.trendsWindow}>
          <span>{t.trendsWindow}</span>
          {WINDOWS.map((m) => (
            <button key={m} className={m === win && !frozen ? "on" : ""} onClick={() => chooseWindow(m)}>
              {t.trendsMin(m)}
            </button>
          ))}
        </div>
        {frozen && (
          <span className="trend-paused">
            {t.trendsPaused}{" "}
            <button className="link" onClick={() => setFrozen(null)}>
              {t.trendsFollow}
            </button>
          </span>
        )}
      </div>

      <details className="trend-pick" open={chosen.length === 0 || undefined}>
        <summary>
          <span>{t.trendsPick}:</span> <b>{chosen.map((id) => paramName(t, id)).join(", ") || "—"}</b>{" "}
          <em>{t.trendsChange}</em>
        </summary>
        <div className="chips">
          {chartable.map((p) => (
            <button key={p.id} className={chosen.includes(p.id) ? "chip on" : "chip"} onClick={() => toggle(p.id)}>
              {paramName(t, p.id)}
            </button>
          ))}
        </div>
      </details>

      {lanes.length === 0 ? (
        <p className="empty big">{t.trendsNone}</p>
      ) : !started && !props.live ? (
        <p className="empty big">{t.waiting}</p>
      ) : (
        <Chart
          lanes={lanes}
          durationMs={duration}
          marks={marks}
          codeTimes={[]}
          view={view}
          onView={setFrozen}
          laneHeight={laneHeight}
          scale
        />
      )}
      <p className="fine">{t.trendsHint}</p>
    </div>
  );
}
