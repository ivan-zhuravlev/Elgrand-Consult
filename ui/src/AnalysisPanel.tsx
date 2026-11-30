import { useMemo } from "react";

import { analyze } from "./recordingAnalysis";
import type { LoadedRecording } from "./api";
import { clock } from "./format";
import type { Dict } from "./i18n";

interface Props {
  t: Dict;
  rec: LoadedRecording;
  /// Clicking a finding zooms the chart to its part of the recording.
  onShow?(range: [number, number]): void;
}

export function Analysis({ t, rec, onShow }: Props) {
  const a = useMemo(() => analyze(rec), [rec]);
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
            <em>{f.level === "ok" ? "✓" : f.level === "bad" ? "!" : "i"}</em>
            <span>
              {f.at && onShow ? (
                <button className="link" onClick={() => onShow(f.at as [number, number])}>
                  {clock(f.at[0])}–{clock(f.at[1])}
                </button>
              ) : null}{" "}
              {(t.auto.findings[f.key] ?? (() => f.key))(...f.args)}
              {f.page && <small> · {t.page(f.page)}</small>}
            </span>
          </li>
        ))}
      </ul>
      {heuristic && <p className="fine unverified">{t.auto.heuristic}</p>}
    </section>
  );
}
