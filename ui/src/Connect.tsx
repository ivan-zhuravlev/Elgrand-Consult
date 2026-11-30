import { useEffect, useState } from "react";

import { backend, SIMULATOR, type ConnectOptions, type PortInfo, type Progress, type RecordingInfo, type Unit } from "./api";
import type { Dict } from "./i18n";
import { setUpdatesEnabled, updatesEnabled } from "./updates";

interface Props {
  t: Dict;
  busy: boolean;
  progress: Progress | null;
  /// Recording to play when the simulator is chosen (from the Recordings screen).
  simRecording: string | null;
  onConnect(source: string, opts: ConnectOptions): void;
}

export function Connect({ t, busy, progress, simRecording, onConnect }: Props) {
  const [ports, setPorts] = useState<PortInfo[]>([]);
  const [port, setPort] = useState<string>("");
  const [recordings, setRecordings] = useState<RecordingInfo[]>([]);
  const [sim, setSim] = useState<string>(simRecording ?? "");
  const [trace, setTrace] = useState(false);
  const [checkUpdates, setCheckUpdates] = useState(updatesEnabled);
  const [fullCheck, setFullCheck] = useState(false);
  const [unit, setUnit] = useState<Unit>("engine");

  const refresh = async () => {
    const list = await backend.listPorts();
    setPorts(list);
    setPort((current) => (list.some((p) => p.name === current) ? current : (list[0]?.name ?? "")));
  };

  useEffect(() => {
    void refresh();
    backend.listRecordings().then(setRecordings, () => setRecordings([]));
  }, []);

  useEffect(() => setSim(simRecording ?? ""), [simRecording]);

  const opts = (simulated: boolean): ConnectOptions => ({
    unit,
    simRecording: simulated && sim && unit === "engine" ? sim : null,
    fullCheck,
    trace,
  });

  const pct = progress ? (progress.total ? progress.done / progress.total : 0) : 0;
  const stageText = progress
    ? `${t.stages[progress.stage]}${progress.stage === "probe" ? ` ${progress.done}/${progress.total}` : ""}`
    : t.connecting;

  return (
    <div className="connect">
      <div className="connect-card">
        <img className="connect-emblem" src="/emblem.png" alt="" />
        <h1>{t.connectTitle}</h1>
        <p className="muted">{t.connectHint}</p>

        <div className="field-head">
          <span className="label">{t.unitLabel}</span>
        </div>
        <div className="seg">
          {(["engine", "at"] as const).map((u) => (
            <button key={u} className={unit === u ? "chip on" : "chip"} onClick={() => setUnit(u)} disabled={busy}>
              {t.units2[u]}
            </button>
          ))}
        </div>

        <div className="field-head">
          <span className="label">{t.port}</span>
          <button className="link" onClick={refresh} disabled={busy}>
            {t.refresh}
          </button>
        </div>
        {ports.length === 0 ? (
          <p className="empty">{t.noPorts}</p>
        ) : (
          <div className="ports" role="radiogroup">
            {ports.map((p) => (
              <label key={p.name} className={`port ${port === p.name ? "selected" : ""}`}>
                <input
                  type="radio"
                  name="port"
                  checked={port === p.name}
                  onChange={() => setPort(p.name)}
                  disabled={busy}
                />
                <span className="port-name">{p.name}</span>
                <span className="port-desc">{p.description ?? "—"}</span>
                {p.ftdi && <span className="tag navy">{t.likelyCable}</span>}
              </label>
            ))}
          </div>
        )}

        {busy ? (
          <div className="progress" aria-live="polite">
            <div className="progress-bar">
              <div style={{ width: `${Math.round(pct * 100)}%` }} />
            </div>
            <span>{stageText}</span>
          </div>
        ) : (
          <>
            <div className="actions">
              <button className="primary" disabled={!port} onClick={() => onConnect(port, opts(false))}>
                {t.connect}
              </button>
              <button className="secondary" onClick={() => onConnect(SIMULATOR, opts(true))}>
                {t.simulator}
                <small>{sim ? sim.replace(/\.ecrec$/, "") : t.simulatorHint}</small>
              </button>
            </div>
            <details className="advanced" open={!!simRecording}>
              <summary>{t.advanced}</summary>
              <label className="field">
                <span>{t.simFrom}</span>
                <select value={sim} onChange={(e) => setSim(e.target.value)}>
                  <option value="">{t.simBuiltIn}</option>
                  {recordings
                    .filter((r) => !r.simulated)
                    .map((r) => (
                      <option key={r.file} value={r.file}>
                        {r.file.replace(/\.ecrec$/, "")}
                      </option>
                    ))}
                </select>
              </label>
              <label className="check">
                <input type="checkbox" checked={trace} onChange={(e) => setTrace(e.target.checked)} />
                {t.traceOpt}
              </label>
              <label className="check">
                <input type="checkbox" checked={fullCheck} onChange={(e) => setFullCheck(e.target.checked)} />
                {t.fullCheckOpt}
              </label>
              <label className="check">
                <input
                  type="checkbox"
                  checked={checkUpdates}
                  onChange={(e) => {
                    setCheckUpdates(e.target.checked);
                    setUpdatesEnabled(e.target.checked);
                  }}
                />
                {t.update.option}
              </label>
            </details>
          </>
        )}
        <p className="fine">{t.readOnly}</p>
      </div>
    </div>
  );
}
