import { useEffect, useRef, useState } from "react";

import {
  asUiError,
  backend,
  inTauri,
  SIMULATOR,
  type ConnectInfo,
  type ConnectOptions,
  type FaultCode,
  type LinkEvent,
  type Progress,
  type UiError,
} from "./api";
import { Codes } from "./Codes";
import { Connect } from "./Connect";
import { formatValue, hex } from "./format";
import { dicts, initialLang, LANGS, paramName, saveLang, type Lang } from "./i18n";
import { SwitchPanel } from "./SwitchPanel";
import { Live, type Series } from "./Live";
import { Checks } from "./Checks";
import { Recordings } from "./Recordings";
import { Reference } from "./Reference";
import { Report } from "./Report";
import { AppLog } from "./AppLog";
import { Drive } from "./Drive";
import { Wizard } from "./Wizard";
import { Accel } from "./Accel";
import { Advanced } from "./Advanced";
import { LONG_HISTORY_MS, Trends } from "./Trends";
import { activeAlarms, useAlarms, useAlarmSound } from "./alarms";
import { speedFactor, useSpeedCal } from "./speedCal";
import { formulaLive, formulaParams, getAdvanced, useAdvanced } from "./advancedSettings";
import { QD32ETI_CODES, ZD30DDTI_CODES } from "./codesRef";
import { addVg33ePart, setVq35dePart, vg33eParts, vq35deParts } from "./vg33eParts";
import { calibrateLive, calibrateParams, fitFor, useTimingCal } from "./timingCal";

const HISTORY_MS = 60_000;

