import type { FaultCode } from "./api";
import { formatValue } from "./format";
import { paramName, type Dict, type Lang } from "./i18n";
import { CODE_CHECKS, PINS } from "./manual";
import { PinTable } from "./Reference";

interface Props {
  t: Dict;
  lang: Lang;
  codes: FaultCode[] | null;
  busy: boolean;
  latest: Record<string, number>;
  units: Record<string, string>;
  onRead(): void;
}

function WhatToCheck({ t, lang, code, latest, units }: { t: Dict; lang: Lang; code: string; latest: Record<string, number>; units: Record<string, string> }) {
  const c = CODE_CHECKS[code];
  if (!c) return null;
  const pins = PINS.filter((p) => c.pins.includes(p.pins));
  return (
    <details className="code-check">
      <summary>{t.whatToCheck}</summary>
      {c.params.length > 0 && (
        <p className="code-live">
          {t.liveNow}:{" "}
          {c.params.map((id, i) => (
            <span key={id}>
              {i > 0 && " · "}
              {paramName(t, id)} <b className="num">{formatValue(id, latest[id])}</b> {t.units[units[id]] ?? ""}
            </span>
          ))}
        </p>
      )}
      <PinTable t={t} lang={lang} pins={pins} />
      {c.extra && <p className="fine">{c.extra[lang]}</p>}
    </details>
  );
}

export function Codes({ t, lang, codes, busy, latest, units, onRead }: Props) {
  return (
    <div className="codes">
      <div className="live-bar">
        <button className="primary" onClick={onRead} disabled={busy}>
          {t.codesRead}
        </button>
      </div>
      {codes === null ? (
        <p className="empty big">{t.codesNotRead}</p>
      ) : codes.length === 0 ? (
        <p className="empty big">{t.codesNone}</p>
      ) : (
        <ul className="code-list">
          {codes.map((c) => (
            <li key={c.code} className="code">
              <span className="code-disc">{c.code}</span>
              <div className="code-body">
                <div className="code-name">{t.codes[c.code]?.name ?? t.codeUnknown}</div>
                <div className="muted">
                  {t.startsAgo(c.starts)}
                  {t.codes[c.code] && <> · {t.codes[c.code].lamp ? t.lampOn : t.lampOff}</>}
                </div>
                {t.codes[c.code] && <div className="code-when">{t.codes[c.code].when}</div>}
                <WhatToCheck t={t} lang={lang} code={c.code} latest={latest} units={units} />
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="fine">{t.codesNote}</p>
    </div>
  );
}
