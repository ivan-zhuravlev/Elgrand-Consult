// The advanced section: a raw register monitor, the user's formulas for raw registers and the
// user's fast list. Only reading and display change; nothing is written to the unit.

import { useState } from "react";

import type { ParamInfo } from "./api";
import { getAdvanced, parseRegs, regId, setAdvanced, useAdvanced, type Formula } from "./advancedSettings";
import { formatValue } from "./format";
import { paramName, type Dict } from "./i18n";

const MAX_REGISTERS = 20;

interface Props {
  t: Dict;
  /// Params as the unit gives them (no formulas applied).
  params: ParamInfo[];
  missing: string[];
  /// Raw latest values (no calibration, no formulas).
  latest: Record<string, number>;
  live: boolean;
  onRestartLive(): void;
}

const hex = (v: number) => Math.round(v).toString(16).toUpperCase().padStart(2, "0");
const bin = (v: number) => Math.round(v).toString(2).padStart(8, "0");

function FormulaEditor({ t, id, raw, formula, onClose }: { t: Dict; id: string; raw?: number; formula?: Formula; onClose(): void }) {
  const A = t.adv;
  const [name, setName] = useState(formula?.name ?? "");
  const [k, setK] = useState(String(formula?.k ?? 1));
  const [b, setB] = useState(String(formula?.b ?? 0));
  const [unit, setUnit] = useState(formula?.unit ?? "");
  const kn = parseFloat(k.replace(",", "."));
  const bn = parseFloat(b.replace(",", "."));
  const ok = Number.isFinite(kn) && Number.isFinite(bn);
  const save = (f: Formula | null) => {
    // Read the store at this moment: the editor may outlive a change made elsewhere.
    const all = { ...getAdvanced().formulas };
    if (f) all[id] = f;
    else delete all[id];
    setAdvanced({ formulas: all });
    onClose();
  };
  return (
    <div className="adv-formula">
      <b>
        {A.formulaFor} {id.replace("reg_", "0x")}
      </b>
      <label>
        {A.name}
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder={paramName(t, id)} />
      </label>
      <span className="adv-eq">
        = <input value={k} onChange={(e) => setK(e.target.value)} /> × {A.byte} +{" "}
        <input value={b} onChange={(e) => setB(e.target.value)} />
        <input className="adv-unit" value={unit} onChange={(e) => setUnit(e.target.value)} placeholder={A.unit} />
      </span>
      {ok && raw !== undefined && (
        <span className="fine">
          {A.preview(Math.round(raw), `${(kn * raw + bn).toFixed(2)} ${unit}`)}
        </span>
      )}
      <div className="alarm-buttons">
        <button className="primary small" disabled={!ok} onClick={() => save({ name: name.trim(), k: kn, b: bn, unit: unit.trim() })}>
          {t.alarm.save}
        </button>
        {formula && (
          <button className="secondary small" onClick={() => save(null)}>
            {A.removeFormula}
          </button>
        )}
        <button className="link" onClick={onClose}>
          {t.cancel}
        </button>
      </div>
    </div>
  );
}