export function App() {
  const [lang, setLang] = useState<Lang>(initialLang);
  const t = dicts[lang];
  const [page, setPage] = useState<"diag" | "recordings" | "reference" | "report" | "log">("diag");
  const [conn, setConn] = useState<ConnectInfo | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [error, setError] = useState<UiError | null>(null);
  const [notice, setNotice] = useState<{ text: string; file: string } | null>(null);
  // Lost link being restored by the backend, or the result for a few seconds.
  const [link, setLink] = useState<LinkEvent | null>(null);
  const [drive, setDrive] = useState(false);
  // The last mark put with F1–F4, so the screen in front of the user can confirm it.
  const [keyMark, setKeyMark] = useState<{ text: string; n: number } | null>(null);
  const [tab, setTab] = useState<"live" | "trends" | "wizard" | "accel" | "codes" | "checks" | "advanced">("live");
  const [live, setLive] = useState(false);
  const [record, setRecord] = useState(true);
  const [recordingFile, setRecordingFile] = useState<string | null>(null);
  const [codes, setCodes] = useState<FaultCode[] | null>(null);
  const [selectedRecording, setSelectedRecording] = useState<string | null>(null);
  const [simRecording, setSimRecording] = useState<string | null>(null);
  const [, setTick] = useState(0);
  const timingCal = useTimingCal();
  const { alarms, sound } = useAlarms();
  const speedK = speedFactor(useSpeedCal());
  const adv = useAdvanced();

  // Script errors go to the program log, so a problem at the car can be traced afterwards.
  useEffect(() => {
    if (!inTauri) return;
    const log = (text: string) => void backend.appLog(text).catch(() => undefined);
    const onError = (e: ErrorEvent) => log(`script error: ${e.message} at ${e.filename}:${e.lineno}`);
    const onRejection = (e: PromiseRejectionEvent) => {
      const r = e.reason as { kind?: unknown; message?: unknown } | undefined;
      // Backend errors are already in the log.
      if (r && typeof r === "object" && "kind" in r) return;
      log(`unhandled: ${String(r instanceof Error ? r.message : r)}`);
    };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);


  const latest = useRef<Record<string, number>>({});
  const history = useRef(new Map<string, Series>());
  // Minutes of history for the Charts tab; trimmed in batches, not per sample.
  const longHistory = useRef(new Map<string, Series>());
  const marks = useRef<{ t: number; text: string }[]>([]);
  const now = useRef(0);
  const frameTimes = useRef<number[]>([]);
  const dropped = useRef(0);
  // The backend's stream clock restarts when live data resumes after reading or clearing codes;
  // this offset keeps the charts' time running on.
  const clockOffset = useRef(0);
  // Preserve gaps even though the display clock compresses a stream restart.
  const breaks = useRef<number[]>([]);
  const interrupted = useRef(false);

  useEffect(() => {
    const subs = [
      backend.onProgress(setProgress),
      backend.onSample((s) => {
        if (s.atMs + clockOffset.current < now.current) {
          clockOffset.current = now.current - s.atMs + 100;
          interrupted.current = true;
        }
        const at = s.atMs + clockOffset.current;
        if (interrupted.current) {
          breaks.current = [...breaks.current.filter(t => t >= at - HISTORY_MS), at];
          interrupted.current = false;
        }
        now.current = at;
        dropped.current = s.dropped;
        frameTimes.current.push(performance.now());
        for (const [id, v] of Object.entries(s.values)) {
          latest.current[id] = v;
          let h = history.current.get(id);
          if (!h) history.current.set(id, (h = { t: [], v: [] }));
          h.t.push(at);
          h.v.push(v);
          while (h.t.length && h.t[0] < at - HISTORY_MS) {
            h.t.shift();
            h.v.shift();
          }
          let l = longHistory.current.get(id);
          if (!l) longHistory.current.set(id, (l = { t: [], v: [] }));
          l.t.push(at);
          l.v.push(v);
          if (l.t[0] < at - LONG_HISTORY_MS - 30_000) {
            let k = 0;
            while (l.t[k] < at - LONG_HISTORY_MS) k++;
            l.t.splice(0, k);
            l.v.splice(0, k);
          }
        }
      }),
      backend.onLink((e) => {
        if (e.state === "lost") interrupted.current = true;
        setLink(e);
        if (e.state !== "lost") window.setTimeout(() => setLink((cur) => (cur === e ? null : cur)), 8000);
      }),
      backend.onLiveEnded((e) => {
        setLive(false);
        setRecordingFile(null);
        if (e.error) setError(e.error);
        if (e.file) setNotice({ text: t.saved(e.file), file: e.file });
      }),
    ];
    const timer = window.setInterval(() => setTick((n) => n + 1), 100);
    return () => {
      window.clearInterval(timer);
      subs.forEach((p) => void p.then((un) => un()));
    };
  }, [t]);

  useEffect(() => {
    document.documentElement.lang = lang;
    // The readable program log is written in the interface language.
    if (inTauri) void backend.setLogLang(lang).catch(() => undefined);
  }, [lang]);

  const changeLang = (l: Lang) => {
    setLang(l);
    saveLang(l);
  };

  const run = async <T,>(f: () => Promise<T>): Promise<T | undefined> => {
    setError(null);
    setBusy(true);
    try {
      return await f();
    } catch (e) {
      setError(asUiError(e));
      return undefined;
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  const resetData = () => {
    latest.current = {};
    history.current = new Map();
    longHistory.current = new Map();
    marks.current = [];
    now.current = 0;
    clockOffset.current = 0;
    breaks.current = [];
    interrupted.current = false;
    dropped.current = 0;
    frameTimes.current = [];
  };

  const savedNotice = (file: string | null | undefined) => {
    if (file) setNotice({ text: t.saved(file), file });
  };

  const lastConnect = useRef<[string, ConnectOptions] | null>(null);

  const connect = async (source: string, opts: ConnectOptions) => {
    resetData();
    setCodes(null);
    setNotice(null);
    lastConnect.current = [source, opts];
    const info = await run(() => backend.connect(source, { ...opts, vg33eParts: vg33eParts(), vq35deParts: vq35deParts(), extraRegs: getAdvanced().extraRegs }));
    if (info) {
      setConn(info);
      setTab("live");
    }
  };

  /// The user says this unknown part number is a VG33E: remember it and connect again.
  const markVg33e = async () => {
    if (!conn?.partNumber || !lastConnect.current) return;
    addVg33ePart(conn.partNumber);
    await reconnect();
  };

  /// The same for VQ35DE (or taking that mark back).
  const markVq35de = async (on: boolean) => {
    if (!conn?.partNumber || !lastConnect.current) return;
    setVq35dePart(conn.partNumber, on);
    await reconnect();
  };

  const reconnect = async () => {
    if (!lastConnect.current) return;
    const [source, opts] = lastConnect.current;
    if (live) await stopLive();
    await run(() => backend.disconnect());
    setConn(null);
    await connect(source, opts);
  };

  const disconnect = async () => {
    savedNotice(await run(() => backend.disconnect()));
    setLive(false);
    setRecordingFile(null);
    setConn(null);
  };

  const startLive = async (forceRecord = false) => {
    resetData();
    setLink(null);
    setNotice(null);
    const file = await run(() => backend.startLive(forceRecord || record, getAdvanced().fast));
    if (file !== undefined) {
      setLive(true);
      setRecordingFile(file);
    }
    return file ?? null;
  };

  const stopLive = async () => {
    const file = await run(() => backend.stopLive());
    savedNotice(file);
    setLive(false);
    setRecordingFile(null);
    return file ?? null;
  };

  /// Returns the mark's time in the recording (ms), if one is being written.
  const addMark = async (text: string) => {
    marks.current.push({ t: now.current, text });
    return run(() => backend.addMark(text));
  };

  const readCodes = async () => {
    const result = await run(() => backend.readCodes());
    if (result) setCodes(result);
  };

  const clearCodes = async () => {
    const result = await run(() => backend.clearCodes());
    if (result) setCodes(result.after);
    return result ?? null;
  };

  const openRecording = (file: string) => {
    setSelectedRecording(file);
    setPage("recordings");
    setNotice(null);
  };

  const playInSimulator = async (file: string) => {
    if (live) await stopLive();
    if (conn) await disconnect();
    setSimRecording(file);
    setPage("diag");
    await connect(SIMULATOR, { unit: "engine", simRecording: file, fullCheck: false, trace: false });
  };

  // The timing formula applies only where the unit shows timing raw (E50): the user's own, or
  // the built-in 70 − raw for the VG33E.
  const fit = conn?.params.some((p) => p.id === "timing" && p.unit === "raw") ? fitFor(timingCal, conn.engine) : null;
  const [liveLatest, liveHistory] = formulaLive(...calibrateLive(latest.current, history.current, fit, speedK), adv.formulas);
  const longLive = tab === "trends" ? formulaLive(...calibrateLive(latest.current, longHistory.current, fit, speedK), adv.formulas)[1] : longHistory.current;

  const alarmed = live ? activeAlarms(alarms, liveLatest) : [];
  // Params as shown: degrees once timing is calibrated, the user's units and fast list.
  const shownParams = conn
    ? formulaParams(calibrateParams(conn.params, fit), adv.formulas).map((p) => (adv.fast ? { ...p, fast: adv.fast.includes(p.id) } : p))
    : [];

  // F1–F4 put the quick marks while recording, on any screen.
  const quickMark = useRef<(i: number) => void>(() => undefined);
  quickMark.current = (i) => {
    const text = t.quickMarks[i];
    if (live && recordingFile && text) {
      void addMark(text);
      setKeyMark((m) => ({ text, n: (m?.n ?? 0) + 1 }));
    }
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const i = ["F1", "F2", "F3", "F4"].indexOf(e.key);
      if (i < 0) return;
      e.preventDefault();
      quickMark.current(i);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useAlarmSound(alarmed, sound);

  const nowMs = performance.now();
  frameTimes.current = frameTimes.current.filter((x) => x > nowMs - 1000);

  return (
    <div className="app">
      <header className="topbar no-print">
        <div className="brand">
          <img src="/emblem.png" alt="" />
          <div>
            <strong>Elgrand Consult</strong>
            <span>
              {t.appSubtitle} · v{__APP_VERSION__}
            </span>
          </div>
        </div>
        <nav className="pages">
          {(["diag", "recordings", "report", "reference", "log"] as const).map((p) => (
            <button key={p} className={page === p ? "active" : ""} onClick={() => setPage(p)}>
              {t.nav[p]}
              {p === "diag" && live && recordingFile && <i className="rec-pip" />}
            </button>
          ))}
        </nav>
        {!inTauri && <span className="preview-flag">{t.browserPreview}</span>}
        <div className="lang" role="group" aria-label="Language">
          {LANGS.map(({ id, label }) => (
            <button key={id} className={id === lang ? "active" : ""} onClick={() => changeLang(id)}>
              {label}
            </button>
          ))}
        </div>
      </header>

      {error && (
        <div className="alert" role="alert">
          <span>{t.errors[error.kind] ?? t.errors.internal}</span>
          <details>
            <summary>{t.details}</summary>
            <code>{error.message}</code>
          </details>
          <button className="link" onClick={() => setError(null)}>
            ✕
          </button>
        </div>
      )}
      {link && (
        <div className={`link-banner ${link.state}`} role="status">
          {link.state === "lost" ? t.link.lost : link.state === "restored" ? t.link.restored(link.seconds ?? 0) : t.link.gaveUp}
        </div>
      )}
      {alarmed.length > 0 && conn && (
        <div className="alarm-banner" role="alert">
          {t.alarm.out(
            alarmed
              .map((id) => {
                const unit = conn.params.find((p) => p.id === id)?.unit ?? "";
                return `${paramName(t, id)} ${formatValue(id, liveLatest[id])} ${t.units[unit] ?? unit}`.trim();
              })
              .join(", "),
          )}
        </div>
      )}
      {notice && (
        <div className="saved" role="status">
          <span>{notice.text}</span>
          <button className="link" onClick={() => openRecording(notice.file)}>
            {t.openRecording}
          </button>
          <button className="link close" onClick={() => setNotice(null)}>
            ✕
          </button>
        </div>
      )}

      {drive && conn && (
        <Drive
          t={t}
          params={shownParams}
          latest={liveLatest}
          now={now.current}
          live={live}
          recordingFile={recordingFile}
          link={link}
          keyMark={keyMark}
          onMark={addMark}
          onStart={() => void startLive()}
          onStop={stopLive}
          onClose={() => setDrive(false)}
        />
      )}
      {page === "log" ? (
        <AppLog t={t} lang={lang} onError={setError} />
      ) : page === "report" ? (
        <Report t={t} lang={lang} conn={conn} codes={codes} onError={setError} />
      ) : page === "reference" ? (
        <main className="main">
          <Reference t={t} lang={lang} engine={conn?.engine} />
        </main>
      ) : page === "recordings" ? (
        <Recordings
          t={t}
          lang={lang}
          selected={selectedRecording}
          onSelect={setSelectedRecording}
          onPlayInSimulator={playInSimulator}
          onError={setError}
        />
      ) : !conn ? (
        <Connect t={t} busy={busy} progress={progress} simRecording={simRecording} onConnect={connect} />
      ) : (
        <div className="workspace">
          <aside className="sidebar">
            <div className="ecu-card">
              <span className="label">{t.ecu}</span>
              <div className="ecu-vehicle">
                {conn.vehicle}
                <small>{conn.engine || t.engineUnknown}</small>
              </div>
              {conn.unit === "at" && <p className="fine unverified">{t.atNote}</p>}
              {!conn.recognized && (
                <div className="fine unverified">
                  <p>
                    {conn.diesel
                      ? t.dieselNote(conn.engine)
                      : conn.engine === "VQ35DE"
                        ? t.vq35deNote
                        : conn.engine
                          ? t.knownNoSpecs(conn.engine)
                          : t.notRecognized}
                  </p>
                  {conn.partNumber && !conn.engine && (
                    <div className="row-buttons">
                      <button className="secondary small" onClick={markVg33e} disabled={busy}>
                        {t.markVg33e}
                      </button>
                      <button className="secondary small" onClick={() => void markVq35de(true)} disabled={busy}>
                        {t.markVq35de}
                      </button>
                    </div>
                  )}
                  {conn.partNumber && conn.engine === "VQ35DE" && (
                    <button className="secondary small" onClick={() => void markVq35de(false)} disabled={busy}>
                      {t.unmarkVq35de}
                    </button>
                  )}
                </div>
              )}
              <dl>
                <dt>{t.partNumber}</dt>
                <dd className="num" title={conn.partHex ?? ""}>
                  {conn.partNumber ?? "—"}
                </dd>
                <dt>{t.init}</dt>
                <dd className="num">{hex(conn.initByte)}</dd>
                <dt>{t.source}</dt>
                <dd>{conn.simulated ? (conn.simRecording?.replace(/\.ecrec$/, "") ?? t.simulated) : conn.source}</dd>
              </dl>
              {conn.fromCache && <p className="fine">{t.fromCache}</p>}
              {conn.traceFile && <p className="fine">{t.traceOn(conn.traceFile)}</p>}
            </div>
            <nav className="tabs">
              {(conn.unit === "at" || !conn.recognized ? (["live", "trends", "codes", "advanced"] as const) : (["live", "trends", "wizard", "accel", "codes", "checks", "advanced"] as const)).map((k) => (
                <button key={k} className={tab === k ? "active" : ""} onClick={() => setTab(k)}>
                  <span>{t.tabs[k]}</span>
                  {k === "codes" && codes && codes.length > 0 && <em>{codes.length}</em>}
                </button>
              ))}
            </nav>
            <div className="spacer" />
            <p className="fine">{t.readOnly}</p>
            <button className="secondary" onClick={disconnect} disabled={busy}>
              {t.disconnect}
            </button>
          </aside>
          <main className="main">
            {tab === "live" ? (
              <Live
                diesel={conn.diesel}
                t={t}
                params={shownParams}
                missing={conn.missing}
                latest={liveLatest}
                history={liveHistory}
                now={now.current}
                live={live}
                fps={frameTimes.current.length}
                dropped={dropped.current}
                recordingFile={recordingFile}
                record={record}
                onRecordChange={setRecord}
                onMark={addMark}
                onStart={() => void startLive()}
                onStop={stopLive}
                onDrive={() => setDrive(true)}
              >
                {conn.engine === "VG33E" && history.current.size > 0 && (
                  <SwitchPanel lang={lang} history={history.current} now={now.current} breaks={breaks.current} />
                )}
              </Live>
            ) : tab === "trends" ? (
              <Trends
                t={t}
                params={shownParams}
                history={longLive}
                marks={marks.current}
                onError={setError}
                now={now.current}
                live={live}
                fps={frameTimes.current.length}
                dropped={dropped.current}
                recordingFile={recordingFile}
                record={record}
                onRecordChange={setRecord}
                onMark={addMark}
                onStart={() => void startLive()}
                onStop={stopLive}
              />
            ) : tab === "wizard" ? (
              <Wizard
                t={t}
                latest={liveLatest}
                now={now.current}
                live={live}
                recordingFile={recordingFile}
                codes={codes}
                onStartRecording={() => startLive(true)}
                onStop={stopLive}
                onReadCodes={readCodes}
                onMark={addMark}
                onOpenRecording={openRecording}
                onError={setError}
              />
            ) : tab === "accel" ? (
              <Accel
                t={t}
                history={liveHistory}
                latest={liveLatest}
                now={now.current}
                live={live}
                recordingFile={recordingFile}
                onMark={(text) => void addMark(text)}
                onStart={() => void startLive()}
              />
            ) : tab === "advanced" ? (
              <Advanced
                t={t}
                params={conn.params}
                missing={conn.missing}
                latest={latest.current}
                live={live}
                onRestartLive={() => void stopLive().then(() => startLive())}
              />
            ) : tab === "codes" ? (
              <Codes
                at={conn.unit === "at"}
                generic={!conn.recognized}
                refCodes={conn.diesel && conn.engine === "QD32ETi" ? QD32ETI_CODES : undefined}
                guessCodes={conn.diesel && conn.engine === "ZD30DDTi" ? ZD30DDTI_CODES : undefined}
                note={conn.diesel ? (conn.engine === "QD32ETi" ? t.qd32CodesNote : t.zd30CodesNote) : undefined}
                t={t}
                lang={lang}
                codes={codes}
                busy={busy}
                latest={latest.current}
                units={Object.fromEntries(conn.params.map((p) => [p.id, p.unit]))}
                onRead={readCodes}
                onClear={clearCodes}
              />
            ) : (
              <Checks
                t={t}
                lang={lang}
                latest={latest.current}
                history={history.current}
                longHistory={longHistory.current}
                now={now.current}
                live={live}
                onError={setError}
              />
            )}
          </main>
        </div>
      )}
    </div>
  );
}
