// A report to print or save as PDF (Windows print dialog → "Microsoft Print to PDF"):
// ECU, fault codes, guided check results, a recording with charts and statistics, notes.

import { useEffect, useMemo, useState } from "react";

import { asUiError, backend, type CheckRecord, type ConnectInfo, type FaultCode, type LoadedRecording, type RecordingInfo, type RecordingMeta, type UiError } from "./api";
import { Analysis } from "./AnalysisPanel";
import { Chart, type Lane } from "./Chart";
import { clock, formatValue, localizeMarks } from "./format";
import { speedFactor, useSpeedCal } from "./speedCal";
import { formulaRecording, useAdvanced } from "./advancedSettings";
import { calibrateRecording, fitFor, formulaText, useTimingCal } from "./timingCal";
import { paramName, type Dict, type Lang } from "./i18n";

interface Props {
  t: Dict;
  lang: Lang;
  conn: ConnectInfo | null;
  codes: FaultCode[] | null;
  onError(e: UiError): void;
}

const DEFAULT_LANES = ["rpm", "coolant", "maf_b1", "tps", "o2_b1", "o2_b2"];

function stats(v: number[]) {
  if (v.length === 0) return null;
  let min = Infinity, max = -Infinity, sum = 0;
  for (const x of v) {
    min = Math.min(min, x);
    max = Math.max(max, x);
    sum += x;
  }
  return { min, max, mean: sum / v.length };
}

/// Saved checks carry their summary; clearing codes is written by the backend, so it is worded here.
function checkSummary(t: Dict, c: CheckRecord): string {
  if (c.check !== "clearCodes") return c.summary;
  const d = (c.data ?? {}) as { before?: FaultCode[]; after?: FaultCode[] };
  const codes = (l: FaultCode[]) => (l.length ? l.map((x) => x.code).join(", ") : t.clear.none);
  return d.after ? `${t.clear.logAfter}: ${codes(d.after)}` : `${t.clear.logBefore}: ${codes(d.before ?? [])}`;
}

