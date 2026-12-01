import type { ReactElement } from "react";

// Small round status icons drawn as SVG, so the mark sits in the middle of the circle whatever the
// font (text glyphs like ✓ and ? sat off-centre in Windows fonts).

export type IconKind = "car" | "manual" | "none" | "ok" | "bad" | "info" | "pending" | "done";

const MARKS: Record<"check" | "question" | "bang" | "info", ReactElement> = {
  check: <path d="M5.2 9.3 L7.8 11.8 L12.8 6.4" />,
  question: (
    <>
      <path d="M6.9 7 C6.9 5.6 7.9 4.8 9 4.8 C10.2 4.8 11.1 5.6 11.1 6.7 C11.1 8.3 9 8.4 9 10.2" />
      <circle cx="9" cy="12.9" r="0.9" className="dot" />
    </>
  ),
  bang: (
    <>
      <path d="M9 4.8 L9 10.2" />
      <circle cx="9" cy="12.9" r="0.9" className="dot" />
    </>
  ),
  info: (
    <>
      <circle cx="9" cy="5.3" r="0.9" className="dot" />
      <path d="M9 8 L9 13.2" />
    </>
  ),
};

const SHAPES: Record<IconKind, { ring: "solid" | "dashed" | "filled"; mark: keyof typeof MARKS | null }> = {
  car: { ring: "filled", mark: "check" },
  manual: { ring: "solid", mark: "check" },
  none: { ring: "dashed", mark: "question" },
  ok: { ring: "filled", mark: "check" },
  bad: { ring: "filled", mark: "bang" },
  info: { ring: "solid", mark: "info" },
  pending: { ring: "solid", mark: null },
  done: { ring: "filled", mark: null },
};

export function Icon({ kind, title, className = "" }: { kind: IconKind; title?: string; className?: string }) {
  const s = SHAPES[kind];
  return (
    <svg className={`icon icon-${kind} ${className}`} viewBox="0 0 18 18" role="img" aria-label={title}>
      {title && <title>{title}</title>}
      <circle cx="9" cy="9" r="8" className={`ring ${s.ring}`} />
      {s.mark && <g className="mark">{MARKS[s.mark]}</g>}
    </svg>
  );
}
