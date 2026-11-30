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

export interface ParamInfo {
  id: string;
  unit: string;
  confirmed: boolean;
  fast: boolean;
  bits: { bit: number; meaning: string }[];
}

export interface ConnectInfo {
  source: string;
  simulated: boolean;
  initByte: number;
  partNumber: string | null;
  partHex: string | null;
  vehicle: string;
  engine: string;
  params: ParamInfo[];
  missing: string[];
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

export interface Progress {
  stage: "init" | "partNumber" | "probe";
  done: number;
  total: number;
}

export interface UiError {
  kind: string;
  message: string;
}

export interface Backend {
  listPorts(): Promise<PortInfo[]>;
  connect(source: string): Promise<ConnectInfo>;
  readCodes(): Promise<FaultCode[]>;
  startLive(): Promise<void>;
  stopLive(): Promise<void>;
  disconnect(): Promise<void>;
  onSample(cb: (s: Sample) => void): Promise<UnlistenFn>;
  onProgress(cb: (p: Progress) => void): Promise<UnlistenFn>;
  onLiveError(cb: (e: UiError) => void): Promise<UnlistenFn>;
}

const tauriBackend: Backend = {
  listPorts: () => invoke("list_ports"),
  connect: (source) => invoke("connect", { source }),
  readCodes: () => invoke("read_codes"),
  startLive: () => invoke("start_live"),
  stopLive: () => invoke("stop_live_data"),
  disconnect: () => invoke("disconnect"),
  onSample: (cb) => listen<Sample>("sample", (e) => cb(e.payload)),
  onProgress: (cb) => listen<Progress>("progress", (e) => cb(e.payload)),
  onLiveError: (cb) => listen<UiError>("live-error", (e) => cb(e.payload)),
};

export const inTauri = "__TAURI_INTERNALS__" in window;

export const backend: Backend = inTauri ? tauriBackend : mockBackend;

export function asUiError(e: unknown): UiError {
  if (e && typeof e === "object" && "kind" in e && "message" in e) return e as UiError;
  return { kind: "internal", message: String(e) };
}
