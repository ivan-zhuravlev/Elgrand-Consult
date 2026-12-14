// Browser-only stand-in for the desktop backend, so the interface can be previewed without
// Tauri. Values move around the E50 idle of 2026-11-30. The desktop app never uses this.

import type { Backend, CheckRecord, ConnectInfo, FaultCode, LinkEvent, LogEvent, UnitProbe, RecordingMeta, LoadedRecording, Progress, RecordingInfo, Reference, Sample } from "./api";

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

const o2 = { kind: "switching" as const, lowMax: 0.3, highMin: 0.5 };
const REFS: Reference[] = [
  { param: "rpm", state: "idle", warm: true, expect: { kind: "range", min: 700, max: 800 }, unit: null, note: "selector_np", page: 138 },
  { param: "timing", state: "idle", warm: true, expect: { kind: "about", value: 15 }, unit: "°BTDC", note: "base_timing", page: 138 },
  { param: "maf_b1", state: "keyOn", warm: false, expect: { kind: "about", value: 0.3 }, unit: null, note: null, page: 142 },
  { param: "maf_b1", state: "idle", warm: false, expect: { kind: "about", value: 1.3 }, unit: null, note: null, page: 142 },
  { param: "maf_b1", state: "rpm2000", warm: false, expect: { kind: "about", value: 1.8 }, unit: null, note: null, page: 142 },
  { param: "tps", state: "keyOn", warm: false, expect: { kind: "about", value: 0.5 }, unit: null, note: "pedal_released", page: 142 },
  { param: "tps", state: "keyOn", warm: false, expect: { kind: "about", value: 4.4 }, unit: null, note: "pedal_floored", page: 142 },
  { param: "tps", state: "rpm2000", warm: false, expect: { kind: "about", value: 0.65 }, unit: null, note: null, page: 142 },
  { param: "o2_b1", state: "idle", warm: true, expect: o2, unit: null, note: null, page: 142 },
  { param: "o2_b1", state: "rpm2000", warm: true, expect: o2, unit: null, note: null, page: 142 },
  { param: "o2_b2", state: "idle", warm: true, expect: o2, unit: null, note: null, page: 142 },
  { param: "o2_b2", state: "rpm2000", warm: true, expect: o2, unit: null, note: null, page: 142 },
];

const AT_IDS: [string, string][] = [
  ["at_gear", "gear"], ["at_lever", "lever"], ["at_speed", "km/h"], ["at_vss_at", "km/h"], ["at_vss_mtr", "km/h"],
  ["at_rpm", "rpm"], ["at_tps", "V"], ["at_throttle", "%"], ["at_fluid", "V"], ["at_line_pressure", "%"],
  ["at_tcc", "%"], ["at_battery", "V"], ["at_multi1", "bits"], ["at_multi2", "bits"], ["at_multi3", "bits"],
];

const atInfo: ConnectInfo = {
  unit: "at",
  source: "simulator",
  simulated: true,
  simRecording: null,
  initByte: 0xea,
  partNumber: null,
  partHex: null,
  vehicle: "Nissan Elgrand E50",
  engine: "A/T",
  recognized: true,
  manual: "Nissan Elgrand E50 1997–2002, «Автонавигатор», 2014",
  params: AT_IDS.map(([id, unit]) => ({ id, unit, evidence: null, fast: true, bits: [], refs: [] })),
  missing: [],
  fromCache: false,
  traceFile: null,
};

const info: ConnectInfo = {
  unit: "engine",
  source: "simulator",
  simulated: true,
  initByte: 0xef,
  partNumber: "23710-VE460",
  partHex: "00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 56 45 34 36 30",
  vehicle: "Nissan Elgrand E50",
  engine: "VG33E",
  recognized: true,
  manual: "Nissan Elgrand E50 1997–2002, «Автонавигатор», 2014",
  params: [...FAST, ...SLOW].map((id) => ({
    id,
    unit: UNITS[id] ?? "raw",
    evidence: ["tps", "speed"].includes(id) ? ("car" as const) : ["rpm", "maf_b1", "o2_b1"].includes(id) ? ("manual" as const) : null,
    refs: REFS.filter((r) => r.param === id),
    fast: FAST.includes(id),
    regs: ["rpm", "maf_b1", "inj_b1", "inj_b2"].includes(id) ? 2 : 1,
    bits: BITS[id] ?? [],
  })),
  missing: ["rpm_ref", "maf_b2", "iat"],
  simRecording: null,
  fromCache: false,
  traceFile: null,
};

