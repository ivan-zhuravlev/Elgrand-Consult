// The app's backend: Tauri commands in the desktop app, a small mock in a plain browser
// (used only to preview the interface).

import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";

import { mockBackend } from "./mock";

export const SIMULATOR = "simulator";

export interface PortInfo {
  name: string;
  description: string | null;
  ftdi: boolean;
}

export type EngineState = "keyOn" | "idle" | "rpm2000";

export type Expect =
  | { kind: "range"; min: number; max: number }
  | { kind: "about"; value: number }
  | { kind: "switching"; lowMax: number; highMin: number };

/// A reference value from the E50 service manual.
export interface Reference {
  param: string;
  state: EngineState;
  warm: boolean;
  expect: Expect;
  unit: string | null;
  note: string | null;
  page: number;
}

/// One program log event: `at` (local time with offset), `kind` and fields that depend on the kind.
export interface LogEvent {
  at: string;
  kind: string;
  [field: string]: unknown;
}

export interface ParamInfo {
  id: string;
  unit: string;
  /// "car": checked against a measurement; "manual": recorded values agree with the manual.
  evidence: "car" | "manual" | null;
  fast: boolean;
  /// Registers it takes in a list; the fast list holds at most 20. Missing in old mocks = 1.
  regs?: number;
  bits: { bit: number; meaning: string }[];
  refs: Reference[];
  /// Timing shown with the built-in VG33E formula (70 − raw), not checked with a timing light.
  assumed?: boolean;
}

export type Unit = "engine" | "at";

export interface ConnectOptions {
  unit: Unit;
  simRecording: string | null;
  fullCheck: boolean;
  trace: boolean;
  /// Part numbers the user marked as VG33E.
  vg33eParts?: string[];
  vq35deParts?: string[];
  /// Registers added in the advanced section, read as raw bytes.
  extraRegs?: number[];
  /// Raise the cable's RTS line (A/T experiment).
  rts?: boolean;
}

export interface ConnectInfo {
  unit: Unit;
  source: string;
  simulated: boolean;
  simRecording: string | null;
  initByte: number;
  partNumber: string | null;
  partHex: string | null;
  vehicle: string;
  engine: string;
  /// False: an engine ECU without a profile (not a known VG33E) — no reference values.
  recognized: boolean;
  /// A diesel E50 unit (QD32ETi, ZD30DDTi): registers are shown raw, without names.
  diesel?: boolean;
  manual: string;
  params: ParamInfo[];
  missing: string[];
  fromCache: boolean;
  traceFile: string | null;
}

export interface FaultCode {
  code: string;
  starts: number;
}

export interface Sample {
  atMs: number;
  values: Record<string, number>;
  dropped: number;
}

/// One known unit tried by the finder.
export interface UnitProbe {
  init: string;
  unit: "engine" | "engine1996" | "at" | "hicas" | "aircon";
  answered: boolean;
  heard: string;
}

export interface Progress {
  stage: "init" | "partNumber" | "probe" | "check" | "find";
  done: number;
  total: number;
}

export interface UiError {
  kind: string;
  message: string;
}

/// The streaming thread lost the unit and is getting it back by itself.
export interface LinkEvent {
  state: "lost" | "restored" | "gaveUp";
  error: UiError | null;
  seconds: number | null;
}

export interface LiveEnded {
  error: UiError | null;
  file: string | null;
}

export interface RecordingInfo {
  file: string;
  title: string | null;
  startedAt: string;
  durationMs: number;
  simulated: boolean;
  partNumber: string | null;
  sizeBytes: number;
  cutOff: boolean;
  note: string | null;
  /// Codes read during the recording; null until it has been opened once (older recordings).
  codes: string[] | null;
}

export interface Series {
  id: string;
  unit: string;
  t: number[];
  v: number[];
}

export interface LoadedRecording {
  file: string;
  startedAt: string;
  source: string;
  simulated: boolean;
  vehicle: string;
  engine: string;
  partNumber: string | null;
  durationMs: number;
  dropped: number | null;
  cutOff: boolean;
  skippedLines: number;
  series: Series[];
  marks: { t: number; text: string }[];
  codes: { t: number; codes: FaultCode[] }[];
}

/// A saved guided check (Documents\\Elgrand Consult\\checks.jsonl).
export interface CheckRecord {
  at: string;
  check: string;
  summary: string;
  recording: string | null;
  data: Record<string, unknown>;
}

/// A segment the user marked by hand for the automatic analysis.
export interface ManualSegment {
  state: "keyOn" | "idle" | "rpm2000";
  t0: number;
  t1: number;
}

/// `<recording>.meta.json`.
export interface RecordingMeta {
  note?: string;
  segments?: ManualSegment[];
}

export interface ClearResult {
  before: FaultCode[];
  after: FaultCode[];
}

