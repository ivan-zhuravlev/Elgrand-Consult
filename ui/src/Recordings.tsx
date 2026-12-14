import { useEffect, useMemo, useState } from "react";

import { asUiError, backend, inTauri, type LoadedRecording, type RecordingInfo, type RecordingMeta, type UiError } from "./api";
import { SwitchPanel } from "./SwitchPanel";
import { Analysis } from "./AnalysisPanel";
import { Chart, type Lane } from "./Chart";
import { DUTY, withDuty } from "./derived";
import { clock, formatValue, localizeMarks } from "./format";
import { speedFactor, useSpeedCal } from "./speedCal";
import { formulaRecording, useAdvanced } from "./advancedSettings";
import { calibrateRecording, fitFor, formulaText, useTimingCal } from "./timingCal";
import { paramName, type Dict, type Lang } from "./i18n";

interface Props {
  t: Dict;
  lang: Lang;
  selected: string | null;
  onSelect(file: string | null): void;
  onPlayInSimulator(file: string): void;
  onError(e: UiError): void;
}

const DEFAULT_LANES = ["rpm", "coolant", "maf_b1", "tps", "o2_b1", "o2_b2", "inj_b1", "battery"];

function when(iso: string, lang: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { date: iso, time: "" };
  return {
    date: d.toLocaleDateString(lang, { day: "numeric", month: "long", year: "numeric" }),
    time: d.toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit" }),
  };
}

function size(bytes: number) {
  return bytes > 1_000_000 ? `${(bytes / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1000))} kB`;
}