function values(t: number): Record<string, number> {
  const s = Math.sin, r = Math.round;
  const o2 = 0.44 + 0.37 * Math.sign(s(t * 2.1)) * Math.min(1, Math.abs(s(t * 2.1)) * 3);
  return {
    rpm: 12.5 * r((755 + 18 * s(t * 0.7) + 6 * s(t * 3.1)) / 12.5),
    maf_b1: 0.005 * r((1.36 + 0.02 * s(t)) / 0.005),
    coolant: 82,
    o2_b1: r(o2 * 100) / 100,
    o2_b2: r((0.31 + 0.02 * s(t * 0.3)) * 100) / 100,
    // ?drive: a launch every 30 s — stand for 8 s, then about 8 km/h per second up to 130.
    speed: DRIVE ? r(Math.min(130, Math.max(0, ((t % 30) - 8) * 8.3))) : 0,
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
    at_gear: 1, at_lever: 0x83, at_speed: 0, at_vss_at: 0, at_vss_mtr: 0, at_rpm: 768, at_tps: 0.46, at_throttle: 0,
    at_fluid: Math.round((0.8 - t / 600) * 100) / 100, at_line_pressure: 28.8, at_tcc: 0, at_battery: 13.92, at_multi1: 0, at_multi2: 0, at_multi3: 128,
    reg_3B: 20, reg_3D: 2, reg_3E: 2, reg_3F: 100, reg_40: 122, reg_43: 25, reg_44: 100, reg_45: 0, reg_46: 117, reg_47: 124,
  };
}

const sampleCbs = new Set<(s: Sample) => void>();
const DRIVE = typeof location !== "undefined" && new URLSearchParams(location.search).has("drive");
const linkCbs = new Set<(e: LinkEvent) => void>();
/// Preview of a lost link: open the page with ?glitch, the link drops 6 s into live data for 4 s.
let glitchTimers: number[] = [];
const progressCbs = new Set<(p: Progress) => void>();
let timer: number | undefined;
let start = 0;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// A 4-minute warm-up: coolant rising, a rev to 2500 rpm with a mark, idle again.
function mockRecording(file: string): LoadedRecording {
  // The 17-21 recording plays the part of "after repair": rev earlier, bank 2 O2 switching.
  const after = file.includes("17-21");
  const revFrom = after ? 50 : 120;
  const ids = [...FAST, ...SLOW];
  const series = ids.map((id) => ({ id, unit: UNITS[id] ?? "raw", t: [] as number[], v: [] as number[] }));
  const total = after ? 95_000 : 240_000;
  for (let ms = 0; ms <= total; ms += 100) {
    const t = ms / 1000;
    const v = values(t);
    const rev = t > revFrom && t < revFrom + 30 ? Math.min(1, (t - revFrom) / 4, (revFrom + 30 - t) / 4) : 0;
    if (after) {
      v.o2_b2 = Math.round((0.44 + 0.36 * Math.sign(Math.sin(t * 1.9 + 1))) * 100) / 100;
      v.alpha_b2 = 100 + Math.round(3 * Math.sin(t * 1.9));
    }
    v.rpm = 12.5 * Math.round((v.rpm + rev * 1250) / 12.5);
    v.maf_b1 = Math.round((v.maf_b1 + rev * 0.9) * 200) / 200;
    v.tps = Math.round((0.46 + rev * 0.5) * 50) / 50;
    v.bits_13 = rev > 0 ? 4 : 5;
    v.coolant = after ? Math.round(62 + Math.min(1, t / 95) * 12) : Math.round(Math.min(84, 62 + t / 4));
    v.inj_b1 = Math.round((v.inj_b1 - rev * 0.6) * 100) / 100;
    series.forEach((s) => {
      if (FAST.includes(s.id) || ms % 5000 === 0) {
        s.t.push(ms);
        s.v.push(v[s.id]);
      }
    });
  }
  return {
    file,
    startedAt: "2026-11-30T17:48:03+07:00",
    source: "COM3",
    simulated: false,
    vehicle: "Nissan Elgrand E50",
    engine: "VG33E",
    partNumber: "23710-VE460",
    durationMs: total,
    dropped: 2,
    cutOff: false,
    skippedLines: 0,
    series,
    marks: after
      ? [{ t: 51_000, text: "2500 об/мин" }]
      : [{ t: 121_000, text: "2500 об/мин" }, { t: 152_000, text: "снова ХХ" }],
    codes: [{ t: 200_000, codes: [{ code: "21", starts: 9 }, { code: "34", starts: 1 }] }],
  };
}

