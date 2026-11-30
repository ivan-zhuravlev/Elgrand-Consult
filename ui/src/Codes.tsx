import type { FaultCode } from "./api";
import type { Dict } from "./i18n";

interface Props {
  t: Dict;
  codes: FaultCode[] | null;
  busy: boolean;
  onRead(): void;
}

export function Codes({ t, codes, busy, onRead }: Props) {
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
              <div>
                <div className="code-name">{t.codes[c.code]?.name ?? t.codeUnknown}</div>
                <div className="muted">
                  {t.startsAgo(c.starts)}
                  {t.codes[c.code] && <> · {t.codes[c.code].lamp ? t.lampOn : t.lampOff}</>}
                </div>
                {t.codes[c.code] && <div className="code-when">{t.codes[c.code].when}</div>}
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="fine">{t.codesNote}</p>
    </div>
  );
}
