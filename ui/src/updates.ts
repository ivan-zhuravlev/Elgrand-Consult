// Checks GitHub for a newer release. Only the release number is fetched; nothing is downloaded and
// nothing about the user is sent. A private repository or no network simply means "no update".

const LATEST = "https://api.github.com/repos/ivan-zhuravlev/Elgrand-Consult/releases/latest";
const RELEASES = "https://github.com/ivan-zhuravlev/Elgrand-Consult/releases/";
const ENABLED_KEY = "ec.updates";
const SKIPPED_KEY = "ec.updates.skipped";

export interface Update {
  version: string;
  url: string;
}

export function updatesEnabled(): boolean {
  try {
    return localStorage.getItem(ENABLED_KEY) !== "off";
  } catch {
    return true;
  }
}

export function setUpdatesEnabled(on: boolean) {
  try {
    localStorage.setItem(ENABLED_KEY, on ? "on" : "off");
  } catch {
    // Storage unavailable: the setting lasts until the program closes.
  }
}

export function skipVersion(version: string) {
  try {
    localStorage.setItem(SKIPPED_KEY, version);
  } catch {
    // ignore
  }
}

/// `a > b` for versions like "0.11.0".
export function newer(a: string, b: string): boolean {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i] ?? 0;
    const y = pb[i] ?? 0;
    if (x !== y) return x > y;
  }
  return false;
}

export async function checkForUpdate(current: string): Promise<Update | null> {
  if (!updatesEnabled()) return null;
  try {
    const res = await fetch(LATEST, { headers: { Accept: "application/vnd.github+json" } });
    if (!res.ok) return null;
    const body = (await res.json()) as { tag_name?: unknown; draft?: unknown; prerelease?: unknown };
    if (typeof body.tag_name !== "string" || body.draft || body.prerelease) return null;
    const version = body.tag_name.replace(/^v/, "");
    if (!/^\d+\.\d+\.\d+$/.test(version) || !newer(version, current)) return null;
    let skipped: string | null = null;
    try {
      skipped = localStorage.getItem(SKIPPED_KEY);
    } catch {
      // ignore
    }
    if (skipped === version) return null;
    // The link is built here rather than taken from the response.
    return { version, url: `${RELEASES}tag/v${version}` };
  } catch {
    return null;
  }
}