const metas = new Map<string, RecordingMeta>();
let mockCodes: FaultCode[] = [
  { code: "21", starts: 9 },
  { code: "34", starts: 1 },
];

const checks: CheckRecord[] = [
  { at: "2026-11-30T17:55:12+07:00", check: "timing", summary: "УОЗ: стробоскоп 15°, сырое 55", recording: null, data: { degrees: 15, raw: 55, rpm: 700 } },
];

// The preview's sample recording title and note follow the UI language (they are user text in the app).
const demoLang = () => (["en", "ja"].includes(document.documentElement.lang) ? document.documentElement.lang : "ru") as "ru" | "en" | "ja";
const DEMO_TITLE = { ru: "прогрев", en: "warm-up", ja: "暖機" };
const DEMO_NOTE = {
  ru: "Неровный ХХ после прогрева; заменили свечи 25.11.",
  en: "Rough idle once warm; spark plugs replaced on 25 Nov.",
  ja: "暖機後のアイドリングが不安定。11月25日にプラグ交換。",
};
const isDemo = (file: string) => Object.values(DEMO_TITLE).some((t) => file.includes(t));

let recordings: RecordingInfo[] = [
  { file: "2026-11-30 17-48 Elgrand E50 — прогрев.ecrec", title: "прогрев", startedAt: "2026-11-30T17:48:03+07:00", durationMs: 240_000, simulated: false, partNumber: "23710-VE460", sizeBytes: 812_000, cutOff: false, note: null, codes: ["21", "34"] },
  { file: "2026-11-30 17-21 Elgrand E50.ecrec", title: null, startedAt: "2026-11-30T17:21:40+07:00", durationMs: 95_000, simulated: false, partNumber: "23710-VE460", sizeBytes: 301_000, cutOff: true, note: null, codes: [] },
  { file: "2026-11-30 16-02 Elgrand E50 (simulator).ecrec", title: null, startedAt: "2026-11-30T16:02:11+07:00", durationMs: 30_000, simulated: true, partNumber: "23710-VE460", sizeBytes: 98_000, cutOff: false, note: null, codes: null },
];

// A day at the car, as the program log would have it (from a real session, times kept).
const ev = (at: string, kind: string, f: Record<string, unknown> = {}): LogEvent => ({ at: `2026-12-01T${at}+07:00`, kind, ...f });
const mockLog: LogEvent[] = [
  ev("11:14:37", "start", { version: "0.14.0", os: "windows x86_64" }),
  ev("11:22:44", "connect", { source: "COM3", simulated: false, unit: "engine" }),
  ev("11:22:49", "connected", { init: "EF", partNumber: "23710-VE460", vehicle: "Nissan Elgrand E50", engine: "VG33E", recognized: true, params: 30, missing: 3 }),
  ev("11:23:17", "liveStart", { recording: "2026-12-01 11-23 Elgrand E50.ecrec" }),
  ev("11:41:18", "clearCodes", { before: ["21", "34"] }),
  ev("11:41:19", "codesCleared", { after: [] }),
  ev("11:46:22", "recordingSaved", { file: "2026-12-01 11-23 Elgrand E50.ecrec", seconds: 1385, dropped: 0 }),
  ev("11:46:26", "disconnect"),
  ev("11:46:30", "connect", { source: "COM3", simulated: false, unit: "at" }),
  ev("11:46:32", "initHeard", { bytes: "" }),
  ev("11:46:32", "error", { code: "no-answer", message: "the ECU does not answer (ignition on? cable in the socket?)" }),
  ev("11:47:28", "connect", { source: "COM3", simulated: false, unit: "engine" }),
  ev("11:47:29", "connected", { init: "EF", partNumber: "23710-VE460", vehicle: "Nissan Elgrand E50", engine: "VG33E", recognized: true, params: 30, missing: 3, registersFromCache: true }),
  ev("11:48:27", "liveStart", { recording: "2026-12-01 11-48 Elgrand E50.ecrec" }),
  ev("11:53:38", "recordingSaved", { file: "2026-12-01 11-48 Elgrand E50.ecrec", seconds: 312, dropped: 0 }),
  ev("11:53:40", "disconnect"),
  ev("12:15:44", "start", { version: "0.14.0", os: "windows x86_64" }),
  ev("12:16:08", "bundle", { file: "Elgrand Consult 0.14.0 2026-12-01 12-16.zip", count: 6 }),
];

