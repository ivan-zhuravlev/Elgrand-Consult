// The program log for people: each program start as a block, events as plain sentences,
// problems in red, totals on top, and a table for Excel.

import { Fragment, useEffect, useMemo, useState } from "react";

import { backend, type LogEvent, type UiError, asUiError } from "./api";
import { Icon } from "./Icon";
import type { Dict, Lang } from "./i18n";

type Tone = "ok" | "bad" | "info";
type Group = "link" | "work" | "other";
type Filter = "all" | "problems" | "link" | "work";

interface Row {
  ev: LogEvent;
  tone: Tone;
  group: Group;
  text: string;
  tech?: string;
}

const LOCALE: Record<Lang, string> = { ru: "ru-RU", en: "en-GB", ja: "ja-JP" };

const str = (ev: LogEvent, k: string) => (typeof ev[k] === "string" ? (ev[k] as string) : "");
const num = (ev: LogEvent, k: string) => (typeof ev[k] === "number" ? (ev[k] as number) : 0);
const list = (ev: LogEvent, k: string) => (Array.isArray(ev[k]) ? (ev[k] as unknown[]).map(String).join(", ") : "");
const stem = (file: string) => file.replace(/\.ecrec$/, "");

export function describe(t: Dict, ev: LogEvent): Row {
  const L = t.log;
  const row = (tone: Tone, group: Group, text: string, tech?: string): Row => ({ ev, tone, group, text, tech });
  switch (ev.kind) {
    case "connect":
      return row("info", "link", L.ev.connect(ev.simulated ? L.simulator : str(ev, "source"), str(ev, "unit") === "at" ? L.at : L.engine));
    case "connected": {
      const engine = str(ev, "engine");
      const veh = `${str(ev, "vehicle")} ${engine || `(${L.ev.notRecognized})`}`;
      return row("ok", "link", L.ev.connected(veh, str(ev, "partNumber"), num(ev, "params"), num(ev, "missing")), `init ${str(ev, "init")}`);
    }
    case "initHeard": {
      const b = str(ev, "bytes");
      return row("bad", "link", b ? L.ev.initHeard(b) : L.ev.initSilent);
    }
    case "error": {
      const code = str(ev, "code");
      return row("bad", code === "files" || code === "exists" ? "work" : "link", t.errors[code] ?? t.errors.internal, str(ev, "message"));
    }
    case "liveStart": {
      const rec = str(ev, "recording");
      return row("info", "work", L.ev.liveStart(rec ? stem(rec) : null));
    }
    case "liveStop":
      return row("info", "work", L.ev.liveStop);
    case "recordingSaved": {
      const dropped = num(ev, "dropped");
      return row(dropped ? "info" : "ok", "work", L.ev.recordingSaved(stem(str(ev, "file")), L.dur(num(ev, "seconds")), dropped));
    }
    case "disconnect":
      return row("info", "link", L.ev.disconnect);
    case "linkLost":
      return row("bad", "link", L.ev.linkLost);
    case "linkRestored":
      return row("ok", "link", L.ev.linkRestored(num(ev, "seconds")));
    case "linkGaveUp":
      return row("bad", "link", L.ev.linkGaveUp(num(ev, "seconds")));
    case "clearCodes":
      return row("info", "work", L.ev.clearCodes(list(ev, "before")));
    case "codesCleared": {
      const after = list(ev, "after");
      return row(after ? "bad" : "ok", "work", L.ev.codesCleared(after));
    }
    case "recordingDeleted":
      return row("info", "work", L.ev.recordingDeleted(stem(str(ev, "file"))));
    case "recordingTrimmed":
      return row("info", "work", L.ev.recordingTrimmed(stem(str(ev, "file")), num(ev, "fromMs") / 1000, num(ev, "toMs") / 1000));
    case "unitsFound": {
      const names = (k: string) => (Array.isArray(ev[k]) ? (ev[k] as string[]).map((u) => t.finder.units[u] ?? u).join(", ") : "") || "—";
      return row("info", "link", L.ev.unitsFound(names("answered"), names("silent")));
    }
    case "bundle":
      return row("info", "other", L.ev.bundle(str(ev, "file"), num(ev, "count")));
    case "crash":
      return row("bad", "other", L.ev.crash(str(ev, "what")), `${str(ev, "place")} (${str(ev, "thread")})`);
    default: {
      const text = str(ev, "text");
      const bad = /script error|unhandled/.test(text);
      return row(bad ? "bad" : "info", "other", L.ev.note(text.replace(/^ui: /, "")));
    }
  }
}

interface Launch {
  start: LogEvent | null;
  rows: Row[];
  lastAt: string;
}

function launches(t: Dict, events: LogEvent[]): Launch[] {
  const out: Launch[] = [];
  for (const ev of events) {
    if (ev.kind === "start" || out.length === 0) out.push({ start: ev.kind === "start" ? ev : null, rows: [], lastAt: ev.at });
    const cur = out[out.length - 1];
    cur.lastAt = ev.at;
    if (ev.kind !== "start") cur.rows.push(describe(t, ev));
  }
  return out.reverse();
}

function totals(events: LogEvent[]) {
  let starts = 0, connected = 0, failed = 0, seconds = 0, clears = 0, crashes = 0;
  let pending = false;
  for (const ev of events) {
    if (ev.kind === "connect" || ev.kind === "start") {
      if (pending) failed++;
      pending = ev.kind === "connect";
    }
    if (ev.kind === "start") starts++;
    if (ev.kind === "connected") {
      connected++;
      pending = false;
    }
    if (ev.kind === "recordingSaved") seconds += num(ev, "seconds");
    if (ev.kind === "clearCodes") clears++;
    if (ev.kind === "crash") crashes++;
  }
  if (pending) failed++;
  return { starts, connected, failed, seconds, clears, crashes };
}

