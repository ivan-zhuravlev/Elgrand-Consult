import { useEffect, useState } from "react";

import type { ParamInfo, Reference } from "./api";
import { Icon } from "./Icon";
import { bitsOf, clock, formatValue } from "./format";
import { paramName, type Dict } from "./i18n";
import { lastWindow, o2Swings, verdict } from "./norms";
import { alarmState, parseLimit, setAlarm, setAlarmSound, useAlarms, type Alarm } from "./alarms";

export interface Series {
  t: number[];
  v: number[];
}

interface Props {
  children?: React.ReactNode;
  t: Dict;
  params: ParamInfo[];
  missing: string[];
  latest: Record<string, number>;
  history: Map<string, Series>;
  now: number;
  live: boolean;
  fps: number;
  dropped: number;
  recordingFile: string | null;
  record: boolean;
  onRecordChange(on: boolean): void;
  onMark(text: string): void;
  onStart(): void;
  onStop(): void;
  onDrive?(): void;
  /// Diesel unit: every register is raw, shown with hex and bits.
  diesel?: boolean;
}

function RegBits({ value }: { value: number | undefined }) {
  if (value === undefined || !Number.isInteger(value) || value < 0 || value > 255) return <small>&nbsp;</small>;
  const b = value.toString(2).padStart(8, "0");
  return (
    <small className="num">
      0x{value.toString(16).toUpperCase().padStart(2, "0")} · {b.slice(0, 4)} {b.slice(4)}
    </small>
  );
}

const WINDOW_MS = 30_000;

