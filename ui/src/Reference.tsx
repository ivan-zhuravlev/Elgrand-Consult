import { useMemo, useState } from "react";

import { paramName, type Dict, type Lang } from "./i18n";
import { ABS_CODES, ABS_NOTES, DLC16, QD32ETI_CODES, type RefCode } from "./codesRef";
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
  PINS,
  SELF_DIAG,
  SPECS,
  type Pin,
} from "./manual";

function CodeTable({ t, lang, codes }: { t: Dict; lang: Lang; codes: RefCode[] }) {
  const withDetails = codes.some((c) => c.when || c.where);
  return (
    <table className="pins">
      <thead>
        <tr>
          <th>{t.refCode}</th>
          <th>{t.refSignal}</th>
          {withDetails && <th>{t.refWhen}</th>}
          {withDetails && <th>{t.refLamp}</th>}
          {withDetails && <th>{t.refWhere}</th>}
        </tr>
      </thead>
      <tbody>
        {codes.map((c) => (
          <tr key={c.code}>
            <td className="num pin-no">{c.code}</td>
            <td>{c.name[lang]}</td>
            {withDetails && <td>{c.when?.[lang] ?? ""}</td>}
            {withDetails && <td>{c.lamp ? t.lamp[c.lamp] : "—"}</td>}
            {withDetails && <td>{c.where?.[lang] ?? ""}</td>}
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

export function Reference({ t, lang }: { t: Dict; lang: Lang }) {
  const [q, setQ] = useState("");
  const [codeSet, setCodeSet] = useState<"vg33e" | "qd32eti" | "abs">("vg33e");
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
    if (!s) return PINS;
    return PINS.filter(
      (p) =>
        p.pins.split(/[,/ ]+/).includes(s) ||
        p.name.ru.toLowerCase().includes(s) ||
        p.name.en.toLowerCase().includes(s) ||
        (p.params ?? []).some((id) => paramName(t, id).toLowerCase().includes(s)),
    );
  }, [q, t]);

  return (
    <div className="reference">
      <p className="fine">{t.refSource}</p>
      <div className="ref-grid">
        <section>
          <h3 className="band-title">
            <span>{t.refSpecs}</span>
          </h3>
          <table className="specs">
            <tbody>
              {SPECS.map((s, i) => (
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
        </section>
        <section>
          <h3 className="band-title">
            <span>{t.refSelfDiag}</span>
            <small>{t.page(138)}</small>
          </h3>
          <ol className="selfdiag">
            {SELF_DIAG.map((s, i) => (
              <li key={i}>{s[lang]}</li>
            ))}
          </ol>
        </section>
      </div>
      <section className="ref-codes">
        <h3 className="band-title">
          <span>{t.refCodes}</span>
        </h3>
        <div className="seg">
          {(["vg33e", "qd32eti", "abs"] as const).map((k) => (
            <button key={k} className={codeSet === k ? "chip on" : "chip"} onClick={() => setCodeSet(k)}>
              {t.refCodeSets[k]}
            </button>
          ))}
        </div>
        <p className={codeSet === "vg33e" ? "fine" : "fine unverified"}>{codeSet === "vg33e" ? t.refFromManual(138) : t.refUnverified}</p>
        <CodeTable t={t} lang={lang} codes={codeSet === "vg33e" ? vg33e : codeSet === "qd32eti" ? QD32ETI_CODES : ABS_CODES} />
        {codeSet === "abs" && (
          <ul className="fine notes">
            {ABS_NOTES.map((n, i) => (
              <li key={i}>{n[lang]}</li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h3 className="band-title">
          <span>{t.refPins}</span>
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
