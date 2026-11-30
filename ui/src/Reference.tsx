import { useMemo, useState } from "react";

import { paramName, type Dict, type Lang } from "./i18n";
import { PINS, SELF_DIAG, SPECS, type Pin } from "./manual";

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
      <section>
        <h3 className="band-title">
          <span>{t.refPins}</span>
          <small>{t.refPinsHint}</small>
        </h3>
        <input className="pin-search" value={q} placeholder={t.refSearch} onChange={(e) => setQ(e.target.value)} />
        <PinTable t={t} lang={lang} pins={pins} />
      </section>
    </div>
  );
}
