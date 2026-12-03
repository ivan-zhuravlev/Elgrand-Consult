import { useMemo, useState } from "react";

import { paramName, type Dict, type Lang } from "./i18n";
import {
  ABS_CODES,
  ABS_NOTES,
  DLC16,
  QD32ETI_CODES,
  QD32ETI_NOTES,
  VQ35DE_CODES,
  VQ35DE_NOTES,
  ZD30DDTI_CODES,
  ZD30DDTI_NOTES,
  type RefCode,
} from "./codesRef";
import {
  ABS_CLEAR_STEPS,
  ABS_READ_NOTES,
  ABS_READ_STEPS,
  AT_PINS,
  AT_SELF_DIAG,
  AT_SELF_DIAG_NOTES,
  FOURWD_CODES,
  FOURWD_NOTES,
  FOURWD_STEPS,
  ENGINE_NOTES,
  PINS,
  QD32_MONITOR,
  QD32_PINS,
  QD32_SPECS,
  SELF_DIAG,
  SPECS,
  VQ35_MONITOR,
  VQ35_PINS,
  ZD30_MONITOR,
  ZD30_PINS,
  ZD30_SPECS,
  type EngineKey,
  type L,
  type MonitorItem,
  type Pin,
  type Spec,
} from "./manual";

function MonitorTable({ t, lang, items }: { t: Dict; lang: Lang; items: MonitorItem[] }) {
  return (
    <table className="pins">
      <thead>
        <tr>
          <th>{t.refMonItem}</th>
          <th>{t.refSignal}</th>
          <th>{t.refUnit}</th>
          <th>{t.refIdle}</th>
          <th>{t.ref2000}</th>
        </tr>
      </thead>
      <tbody>
        {items.map((m) => (
          <tr key={m.item}>
            <td className="num">{m.item}</td>
            <td>{m.name[lang]}</td>
            <td className="num">{m.unit}</td>
            <td>{m.idle[lang]}</td>
            <td>{m.rpm2000?.[lang] ?? ""}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

type CodeSet = "vg33e" | "vq35de" | "qd32eti" | "zd30ddti" | "abs";

const CODE_SETS: Record<Exclude<CodeSet, "vg33e">, { codes: RefCode[]; notes: L[] }> = {
  vq35de: { codes: VQ35DE_CODES, notes: VQ35DE_NOTES },
  qd32eti: { codes: QD32ETI_CODES, notes: QD32ETI_NOTES },
  zd30ddti: { codes: ZD30DDTI_CODES, notes: ZD30DDTI_NOTES },
  abs: { codes: ABS_CODES, notes: ABS_NOTES },
};

function CodeTable({ t, lang, codes }: { t: Dict; lang: Lang; codes: RefCode[] }) {
  const withDetails = codes.some((c) => c.when || c.where);
  const withWhere = codes.some((c) => c.where);
  const withFailsafe = codes.some((c) => c.failsafe !== undefined);
  const withTrip = codes.some((c) => c.trip);
  return (
    <table className="pins">
      <thead>
        <tr>
          <th>{t.refCode}</th>
          <th>{t.refSignal}</th>
          {withDetails && <th>{t.refWhen}</th>}
          {withDetails && <th>{t.refLamp}</th>}
          {withFailsafe && <th>{t.refFailsafe}</th>}
          {withTrip && <th>{t.refTrip}</th>}
          {withWhere && <th>{t.refWhere}</th>}
        </tr>
      </thead>
      <tbody>
        {codes.map((c) => (
          <tr key={c.code}>
            <td className="num pin-no">
              {c.code}
              {c.latched ? "*" : ""}
            </td>
            <td>{c.name[lang]}</td>
            {withDetails && <td>{c.when?.[lang] ?? ""}</td>}
            {withDetails && <td>{c.lamp ? t.lamp[c.lamp] : "—"}</td>}
            {withFailsafe && <td>{c.failsafe === undefined ? "" : c.failsafe ? t.refYes : t.refNo}</td>}
            {withTrip && <td className="num">{c.trip ?? ""}</td>}
            {withWhere && <td>{c.where?.[lang] ?? ""}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function PinTable({ t, lang, pins }: { t: Dict; lang: Lang; pins: Pin[] }) {
  return (
    <table className="pins">
      <thead>
        <tr>
          <th>{t.refPin}</th>
          <th>{t.refSignal}</th>
          <th>{t.refValues}</th>
          <th>{t.refPage}</th>
        </tr>
      </thead>
      <tbody>
        {pins.map((p) => (
          <tr key={p.pins}>
            <td className="num pin-no">{p.pins}</td>
            <td>
              {p.name[lang]}
              {p.params && p.params.length > 0 && (
                <small className="pin-params">{p.params.map((id) => paramName(t, id)).join(", ")}</small>
              )}
            </td>
            <td>{p.values[lang]}</td>
            <td className="num">{p.page}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const ENGINE_KEYS: EngineKey[] = ["vg33e", "vq35de", "qd32eti", "zd30ddti"];
const ENGINE_DATA: Record<EngineKey, { specs: Spec[]; pins: Pin[] }> = {
  vg33e: { specs: SPECS, pins: PINS },
  vq35de: { specs: [], pins: VQ35_PINS },
  qd32eti: { specs: QD32_SPECS, pins: QD32_PINS },
  zd30ddti: { specs: ZD30_SPECS, pins: ZD30_PINS },
};

/// Reference section for the connected engine's name, VG33E otherwise.
export function engineKey(engine: string | undefined): EngineKey {
  const e = (engine ?? "").toUpperCase();
  return e.startsWith("VQ35") ? "vq35de" : e.startsWith("QD32") ? "qd32eti" : e.startsWith("ZD30") ? "zd30ddti" : "vg33e";
}

export function Reference({ t, lang, engine }: { t: Dict; lang: Lang; engine?: string }) {
  const [q, setQ] = useState("");
  const [eng, setEng] = useState<EngineKey>(() => engineKey(engine));
  const data = ENGINE_DATA[eng];
  const [codeSet, setCodeSet] = useState<CodeSet>(() => {
    const k = engineKey(engine);
    return k;
  });
  const vg33e: RefCode[] = [
    ...Object.entries(t.codes).map(([code, c]) => ({
      code,
      name: { ru: c.name, en: c.name, ja: c.name },
      when: { ru: c.when, en: c.when, ja: c.when },
      lamp: c.lamp === null ? undefined : c.lamp ? ("on" as const) : ("off" as const),
    })),
    { code: "55", name: { ru: t.codesNone, en: t.codesNone, ja: t.codesNone } },
  ].sort((a, b) => a.code.localeCompare(b.code));
  const pins = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return data.pins;
    return data.pins.filter(
      (p) =>
        p.pins.split(/[,/ ]+/).includes(s) ||
        p.name.ru.toLowerCase().includes(s) ||
        p.name.en.toLowerCase().includes(s) ||
        (p.params ?? []).some((id) => paramName(t, id).toLowerCase().includes(s)),
    );
  }, [q, t, data]);

  return (
    <div className="reference">
      <p className="fine">{t.refSource}</p>
      <div className="seg ref-engines">
        <span className="label">{t.refEngine}</span>
        {ENGINE_KEYS.map((k) => (
          <button key={k} className={eng === k ? "chip on" : "chip"} onClick={() => setEng(k)}>
            {t.refEngines[k]}
          </button>
        ))}
      </div>
      {eng !== "vg33e" && <p className="fine">{ENGINE_NOTES[eng][lang]}</p>}
      <div className={eng === "vg33e" ? "ref-grid" : "ref-grid one"}>
        {data.specs.length > 0 && <section>
          <h3 className="band-title">
            <span>{t.refSpecs}</span>
          </h3>
          <table className="specs">
            <tbody>
              {data.specs.map((s, i) => (
                <tr key={i}>
                  <td>{s.name[lang]}</td>
                  <td className="num">
                    <b>{s.value[lang]}</b>
                  </td>
                  <td className="num page">{t.page(s.page)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>}
        {eng === "vg33e" && <section>
          <h3 className="band-title">
            <span>{t.refSelfDiag}</span>
            <small>{t.page(138)}</small>
          </h3>
          <ol className="selfdiag">
            {SELF_DIAG.map((s, i) => (
              <li key={i}>{s[lang]}</li>
            ))}
          </ol>
        </section>}
      </div>
      <section className="ref-codes">
        <h3 className="band-title">
          <span>{t.refCodes}</span>
        </h3>
        <div className="seg">
          {(["vg33e", "vq35de", "qd32eti", "zd30ddti", "abs"] as const).map((k) => (
            <button key={k} className={codeSet === k ? "chip on" : "chip"} onClick={() => setCodeSet(k)}>
              {t.refCodeSets[k]}
            </button>
          ))}
        </div>
        <p className={codeSet === "abs" ? "fine unverified" : "fine"}>
          {codeSet === "vg33e"
            ? t.refFromManual(138)
            : codeSet === "vq35de"
              ? t.refVq35Source
              : codeSet === "qd32eti"
                ? t.refQd32Source
                : codeSet === "zd30ddti"
                  ? t.refZd30Source
                  : t.refUnverified}
        </p>
        <CodeTable t={t} lang={lang} codes={codeSet === "vg33e" ? vg33e : CODE_SETS[codeSet].codes} />
        {codeSet !== "vg33e" && (
          <ul className="fine notes">
            {CODE_SETS[codeSet].notes.map((n, i) => (
              <li key={i}>{n[lang]}</li>
            ))}
          </ul>
        )}
      </section>

      {eng !== "vg33e" && (
        <section>
          <h3 className="band-title">
            <span>
              {t.refMonitor} · {t.refEngines[eng]}
            </span>
            <small>{t.refMonitorHint}</small>
          </h3>
          <p className="fine">{eng === "qd32eti" ? t.refQd32MonSource : eng === "zd30ddti" ? t.refZd30MonSource : t.refVq35MonSource}</p>
          <MonitorTable t={t} lang={lang} items={eng === "qd32eti" ? QD32_MONITOR : eng === "zd30ddti" ? ZD30_MONITOR : VQ35_MONITOR} />
        </section>
      )}

      <section>
        <h3 className="band-title">
          <span>
            {t.refPins} · {t.refEngines[eng]}
          </span>
          <small>{t.refPinsHint}</small>
        </h3>
        <input className="pin-search" value={q} placeholder={t.refSearch} onChange={(e) => setQ(e.target.value)} />
        <PinTable t={t} lang={lang} pins={pins} />
      </section>

      <section className="ref-at">
        <h3 className="band-title">
          <span>{t.refAt}</span>
          <small>{t.page(195)}</small>
        </h3>
        <ul className="selfdiag plain">
          {AT_SELF_DIAG_NOTES.map((n, i) => (
            <li key={i}>{n[lang]}</li>
          ))}
        </ul>
        <table className="pins">
          <tbody>
            {AT_SELF_DIAG.map((n, i) => (
              <tr key={i}>
                <td className="num pin-no">
                  {t.flash} {i + 1}
                </td>
                <td>{n[lang]}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <h3 className="band-title sub">
          <span>{t.refAtPins}</span>
          <small>{t.page(192)}</small>
        </h3>
        <PinTable t={t} lang={lang} pins={AT_PINS} />
      </section>

      <section className="ref-4wd">
        <h3 className="band-title">
          <span>{t.ref4wd}</span>
          <small>{t.pages("224–227")}</small>
        </h3>
        <p className="fine">{t.ref4wdNote}</p>
        <ul className="selfdiag plain">
          {FOURWD_NOTES.map((n, i) => (
            <li key={i}>{n[lang]}</li>
          ))}
        </ul>
        <ol className="selfdiag">
          {FOURWD_STEPS.map((s, i) => (
            <li key={i}>{s[lang]}</li>
          ))}
        </ol>
        <table className="pins flash-codes">
          <thead>
            <tr>
              <th>{t.flashes}</th>
              <th>{t.fault}</th>
              <th>{t.toCheck}</th>
            </tr>
          </thead>
          <tbody>
            {FOURWD_CODES.map((c, i) => (
              <tr key={i}>
                <td className="num pin-no">{c.flashes[lang]}</td>
                <td>{c.fault[lang]}</td>
                <td>{c.check[lang]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="ref-abs">
        <h3 className="band-title">
          <span>{t.refAbs}</span>
          <small>{t.pages("242, 246–247")}</small>
        </h3>
        <h3 className="band-title sub">
          <span>{t.refAbsRead}</span>
        </h3>
        <ol className="selfdiag">
          {ABS_READ_STEPS.map((s, i) => (
            <li key={i}>{s[lang]}</li>
          ))}
        </ol>
        <ul className="selfdiag plain">
          {ABS_READ_NOTES.map((n, i) => (
            <li key={i}>{n[lang]}</li>
          ))}
        </ul>
        <h3 className="band-title sub">
          <span>{t.refAbsClear}</span>
        </h3>
        <ol className="selfdiag">
          {ABS_CLEAR_STEPS.map((s, i) => (
            <li key={i}>{s[lang]}</li>
          ))}
        </ol>
        <p className="fine">{t.refAbsCodesWhere}</p>
      </section>

      <section className="ref-dlc">
        <h3 className="band-title">
          <span>{t.refDlc16}</span>
        </h3>
        <p className="fine unverified">{t.refDlc16Note}</p>
        <table className="pins">
          <tbody>
            {DLC16.map((p) => (
              <tr key={p.pin}>
                <td className="num pin-no">{p.pin}</td>
                <td>{p.name[lang]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