export function Recordings({ t, lang, selected, onSelect, onPlayInSimulator, onError }: Props) {
  const timingCal = useTimingCal();
  const speedK = speedFactor(useSpeedCal());
  const adv = useAdvanced();
  const [list, setList] = useState<RecordingInfo[] | null>(null);
  const [recRaw, setRec] = useState<LoadedRecording | null>(null);
  const timingFit = fitFor(timingCal, recRaw?.engine);
  const rec = useMemo(() => (recRaw ? localizeMarks(formulaRecording(calibrateRecording({ ...recRaw, series: withDuty(recRaw.series) }, timingFit, speedK), adv.formulas), t.systemMarks) : null), [recRaw, timingFit, speedK, adv.formulas, t]);
  const [chosen, setChosen] = useState<string[]>(DEFAULT_LANES);
  const [view, setView] = useState<[number, number]>([0, 1]);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [meta, setMeta] = useState<RecordingMeta>({});
  const [bundling, setBundling] = useState(false);
  const [bundle, setBundle] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [cmpMeta, setCmpMeta] = useState<RecordingMeta>({});
  const [cmpFile, setCmpFile] = useState("");
  const [cmpRaw, setCmp] = useState<LoadedRecording | null>(null);
  const cmpFit = fitFor(timingCal, cmpRaw?.engine);
  const cmp = useMemo(() => (cmpRaw ? localizeMarks(formulaRecording(calibrateRecording({ ...cmpRaw, series: withDuty(cmpRaw.series) }, cmpFit, speedK), adv.formulas), t.systemMarks) : null), [cmpRaw, cmpFit, speedK, adv.formulas, t]);
  const [offsetMs, setOffsetMs] = useState(0);
  const [markA, setMarkA] = useState("");
  const [markB, setMarkB] = useState("");
  const [query, setQuery] = useState("");
  const [confirm, setConfirm] = useState<"delete" | "trim" | null>(null);

  useEffect(() => {
    setCmp(null);
    setCmpMeta({});
    setOffsetMs(0);
    setMarkA("");
    setMarkB("");
    if (!cmpFile) return;
    backend.getMeta(cmpFile).then(setCmpMeta, () => setCmpMeta({}));
    let alive = true;
    backend.loadRecording(cmpFile).then(
      (r) => alive && setCmp(r),
      (e) => onError(asUiError(e)),
    );
    return () => {
      alive = false;
    };
  }, [cmpFile]);

  // Align the compared recording so that its chosen mark falls on the chosen mark of this one.
  useEffect(() => {
    if (!rec || !cmp || markA === "" || markB === "") return;
    setOffsetMs(rec.marks[Number(markA)].t - cmp.marks[Number(markB)].t);
  }, [markA, markB]);

  const shifted = useMemo(
    () => cmp?.series.map((s) => ({ ...s, t: s.t.map((x) => x + offsetMs) })) ?? [],
    [cmp, offsetMs],
  );

  const refresh = async () => {
    try {
      setList(await backend.listRecordings());
    } catch (e) {
      onError(asUiError(e));
    }
  };

  useEffect(() => {
    void refresh();
  }, []);

  useEffect(() => {
    setMeta({});
    setNote("");
    if (!selected) return;
    backend.getMeta(selected).then((m) => {
      setMeta(m);
      setNote(m.note ?? "");
    }, () => setMeta({}));
  }, [selected]);

  const saveMeta = (m: RecordingMeta) => {
    setMeta(m);
    if (selected) backend.setMeta(selected, m).catch((e) => onError(asUiError(e)));
  };

  useEffect(() => {
    setRec(null);
    setNotice(null);
    setRenaming(null);
    setConfirm(null);
    if (!selected) return;
    let alive = true;
    backend
      .loadRecording(selected)
      .then((r) => {
        if (!alive) return;
        setRec(r);
        setView([0, Math.max(r.durationMs, 2000)]);
      })
      .catch((e) => onError(asUiError(e)));
    return () => {
      alive = false;
    };
  }, [selected]);

  const available = useMemo(() => rec?.series.filter((s) => s.t.length > 0) ?? [], [rec]);
  const lanes: Lane[] = useMemo(
    () =>
      chosen
        .map((id) => available.find((s) => s.id === id))
        .filter((s): s is NonNullable<typeof s> => !!s)
        .map((s) => ({
          series: s,
          compare: shifted.find((c) => c.id === s.id && c.t.length > 0),
          name: paramName(t, s.id),
          unit: s.unit === "raw" || s.unit === "bits" ? "" : (t.units[s.unit] ?? s.unit),
        })),
    [chosen, available, t, shifted],
  );

  // Means over the visible window, for params present in both recordings.
  const comparison = useMemo(() => {
    if (!cmp) return [];
    const mean = (s: { t: number[]; v: number[] }) => {
      let sum = 0, n = 0;
      for (let i = 0; i < s.t.length; i++)
        if (s.t[i] >= view[0] && s.t[i] <= view[1]) {
          sum += s.v[i];
          n++;
        }
      return n ? sum / n : undefined;
    };
    return available
      .filter((a) => a.unit !== "bits")
      .map((a) => {
        const b = shifted.find((c) => c.id === a.id && c.t.length > 0);
        return { id: a.id, unit: a.unit, a: mean(a), b: b ? mean(b) : undefined };
      })
      .filter((r) => r.a !== undefined && r.b !== undefined);
  }, [cmp, available, shifted, view]);

  const toggle = (id: string) => setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));

  const rename = async (title: string) => {
    if (!rec) return;
    try {
      const name = await backend.renameRecording(rec.file, title);
      setRenaming(null);
      await refresh();
      onSelect(name);
    } catch (e) {
      onError(asUiError(e));
    }
  };

  const exportCsv = async () => {
    if (!rec) return;
    try {
      setNotice(t.exported(await backend.exportCsv(rec.file)));
    } catch (e) {
      onError(asUiError(e));
    }
  };

  const titleOf = (file: string) => file.replace(/\.ecrec$/, "").split(" — ")[1] ?? "";

  // Search by title, date, note, part number and codes read; all words must match.
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = (list ?? []).filter((r) => {
    if (words.length === 0) return true;
    const w = when(r.startedAt, lang);
    const hay = [r.file, r.title, w.date, w.time, r.note, r.partNumber, ...(r.codes ?? []).map((c) => `${t.codeWord} ${c} ${c}`)]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return words.every((x) => hay.includes(x));
  });

  const deleteRecording = async () => {
    if (!rec) return;
    try {
      await backend.deleteRecording(rec.file);
      setConfirm(null);
      onSelect(null);
      await refresh();
    } catch (e) {
      onError(asUiError(e));
    }
  };

  const trim = async () => {
    if (!rec) return;
    try {
      await backend.trimRecording(rec.file, view[0], view[1]);
      setConfirm(null);
      const r = await backend.loadRecording(rec.file);
      setRec(r);
      setView([0, Math.max(r.durationMs, 2000)]);
      setNotice(t.recTools.trimmed);
      await refresh();
    } catch (e) {
      onError(asUiError(e));
    }
  };
  const trimmable = rec ? view[0] > 500 || view[1] < rec.durationMs - 500 : false;

  return (
    <div className="recordings">
      <aside className="rec-list">
        <div className="rec-list-head">
          <h2>{t.recordingsTitle}</h2>
          <button className="link" onClick={() => void backend.openFolder("recordings")} disabled={!inTauri}>
            {t.openFolder}
          </button>
        </div>
        {list && list.length > 0 && (
          <input className="rec-search" type="search" value={query} placeholder={t.recTools.search} onChange={(e) => setQuery(e.target.value)} />
        )}
        {list === null ? null : list.length === 0 ? (
          <p className="empty">{t.recordingsEmpty}</p>
        ) : shown.length === 0 ? (
          <p className="empty">{t.recTools.nothingFound}</p>
        ) : (
          <ul>
            {shown.map((r) => {
              const w = when(r.startedAt, lang);
              return (
                <li key={r.file}>
                  <button className={r.file === selected ? "active" : ""} onClick={() => onSelect(r.file)}>
                    <span className="rec-when">
                      <b>{w.time}</b> {w.date}
                    </span>
                    {r.title && <span className="rec-title">{r.title}</span>}
                    <span className="rec-meta">
                      {clock(r.durationMs)} · {size(r.sizeBytes)}
                      {r.simulated && <em className="tag-soft">{t.simulatedTag}</em>}
                      {r.cutOff && <em className="tag-soft red">{t.cutOffTag}</em>}
                    </span>
                    {r.codes && r.codes.length > 0 && <span className="rec-codes">{t.recTools.codes(r.codes.join(", "))}</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <div className="spacer" />
        <button className="link small" onClick={() => void backend.openFolder("traces")} disabled={!inTauri}>
          {t.openTraces}
        </button>
        <div className="bundle">
          <button
            className="secondary small"
            disabled={bundling}
            onClick={async () => {
              setBundling(true);
              setBundle(null);
              try {
                setBundle(await backend.exportBundle());
              } catch (e) {
                onError(asUiError(e));
              } finally {
                setBundling(false);
              }
            }}
          >
            {bundling ? t.bundle.working : t.bundle.button}
          </button>
          {bundle && (
            <p className="fine">
              {t.bundle.done(bundle)}{" "}
              <button className="link" onClick={() => void backend.openFolder("bundles")} disabled={!inTauri}>
                {t.openFolder}
              </button>
            </p>
          )}
          {!bundle && <p className="fine">{t.bundle.hint}</p>}
        </div>
      </aside>

      <section className="rec-view">
        {!selected ? (
          <p className="empty big">{t.pickRecording}</p>
        ) : !rec ? null : (
          <>
            <div className="rec-head">
              <div>
                {renaming !== null ? (
                  <form
                    className="rename"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void rename(renaming);
                    }}
                  >
                    <input autoFocus value={renaming} placeholder={t.renamePlaceholder} onChange={(e) => setRenaming(e.target.value)} />
                    <button className="primary small" type="submit">
                      {t.save}
                    </button>
                    <button className="link" type="button" onClick={() => setRenaming(null)}>
                      {t.cancel}
                    </button>
                  </form>
                ) : (
                  <h2>
                    {titleOf(rec.file) || `${when(rec.startedAt, lang).date}, ${when(rec.startedAt, lang).time}`}
                    <button className="link small" onClick={() => setRenaming(titleOf(rec.file))}>
                      {t.rename}
                    </button>
                  </h2>
                )}
                <p className="muted rec-sub">
                  {rec.vehicle} · {rec.engine} · {rec.partNumber ?? "—"} · {rec.simulated ? t.simulatedTag : rec.source} · {t.duration}{" "}
                  {clock(rec.durationMs)}
                  {rec.dropped ? ` · ${t.droppedTotal(rec.dropped)}` : ""}
                </p>
              </div>
              <div className="rec-actions">
                <button className="secondary small" onClick={exportCsv}>
                  {t.exportCsv}
                </button>
                <button className="secondary small" onClick={() => setConfirm(confirm === "trim" ? null : "trim")} disabled={!trimmable} title={trimmable ? "" : t.recTools.trimHint}>
                  {t.recTools.trim}
                </button>
                <button className="secondary small danger" onClick={() => setConfirm(confirm === "delete" ? null : "delete")}>
                  {t.recTools.delete}
                </button>
                <button className="secondary small" onClick={() => onPlayInSimulator(rec.file)}>
                  {t.playInSim}
                </button>
              </div>
            </div>
            {confirm === "delete" && (
              <div className="rec-confirm">
                <span>{t.recTools.deleteConfirm}</span>
                <button className="primary small danger" onClick={deleteRecording}>
                  {t.recTools.delete}
                </button>
                <button className="link" onClick={() => setConfirm(null)}>
                  {t.cancel}
                </button>
              </div>
            )}
            {confirm === "trim" && (
              <div className="rec-confirm">
                <span>{t.recTools.trimConfirm(clock(view[0]), clock(view[1]))}</span>
                <button className="primary small" onClick={trim}>
                  {t.recTools.trim}
                </button>
                <button className="link" onClick={() => setConfirm(null)}>
                  {t.cancel}
                </button>
              </div>
            )}
            {notice && <p className="notice">{notice}</p>}
            {rec.cutOff && <p className="notice red">{t.cutOffNote}</p>}

            <div className="chips" aria-label={t.chooseParams}>
              {available.map((s) => (
                <button key={s.id} className={chosen.includes(s.id) ? "chip on" : "chip"} onClick={() => toggle(s.id)}>
                  {paramName(t, s.id)}
                </button>
              ))}
            </div>

            {chosen.some((id) => DUTY[id]) && <p className="fine unverified">{t.dutyHint}</p>}
            {timingFit && recRaw?.series.some((s) => s.id === "timing" && s.unit === "raw") && (
              <p className="fine">
                {timingFit.assumed ? t.timingAssumed : `${t.timingByFormula} ${formulaText(timingFit)}`}
              </p>
            )}
            <label className="field rec-note">
              <span>{t.recNote}</span>
              <textarea
                rows={2}
                value={note}
                placeholder={t.recNotePlaceholder}
                onChange={(e) => setNote(e.target.value)}
                onBlur={() => note !== (meta.note ?? "") && saveMeta({ ...meta, note })}
              />
            </label>

            <Analysis
              t={t}
              rec={rec}
              onShow={(r) => setView([Math.max(0, r[0] - 2000), r[1] + 2000])}
              manual={meta.segments ?? []}
              view={view}
              onManualChange={(segments) => saveMeta({ ...meta, note, segments })}
            />

            <div className="compare-bar">
              <label className="field">
                <span>{t.cmp.with}</span>
                <select value={cmpFile} onChange={(e) => setCmpFile(e.target.value)}>
                  <option value="">{t.cmp.none}</option>
                  {(list ?? [])
                    .filter((r) => r.file !== rec.file)
                    .map((r) => (
                      <option key={r.file} value={r.file}>
                        {r.file.replace(/\.ecrec$/, "")}
                      </option>
                    ))}
                </select>
              </label>
              {cmp && (
                <>
                  <label className="field">
                    <span>{t.cmp.offset}</span>
                    <input
                      className="deg"
                      type="number"
                      step="0.5"
                      value={(offsetMs / 1000).toString()}
                      onChange={(e) => setOffsetMs(Math.round(parseFloat(e.target.value || "0") * 1000))}
                    />
                  </label>
                  {rec.marks.length > 0 && cmp.marks.length > 0 && (
                    <label className="field">
                      <span>{t.cmp.alignBy}</span>
                      <div className="align">
                        <select value={markA} onChange={(e) => setMarkA(e.target.value)}>
                          <option value="">A…</option>
                          {rec.marks.map((m, i) => (
                            <option key={i} value={i}>
                              A {clock(m.t)} {m.text}
                            </option>
                          ))}
                        </select>
                        <select value={markB} onChange={(e) => setMarkB(e.target.value)}>
                          <option value="">B…</option>
                          {cmp.marks.map((m, i) => (
                            <option key={i} value={i}>
                              B {clock(m.t)} {m.text}
                            </option>
                          ))}
                        </select>
                      </div>
                    </label>
                  )}
                  <span className="cmp-legend">
                    <i className="sw a" /> A <i className="sw b" /> B
                  </span>
                  {cmpMeta.note && (
                    <p className="fine cmp-note">
                      <b>B:</b> {cmpMeta.note}
                    </p>
                  )}
                </>
              )}
            </div>

            {recRaw?.engine === "VG33E" && (
              <SwitchPanel key={recRaw.file} lang={lang} rec={recRaw} jump={(signal, change) => {
                const ids = [signal.id, signal.related].filter(id => available.some(s => s.id === id));
                setChosen(prev => [...new Set([...ids, ...prev])]);
                setView([Math.max(0, change.from - 2000), Math.min(rec.durationMs, change.to + 2000)]);
              }} />
            )}
            <Chart
              lanes={lanes}
              durationMs={Math.max(rec.durationMs, cmp ? cmp.durationMs + offsetMs : 0)}
              compareMarks={cmp?.marks.map((m) => ({ ...m, t: m.t + offsetMs }))}
              marks={rec.marks}
              codeTimes={rec.codes.map((c) => c.t)}
              view={view}
              onView={setView}
            />
            <p className="fine">{t.chartHint}</p>

            {cmp && comparison.length > 0 && (
              <section className="cmp-table">
                <h3 className="band-title">
                  <span>{t.cmp.table}</span>
                  <small>
                    {t.cmp.window} {clock(view[0])}–{clock(view[1])}
                  </small>
                </h3>
                <table className="sheet-table">
                  <thead>
                    <tr>
                      <th>{t.report.param}</th>
                      <th>A</th>
                      <th>B</th>
                      <th>B − A</th>
                    </tr>
                  </thead>
                  <tbody>
                    {comparison.map((r) => {
                      const d = (r.b as number) - (r.a as number);
                      const unit = r.unit === "raw" ? t.raw : (t.units[r.unit] ?? r.unit);
                      return (
                        <tr key={r.id}>
                          <td>
                            {paramName(t, r.id)} <small>{unit}</small>
                          </td>
                          <td className="num">{formatValue(r.id, r.a)}</td>
                          <td className="num">{formatValue(r.id, r.b)}</td>
                          <td className={Math.abs(d) > 1e-9 ? "num diff" : "num"}>
                            {d > 0 ? "+" : ""}
                            {formatValue(r.id, d)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </section>
            )}

            {(rec.marks.length > 0 || rec.codes.length > 0) && (
              <div className="rec-events">
                {rec.marks.length > 0 && (
                  <div>
                    <h3 className="band-title">
                      <span>{t.marks}</span>
                    </h3>
                    <ul>
                      {rec.marks.map((m, i) => (
                        <li key={i}>
                          <button className="link" onClick={() => setView([Math.max(0, m.t - 15_000), Math.min(rec.durationMs, m.t + 15_000)])}>
                            <b className="num">{clock(m.t)}</b> {m.text}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {rec.codes.length > 0 && (
                  <div>
                    <h3 className="band-title">
                      <span>{t.codesAt}</span>
                    </h3>
                    <ul>
                      {rec.codes.map((c, i) => (
                        <li key={i}>
                          <b className="num">{clock(c.t)}</b>{" "}
                          {c.codes.length === 0
                            ? t.codesNone
                            : c.codes.map((x) => `${x.code} ${t.codes[x.code]?.name ?? ""} (${t.startsAgo(x.starts)})`).join("; ")}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