function Sparkline({ series, now }: { series: Series | undefined; now: number }) {
  if (!series || series.t.length < 2) return <svg className="spark" />;
  const span_ms = Math.max(2000, Math.min(WINDOW_MS, now - series.t[0]));
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < series.t.length; i++) {
    if (series.t[i] < now - span_ms) continue;
    lo = Math.min(lo, series.v[i]);
    hi = Math.max(hi, series.v[i]);
  }
  if (!Number.isFinite(lo)) return <svg className="spark" />;
  const flat = hi - lo < 1e-9;
  const span = flat ? 1 : hi - lo;
  const pts: string[] = [];
  for (let i = 0; i < series.t.length; i++) {
    const dt = now - series.t[i];
    if (dt > span_ms) continue;
    const x = 100 - (dt / span_ms) * 100;
    const y = flat ? 15 : 30 - ((series.v[i] - lo) / span) * 26 - 2;
    pts.push(`${x.toFixed(2)},${y.toFixed(2)}`);
  }
  return (
    <svg className="spark" viewBox="0 0 100 30" preserveAspectRatio="none">
      <polyline points={pts.join(" ")} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

const RPM_VIEW_KEY = "ec.rpmView";
const SPEED_VIEW_KEY = "ec.speedView";

interface DialSpec {
  max: number;
  /// Ticks: every `minor`, longer and numbered every `major` (number = value / `divisor`).
  minor: number;
  major: number;
  divisor: number;
  /// Red zone from this value to the end, as on the car's own gauge.
  redFrom?: number;
  /// Highlighted band (idle speed for the tachometer).
  band?: [number, number];
  /// Text over the hub (×1000 for the tachometer).
  scaleNote?: string;
}

/// Scales as on the E50 instrument cluster (photos, 2026-12-02): tachometer 0–8 ×1000 with the
/// red zone from 6000, speedometer 0–180 km/h numbered every 20.
const TACHO: DialSpec = { max: 8000, minor: 500, major: 1000, divisor: 1000, redFrom: 6000, band: [700, 800], scaleNote: "×1000" };
const SPEEDO: DialSpec = { max: 180, minor: 10, major: 20, divisor: 1 };

function Dial({ value, unit, spec }: { value: number | undefined; unit: string; spec: DialSpec }) {
  const { max, minor, major, divisor, redFrom, band, scaleNote } = spec;
  const cx = 100;
  const cy = 92;
  const r = 78;
  const angle = (v: number) => ((-210 + (Math.min(Math.max(v, 0), max) / max) * 240) * Math.PI) / 180;
  const at = (v: number, rad: number) => [cx + rad * Math.cos(angle(v)), cy + rad * Math.sin(angle(v))];
  const arc = (from: number, to: number, rad: number) => {
    const [x0, y0] = at(from, rad);
    const [x1, y1] = at(to, rad);
    const large = ((to - from) / max) * 240 > 180 ? 1 : 0;
    return `M ${x0.toFixed(1)} ${y0.toFixed(1)} A ${rad} ${rad} 0 ${large} 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`;
  };
  const [nx, ny] = at(value ?? 0, r - 14);
  return (
    <svg className="tacho" viewBox="0 0 200 150">
      <path d={arc(0, max, r)} className="tacho-track" />
      {redFrom !== undefined && <path d={arc(redFrom, max, r)} className="tacho-red" />}
      {band && <path d={arc(band[0], band[1], r)} className="tacho-idle" />}
      {Array.from({ length: Math.floor(max / minor) + 1 }, (_, i) => i * minor).map((v) => {
        const isMajor = v % major === 0;
        const [x0, y0] = at(v, r - (isMajor ? 10 : 6));
        const [x1, y1] = at(v, r);
        const [tx, ty] = at(v, r - 22);
        const red = redFrom !== undefined && v >= redFrom;
        return (
          <g key={v}>
            <line x1={x0} y1={y0} x2={x1} y2={y1} className={`tacho-tick${isMajor ? " major" : ""}${red ? " red" : ""}`} />
            {isMajor && (
              <text x={tx} y={ty + 4} className={red ? "tacho-num red" : "tacho-num"}>
                {v / divisor}
              </text>
            )}
          </g>
        );
      })}
      {value !== undefined && <line x1={cx} y1={cy} x2={nx} y2={ny} className="tacho-needle" />}
      <circle cx={cx} cy={cy} r={5} className="tacho-hub" />
      <text x={cx} y={cy + 38} className="tacho-value">
        {value === undefined ? "—" : Math.round(value)}
      </text>
      <text x={cx} y={cy + 52} className="tacho-unit">
        {unit}
      </text>
      {scaleNote && (
        <text x={cx} y={cy - 28} className="tacho-unit">
          {scaleNote}
        </text>
      )}
    </svg>
  );
}

function Badge({ t, p }: { t: Dict; p: ParamInfo }) {
  if (p.evidence === "car") return <Icon kind="car" className="badge-icon" title={`${t.confirmed}: ${t.confirmedHint}`} />;
  if (p.evidence === "manual") return <Icon kind="manual" className="badge-icon" title={`${t.manualOk}: ${t.manualOkHint}`} />;
  return <Icon kind="none" className="badge-icon" title={`${t.unconfirmed}: ${t.unconfirmedHint}`} />;
}

function refText(t: Dict, r: Reference, paramUnit: string): string {
  const unit = t.units[r.unit ?? paramUnit] ?? r.unit ?? paramUnit;
  const n = (x: number) => t.num(x);
  switch (r.expect.kind) {
    case "range":
      return `${n(r.expect.min)}–${n(r.expect.max)} ${unit}`;
    case "about":
      return `≈${n(r.expect.value)} ${unit}`;
    case "switching":
      return t.switching(n(r.expect.lowMax), n(r.expect.highMin), unit);
  }
}

function Norms({ t, p, ctx }: { t: Dict; p: ParamInfo; ctx: NormCtx }) {
  if (p.refs.length === 0) return null;
  return (
    <ul className="norms">
      {p.refs.map((r, i) => {
        const v = verdict(r, ctx.latest, ctx.history, ctx.now);
        const cond = [t.states[r.state], r.warm ? t.warm : null, r.note ? t.notes[r.note] : null].filter(Boolean).join(", ");
        return (
          <li key={i} className={`norm ${v}`}>
            <span className="norm-text" title={`${cond}: ${refText(t, r, p.unit)}`}>
              {cond}: <b>{refText(t, r, p.unit)}</b>
            </span>
            {v !== "info" && v !== "otherState" && <em title={v === "cold" ? t.coldHint : undefined}>{t.verdicts[v]}</em>}
          </li>
        );
      })}
    </ul>
  );
}

function Bits({ t, p, value }: { t: Dict; p: ParamInfo; value: number | undefined }) {
  const bits = bitsOf(value);
  return (
    <div className="bits">
      <div className="bit-row">
        {bits.map((on, i) => {
          const n = 7 - i;
          const known = p.bits.find((b) => b.bit === n);
          return (
            <span
              key={n}
              className={`bit ${on ? "on" : ""} ${known ? "known" : ""}`}
              title={known ? (t.bits[known.meaning] ?? known.meaning) : `${t.bit} ${n}`}
            >
              {n}
            </span>
          );
        })}
      </div>
      <ul className="bit-legend">
        {p.bits.map((b) => (
          <li key={b.bit} className={bits[7 - b.bit] ? "on" : ""}>
            <b>{b.bit}</b> {t.bits[b.meaning] ?? b.meaning}
          </li>
        ))}
      </ul>
    </div>
  );
}

interface NormCtx {
  latest: Record<string, number>;
  history: Map<string, Series>;
  now: number;
}

export function BellIcon({ on }: { on: boolean }) {
  return (
    <svg viewBox="0 0 16 16" className={on ? "bell on" : "bell"} aria-hidden="true">
      <path d="M4 11.5 V7.5 A4 4 0 0 1 12 7.5 V11.5 L13.2 12.6 H2.8 Z" />
      <path d="M6.6 14 A1.5 1.5 0 0 0 9.4 14" />
    </svg>
  );
}

/// The user's own threshold for one parameter; shown over the tile.
function AlarmEditor({ t, name, unit, alarm, onClose }: { t: Dict; name: string; unit: string; alarm?: Alarm; onClose(): void }) {
  const [lo, setLo] = useState(alarm?.min?.toString() ?? "");
  const [hi, setHi] = useState(alarm?.max?.toString() ?? "");
  const min = parseLimit(lo);
  const max = parseLimit(hi);
  const valid = min !== undefined && max !== undefined && (min === null || max === null || min < max);
  return (
    <form
      className="alarm-editor"
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid) return;
        setAlarm(name, { min: min ?? null, max: max ?? null });
        onClose();
      }}
    >
      <b>{t.alarm.title}</b>
      <label>
        <span>{t.alarm.below}</span>
        <input value={lo} inputMode="decimal" onChange={(e) => setLo(e.target.value)} autoFocus />
        <small>{unit}</small>
      </label>
      <label>
        <span>{t.alarm.above}</span>
        <input value={hi} inputMode="decimal" onChange={(e) => setHi(e.target.value)} />
        <small>{unit}</small>
      </label>
      {!valid && <p className="fine unverified">{t.alarm.invalid}</p>}
      <p className="fine">{t.alarm.hint}</p>
      <div className="alarm-buttons">
        <button className="primary small" type="submit" disabled={!valid}>
          {t.alarm.save}
        </button>
        {alarm && (
          <button
            className="secondary small"
            type="button"
            onClick={() => {
              setAlarm(name, null);
              onClose();
            }}
          >
            {t.alarm.remove}
          </button>
        )}
        <button className="link" type="button" onClick={onClose}>
          {t.alarm.cancel}
        </button>
      </div>
    </form>
  );
}

