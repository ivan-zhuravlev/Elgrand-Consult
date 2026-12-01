// Driving mode: four big numbers on a dark screen, readable at a glance from the passenger seat
// or on a dark evening, with marks on F1–F4.

import { useEffect, useRef, useState } from "react";

import type { LinkEvent, ParamInfo } from "./api";
import { alarmState, useAlarms } from "./alarms";
import { clock, formatValue } from "./format";
import { paramName, type Dict } from "./i18n";

const SLOTS_KEY = "ec.driveParams";
const DEFAULT_SLOTS = ["rpm", "coolant", "battery", "speed"];

function loadSlots(): string[] {
  try {
    const raw = localStorage.getItem(SLOTS_KEY);
    const v = raw ? (JSON.parse(raw) as string[]) : null;
    return Array.isArray(v) && v.length === 4 ? v : DEFAULT_SLOTS;
  } catch {
    return DEFAULT_SLOTS;
  }
}

interface Props {
  t: Dict;
  params: ParamInfo[];
  latest: Record<string, number>;
  now: number;
  live: boolean;
  recordingFile: string | null;
  link: LinkEvent | null;
  keyMark: { text: string; n: number } | null;
  onMark(text: string): void;
  onStart(): void;
  onStop(): void;
  onClose(): void;
}

export function Drive({ t, params, latest, now, live, recordingFile, link, keyMark, onMark, onStart, onStop, onClose }: Props) {
  const shown = params.filter((p) => p.unit !== "bits");
  const [slots, setSlots] = useState<string[]>(() => loadSlots().map((id, i) => (shown.some((p) => p.id === id) ? id : (shown[i]?.id ?? id))));
  const [choosing, setChoosing] = useState<number | null>(null);
  const [placed, setPlaced] = useState<string | null>(null);
  const { alarms } = useAlarms();

  // Only marks put after this screen opened.
  const seen = useRef(keyMark?.n ?? 0);
  useEffect(() => {
    if (keyMark && keyMark.n > seen.current) {
      seen.current = keyMark.n;
      setPlaced(keyMark.text);
    }
  }, [keyMark]);
  useEffect(() => {
    if (!placed) return;
    const id = window.setTimeout(() => setPlaced(null), 2500);
    return () => window.clearTimeout(id);
  }, [placed]);

  // Esc closes; F1–F4 are handled app-wide (they also work outside this screen).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const choose = (slot: number, id: string) => {
    const next = slots.map((s, i) => (i === slot ? id : s));
    setSlots(next);
    setChoosing(null);
    try {
      localStorage.setItem(SLOTS_KEY, JSON.stringify(next));
    } catch {
      // Storage unavailable: lasts until the program closes.
    }
  };

  const mark = (text: string) => {
    onMark(text);
    setPlaced(text);
  };

  return (
    <div className="drive" role="dialog" aria-label={t.drive.title}>
      <div className="drive-top">
        {live && recordingFile ? <span className="drive-rec">● {t.recording}</span> : <span />}
        <span className="num drive-clock">{live ? clock(now) : "—"}</span>
        {link?.state === "lost" && <span className="drive-link">{t.drive.linkLost}</span>}
        <span className="spacer" />
        {live ? (
          <button className="drive-btn" onClick={onStop}>
            ■ {t.stop}
          </button>
        ) : (
          <button className="drive-btn" onClick={onStart}>
            ▶ {t.start}
          </button>
        )}
        <button className="drive-btn" onClick={onClose}>
          {t.drive.exit}
        </button>
      </div>

      <div className="drive-grid">
        {slots.map((id, i) => {
          const p = shown.find((x) => x.id === id);
          const unit = p ? (t.units[p.unit] ?? p.unit) : "";
          const state = alarmState(alarms[id], latest[id]);
          return (
            <div key={i} className={`drive-cell ${state ? "alarm" : ""}`}>
              <button className="drive-name" onClick={() => setChoosing(choosing === i ? null : i)} title={t.drive.change}>
                {p ? paramName(t, id) : "—"} ▾
              </button>
              {choosing === i ? (
                <div className="drive-choose">
                  {shown.map((x) => (
                    <button key={x.id} className={x.id === id ? "on" : ""} onClick={() => choose(i, x.id)}>
                      {paramName(t, x.id)}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="drive-value">
                  <span className="num">{formatValue(id, latest[id])}</span>
                  <span className="unit">{p?.unit === "raw" ? t.raw : unit}</span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="drive-marks">
        {t.quickMarks.map((q, i) => (
          <button key={q} onClick={() => mark(q)} disabled={!live || !recordingFile}>
            <kbd>F{i + 1}</kbd> {q}
          </button>
        ))}
        <span className="drive-placed" role="status">
          {placed ? `✓ ${t.markPlaced(placed, clock(now))}` : !recordingFile ? t.drive.noRecording : t.drive.keysHint}
        </span>
      </div>
    </div>
  );
}
