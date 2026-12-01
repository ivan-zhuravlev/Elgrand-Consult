// "Diagnostics in 10 minutes": one recording that walks through codes, warm-up, idle and 2000 rpm,
// with the app watching the conditions and marking the parts. At the end the automatic analysis
// of that recording runs with the wizard's parts as hand-picked segments.

import { useEffect, useRef, useState } from "react";

import { asUiError, backend, type FaultCode, type LoadedRecording, type ManualSegment, type UiError } from "./api";
import { Analysis } from "./AnalysisPanel";
import { formatValue } from "./format";
import type { Dict } from "./i18n";
import { Icon } from "./Icon";
import { engineState } from "./norms";

type Step = "intro" | "codes" | "warm" | "idle" | "rpm2000" | "finish" | "done";
const ORDER: Step[] = ["intro", "codes", "warm", "idle", "rpm2000", "finish"];

/// How long each state must hold without a break.
const HOLD_MS: Record<"idle" | "rpm2000", number> = { idle: 30_000, rpm2000: 20_000 };
const WARM_C = 80;

interface Props {
  t: Dict;
  latest: Record<string, number>;
  now: number;
  live: boolean;
  recordingFile: string | null;
  codes: FaultCode[] | null;
  onStartRecording(): Promise<string | null>;
  onStop(): Promise<string | null>;
  onReadCodes(): Promise<void>;
  onMark(text: string): Promise<number | undefined>;
  onOpenRecording(file: string): void;
  onError(e: UiError): void;
}

