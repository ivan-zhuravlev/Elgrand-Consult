import { useEffect, useState } from "react";

import { asUiError, backend, SIMULATOR, type ConnectOptions, type PortInfo, type Progress, type RecordingInfo, type Unit, type UnitProbe } from "./api";
import { Icon } from "./Icon";
import type { Dict } from "./i18n";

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
  const [fullCheck, setFullCheck] = useState(false);
  // Experiment for the A/T unit: raise the cable's RTS line. Off by default, not remembered.
  const [rts, setRts] = useState(false);
  const [unit, setUnit] = useState<Unit>("engine");
  const [finding, setFinding] = useState(false);
  // Kept in state: the block is re-created after a search and must stay open.
  const [advanced, setAdvanced] = useState(!!simRecording);
  const [found, setFound] = useState<UnitProbe[] | null>(null);
  const [findError, setFindError] = useState<string | null>(null);

  const find = async () => {
    setFinding(true);
    setFound(null);
    setFindError(null);
    try {
      setFound(await backend.findUnits(port || SIMULATOR, rts, trace));
    } catch (e) {
      const err = asUiError(e);
      setFindError(t.errors[err.kind] ?? err.message);
    } finally {
      setFinding(false);
    }
  };

  const refresh = async () => {
    const list = await backend.listPorts();
    setPorts(list);
    setPort((current) => (list.some((p) => p.name === current) ? current : (list[0]?.name ?? "")));
  };

  useEffect(() => {
    void refresh();
    backend.listRecordings().then(setRecordings, () => setRecordings([]));
  }, []);

  useEffect(() => {
    setSim(simRecording ?? "");
    if (simRecording) setAdvanced(true);
  }, [simRecording]);

  const opts = (simulated: boolean): ConnectOptions => ({
    unit,
    simRecording: simulated && sim && unit === "engine" ? sim : null,
    fullCheck,
    trace,
    rts: !simulated && rts,
  });

  const pct = progress ? (progress.total ? progress.done / progress.total : 0) : 0;
  const stageText = progress
    ? `${t.stages[progress.stage]}${progress.stage === "probe" || progress.stage === "find" ? ` ${progress.done}/${progress.total}` : ""}`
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

        {busy || finding ? (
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
            <details className="advanced" open={advanced} onToggle={(e) => setAdvanced(e.currentTarget.open)}>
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
                <input type="checkbox" checked={rts} onChange={(e) => setRts(e.target.checked)} />
                {t.rtsOpt}
              </label>
              {rts && <p className="fine unverified">{t.rtsHint}</p>}
              <div className="finder">
                <button className="secondary small" onClick={find}>
                  {t.finder.button(port || t.simulator)}
                </button>
                <p className="fine">{t.finder.hint}</p>
                {findError && <p className="fine unverified">{findError}</p>}
                {found && (
                  <ul className="finder-list">
                    {found.map((u) => (
                      <li key={u.init} className={u.answered ? "ok" : ""}>
                        <Icon kind={u.answered ? "ok" : "none"} />
                        <b>{t.finder.units[u.unit]}</b> <code>FF FF {u.init}</code>
                        <span>{u.answered ? t.finder.answered : u.heard ? t.finder.heard(u.heard) : t.finder.silent}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {found && <p className="fine">{t.finder.absNote}</p>}
              </div>
            </details>
          </>
        )}
        <p className="fine">{t.readOnly}</p>
      </div>
    </div>
  );
}
