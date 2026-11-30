// Part numbers the user marked as VG33E (the program knows only 23710-VE460 itself).

const KEY = "ec.vg33eParts";

export function vg33eParts(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]") as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function addVg33ePart(pn: string) {
  try {
    localStorage.setItem(KEY, JSON.stringify([...new Set([...vg33eParts(), pn])]));
  } catch {
    // Storage unavailable: lasts until the program closes.
  }
}
