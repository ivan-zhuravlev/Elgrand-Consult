// Long live charts: the user picks a few parameters and sees minutes of history at once,
// on top of the 30-second sparklines of the tiles.

import { useEffect, useMemo, useState } from "react";

import { asUiError, backend, type LoadedRecording, type ParamInfo, type RecordingInfo, type Series as RecSeries, type UiError } from "./api";
import { DUTY, dutyParams, injDuty, withDuty } from "./derived";
import { calibrateRecording, fitFor, useTimingCal } from "./timingCal";
import { speedFactor, useSpeedCal } from "./speedCal";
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
const PAIRS_KEY = "ec.trendPairs";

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
  onError?(e: UiError): void;
  history: Map<string, Series>;
  marks: { t: number; text: string }[];
}

export function Trends(props: Props) {
  const { t, params, history, now, marks } = props;
  const chartable = [...params.filter((p) => p.unit !== "bits"), ...dutyParams(params)];
  const [pairs, setPairs] = useState<boolean>(() => load(PAIRS_KEY, false));
  const timingCal = useTimingCal();
  const speedK = speedFactor(useSpeedCal());

  // Reference: a past recording drawn in grey under the live lines.
  const [recordings, setRecordings] = useState<RecordingInfo[]>([]);
  const [refFile, setRefFile] = useState<string>("");
  const [refRaw, setRefRaw] = useState<LoadedRecording | null>(null);
  const [align, setAlign] = useState<string>(""); // "" = start to start, else a mark text
  useEffect(() => {
    backend.listRecordings().then(setRecordings, () => undefined);
  }, []);
  useEffect(() => {
    setRefRaw(null);
    setAlign("");
    if (!refFile) return;
    backend.loadRecording(refFile).then(setRefRaw, (e) => props.onError?.(asUiError(e)));
  }, [refFile]); // eslint-disable-line react-hooks/exhaustive-deps
  const timingFit = fitFor(timingCal, refRaw?.engine);
  const ref = useMemo(() => (refRaw ? calibrateRecording({ ...refRaw, series: withDuty(refRaw.series) }, timingFit, speedK) : null), [refRaw, timingFit, speedK]);
  const refMarks = ref ? [...new Set(ref.marks.map((m) => m.text))] : [];
  // Shift that puts the reference's chosen mark on the latest live mark with the same text.
  const liveAnchor = align ? [...marks].reverse().find((m) => m.text === align) : undefined;
  const refAnchor = align ? ref?.marks.find((m) => m.text === align) : undefined;
  const shift = liveAnchor && refAnchor ? liveAnchor.t - refAnchor.t : 0;
  const refSeries = (id: string): RecSeries | undefined => {
    const s = ref?.series.find((x) => x.id === id);
    return s && shift ? { ...s, t: s.t.map((x) => x + shift) } : s;
  };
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
  const seriesOf = (id: string): RecSeries => {
    const p = chartable.find((x) => x.id === id) as ParamInfo;
    const h = DUTY[id] ? (injDuty(history.get("rpm"), history.get(DUTY[id])) ?? { t: [], v: [] }) : (history.get(id) ?? { t: [], v: [] });
    return { id, unit: p.unit, t: h.t, v: h.v };
  };
  const unitOf = (id: string) => {
    const u = chartable.find((x) => x.id === id)?.unit ?? "";
    return t.units[u] ?? u;
  };
  const lanes: Lane[] = [];
  for (let i = 0; i < chosen.length; i += pairs ? 2 : 1) {
    const id = chosen[i];
    const lane: Lane = { series: seriesOf(id), compare: refSeries(id), name: paramName(t, id), unit: unitOf(id) };
    const id2 = pairs ? chosen[i + 1] : undefined;
    if (id2) lane.second = { series: seriesOf(id2), compare: refSeries(id2), name: paramName(t, id2), unit: unitOf(id2) };
    lanes.push(lane);
  }
  const showsDuty = chosen.some((id) => DUTY[id]);
  // Fit the charts into the window: the bars above take about 330 px.
  const laneHeight = Math.round(Math.min(360, Math.max(90, (window.innerHeight - 400) / Math.max(1, lanes.length))));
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

      <div className="trend-options">
        <label className="check">
          <input
            type="checkbox"
            checked={pairs}
            onChange={(e) => {
              setPairs(e.target.checked);
              save(PAIRS_KEY, e.target.checked);
            }}
          />
          {t.trendsPairs}
        </label>
        <label className="trend-ref">
          <span>{t.trendsRef}</span>
          <select value={refFile} onChange={(e) => setRefFile(e.target.value)}>
            <option value="">{t.trendsRefNone}</option>
            {recordings.map((r) => (
              <option key={r.file} value={r.file}>
                {r.file.replace(/\.ecrec$/, "")}
              </option>
            ))}
          </select>
        </label>
        {ref && refMarks.length > 0 && (
          <label className="trend-ref">
            <span>{t.trendsAlign}</span>
            <select value={align} onChange={(e) => setAlign(e.target.value)}>
              <option value="">{t.trendsAlignStart}</option>
              {refMarks.map((m) => (
                <option key={m} value={m}>
                  {t.trendsAlignMark(m)}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {ref && align && !liveAnchor && <p className="fine unverified">{t.trendsAlignWaiting(align)}</p>}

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
          compareColor="grey"
          idleAt={frozen ? undefined : now}
        />
      )}
      {ref && <p className="fine">{t.trendsRefLegend}</p>}
      {showsDuty && <p className="fine unverified">{t.dutyHint}</p>}
      <p className="fine">{t.trendsHint}</p>
    </div>
  );
}