export function Report({ t, lang, conn, codes, onError }: Props) {
  const timingCal = useTimingCal();
  const speedK = speedFactor(useSpeedCal());
  const adv = useAdvanced();
  const [recordings, setRecordings] = useState<RecordingInfo[]>([]);
  const [file, setFile] = useState("");
  const [recRaw, setRec] = useState<LoadedRecording | null>(null);
  const timingFit = fitFor(timingCal, recRaw?.engine);
  const rec = useMemo(() => (recRaw ? localizeMarks(formulaRecording(calibrateRecording(recRaw, timingFit, speedK), adv.formulas), t.systemMarks) : null), [recRaw, timingFit, speedK, adv.formulas, t]);
  const [lanes, setLanes] = useState<string[]>(DEFAULT_LANES);
  const [checks, setChecks] = useState<CheckRecord[]>([]);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [notes, setNotes] = useState("");
  const [view, setView] = useState<[number, number]>([0, 1]);
  const [meta, setMeta] = useState<RecordingMeta>({});

  useEffect(() => {
    backend.listRecordings().then((l) => {
      setRecordings(l);
      if (l[0]) setFile(l[0].file);
    }, (e) => onError(asUiError(e)));
    backend.listChecks().then((c) => {
      setChecks(c);
      setPicked(new Set(c.slice(0, 8).map((_, i) => i)));
    }, () => setChecks([]));
  }, []);

  useEffect(() => {
    setRec(null);
    setMeta({});
    if (!file) return;
    backend.getMeta(file).then(setMeta, () => setMeta({}));
    backend.loadRecording(file).then((r) => {
      setRec(r);
      setView([0, Math.max(r.durationMs, 2000)]);
    }, (e) => onError(asUiError(e)));
  }, [file]);

  const available = useMemo(() => rec?.series.filter((s) => s.t.length > 0) ?? [], [rec]);
  const chartLanes: Lane[] = useMemo(
    () =>
      lanes
        .map((id) => available.find((s) => s.id === id))
        .filter((s): s is NonNullable<typeof s> => !!s)
        .map((s) => ({ series: s, name: paramName(t, s.id), unit: s.unit === "raw" || s.unit === "bits" ? "" : (t.units[s.unit] ?? s.unit) })),
    [lanes, available, t],
  );

  // Codes: read in this session, otherwise the last read stored in the recording.
  const reportCodes: FaultCode[] | null = codes ?? (rec && rec.codes.length > 0 ? rec.codes[rec.codes.length - 1].codes : null);
  const chosenChecks = checks.filter((_, i) => picked.has(i));
  const vehicle = conn ? `${conn.vehicle} · ${conn.engine}` : rec ? `${rec.vehicle} · ${rec.engine}` : "—";
  const partNumber = conn?.partNumber ?? rec?.partNumber ?? "—";
  const describe = (code: string) => (conn?.unit === "at" ? undefined : t.codes[code]);
  const today = new Date().toLocaleString(lang, { dateStyle: "long", timeStyle: "short" });

  return (
    <div className="report-page">
      <aside className="report-controls no-print">
        <h2>{t.report.title}</h2>
        <button className="primary" onClick={() => window.print()}>
          {t.report.print}
        </button>
        <p className="fine">{t.report.printHint}</p>

        <label className="field">
          <span>{t.report.recording}</span>
          <select value={file} onChange={(e) => setFile(e.target.value)}>
            <option value="">{t.report.noRecording}</option>
            {recordings.map((r) => (
              <option key={r.file} value={r.file}>
                {r.file.replace(/\.ecrec$/, "")}
              </option>
            ))}
          </select>
        </label>
        {rec && (
          <div className="field">
            <span>{t.chooseParams}</span>
            <div className="chips">
              {available.map((s) => (
                <button
                  key={s.id}
                  className={lanes.includes(s.id) ? "chip on" : "chip"}
                  onClick={() => setLanes((l) => (l.includes(s.id) ? l.filter((x) => x !== s.id) : [...l, s.id]))}
                >
                  {paramName(t, s.id)}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="field">
          <span>{t.report.checks}</span>
          {checks.length === 0 ? (
            <p className="fine">{t.report.noChecks}</p>
          ) : (
            checks.slice(0, 30).map((c, i) => (
              <label key={i} className="check">
                <input
                  type="checkbox"
                  checked={picked.has(i)}
                  onChange={() =>
                    setPicked((p) => {
                      const n = new Set(p);
                      if (n.has(i)) n.delete(i);
                      else n.add(i);
                      return n;
                    })
                  }
                />
                <small>
                  {c.at.slice(0, 16).replace("T", " ")} — {checkSummary(t, c)}
                </small>
              </label>
            ))
          )}
        </div>
        <label className="field">
          <span>{t.report.notes}</span>
          <textarea rows={5} value={notes} placeholder={t.report.notesPlaceholder} onChange={(e) => setNotes(e.target.value)} />
        </label>
      </aside>

      <article className="report-sheet">
        <header className="sheet-head">
          <img src="/emblem.png" alt="" />
          <div>
            <h1>{t.report.heading}</h1>
            <p>
              Elgrand Consult v{__APP_VERSION__} · {today}
            </p>
          </div>
        </header>

        <section>
          <h2>{t.report.vehicle}</h2>
          <dl className="sheet-dl">
            <dt>{t.report.vehicleModel}</dt>
            <dd>{vehicle}</dd>
            <dt>{t.partNumber}</dt>
            <dd className="num">{partNumber}</dd>
            {conn && (
              <>
                <dt>{t.source}</dt>
                <dd>{conn.simulated ? t.simulated : conn.source}</dd>
              </>
            )}
          </dl>
        </section>

        {notes.trim() && (
          <section>
            <h2>{t.report.notes}</h2>
            <p className="sheet-notes">{notes}</p>
          </section>
        )}

        <section>
          <h2>{t.tabs.codes}</h2>
          {reportCodes === null ? (
            <p className="muted">{t.codesNotRead}</p>
          ) : reportCodes.length === 0 ? (
            <p>{t.codesNone}</p>
          ) : (
            <table className="sheet-table">
              <tbody>
                {reportCodes.map((c) => (
                  <tr key={c.code}>
                    <td className="num code-cell">{c.code}</td>
                    <td>
                      <b>{describe(c.code)?.name ?? t.codeUnknown}</b>
                      <br />
                      <small>
                        {t.startsAgo(c.starts)}
                        {describe(c.code) && <> · {describe(c.code)?.lamp === null ? t.lampUnknown : describe(c.code)?.lamp ? t.lampOn : t.lampOff}</>}
                        {describe(c.code) && <> · {describe(c.code)?.when}</>}
                      </small>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        {chosenChecks.length > 0 && (
          <section>
            <h2>{t.tabs.checks}</h2>
            <table className="sheet-table">
              <tbody>
                {chosenChecks.map((c, i) => (
                  <tr key={i}>
                    <td className="num nowrap">{c.at.slice(0, 16).replace("T", " ")}</td>
                    <td>{checkSummary(t, c)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {rec && (
          <section className="sheet-rec">
            <h2>{t.report.recording}</h2>
            <p>
              {rec.file.replace(/\.ecrec$/, "")} · {t.duration} {clock(rec.durationMs)}
              {rec.simulated ? ` · ${t.simulatedTag}` : ""}
            </p>
            {meta.note && (
              <p className="sheet-notes">
                <b>{t.recNote}:</b> {meta.note}
              </p>
            )}
            {timingFit && recRaw?.series.some((s) => s.id === "timing" && s.unit === "raw") && (
              <p className="fine">
                {timingFit.assumed ? t.timingAssumed : `${t.timingByFormula} ${formulaText(timingFit)} (${t.timingPoints(timingFit.points.length)})`}
              </p>
            )}
            <Analysis t={t} rec={rec} manual={meta.segments ?? []} />
            {chartLanes.length > 0 && (
              <Chart lanes={chartLanes} durationMs={rec.durationMs} marks={rec.marks} codeTimes={rec.codes.map((c) => c.t)} view={view} onView={setView} print />
            )}
          </section>
        )}

        {rec && (
          <section className="sheet-stats">
            <h2>{t.report.stats}</h2>
            <table className="sheet-table stat-table">
              <thead>
                <tr>
                  <th>{t.report.param}</th>
                  <th>min</th>
                  <th>{t.report.mean}</th>
                  <th>max</th>
                </tr>
              </thead>
              <tbody>
                {available
                  .filter((s) => s.unit !== "bits")
                  .map((s) => {
                    const st = stats(s.v);
                    const unit = s.unit === "raw" ? t.raw : (t.units[s.unit] ?? s.unit);
                    return (
                      st && (
                        <tr key={s.id}>
                          <td>
                            {paramName(t, s.id)} <small>{unit}</small>
                          </td>
                          <td className="num">{formatValue(s.id, st.min)}</td>
                          <td className="num">{formatValue(s.id, st.mean)}</td>
                          <td className="num">{formatValue(s.id, st.max)}</td>
                        </tr>
                      )
                    );
                  })}
              </tbody>
            </table>
            {rec.marks.length > 0 && (
              <p className="sheet-marks">
                <b>{t.marks}:</b> {rec.marks.map((m) => `${clock(m.t)} ${m.text}`).join(" · ")}
              </p>
            )}
          </section>
        )}

        <footer className="sheet-foot">{t.report.footer}</footer>
      </article>
    </div>
  );
}