function csvCell(s: string, sep: string) {
  return /["\n\r]/.test(s) || s.includes(sep) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function AppLog({ t, lang, onError }: { t: Dict; lang: Lang; onError(e: UiError): void }) {
  const L = t.log;
  const [events, setEvents] = useState<LogEvent[] | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [saved, setSaved] = useState<string | null>(null);

  const load = () => {
    backend
      .readAppLog()
      .then(setEvents)
      .catch((e) => onError(asUiError(e)));
  };
  useEffect(load, []); // eslint-disable-line react-hooks/exhaustive-deps

  const fmtDate = (at: string, withTime: boolean) =>
    new Date(at).toLocaleString(LOCALE[lang], {
      day: "numeric",
      month: "long",
      year: "numeric",
      ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
    });
  const fmtTime = (at: string) => new Date(at).toLocaleTimeString(LOCALE[lang], { hour: "2-digit", minute: "2-digit", second: "2-digit" });

  const blocks = useMemo(() => launches(t, events ?? []), [t, events]);
  const sum = useMemo(() => totals(events ?? []), [events]);
  const keep = (r: Row) => filter === "all" || (filter === "problems" ? r.tone === "bad" : r.group === filter);

  const saveTable = async () => {
    const sep = lang === "ru" ? ";" : ",";
    const lines = [L.csvHead.join(sep)];
    for (const ev of events ?? []) {
      const d = new Date(ev.at);
      const r = ev.kind === "start" ? null : describe(t, ev);
      const text = r ? r.text : `${str(ev, "version")} · ${str(ev, "os")}`;
      const cells = [
        d.toLocaleDateString(LOCALE[lang]),
        d.toLocaleTimeString(LOCALE[lang], { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
        L.kinds[ev.kind] ?? ev.kind,
        r ? L.outcome[r.tone] : "",
        text,
        r?.tech ?? "",
      ];
      lines.push(cells.map((c) => csvCell(c, sep)).join(sep));
    }
    try {
      setSaved(await backend.saveLogTable(lines.join("\r\n") + "\r\n"));
    } catch (e) {
      onError(asUiError(e));
    }
  };

  return (
    <main className="main log-page">
      <div className="log-head">
        <div>
          <h2>{L.title}</h2>
          <p className="fine">{L.intro}</p>
        </div>
        <div className="log-actions">
          <button className="secondary small" onClick={load}>
            {L.refresh}
          </button>
          <button className="secondary small" onClick={saveTable} disabled={!events?.length}>
            {L.table}
          </button>
          <button className="secondary small" onClick={() => void backend.openFolder("home").catch((e) => onError(asUiError(e)))}>
            {L.openFolder}
          </button>
        </div>
      </div>
      {saved && <p className="notice">{L.tableSaved(saved)}</p>}

      {events && events.length > 0 && (
        <div className="log-totals">
          <div>
            <b className="num">{sum.starts}</b> {L.totals.starts}
          </div>
          <div>
            <b className="num">{sum.connected}</b> {L.totals.connected}
          </div>
          <div className={sum.failed ? "bad" : ""}>
            <b className="num">{sum.failed}</b> {L.totals.failed}
          </div>
          <div>
            <b className="num">{L.dur(sum.seconds)}</b> {L.totals.recorded}
          </div>
          <div>
            <b className="num">{sum.clears}</b> {L.totals.clears}
          </div>
          <div className={sum.crashes ? "bad" : ""}>
            <b className="num">{sum.crashes}</b> {L.totals.crashes}
          </div>
        </div>
      )}

      {events && events.length > 0 && (
        <div className="seg log-filter" role="group">
          {(Object.keys(L.filters) as Filter[]).map((f) => (
            <button key={f} className={f === filter ? "on" : ""} onClick={() => setFilter(f)}>
              {L.filters[f]}
            </button>
          ))}
        </div>
      )}

      {events && events.length === 0 && <p className="empty big">{L.empty}</p>}

      {blocks.map((b, i) => {
        const rows = b.rows.filter(keep);
        if (filter !== "all" && rows.length === 0) return null;
        const secs = b.start ? (new Date(b.lastAt).getTime() - new Date(b.start.at).getTime()) / 1000 : 0;
        return (
          <section key={i} className="log-launch">
            {b.start && (
              <h3>
                {L.launch(fmtDate(b.start.at, true), str(b.start, "version"))}
                {secs >= 60 && <small> · {L.lasted(L.dur(secs))}</small>}
              </h3>
            )}
            {rows.length === 0 ? (
              <p className="fine">{L.noMatch}</p>
            ) : (
              <ol>
                {rows.map((r, k) => {
                  const day = new Date(r.ev.at).toDateString();
                  const prevDay = k > 0 ? new Date(rows[k - 1].ev.at).toDateString() : b.start ? new Date(b.start.at).toDateString() : "";
                  return (
                    <Fragment key={k}>
                    {day !== prevDay && <li className="log-day">{fmtDate(r.ev.at, false)}</li>}
                    <li className={`log-row ${r.tone}`}>
                      <span className="num log-time">{fmtTime(r.ev.at)}</span>
                      <Icon kind={r.tone} />
                      <span className="log-text">
                        {r.text}
                        {r.tech && <small>{r.tech}</small>}
                      </span>
                    </li>
                    </Fragment>
                  );
                })}
              </ol>
            )}
          </section>
        );
      })}
    </main>
  );
}
