// Browser-only stand-in for the desktop backend, so the interface can be previewed without
// Tauri. Values move around the E50 idle of 2026-11-30. The desktop app never uses this.

import type { Backend, ConnectInfo, Progress, Sample } from "./api";

const FAST = ["rpm", "maf_b1", "coolant", "o2_b1", "o2_b2", "speed", "battery", "tps", "inj_b1", "inj_b2", "timing", "aac", "alpha_b1", "alpha_b2", "bits_13"];
const SLOW = ["learn_b1", "learn_b2", "bits_1e", "bits_1f", "bits_21", "reg_3B", "reg_3D", "reg_3E", "reg_3F", "reg_40", "reg_43", "reg_44", "reg_45", "reg_46", "reg_47"];
const UNITS: Record<string, string> = {
  rpm: "rpm", maf_b1: "V", coolant: "°C", o2_b1: "V", o2_b2: "V", speed: "km/h", battery: "V", tps: "V",
  inj_b1: "ms", inj_b2: "ms", timing: "raw", aac: "%", alpha_b1: "%", alpha_b2: "%", learn_b1: "%", learn_b2: "%",
  bits_13: "bits", bits_1e: "bits", bits_1f: "bits", bits_21: "bits",
};
const BITS: Record<string, { bit: number; meaning: string }[]> = {
  bits_13: [{ bit: 0, meaning: "closed_throttle" }, { bit: 2, meaning: "park_neutral?" }],
  bits_1e: [{ bit: 6, meaning: "fuel_pump?" }],
  bits_21: [{ bit: 6, meaning: "bank2_lean?" }],
};

const info: ConnectInfo = {
  source: "simulator",
  simulated: true,
  initByte: 0xef,
  partNumber: "23710-VE460",
  partHex: "00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 56 45 34 36 30",
  vehicle: "Nissan Elgrand E50",
  engine: "VG33E",
  params: [...FAST, ...SLOW].map((id) => ({
    id,
    unit: UNITS[id] ?? "raw",
    confirmed: id === "tps",
    fast: FAST.includes(id),
    bits: BITS[id] ?? [],
  })),
  missing: ["rpm_ref", "maf_b2", "iat"],
};

function values(t: number): Record<string, number> {
  const s = Math.sin, r = Math.round;
  const o2 = 0.44 + 0.37 * Math.sign(s(t * 2.1)) * Math.min(1, Math.abs(s(t * 2.1)) * 3);
  return {
    rpm: 12.5 * r((755 + 18 * s(t * 0.7) + 6 * s(t * 3.1)) / 12.5),
    maf_b1: 0.005 * r((1.36 + 0.02 * s(t)) / 0.005),
    coolant: 68 + (t > 40 ? 1 : 0),
    o2_b1: r(o2 * 100) / 100,
    o2_b2: r((0.31 + 0.02 * s(t * 0.3)) * 100) / 100,
    speed: 0,
    battery: 0.08 * r((14.1 + 0.08 * s(t * 1.3)) / 0.08),
    tps: 0.46,
    inj_b1: r((3.86 + 0.04 * s(t * 0.9)) * 100) / 100,
    inj_b2: r((4.18 + 0.03 * s(t * 0.8)) * 100) / 100,
    timing: 55 + r(2 * s(t * 0.5)),
    aac: 16.5,
    alpha_b1: 100 + r(4 * s(t * 2.1)),
    alpha_b2: 100,
    bits_13: 5,
    learn_b1: 96, learn_b2: 104, bits_1e: 64, bits_1f: 1, bits_21: 112,
    reg_3B: 20, reg_3D: 2, reg_3E: 2, reg_3F: 100, reg_40: 122, reg_43: 25, reg_44: 100, reg_45: 0, reg_46: 117, reg_47: 124,
  };
}

const sampleCbs = new Set<(s: Sample) => void>();
const progressCbs = new Set<(p: Progress) => void>();
let timer: number | undefined;
let start = 0;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const mockBackend: Backend = {
  async listPorts() {
    return [{ name: "COM3", description: "FT232R USB UART", ftdi: true }, { name: "COM1", description: null, ftdi: false }];
  },
  async connect() {
    const steps: Progress[] = [{ stage: "init", done: 0, total: 1 }, { stage: "partNumber", done: 0, total: 1 }];
    for (let i = 0; i <= 34; i += 2) steps.push({ stage: "probe", done: i, total: 34 });
    for (const p of steps) {
      progressCbs.forEach((cb) => cb(p));
      await sleep(40);
    }
    return info;
  },
  async readCodes() {
    await sleep(200);
    return [{ code: "21", starts: 9 }, { code: "34", starts: 1 }];
  },
  async startLive() {
    start = performance.now();
    timer = window.setInterval(() => {
      const t = (performance.now() - start) / 1000;
      sampleCbs.forEach((cb) => cb({ atMs: t * 1000, values: values(t), dropped: 0 }));
    }, 40);
  },
  async stopLive() {
    window.clearInterval(timer);
  },
  async disconnect() {
    window.clearInterval(timer);
  },
  async onSample(cb) {
    sampleCbs.add(cb);
    return () => sampleCbs.delete(cb);
  },
  async onProgress(cb) {
    progressCbs.add(cb);
    return () => progressCbs.delete(cb);
  },
  async onLiveError() {
    return () => {};
  },
};