export const mockBackend: Backend = {
  async listPorts() {
    return [{ name: "COM3", description: "FT232R USB UART", ftdi: true }, { name: "COM1", description: null, ftdi: false }];
  },
  async connect(_source, opts) {
    const steps: Progress[] = [{ stage: "init", done: 0, total: 1 }, { stage: "partNumber", done: 0, total: 1 }];
    for (let i = 0; i <= 34; i += 2) steps.push({ stage: "probe", done: i, total: 34 });
    for (const p of steps) {
      progressCbs.forEach((cb) => cb(p));
      await sleep(40);
    }
    if (opts.unit === "at") return { ...atInfo, traceFile: opts.trace ? "2026-11-30 17-48-05 AT exchange.txt" : null };
    // Preview of a diesel unit: ?ecu=diesel.
    if (new URLSearchParams(location.search).get("ecu") === "diesel") {
      const regs = [0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08, 0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x11, 0x13, 0x14, 0x15, 0x16, 0x17, 0x1a, 0x1b, 0x1c, 0x1d, 0x1e, 0x1f, 0x21, 0x22, 0x23];
      return {
        ...info,
        partNumber: "23710-VE320",
        engine: "QD32ETi",
        recognized: false,
        diesel: true,
        missing: [],
        params: regs.map((r) => ({ id: `reg_${r.toString(16).toUpperCase().padStart(2, "0")}`, unit: "raw", fast: false, regs: 1, refs: [], evidence: null, bits: [] })),
        simRecording: opts.simRecording,
        traceFile: null,
      };
    }
    // Preview of an engine without a profile: open the page with ?ecu=other.
    if (new URLSearchParams(location.search).get("ecu") === "other") {
      const pn = "23710-00000";
      const known = opts.vg33eParts?.includes(pn) ?? false;
      const vq = !known && (opts.vq35deParts?.includes(pn) ?? false);
      return {
        ...info,
        partNumber: pn,
        vehicle: known || vq ? info.vehicle : "Nissan",
        engine: known ? "VG33E" : vq ? "VQ35DE" : "",
        recognized: known,
        params: known ? info.params : info.params.filter((p) => !p.id.startsWith("reg_")).map((p) => ({ ...p, refs: [], evidence: null, bits: [] })),
        simRecording: opts.simRecording,
        traceFile: null,
      };
    }
    return { ...info, simRecording: opts.simRecording, traceFile: opts.trace ? "2026-11-30 17-48-05 engine exchange.txt" : null };
  },
  async readCodes() {
    await sleep(200);
    return mockCodes;
  },
  async clearCodes() {
    await sleep(400);
    const before = mockCodes;
    mockCodes = [];
    checks.unshift({ at: new Date().toISOString(), check: "clearCodes", summary: "", recording: null, data: { before } });
    return { before, after: mockCodes };
  },
  async startLive(record) {
    start = performance.now();
    let down = false;
    timer = window.setInterval(() => {
      if (down) return;
      const t = (performance.now() - start) / 1000;
      const v = values(t);
      // ?ecu=diesel: made-up bytes for the raw registers (no real diesel data exists).
      if (new URLSearchParams(location.search).get("ecu") === "diesel") {
        for (let r = 0; r < 0x24; r++) v[`reg_${r.toString(16).toUpperCase().padStart(2, "0")}`] = (r * 37 + Math.round(8 * Math.sin(t + r))) & 0xff;
      }
      sampleCbs.forEach((cb) => cb({ atMs: t * 1000, values: v, dropped: 0 }));
    }, 40);
    if (new URLSearchParams(location.search).has("glitch")) {
      glitchTimers = [
        window.setTimeout(() => {
          down = true;
          linkCbs.forEach((cb) => cb({ state: "lost", error: { kind: "timeout", message: "timeout waiting for a frame" }, seconds: null }));
        }, 6000),
        window.setTimeout(() => {
          down = false;
          linkCbs.forEach((cb) => cb({ state: "restored", error: null, seconds: 4.2 }));
        }, 10_200),
      ];
    }
    return record ? "2026-11-30 20-15 Elgrand E50 (simulator).ecrec" : null;
  },
  async stopLive() {
    window.clearInterval(timer);
    glitchTimers.forEach((x) => window.clearTimeout(x));
    return "2026-11-30 20-15 Elgrand E50 (simulator).ecrec";
  },
  async addMark() {
    return performance.now() - start;
  },
  async disconnect() {
    window.clearInterval(timer);
    return null;
  },
  async listRecordings() {
    const t = DEMO_TITLE[demoLang()];
    return recordings.map((r) => (r.title === DEMO_TITLE.ru ? { ...r, title: t, file: r.file.replace(DEMO_TITLE.ru, t), note: DEMO_NOTE[demoLang()] } : r));
  },
  async loadRecording(file) {
    await sleep(150);
    return mockRecording(file);
  },
  async renameRecording(file, title) {
    const base = file.replace(/\.ecrec$/, "").split(" — ")[0];
    const name = title.trim() ? `${base} — ${title.trim()}.ecrec` : `${base}.ecrec`;
    recordings = recordings.map((r) => (r.file === file ? { ...r, file: name, title: title.trim() || null } : r));
    return name;
  },
  async deleteRecording(file) {
    recordings = recordings.filter((r) => r.file !== file);
  },
  async trimRecording() {
    await sleep(200);
  },
  async exportCsv(file) {
    return file.replace(/\.ecrec$/, ".csv");
  },
  async openFolder() {},
  async exportBundle() {
    await sleep(500);
    return "Elgrand Consult 0.13.1 2026-12-01 15-04.zip";
  },
  async appLog() {},
  async findUnits() {
    for (let i = 0; i <= 5; i++) {
      progressCbs.forEach((cb) => cb({ stage: "find", done: i, total: 5 }));
      await sleep(350);
    }
    return [
      { init: "EA", unit: "at", answered: false, heard: "" },
      { init: "E4", unit: "hicas", answered: false, heard: "" },
      { init: "DF", unit: "aircon", answered: false, heard: "" },
      { init: "ED", unit: "engine1996", answered: false, heard: "" },
      { init: "EF", unit: "engine", answered: true, heard: "" },
    ] satisfies UnitProbe[];
  },
  async readAppLog() {
    return mockLog;
  },
  async setLogLang() {},
  async saveLogTable() {
    await sleep(200);
    return "program log (table).csv";
  },
  async saveCheck(check, summary, data) {
    checks.unshift({ at: new Date().toISOString(), check, summary, recording: null, data: data as Record<string, unknown> });
  },
  async listChecks() {
    return checks;
  },
  async getMeta(file) {
    return metas.get(file) ?? (isDemo(file) ? { note: DEMO_NOTE[demoLang()] } : {});
  },
  async setMeta(file, meta) {
    metas.set(file, meta);
  },
  async onSample(cb) {
    sampleCbs.add(cb);
    return () => sampleCbs.delete(cb);
  },
  async onProgress(cb) {
    progressCbs.add(cb);
    return () => progressCbs.delete(cb);
  },
  async onLiveEnded() {
    return () => {};
  },
  async onLink(cb) {
    linkCbs.add(cb);
    return () => linkCbs.delete(cb);
  },
};
