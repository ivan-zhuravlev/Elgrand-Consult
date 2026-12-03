import { useState } from "react";

import type { ClearResult, FaultCode } from "./api";
import { formatValue } from "./format";
import { paramName, type Dict, type Lang } from "./i18n";
import type { RefCode } from "./codesRef";
import { CODE_CHECKS, PINS } from "./manual";
import { PinTable } from "./Reference";

interface Props {
  /// A/T codes have no known meaning: shown raw.
  at: boolean;
  /// An engine without a profile: the VG33E descriptions are not shown.
  generic?: boolean;
  /// Diesel QD32ETi: descriptions from its factory table (not checked against a car).
  refCodes?: RefCode[];
  /// Note shown under the list instead of the generic one.
  note?: string;
  /// ZD30DDTi: four-digit codes guessed from the byte, each nibble one blink group (a guess).
  guessCodes?: RefCode[];
  t: Dict;
  lang: Lang;
  codes: FaultCode[] | null;
  busy: boolean;
  latest: Record<string, number>;
  units: Record<string, string>;
  onRead(): void;
  /// Clears the codes; null if it failed (the error is shown by the app).
  onClear(): Promise<ClearResult | null>;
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

export function Codes({ at, generic = false, refCodes, note, guessCodes, t, lang, codes, busy, latest, units, onRead, onClear }: Props) {
  const ref = (code: string) => refCodes?.find((r) => r.code === code);
  // "46" → "0406", "A3" → "1003": only a hypothesis from what a third-party scanner shows.
  const guess = (code: string) => {
    if (!guessCodes || code.length !== 2) return undefined;
    const group = (ch: string) => {
      const n = parseInt(ch, 16);
      return Number.isNaN(n) ? "" : String(n).padStart(2, "0");
    };
    const four = group(code[0]) + group(code[1]);
    return guessCodes.find((r) => r.code === four);
  };
  const [confirming, setConfirming] = useState(false);
  const [cleared, setCleared] = useState<ClearResult | null>(null);
  const list = (c: FaultCode[]) => (c.length ? c.map((x) => x.code).join(", ") : t.clear.none);
  const known = (code: string) => (at || generic ? undefined : t.codes[code]);
  return (
    <div className="codes">
      <div className="live-bar">
        <button
          className="primary"
          onClick={() => {
            setCleared(null);
            onRead();
          }}
          disabled={busy}
        >
          {t.codesRead}
        </button>
        {!at && codes && codes.length > 0 && !confirming && (
          <button className="secondary danger" onClick={() => setConfirming(true)} disabled={busy}>
            {t.clear.button}
          </button>
        )}
      </div>
      {confirming && codes && (
        <div className="clear-confirm" role="alertdialog">
          <p>
            <b>{t.clear.ask(list(codes))}</b>
          </p>
          <ul>
            <li>{t.clear.saved}</li>
            <li>{t.clear.notFix}</li>
            <li>{t.clear.ignition}</li>
          </ul>
          <p className="fine unverified">{t.clear.unverified}</p>
          <div className="row">
            <button
              className="primary danger"
              disabled={busy}
              onClick={async () => {
                const r = await onClear();
                setConfirming(false);
                setCleared(r);
              }}
            >
              {t.clear.confirm}
            </button>
            <button className="secondary" disabled={busy} onClick={() => setConfirming(false)}>
              {t.clear.cancel}
            </button>
          </div>
        </div>
      )}
      {cleared && (
        <div className={cleared.after.length ? "clear-result warn" : "clear-result"} role="status">
          <p>
            <b>{cleared.after.length ? t.clear.left(list(cleared.after)) : t.clear.done}</b>
          </p>
          <p className="fine">
            {t.clear.before}: {list(cleared.before)} · {t.clear.after}: {list(cleared.after)}
          </p>
        </div>
      )}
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
                <div className="code-name">{known(c.code)?.name ?? ref(c.code)?.name[lang] ?? (at ? `${t.units2.at} 0x${c.code}` : t.codeUnknown)}</div>
                <div className="muted">
                  {t.startsAgo(c.starts)}
                  {known(c.code) && <> · {known(c.code)?.lamp === null ? t.lampUnknown : known(c.code)?.lamp ? t.lampOn : t.lampOff}</>}
                  {ref(c.code)?.lamp && <> · {t.refLamp}: {t.lamp[ref(c.code)!.lamp!]}</>}
                </div>
                {known(c.code) && <div className="code-when">{known(c.code)?.when}</div>}
                {ref(c.code)?.when && <div className="code-when">{ref(c.code)?.when?.[lang]}</div>}
                {ref(c.code)?.where && <div className="fine">{t.refWhere}: {ref(c.code)?.where?.[lang]}</div>}
                {guess(c.code) && (
                  <div className="fine unverified">
                    {t.zd30Guess(guess(c.code)!.code, guess(c.code)!.name[lang])}
                  </div>
                )}
                {known(c.code)?.source && <div className="fine">{known(c.code)?.source}</div>}
                {!at && !generic && <WhatToCheck t={t} lang={lang} code={c.code} latest={latest} units={units} />}
              </div>
            </li>
          ))}
        </ul>
      )}
      {(at || generic) && <p className="fine unverified">{at ? t.atCodesNote : (note ?? t.genericCodesNote)}</p>}
    </div>
  );
}