export function Advanced({ t, params, missing, latest, live, onRestartLive }: Props) {
  const A = t.adv;
  const adv = useAdvanced();
  const [regText, setRegText] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const regs = params.filter((p) => p.id.startsWith("reg_"));
  const parsed = parseRegs(regText);

  const defaultFast = params.filter((p) => p.fast).map((p) => p.id);
  const fast = adv.fast ?? defaultFast;
  const regsOf = (id: string) => params.find((p) => p.id === id)?.regs ?? 1;
  const used = fast.reduce((n, id) => n + regsOf(id), 0);
  const toggleFast = (id: string) => {
    const next = fast.includes(id) ? fast.filter((x) => x !== id) : [...fast, id];
    setAdvanced({ fast: next });
  };

  return (
    <div className="advanced-page">
      <h2>{A.title}</h2>
      <p className="fine">{A.intro}</p>

      <section className="adv-card">
        <h3>{A.monitor}</h3>
        <p className="fine">{A.monitorHint}</p>
        {regs.length === 0 ? (
          <p className="empty">{A.noRegs}</p>
        ) : (
          <table className="adv-regs">
            <thead>
              <tr>
                <th>{A.register}</th>
                <th>dec</th>
                <th>hex</th>
                <th>{A.bits}</th>
                <th>{A.yourFormula}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {regs.map((p) => {
                const v = latest[p.id];
                const f = adv.formulas[p.id];
                return (
                  <tr key={p.id}>
                    <td>
                      <code>{p.id.replace("reg_", "0x")}</code>
                    </td>
                    <td className="num">{v === undefined ? "—" : Math.round(v)}</td>
                    <td className="num">{v === undefined ? "—" : hex(v)}</td>
                    <td className="num bits">{v === undefined ? "—" : bin(v)}</td>
                    <td>
                      {f ? (
                        <>
                          {f.name || paramName(t, p.id)}: {v === undefined ? "—" : formatValue(p.id, f.k * v + f.b)} {f.unit}
                        </>
                      ) : (
                        <span className="fine">—</span>
                      )}
                    </td>
                    <td>
                      <button className="link" onClick={() => setEditing(editing === p.id ? null : p.id)}>
                        {f ? A.editFormula : A.addFormula}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        {editing && <FormulaEditor t={t} id={editing} raw={latest[editing]} formula={adv.formulas[editing]} onClose={() => setEditing(null)} />}

        <h4>{A.addRegs}</h4>
        <div className="adv-add">
          <input value={regText} onChange={(e) => setRegText(e.target.value)} placeholder="50 51 5C" />
          <button
            className="secondary small"
            disabled={!parsed || parsed.length === 0}
            onClick={() => {
              setAdvanced({ extraRegs: [...new Set([...adv.extraRegs, ...(parsed ?? [])])].slice(0, 20) });
              setRegText("");
            }}
          >
            {A.add}
          </button>
          {regText && !parsed && <span className="fine unverified">{A.badRegs}</span>}
        </div>
        {adv.extraRegs.length > 0 && (
          <ul className="adv-extra">
            {adv.extraRegs.map((r) => {
              const id = regId(r);
              const state = params.some((p) => p.id === id) ? A.reading : missing.includes(id) ? A.notGiven : A.nextConnect;
              return (
                <li key={r}>
                  <code>0x{hex(r)}</code> <span className="fine">{state}</span>
                  <button className="link" onClick={() => setAdvanced({ extraRegs: adv.extraRegs.filter((x) => x !== r) })}>
                    ×
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <p className="fine">{A.addHint}</p>
      </section>

      <section className="adv-card">
        <h3>{A.fastTitle}</h3>
        <p className="fine">{A.fastHint}</p>
        <p className={used > MAX_REGISTERS ? "readout bad" : "readout"}>
          {A.used(used, MAX_REGISTERS)}
          {used > MAX_REGISTERS && ` — ${A.tooMany}`}
        </p>
        <div className="chips">
          {params
            .filter((p) => p.unit !== "bits" || p.fast)
            .concat(params.filter((p) => p.unit === "bits" && !p.fast))
            .map((p) => (
              <button key={p.id} className={fast.includes(p.id) ? "chip on" : "chip"} onClick={() => toggleFast(p.id)}>
                {paramName(t, p.id)}
                {regsOf(p.id) > 1 && <small> ×{regsOf(p.id)}</small>}
              </button>
            ))}
        </div>
        <div className="alarm-buttons">
          <button className="secondary small" disabled={adv.fast === null} onClick={() => setAdvanced({ fast: null })}>
            {A.fastDefault}
          </button>
          {live && (
            <button className="primary small" onClick={onRestartLive}>
              {A.restart}
            </button>
          )}
          <span className="fine">{live ? A.appliesRestart : A.appliesStart}</span>
        </div>
      </section>
    </div>
  );
}