export interface Backend {
  listPorts(): Promise<PortInfo[]>;
  connect(source: string, opts: ConnectOptions): Promise<ConnectInfo>;
  readCodes(): Promise<FaultCode[]>;
  /// Saves the codes to the checks log, clears them, reads them again. Engine ECU only.
  clearCodes(): Promise<ClearResult>;
  /// `fast`: the user's fast list (advanced section), or null for the profile's.
  startLive(record: boolean, fast?: string[] | null): Promise<string | null>;
  stopLive(): Promise<string | null>;
  addMark(text: string): Promise<number>;
  disconnect(): Promise<string | null>;
  listRecordings(): Promise<RecordingInfo[]>;
  loadRecording(file: string): Promise<LoadedRecording>;
  renameRecording(file: string, title: string): Promise<string>;
  exportCsv(file: string): Promise<string>;
  /// Moves a recording to Recordings\Deleted.
  deleteRecording(file: string): Promise<void>;
  /// Keeps only the part fromMs..toMs; the full original goes to Recordings\Deleted.
  trimRecording(file: string, fromMs: number, toMs: number): Promise<void>;
  openFolder(which: "recordings" | "traces" | "bundles" | "home"): Promise<void>;
  /// Tries the documented init bytes on the port and reports who answered.
  findUnits(source: string, rts?: boolean, trace?: boolean): Promise<UnitProbe[]>;
  /// The program log as events, oldest first.
  readAppLog(): Promise<LogEvent[]>;
  /// Language of the readable program log file.
  setLogLang(lang: string): Promise<void>;
  /// Saves the log table (CSV text) next to the program log; returns the file name.
  saveLogTable(csv: string): Promise<string>;
  /// Packs all the app's files into one zip for the developer; returns its name.
  exportBundle(): Promise<string>;
  /// A line for the program log.
  appLog(line: string): Promise<void>;
  saveCheck(check: string, summary: string, data: unknown): Promise<void>;
  getMeta(file: string): Promise<RecordingMeta>;
  setMeta(file: string, meta: RecordingMeta): Promise<void>;
  listChecks(): Promise<CheckRecord[]>;
  onSample(cb: (s: Sample) => void): Promise<UnlistenFn>;
  onProgress(cb: (p: Progress) => void): Promise<UnlistenFn>;
  onLiveEnded(cb: (e: LiveEnded) => void): Promise<UnlistenFn>;
  onLink(cb: (e: LinkEvent) => void): Promise<UnlistenFn>;
}

const tauriBackend: Backend = {
  listPorts: () => invoke("list_ports"),
  connect: (source, opts) => invoke("connect", { source, ...opts }),
  readCodes: () => invoke("read_codes"),
  clearCodes: () => invoke("clear_codes"),
  startLive: (record, fast) => invoke("start_live", { record, fast: fast ?? null }),
  stopLive: () => invoke("stop_live_data"),
  addMark: (text) => invoke("add_mark", { text }),
  disconnect: () => invoke("disconnect"),
  listRecordings: () => invoke("list_recordings"),
  loadRecording: (file) => invoke("load_recording", { file }),
  renameRecording: (file, title) => invoke("rename_recording", { file, title }),
  exportCsv: (file) => invoke("export_csv", { file }),
  deleteRecording: (file) => invoke("delete_recording", { file }),
  trimRecording: (file, fromMs, toMs) => invoke("trim_recording", { file, fromMs: Math.round(fromMs), toMs: Math.round(toMs) }),
  openFolder: (which) => invoke("open_folder", { which }),
  exportBundle: () => invoke("export_bundle"),
  appLog: (line) => invoke("app_log", { line }),
  readAppLog: () => invoke("read_app_log"),
  findUnits: (source, rts, trace) => invoke("find_units", { source, rts: rts ?? false, trace: trace ?? false }),
  setLogLang: (lang) => invoke("set_log_lang", { lang }),
  saveLogTable: (csv) => invoke("save_log_table", { csv }),
  saveCheck: (check, summary, data) => invoke("save_check", { check, summary, data }),
  getMeta: (file) => invoke("get_meta", { file }),
  setMeta: (file, meta) => invoke("set_meta", { file, meta }),
  listChecks: () => invoke("list_checks"),
  onSample: (cb) => listen<Sample>("sample", (e) => cb(e.payload)),
  onProgress: (cb) => listen<Progress>("progress", (e) => cb(e.payload)),
  onLiveEnded: (cb) => listen<LiveEnded>("live-ended", (e) => cb(e.payload)),
  onLink: (cb) => listen<LinkEvent>("link", (e) => cb(e.payload)),
};

export const inTauri = "__TAURI_INTERNALS__" in window;

export const backend: Backend = inTauri ? tauriBackend : mockBackend;

export function asUiError(e: unknown): UiError {
  if (e && typeof e === "object" && "kind" in e && "message" in e) return e as UiError;
  return { kind: "internal", message: String(e) };
}
