import { useEffect, useState } from "react";

import { backend, SIMULATOR, type PortInfo, type Progress } from "./api";
import type { Dict } from "./i18n";

interface Props {
  t: Dict;
  busy: boolean;
  progress: Progress | null;
  onConnect(source: string): void;
}

export function Connect({ t, busy, progress, onConnect }: Props) {
  const [ports, setPorts] = useState<PortInfo[]>([]);
  const [port, setPort] = useState<string>("");

  const refresh = async () => {
    const list = await backend.listPorts();
    setPorts(list);
    setPort((current) => (list.some((p) => p.name === current) ? current : (list[0]?.name ?? "")));
  };

  useEffect(() => {
    void refresh();
  }, []);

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
          <div className="actions">
            <button className="primary" disabled={!port} onClick={() => onConnect(port)}>
              {t.connect}
            </button>
            <button className="secondary" onClick={() => onConnect(SIMULATOR)}>
              {t.simulator}
              <small>{t.simulatorHint}</small>
            </button>
          </div>
        )}
        <p className="fine">{t.readOnly}</p>
      </div>
    </div>
  );
}