function Tile({ t, p, value, series, now, ctx }: { t: Dict; p: ParamInfo; value?: number; series?: Series; now: number; ctx: NormCtx }) {
  const isBits = p.unit === "bits";
  const { alarms } = useAlarms();
  const alarm = alarms[p.id];
  const alarmed = alarmState(alarm, value);
  const [editing, setEditing] = useState(false);
  const unit = t.units[p.unit] ?? p.unit;
  // Engine speed and road speed can be shown as the car's own gauges instead of a chart.
  const dial = p.id === "rpm" ? TACHO : p.id === "speed" ? SPEEDO : null;
  const viewKey = p.id === "rpm" ? RPM_VIEW_KEY : SPEED_VIEW_KEY;
  const [view, setView] = useState<"chart" | "tacho">(() => {
    try {
      return localStorage.getItem(viewKey) === "tacho" ? "tacho" : "chart";
    } catch {
      return "chart";
    }
  });
  const pick = (v: "chart" | "tacho") => {
    setView(v);
    try {
      localStorage.setItem(viewKey, v);
    } catch {
      // Storage unavailable: lasts until the program closes.
    }
  };
  return (
    <div className={`tile ${isBits ? "tile-bits" : ""} ${alarmed ? "alarm" : ""}`}>
      {editing && <AlarmEditor t={t} name={p.id} unit={unit} alarm={alarm} onClose={() => setEditing(false)} />}
      <div className="tile-head">
        <span className="tile-name">{paramName(t, p.id)}</span>
        {!isBits && (
          <button
            className="bell-btn"
            onClick={() => setEditing(true)}
            title={alarm ? t.alarm.set(alarm.min, alarm.max, unit) : t.alarm.add}
            aria-label={t.alarm.add}
          >
            <BellIcon on={!!alarm} />
          </button>
        )}
        {dial && (
          <span className="view-toggle">
            <button className={view === "chart" ? "on" : ""} onClick={() => pick("chart")} title={t.viewChart} aria-label={t.viewChart}>
              <svg viewBox="0 0 16 12">
                <path d="M1 9 L4 5 L7 7 L10 2 L15 6" />
              </svg>
            </button>
            <button
              className={view === "tacho" ? "on" : ""}
              onClick={() => pick("tacho")}
              title={p.id === "speed" ? t.viewSpeedo : t.viewTacho}
              aria-label={p.id === "speed" ? t.viewSpeedo : t.viewTacho}
            >
              <svg viewBox="0 0 16 12">
                <path d="M2 10 A6 6 0 1 1 14 10" />
                <path d="M8 10 L11 5" />
              </svg>
            </button>
          </span>
        )}
        <Badge t={t} p={p} />
      </div>
      {isBits ? (
        <Bits t={t} p={p} value={value} />
      ) : dial && view === "tacho" ? (
        <>
          <Dial value={value} unit={unit} spec={dial} />
          <Norms t={t} p={p} ctx={ctx} />
        </>
      ) : (
        <>
          <div className="tile-value">
            <span className="num">{formatValue(p.id, value)}</span>
            {p.unit === "raw" ? <span className="unit raw">{t.raw}</span> : <span className="unit">{unit}</span>}
          </div>
          {p.assumed && <p className="tile-note" title={t.timingAssumed}>{t.timingAssumedShort}</p>}
          <Norms t={t} p={p} ctx={ctx} />
          {p.id.startsWith("o2_") && (
            <p className="swings">
              {t.swings10s}: <b className="num">{o2Swings(lastWindow(ctx.history.get(p.id), ctx.now, 10_000).values)}</b>
            </p>
          )}
          <Sparkline series={series} now={now} />
        </>
      )}
    </div>
  );
}

