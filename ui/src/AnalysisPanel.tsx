import { useMemo } from "react";

import { analyze } from "./recordingAnalysis";
import type { LoadedRecording, ManualSegment } from "./api";
import { clock } from "./format";
import type { Dict } from "./i18n";
import { Icon } from "./Icon";

interface Props {
  t: Dict;
  rec: LoadedRecording;
  /// Clicking a finding zooms the chart to its part of the recording.
  onShow?(range: [number, number]): void;
  manual?: ManualSegment[];
  /// When given, the visible chart window can be added as a hand-picked segment.
  view?: [number, number];
  onManualChange?(segments: ManualSegment[]): void;
}

export function Analysis({ t, rec, onShow, manual = [], view, onManualChange }: Props) {
  const a = useMemo(() => analyze(rec, manual), [rec, manual]);
  // The checks use the VG33E pages of the manual; recordings of other engines are not judged.
  if (rec.engine !== "VG33E")
    return (
      <section className="analysis">
        <h3 className="band-title">
          <span>{t.auto.title}</span>
        </h3>
        <p className="fine">{t.auto.notVg33e}</p>
      </section>
    );
  const span = Math.max(rec.durationMs, 1);
  const heuristic = a.findings.some((f) => f.key === "warmPlateau");
  return (
    <section className="analysis">
      <h3 className="band-title">
        <span>{t.auto.title}</span>
        <small>{t.auto.hint}</small>
      </h3>
      {a.segments.length === 0 ? (
        <p className="fine">{t.auto.noSegments}</p>
      ) : (
        <div className="timeline" aria-hidden>
          {a.segments.map((s, i) => (
            <span
              key={i}
              className={`seg-${s.state}${s.warm ? " warm" : ""}`}
              style={{ left: `${(s.t0 / span) * 100}%`, width: `${((s.t1 - s.t0) / span) * 100}%` }}
              title={`${t.auto.segments[s.state]} ${clock(s.t0)}–${clock(s.t1)} · ${s.warm ? t.auto.warm : t.auto.cold}`}
              onClick={() => onShow?.([s.t0, s.t1])}
            />
          ))}
        </div>
      )}
      <div className="timeline-legend">
        {(["keyOn", "idle", "rpm2000", "driving"] as const).map((k) => (
          <span key={k}>
            <i className={`seg-${k}`} /> {t.auto.segments[k]}
          </span>
        ))}
      </div>
      <ul className="findings">
        {a.findings.map((f, i) => (
          <li key={i} className={`finding ${f.level}`}>
            <Icon kind={f.level === "ok" ? "ok" : f.level === "bad" ? "bad" : "info"} className="finding-icon" />
            <span>
              {f.at && onShow ? (
                <button className="link" onClick={() => onShow(f.at as [number, number])}>
                  {clock(f.at[0])}–{clock(f.at[1])}
                </button>
              ) : null}{" "}
              {(t.auto.findings[f.key] ?? (() => f.key))(...f.args)}
              {f.manual && <small className="manual-tag"> · {t.auto.manualTag}</small>}
              {f.page && <small> · {t.page(f.page)}</small>}
            </span>
          </li>
        ))}
      </ul>
      {heuristic && <p className="fine unverified">{t.auto.heuristic}</p>}
      {view && onManualChange && (
        <div className="manual-seg">
          <span className="fine">
            {t.auto.addManual} {clock(view[0])}–{clock(view[1])}:
          </span>
          {(["idle", "rpm2000", "keyOn"] as const).map((st) => (
            <button key={st} className="chip" onClick={() => onManualChange([...manual, { state: st, t0: view[0], t1: view[1] }])}>
              {t.auto.segments[st]}
            </button>
          ))}
          {manual.map((m, i) => (
            <span key={i} className="tag-soft">
              {t.auto.segments[m.state]} {clock(m.t0)}–{clock(m.t1)}{" "}
              <button className="link" onClick={() => onManualChange(manual.filter((_, k) => k !== i))}>
                ✕
              </button>
            </span>
          ))}
        </div>
      )}
    </section>
  );
}