export function Wizard(props: Props) {
  const { t, latest, now, live, codes } = props;
  const W = t.wizard;
  const [step, setStep] = useState<Step>("intro");
  const [file, setFile] = useState<string | null>(null);
  const [segments, setSegments] = useState<ManualSegment[]>([]);
  const [result, setResult] = useState<LoadedRecording | null>(null);
  const [busy, setBusy] = useState(false);
  const [warmSkipped, setWarmSkipped] = useState(false);
  // Mapping from the live stream clock to recording time, taken from the step's mark.
  const anchor = useRef<{ ui: number; rec: number } | null>(null);
  // Start of the current unbroken stretch in the wanted state (stream clock), or null.
  const since = useRef<number | null>(null);

  const go = (s: Step) => {
    since.current = null;
    setStep(s);
  };

  const begin = async () => {
    setBusy(true);
    setSegments([]);
    setResult(null);
    setWarmSkipped(false);
    try {
      // The wizard needs its own recording: restart live data with recording on.
      if (live) await props.onStop();
      const f = await props.onStartRecording();
      if (!f) return;
      setFile(f);
      await props.onMark(W.markStart);
      go("codes");
    } finally {
      setBusy(false);
    }
  };

  // Codes are read as the step opens.
  useEffect(() => {
    if (step !== "codes") return;
    setBusy(true);
    void props.onReadCodes().finally(() => setBusy(false));
  }, [step]); // eslint-disable-line react-hooks/exhaustive-deps

  // Warm-up ends by itself at 80 °C.
  useEffect(() => {
    if (step === "warm" && (latest.coolant ?? 0) >= WARM_C) go("idle");
  });

  // Idle and 2000 rpm: put the mark when the step opens, then wait for an unbroken stretch.
  useEffect(() => {
    if (step !== "idle" && step !== "rpm2000") return;
    anchor.current = null;
    const ui = now;
    void props.onMark(step === "idle" ? W.markIdle : W.mark2000).then((rec) => {
      if (rec !== undefined) anchor.current = { ui, rec };
    });
  }, [step]); // eslint-disable-line react-hooks/exhaustive-deps

  const held = step === "idle" || step === "rpm2000" ? (since.current === null ? 0 : now - since.current) : 0;
  useEffect(() => {
    if (step !== "idle" && step !== "rpm2000") return;
    if (engineState(latest) === step) {
      if (since.current === null) since.current = now;
    } else {
      since.current = null;
      return;
    }
    if (now - since.current >= HOLD_MS[step] && anchor.current) {
      const toRec = (x: number) => anchor.current!.rec + (x - anchor.current!.ui);
      const seg: ManualSegment = { state: step, t0: Math.max(0, toRec(since.current)), t1: toRec(now) };
      setSegments((s) => [...s, seg]);
      go(step === "idle" ? "rpm2000" : "finish");
    }
  });

  const finish = async () => {
    setBusy(true);
    try {
      const saved = (await props.onStop()) ?? file;
      if (!saved) return;
      setFile(saved);
      const meta = await backend.getMeta(saved);
      await backend.setMeta(saved, { ...meta, segments: [...(meta.segments ?? []), ...segments] });
      setResult(await backend.loadRecording(saved));
      go("done");
    } catch (e) {
      props.onError(asUiError(e));
    } finally {
      setBusy(false);
    }
  };

  // Live data stopped from elsewhere in the middle: the run cannot go on.
  const broken = !live && step !== "intro" && step !== "done" && !busy;

  const idx = ORDER.indexOf(step === "done" ? "finish" : step);
  const coolant = latest.coolant;
  const rpm = latest.rpm;

  return (
    <div className="wizard">
      <h2>{W.title}</h2>
      <ol className="wizard-steps">
        {ORDER.slice(1).map((s, i) => (
          <li key={s} className={i + 1 < idx || step === "done" ? "done" : i + 1 === idx ? "on" : ""}>
            <Icon kind={i + 1 < idx || step === "done" ? "done" : "pending"} />
            {W.steps[s as keyof typeof W.steps]}
          </li>
        ))}
      </ol>

      {broken && (
        <div className="wizard-card bad">
          <p>{W.broken}</p>
          <button className="primary" onClick={() => go("intro")}>
            {W.again}
          </button>
        </div>
      )}

      {!broken && step === "intro" && (
        <div className="wizard-card">
          <p>{W.intro}</p>
          <ul>
            {W.prep.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
          <p className="fine">{W.recordingNote}</p>
          <button className="primary" onClick={begin} disabled={busy}>
            {W.begin}
          </button>
        </div>
      )}

      {!broken && step === "codes" && (
        <div className="wizard-card">
          <p>{busy ? W.readingCodes : codes && codes.length > 0 ? W.codesFound(codes.map((c) => c.code).join(", ")) : W.noCodes}</p>
          {codes && codes.length > 0 && <p className="fine">{W.codesLater}</p>}
          <button className="primary" onClick={() => go("warm")} disabled={busy}>
            {W.next}
          </button>
        </div>
      )}

      {!broken && step === "warm" && (
        <div className="wizard-card">
          <p>{W.warm}</p>
          <div className="wizard-meter">
            <b className="num">{formatValue("coolant", coolant)}</b> °C
            <div className="bar">
              <i style={{ width: `${Math.min(100, Math.max(0, ((coolant ?? 0) / WARM_C) * 100))}%` }} />
            </div>
            <span className="fine">{W.warmTarget(WARM_C)}</span>
          </div>
          <button
            className="link"
            onClick={() => {
              setWarmSkipped(true);
              go("idle");
            }}
          >
            {W.skipWarm}
          </button>
        </div>
      )}

      {!broken && (step === "idle" || step === "rpm2000") && (
        <div className="wizard-card">
          <p>{step === "idle" ? W.idle : W.rpm2000}</p>
          <div className="wizard-meter">
            <b className="num">{formatValue("rpm", rpm)}</b> {t.units.rpm}
            <span className={engineState(latest) === step ? "verdict ok" : "verdict wait"}>
              {engineState(latest) === step ? W.inBand : step === "idle" ? W.notIdle : W.not2000}
            </span>
            <div className="bar">
              <i style={{ width: `${Math.min(100, (held / HOLD_MS[step]) * 100)}%` }} />
            </div>
            <span className="fine">{W.holding(Math.floor(held / 1000), HOLD_MS[step] / 1000)}</span>
          </div>
          {step === "rpm2000" && <p className="fine">{W.rpm2000Hint}</p>}
          <button className="link" onClick={() => go(step === "idle" ? "rpm2000" : "finish")}>
            {W.skip}
          </button>
        </div>
      )}

      {!broken && step === "finish" && (
        <div className="wizard-card">
          <p>{W.finish}</p>
          <button className="primary" onClick={finish} disabled={busy}>
            {W.finishButton}
          </button>
        </div>
      )}

      {step === "done" && result && (
        <div className="wizard-done">
          <div className="wizard-card">
            <p>
              {codes && codes.length > 0 ? W.codesFound(codes.map((c) => c.code).join(", ")) : W.noCodes}
              {warmSkipped && ` ${W.warmSkippedNote}`}
            </p>
            <div className="wizard-actions">
              <button className="primary" onClick={() => props.onOpenRecording(result.file)}>
                {W.openRecording}
              </button>
              <button className="secondary" onClick={() => go("intro")}>
                {W.again}
              </button>
            </div>
          </div>
          <Analysis t={t} rec={result} manual={segments} />
        </div>
      )}
    </div>
  );
}