/// Shown once the user has set at least one alarm.
function SoundToggle({ t }: { t: Dict }) {
  const { alarms, sound } = useAlarms();
  if (Object.keys(alarms).length === 0) return null;
  return (
    <button
      className={sound ? "sound-toggle on" : "sound-toggle"}
      onClick={() => setAlarmSound(!sound)}
      title={`${t.alarm.sound}: ${sound ? t.alarm.soundOn : t.alarm.soundOff}`}
      aria-pressed={sound}
    >
      <BellIcon on={sound} />
      {!sound && <i className="mute" />}
    </button>
  );
}

export interface LiveBarProps {
  t: Dict;
  live: boolean;
  fps: number;
  dropped: number;
  now: number;
  started: boolean;
  recordingFile: string | null;
  record: boolean;
  legend?: boolean;
  onDrive?(): void;
  onRecordChange(on: boolean): void;
  onMark(text: string): void;
  onStart(): void;
  onStop(): void;
}

/// Start/stop, link stats and the mark bar: shared by the live tiles and the long charts.
export function LiveBar(props: LiveBarProps) {
  const { t, live, fps, dropped, now, started } = props;
  const [mark, setMark] = useState("");
  // Shown for a few seconds after a mark is put, so it is clear the press worked.
  const [placed, setPlaced] = useState<{ text: string; at: number } | null>(null);
  useEffect(() => {
    if (!placed) return;
    const id = window.setTimeout(() => setPlaced(null), 3000);
    return () => window.clearTimeout(id);
  }, [placed]);
  const submitMark = (text: string) => {
    const m = text.trim();
    if (!m) return;
    // The same mark again within 2 s is a repeated press, not a new event.
    if (placed && placed.text === m && Date.now() - placed.at < 2000) return;
    props.onMark(m);
    setPlaced({ text: m, at: Date.now() });
    setMark("");
  };

  return (
    <>
      <div className="live-bar">
        {live ? (
          <button className="stop" onClick={props.onStop}>
            ■ {t.stop}
          </button>
        ) : (
          <>
            <button className="primary" onClick={props.onStart}>
              ▶ {t.start}
            </button>
            <label className="check">
              <input type="checkbox" checked={props.record} onChange={(e) => props.onRecordChange(e.target.checked)} />
              {t.recordOpt}
            </label>
          </>
        )}
        {live && props.recordingFile && (
          <span className="rec-dot" title={props.recordingFile}>
            ● {t.recording}
          </span>
        )}
        <SoundToggle t={t} />
        {props.onDrive && (
          <button className="secondary small drive-open" onClick={props.onDrive} title={t.drive.openHint}>
            {t.drive.open}
          </button>
        )}
        <div className="stats">
          <span>
            <b>{live ? fps.toFixed(0) : "—"}</b> {t.framesPerSec}
          </span>
          <span className={dropped > 0 ? "warn" : ""}>
            <b>{dropped}</b> {t.dropped}
          </span>
          <span>
            {t.elapsed} <b>{started ? clock(now) : "—"}</b>
          </span>
        </div>
        {props.legend && (
        <div className="legend">
          <span>
            <Icon kind="car" /> {t.legend.car}
          </span>
          <span>
            <Icon kind="manual" /> {t.legend.manual}
          </span>
          <span>
            <Icon kind="none" /> {t.legend.none}
          </span>
        </div>
        )}
      </div>

      {live && props.recordingFile && (
        <form
          className="mark-bar"
          onSubmit={(e) => {
            e.preventDefault();
            submitMark(mark);
          }}
        >
          <input value={mark} placeholder={t.markPlaceholder} onChange={(e) => setMark(e.target.value)} />
          <button className="secondary small" type="submit" disabled={!mark.trim()}>
            {t.addMark}
          </button>
          {t.quickMarks.map((q) => (
            <button key={q} type="button" className="chip" onClick={() => submitMark(q)}>
              {q}
            </button>
          ))}
          {placed && (
            <span className="mark-placed" role="status">
              ✓ {t.markPlaced(placed.text, clock(now))}
            </span>
          )}
        </form>
      )}

    </>
  );
}

export function Live(props: Props) {
  const { t, params, latest, history, now, live } = props;
  const fast = params.filter((p) => p.fast);
  // Raw registers the user gave a formula count as ordinary params.
  const raw = (p: ParamInfo) => p.id.startsWith("reg_") && p.unit === "raw";
  const slow = params.filter((p) => !p.fast && !raw(p));
  const unknown = params.filter(raw);
  const started = Object.keys(latest).length > 0;
  return (
    <div className="live">
      <LiveBar {...props} started={started} legend />
      {props.children}
      {!started && !live && <p className="empty big">{t.waiting}</p>}

      {started && latest.coolant !== undefined && latest.coolant < 80 && (
        <p className="cold-note">{t.coldNote(Math.round(latest.coolant))}</p>
      )}
      <div className="tiles">
        {fast.map((p) => (
          <Tile key={p.id} t={t} p={p} value={latest[p.id]} series={history.get(p.id)} now={now} ctx={{ latest, history, now }} />
        ))}
      </div>

      {(slow.length > 0 || unknown.length > 0) && (
      <div className={slow.length > 0 ? "tables" : "tables one"}>
        {slow.length > 0 && <section>
          <h3 className="band-title">
            <span>{t.slowTitle}</span>
            <small>{t.slowHint}</small>
          </h3>
          <table>
            <tbody>
              {slow.map((p) => (
                <tr key={p.id}>
                  <td>{paramName(t, p.id)}</td>
                  <td className="num">
                    {p.unit === "bits" ? <Bits t={t} p={p} value={latest[p.id]} /> : formatValue(p.id, latest[p.id])}
                  </td>
                  <td className="unit">{p.unit === "bits" ? "" : (t.units[p.unit] ?? p.unit)}</td>
                  <td>
                    <Badge t={t} p={p} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>}
        <section>
          <h3 className="band-title">
            <span>{props.diesel ? t.dieselRegsTitle : t.unknownTitle}</span>
            <small>{props.diesel ? t.dieselRegsHint : t.unknownHint}</small>
          </h3>
          <div className="regs">
            {unknown.map((p) => (
              <div key={p.id} className="reg">
                <span>0x{p.id.slice(4)}</span>
                <b className="num">{formatValue(p.id, latest[p.id])}</b>
                <RegBits value={latest[p.id]} />
              </div>
            ))}
          </div>
          {props.missing.length > 0 && (
            <p className="fine">
              {t.missingTitle}: {props.missing.map((id) => paramName(t, id)).join(", ")}
            </p>
          )}
        </section>
      </div>
      )}
    </div>
  );
}
