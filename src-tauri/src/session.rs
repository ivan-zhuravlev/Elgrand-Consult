//! Connection state, live data with recording, and the commands the UI calls.

use std::collections::{BTreeMap, BTreeSet};
use std::fs::{self, File};
use std::io::{BufWriter, Write};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread::JoinHandle;
use std::time::{Duration, Instant};

use chrono::Local;
use consult::ecu::MAX_REGISTERS;
use consult::profile::{for_part_number, Evidence, Profile, Reference};
use consult::session_file::{self, CodeRec, Header, ParamDef, Writer};
use consult::trace::TraceLink;
use consult::{live, Ecu, Link, Pace, Param, Plan};
use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, State};

use crate::files::{self, RECORDINGS_DIR, TRACES_DIR};
use crate::links::{DemoLink, SerialLink};

pub const SIMULATOR: &str = "simulator";
const APP_VERSION: &str = env!("CARGO_PKG_VERSION");

type BoxLink = Box<dyn Link + Send>;

struct Session {
    ecu: Ecu<BoxLink>,
    profile: Profile,
    params: Vec<Param>,
    source: String,
    simulated: bool,
    part_number: Option<String>,
    part_hex: Option<String>,
    init_byte: u8,
    /// The A/T unit (its init byte differs).
    at: bool,
    /// Params in the fast list: the profile's, or the user's choice (advanced section).
    fast: Vec<String>,
    /// The cable's RTS line raised (advanced section experiment); kept for link restore.
    rts: bool,
}

impl Session {
    fn plan(&self) -> Plan {
        let fast: Vec<&str> = self.fast.iter().map(String::as_str).collect();
        Plan::new(&self.params, &fast)
    }
}

enum Conn {
    None,
    Ready(Box<Session>),
    Live {
        stop: Arc<AtomicBool>,
        join: JoinHandle<Box<Session>>,
    },
}

/// The recording in progress. Lives outside the streaming thread so reading fault codes
/// (which pauses streaming) and marks go into the same file.
struct Recorder {
    writer: Writer<BufWriter<File>>,
    start: Instant,
    file: String,
    dropped: u64,
    path: PathBuf,
    /// Codes read during the recording, for the search in Recordings.
    codes_seen: BTreeSet<String>,
}

type SharedRecorder = Arc<Mutex<Option<Recorder>>>;

pub struct AppState {
    conn: Mutex<Conn>,
    rec: SharedRecorder,
}

impl Default for AppState {
    fn default() -> Self {
        AppState {
            conn: Mutex::new(Conn::None),
            rec: Arc::new(Mutex::new(None)),
        }
    }
}

/// An error the UI can translate by `kind`.
#[derive(Debug, Clone, Serialize)]
pub struct UiError {
    kind: &'static str,
    message: String,
}

impl From<consult::Error> for UiError {
    fn from(e: consult::Error) -> Self {
        let error = UiError {
            kind: e.kind(),
            message: e.to_string(),
        };
        crate::applog::event(
            "error",
            serde_json::json!({ "code": error.kind, "message": error.message }),
        );
        error
    }
}

pub fn ui_error(kind: &'static str, message: impl Into<String>) -> UiError {
    let error = UiError {
        kind,
        message: message.into(),
    };
    crate::applog::event(
        "error",
        serde_json::json!({ "code": error.kind, "message": error.message }),
    );
    error
}

pub type CmdResult<T> = Result<T, UiError>;

fn lock<T>(m: &Mutex<T>) -> CmdResult<std::sync::MutexGuard<'_, T>> {
    m.lock().map_err(|_| ui_error("internal", "state lock"))
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PortInfo {
    name: String,
    description: Option<String>,
    ftdi: bool,
}

#[tauri::command]
pub fn list_ports() -> Vec<PortInfo> {
    let mut ports: Vec<PortInfo> = serialport::available_ports()
        .unwrap_or_default()
        .into_iter()
        .map(|p| match p.port_type {
            serialport::SerialPortType::UsbPort(u) => PortInfo {
                name: p.port_name,
                description: u.product.or(u.manufacturer),
                ftdi: u.vid == 0x0403 && u.pid == 0x6001,
            },
            _ => PortInfo {
                name: p.port_name,
                description: None,
                ftdi: false,
            },
        })
        .collect();
    ports.sort_by_key(|p| !p.ftdi);
    ports
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BitInfo {
    bit: u8,
    meaning: &'static str,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ParamInfo {
    id: String,
    unit: &'static str,
    evidence: Option<Evidence>,
    fast: bool,
    /// Registers it takes in a list (the fast list holds at most 20).
    regs: usize,
    bits: Vec<BitInfo>,
    refs: Vec<Reference>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ConnectInfo {
    unit: &'static str,
    source: String,
    simulated: bool,
    sim_recording: Option<String>,
    init_byte: u8,
    part_number: Option<String>,
    part_hex: Option<String>,
    vehicle: &'static str,
    engine: &'static str,
    /// False for an engine ECU the program has no profile for: no reference values are shown.
    recognized: bool,
    /// A diesel E50 unit: registers are shown raw, codes from the QD32ETi table.
    diesel: bool,
    manual: &'static str,
    params: Vec<ParamInfo>,
    missing: Vec<String>,
    /// Registers came from the cache for this part number (no full check).
    from_cache: bool,
    trace_file: Option<String>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct Progress {
    stage: &'static str,
    done: usize,
    total: usize,
}

fn stop_thread(conn: &mut Conn) -> bool {
    // Only a running stream is taken out: a connection that is just open stays as it is.
    if !matches!(conn, Conn::Live { .. }) {
        return false;
    }
    if let Conn::Live { stop, join } = std::mem::replace(conn, Conn::None) {
        stop.store(true, Ordering::Relaxed);
        if let Ok(session) = join.join() {
            *conn = Conn::Ready(session);
        }
        return true;
    }
    false
}

/// Ends the recording in progress; returns its file name.
fn finish_recording(rec: &SharedRecorder) -> Option<String> {
    let r = rec.lock().ok()?.take()?;
    let _ = r.writer.end(r.start.elapsed(), r.dropped);
    files::store_codes_seen(&r.path, r.codes_seen.into_iter().collect());
    crate::applog::event(
        "recordingSaved",
        serde_json::json!({ "file": r.file, "seconds": r.start.elapsed().as_secs_f64().round(), "dropped": r.dropped }),
    );
    Some(r.file)
}

/// Wraps `link` so that every byte goes to a new file in the exchange logs folder. The name has
/// the time to the second and what is being done, so two logs never share a file.
fn open_trace(app: &AppHandle, link: BoxLink, what: &str, rts: bool) -> CmdResult<(BoxLink, String)> {
    let name = format!("{} {what} exchange.txt", Local::now().format("%Y-%m-%d %H-%M-%S"));
    let path = files::app_dir(app, TRACES_DIR)?.join(&name);
    let file = File::create(&path).map_err(|e| ui_error("files", e.to_string()))?;
    let mut out = BufWriter::new(file);
    if rts {
        let _ = writeln!(out, "# cable RTS line: on");
    }
    Ok((Box::new(TraceLink::new(link, out)), name))
}

/// Supported registers for each ECU part number, so later connections skip the full check.
fn cache_path(app: &AppHandle) -> Option<PathBuf> {
    let dir = app.path().app_data_dir().ok()?;
    fs::create_dir_all(&dir).ok()?;
    Some(dir.join("registers.json"))
}

fn cache_load(app: &AppHandle) -> BTreeMap<String, Vec<u8>> {
    cache_path(app)
        .and_then(|p| fs::read_to_string(p).ok())
        .and_then(|t| serde_json::from_str(&t).ok())
        .unwrap_or_default()
}

fn cache_store(app: &AppHandle, part_number: &str, regs: &BTreeSet<u8>) {
    let mut cache = cache_load(app);
    cache.insert(part_number.to_owned(), regs.iter().copied().collect());
    if let (Some(path), Ok(text)) = (cache_path(app), serde_json::to_string_pretty(&cache)) {
        let _ = fs::write(path, text);
    }
}

/// Every register of the profile, one at a time.
fn probe_all(
    ecu: &mut Ecu<BoxLink>,
    regs: &BTreeSet<u8>,
    progress: &dyn Fn(&'static str, usize, usize),
) -> CmdResult<BTreeSet<u8>> {
    let mut supported = BTreeSet::new();
    for (i, &reg) in regs.iter().enumerate() {
        progress("probe", i, regs.len());
        if ecu.supports(reg)? {
            supported.insert(reg);
        }
    }
    progress("probe", regs.len(), regs.len());
    Ok(supported)
}

/// Checks cached registers in lists of up to 20: a few requests instead of one per register.
fn check_cached(
    ecu: &mut Ecu<BoxLink>,
    cached: &BTreeSet<u8>,
    progress: &dyn Fn(&'static str, usize, usize),
) -> CmdResult<bool> {
    let regs: Vec<u8> = cached.iter().copied().collect();
    let chunks: Vec<&[u8]> = regs.chunks(MAX_REGISTERS).collect();
    for (i, chunk) in chunks.iter().enumerate() {
        progress("check", i, chunks.len());
        match ecu.stream(chunk) {
            Ok(mut s) => {
                s.next_frame()?;
                s.stop()?;
            }
            Err(consult::Error::Unsupported(_)) => return Ok(false),
            Err(e) => return Err(e.into()),
        }
    }
    progress("check", chunks.len(), chunks.len());
    Ok(true)
}

/// Units the finder knows from published Consult I tables, with the init byte of each.
/// Only these are tried: any other byte could be a command for a unit that is already
/// initialised (`C1` clears codes, for one), so the app never sweeps through all bytes.
/// Sources: docs/protocol.md (EF, ED, EA) and the PLMS register table (E4 S-HICAS, DF A/C).
pub const KNOWN_UNITS: [(u8, &str); 5] = [
    (consult::ecu::cmd::INIT_AT, "at"),
    (0xE4, "hicas"),
    (0xDF, "aircon"),
    (consult::ecu::cmd::INIT_ENGINE_1996, "engine1996"),
    (consult::ecu::cmd::INIT_ENGINE, "engine"),
];

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UnitProbe {
    init: String,
    unit: &'static str,
    answered: bool,
    /// Bytes that came back when the expected answer did not.
    heard: String,
}

/// Probes each known init byte on the port and reports who answered. Only init sequences and
/// the stop byte are sent, as when connecting. Any open connection is closed first.
pub fn probe_units<L: consult::link::Link>(
    ecu: &mut Ecu<L>,
    mut progress: impl FnMut(usize, usize),
) -> Vec<UnitProbe> {
    let mut out = Vec::new();
    for (i, (init, unit)) in KNOWN_UNITS.iter().enumerate() {
        progress(i, KNOWN_UNITS.len());
        let answered = ecu.connect_unit(&[*init]).is_ok();
        let heard = if answered {
            String::new()
        } else {
            ecu.init_heard()
                .iter()
                .map(|b| format!("{b:02X}"))
                .collect::<Vec<_>>()
                .join(" ")
        };
        out.push(UnitProbe {
            init: format!("{init:02X}"),
            unit,
            answered,
            heard,
        });
    }
    progress(KNOWN_UNITS.len(), KNOWN_UNITS.len());
    out
}

#[tauri::command]
pub async fn find_units(
    app: AppHandle,
    state: State<'_, AppState>,
    source: String,
    rts: Option<bool>,
    trace: Option<bool>,
) -> CmdResult<Vec<UnitProbe>> {
    let rts = rts.unwrap_or(false);
    let mut conn = lock(&state.conn)?;
    stop_thread(&mut conn);
    finish_recording(&state.rec);
    *conn = Conn::None;
    let mut link: BoxLink = if source == SIMULATOR {
        Box::new(DemoLink::new(None))
    } else {
        Box::new(SerialLink::open(&source, rts).map_err(|e| ui_error("port", format!("{source}: {e}")))?)
    };
    if trace.unwrap_or(false) {
        link = open_trace(&app, link, "units", rts && source != SIMULATOR)?.0;
    }
    let mut ecu = Ecu::new(link);
    let found = probe_units(&mut ecu, |done, total| {
        let _ = app.emit(
            "progress",
            Progress {
                stage: "find",
                done,
                total,
            },
        );
    });
    crate::applog::event(
        "unitsFound",
        serde_json::json!({
            "source": source,
            "simulated": source == SIMULATOR,
            "rts": rts,
            "answered": found.iter().filter(|u| u.answered).map(|u| u.unit).collect::<Vec<_>>(),
            "silent": found.iter().filter(|u| !u.answered).map(|u| u.unit).collect::<Vec<_>>(),
            "heard": found
                .iter()
                .filter(|u| !u.answered && !u.heard.is_empty())
                .map(|u| serde_json::json!({ "unit": u.unit, "bytes": u.heard }))
                .collect::<Vec<_>>(),
        }),
    );
    Ok(found)
}

#[tauri::command]
// Tauri passes the UI's options as separate arguments.
#[allow(clippy::too_many_arguments)]
pub async fn connect(
    app: AppHandle,
    state: State<'_, AppState>,
    source: String,
    unit: Option<String>,
    sim_recording: Option<String>,
    full_check: bool,
    trace: bool,
    vg33e_parts: Option<Vec<String>>,
    vq35de_parts: Option<Vec<String>>,
    extra_regs: Option<Vec<u8>>,
    rts: Option<bool>,
) -> CmdResult<ConnectInfo> {
    let at = unit.as_deref() == Some("at");
    let rts = rts.unwrap_or(false);
    crate::applog::event(
        "connect",
        serde_json::json!({
            "source": source,
            "simulated": source == SIMULATOR,
            "unit": if at { "at" } else { "engine" },
            "fullCheck": full_check,
            "trace": trace,
            "rts": rts,
        }),
    );
    let mut conn = lock(&state.conn)?;
    stop_thread(&mut conn);
    finish_recording(&state.rec);
    *conn = Conn::None;

    let simulated = source == SIMULATOR;
    let mut link: BoxLink = if simulated && at {
        Box::new(DemoLink::at())
    } else if simulated {
        let rec = match &sim_recording {
            Some(file) => {
                let s = files::simulator_source(&app, file)?;
                Some(s.to_recording(&consult::profile::elgrand_e50().params))
            }
            None => None,
        };
        Box::new(DemoLink::new(rec))
    } else {
        Box::new(SerialLink::open(&source, rts).map_err(|e| ui_error("port", format!("{source}: {e}")))?)
    };
    let mut trace_file = None;
    if trace {
        let (traced, name) = open_trace(&app, link, if at { "AT" } else { "engine" }, rts && !simulated)?;
        link = traced;
        trace_file = Some(name);
    }
    let progress = |stage: &'static str, done: usize, total: usize| {
        let _ = app.emit("progress", Progress { stage, done, total });
    };

    let mut ecu = Ecu::new(link);
    progress("init", 0, 1);
    let init = if at {
        ecu.connect_unit(&[consult::ecu::cmd::INIT_AT])
    } else {
        ecu.connect()
    };
    let init_byte = match init {
        Ok(b) => b,
        Err(e) => {
            // Silence and a wrong reply need different fixes, so record which it was.
            let heard = ecu.init_heard();
            let bytes = heard
                .iter()
                .map(|b| format!("{b:02X}"))
                .collect::<Vec<_>>()
                .join(" ");
            crate::applog::event("initHeard", serde_json::json!({ "bytes": bytes }));
            return Err(e.into());
        }
    };
    // The A/T ECU's part number command is not documented reliably, so it is not asked.
    let part = if at {
        None
    } else {
        progress("partNumber", 0, 1);
        ecu.part_number().ok()
    };
    let part_number = part.as_ref().and_then(|p| p.text());
    let profile = if at {
        consult::profile::elgrand_e50_at()
    } else {
        for_part_number(
            part_number.as_deref(),
            &vg33e_parts.unwrap_or_default(),
            &vq35de_parts.unwrap_or_default(),
        )
    };

    let all: BTreeSet<u8> = profile
        .params
        .iter()
        .flat_map(|p| p.regs.iter().copied())
        .collect();
    // Registers the user added in the advanced section, shown as raw bytes. Read only (`5A`);
    // `F0` and `FF` are left out, as they are also the start command and the frame byte.
    let extras: BTreeSet<u8> = extra_regs
        .unwrap_or_default()
        .into_iter()
        .filter(|r| !all.contains(r) && *r != cmd_start() && *r != 0xFF)
        .take(20)
        .collect();
    let cache_key = part_number.as_ref().filter(|_| !simulated);
    let cached = cache_key
        .and_then(|k| cache_load(&app).remove(k))
        .filter(|_| !full_check);
    let mut from_cache = false;
    let supported = match cached {
        Some(regs) => {
            let regs: BTreeSet<u8> = regs.into_iter().filter(|r| all.contains(r)).collect();
            if check_cached(&mut ecu, &regs, &progress)? {
                from_cache = true;
                regs
            } else {
                probe_all(&mut ecu, &all, &progress)?
            }
        }
        None => probe_all(&mut ecu, &all, &progress)?,
    };
    if let (Some(key), false) = (cache_key, from_cache) {
        cache_store(&app, key, &supported);
    }
    // The user's registers are probed every time (few, and the cache only keeps the profile's).
    let mut supported = supported;
    if !extras.is_empty() {
        supported.extend(probe_all(&mut ecu, &extras, &progress)?);
    }

    let (params, missing): (Vec<Param>, Vec<Param>) = profile
        .params
        .iter()
        .cloned()
        .chain(extras.iter().map(|&r| Param::raw(r)))
        .partition(|p| p.regs.iter().all(|r| supported.contains(r)));
    let info = ConnectInfo {
        unit: if at { "at" } else { "engine" },
        source: source.clone(),
        simulated,
        sim_recording,
        init_byte,
        part_hex: part.as_ref().map(|p| p.hex()),
        part_number: part_number.clone(),
        vehicle: profile.vehicle,
        engine: profile.engine,
        recognized: ![
            consult::profile::GENERIC_ENGINE,
            consult::profile::DIESEL_ENGINE,
            consult::profile::VQ35DE_ENGINE,
        ]
        .contains(&profile.id),
        diesel: profile.id == consult::profile::DIESEL_ENGINE,
        manual: consult::profile::E50_MANUAL,
        params: params
            .iter()
            .map(|p| ParamInfo {
                id: p.id.clone(),
                unit: p.unit,
                evidence: profile.evidence(&p.id),
                refs: profile.references_for(&p.id).copied().collect(),
                fast: profile.fast.contains(&p.id.as_str()),
                regs: p.regs.len(),
                bits: profile
                    .bits
                    .iter()
                    .filter(|(id, _, _)| *id == p.id)
                    .map(|&(_, bit, meaning)| BitInfo { bit, meaning })
                    .collect(),
            })
            .collect(),
        missing: missing.into_iter().map(|p| p.id).collect(),
        from_cache,
        trace_file,
    };
    crate::applog::event(
        "connected",
        serde_json::json!({
            "init": format!("{:02X}", info.init_byte),
            "partNumber": info.part_number.as_deref().unwrap_or("?"),
            "vehicle": info.vehicle,
            "engine": info.engine,
            "recognized": info.recognized,
            "params": info.params.len(),
            "missing": info.missing.len(),
            "registersFromCache": info.from_cache,
            "pacedInit": ecu.paced_init(),
        }),
    );
    *conn = Conn::Ready(Box::new(Session {
        ecu,
        params,
        source,
        simulated,
        part_number,
        part_hex: part.as_ref().map(|p| p.hex()),
        init_byte,
        at,
        fast: profile.fast.iter().map(|s| s.to_string()).collect(),
        rts,
        profile,
    }));
    Ok(info)
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct SampleEvent {
    at_ms: u64,
    values: BTreeMap<String, f64>,
    dropped: u64,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct LiveEnded {
    error: Option<UiError>,
    file: Option<String>,
}

fn open_recorder(app: &AppHandle, s: &Session, plan: &Plan) -> CmdResult<Recorder> {
    let now = Local::now();
    let vehicle_short = s
        .profile
        .vehicle
        .strip_prefix("Nissan ")
        .unwrap_or(s.profile.vehicle);
    let base = session_file::file_name(
        &now.format("%Y-%m-%d").to_string(),
        &now.format("%H-%M").to_string(),
        vehicle_short,
        s.simulated.then_some("simulator"),
    );
    let dir = files::app_dir(app, RECORDINGS_DIR)?;
    // Two recordings in the same minute get " (2)", " (3)"… before the extension.
    let mut file = base.clone();
    let mut n = 2;
    while dir.join(&file).exists() {
        let stem = base.trim_end_matches(&format!(".{}", session_file::EXTENSION));
        file = format!("{stem} ({n}).{}", session_file::EXTENSION);
        n += 1;
    }
    let out = File::create(dir.join(&file)).map_err(|e| ui_error("files", e.to_string()))?;
    let header = Header {
        format: session_file::FORMAT.into(),
        version: session_file::VERSION,
        app: format!("Elgrand Consult {APP_VERSION}"),
        started_at: now.to_rfc3339_opts(chrono::SecondsFormat::Secs, false),
        source: s.source.clone(),
        simulated: s.simulated,
        vehicle: s.profile.vehicle.into(),
        engine: s.profile.engine.into(),
        profile: s.profile.id.into(),
        part_number: s.part_number.clone(),
        part_hex: s.part_hex.clone(),
        init_byte: s.init_byte,
        params: s.params.iter().map(ParamDef::from).collect(),
        lists: plan
            .lists()
            .map(|l| l.params.iter().map(|p| p.id.clone()).collect())
            .collect(),
    };
    let writer = Writer::new(BufWriter::new(out), header).map_err(|e| ui_error("files", e.to_string()))?;
    Ok(Recorder {
        writer,
        start: Instant::now(),
        path: dir.join(&file),
        file,
        dropped: 0,
        codes_seen: BTreeSet::new(),
    })
}

/// How long the app keeps trying to get a lost link back before it ends live data.
const RESTORE_FOR: Duration = Duration::from_secs(60);

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct LinkEvent {
    /// "lost", "restored" or "gaveUp".
    state: &'static str,
    error: Option<UiError>,
    /// Seconds without a link, once restored.
    seconds: Option<f64>,
}

/// Puts a system mark into the recording in progress, if any.
fn system_mark(rec: &SharedRecorder, text: &str) {
    if let Ok(mut guard) = rec.lock() {
        if let Some(r) = guard.as_mut() {
            let _ = r.writer.mark(r.start.elapsed(), text);
        }
    }
}

/// Errors after which the same unit is probably still there: a loose contact, a cable pulled for a
/// moment, a burst of noise. Anything else ends live data as before.
fn link_error_kind(kind: &str) -> bool {
    matches!(kind, "timeout" | "io" | "echo" | "integrity" | "no-answer")
}

/// Waits for the unit to answer again: init on the open port, and if the port itself is gone
/// (USB pulled out), opens it again. The part number must match, so another unit is never
/// taken for this one. Returns false if time ran out or the user stopped live data.
fn restore_link(session: &mut Session, stop: &AtomicBool, limit: Duration) -> bool {
    let started = Instant::now();
    while started.elapsed() < limit {
        for _ in 0..10 {
            if stop.load(Ordering::Relaxed) {
                return false;
            }
            std::thread::sleep(Duration::from_millis(100));
        }
        let attempt = |ecu: &mut Ecu<BoxLink>, at: bool| {
            if at {
                ecu.connect_unit(&[consult::ecu::cmd::INIT_AT])
            } else {
                ecu.connect()
            }
        };
        // A unit that only lost a few bytes is still initialised and answers commands, not init:
        // ask for the part number first (engine unit), then fall back to a fresh init.
        if !session.at {
            // A garbled answer here (frames still on the wire) just leads to the init below.
            if session
                .ecu
                .part_number()
                .is_ok_and(|pn| pn.text() == session.part_number)
            {
                return true;
            }
        }
        let mut result = attempt(&mut session.ecu, session.at);
        if matches!(&result, Err(e) if e.kind() == "io") && !session.simulated {
            // The exchange log, if it was on, stops here: the new port is opened without it.
            match SerialLink::open(&session.source, session.rts) {
                Ok(link) => {
                    session.ecu = Ecu::new(Box::new(link));
                    result = attempt(&mut session.ecu, session.at);
                }
                Err(_) => continue,
            }
        }
        if result.is_err() {
            continue;
        }
        if !session.at {
            match session.ecu.part_number() {
                Ok(pn) if pn.text() == session.part_number => {}
                // Another unit answered: do not mix its data into this recording.
                Ok(_) => return false,
                Err(_) => continue,
            }
        }
        return true;
    }
    false
}

const fn cmd_start() -> u8 {
    consult::ecu::cmd::START
}

fn spawn_live(app: AppHandle, mut session: Box<Session>, rec: SharedRecorder) -> Conn {
    let stop = Arc::new(AtomicBool::new(false));
    let stop_flag = Arc::clone(&stop);
    let join = std::thread::spawn(move || {
        let plan = session.plan();
        loop {
            let result = live::run(&mut session.ecu, &plan, Pace::default(), |s| {
                if let Ok(mut guard) = rec.lock() {
                    if let Some(r) = guard.as_mut() {
                        let ids: Vec<String> = s.values.iter().map(|(id, _)| id.clone()).collect();
                        if let Some(l) = r.writer.list_index(&ids) {
                            let _ = r.writer.frame(r.start.elapsed(), l, &s.frame);
                        }
                        r.dropped = s.dropped;
                    }
                }
                let _ = app.emit(
                    "sample",
                    SampleEvent {
                        at_ms: u64::try_from(s.at.as_millis()).unwrap_or(u64::MAX),
                        values: s.values.iter().cloned().collect(),
                        dropped: s.dropped,
                    },
                );
                !stop_flag.load(Ordering::Relaxed)
            });
            let Err(e) = result else { break };
            if stop_flag.load(Ordering::Relaxed) {
                break;
            }
            let error: UiError = e.into();
            if link_error_kind(error.kind) {
                let lost = Instant::now();
                system_mark(&rec, "link lost");
                crate::applog::event("linkLost", serde_json::json!({ "code": error.kind }));
                let _ = app.emit(
                    "link",
                    LinkEvent {
                        state: "lost",
                        error: Some(error.clone()),
                        seconds: None,
                    },
                );
                if restore_link(&mut session, &stop_flag, RESTORE_FOR) {
                    let seconds = (lost.elapsed().as_secs_f64() * 10.0).round() / 10.0;
                    system_mark(&rec, "link restored");
                    crate::applog::event("linkRestored", serde_json::json!({ "seconds": seconds }));
                    let _ = app.emit(
                        "link",
                        LinkEvent {
                            state: "restored",
                            error: None,
                            seconds: Some(seconds),
                        },
                    );
                    continue;
                }
                if stop_flag.load(Ordering::Relaxed) {
                    break;
                }
                crate::applog::event(
                    "linkGaveUp",
                    serde_json::json!({ "seconds": RESTORE_FOR.as_secs() }),
                );
                let _ = app.emit(
                    "link",
                    LinkEvent {
                        state: "gaveUp",
                        error: None,
                        seconds: None,
                    },
                );
            }
            let file = finish_recording(&rec);
            let _ = app.emit(
                "live-ended",
                LiveEnded {
                    error: Some(error),
                    file,
                },
            );
            break;
        }
        session
    });
    Conn::Live { stop, join }
}

#[tauri::command]
pub async fn start_live(
    app: AppHandle,
    state: State<'_, AppState>,
    record: bool,
    fast: Option<Vec<String>>,
) -> CmdResult<Option<String>> {
    let mut conn = lock(&state.conn)?;
    if matches!(*conn, Conn::Live { .. }) {
        return Ok(None);
    }
    let Conn::Ready(mut session) = std::mem::replace(&mut *conn, Conn::None) else {
        return Err(ui_error("not-connected", "not connected"));
    };
    // The user's fast list (advanced section): only params this unit gives; empty = the default.
    session.fast = match fast {
        Some(ids) if ids.iter().any(|id| session.params.iter().any(|p| &p.id == id)) => ids
            .into_iter()
            .filter(|id| session.params.iter().any(|p| &p.id == id))
            .collect(),
        _ => session.profile.fast.iter().map(|s| s.to_string()).collect(),
    };
    let mut file = None;
    if record {
        let plan = session.plan();
        match open_recorder(&app, &session, &plan) {
            Ok(r) => {
                file = Some(r.file.clone());
                *lock(&state.rec)? = Some(r);
            }
            Err(e) => {
                *conn = Conn::Ready(session);
                return Err(e);
            }
        }
    }
    crate::applog::event("liveStart", serde_json::json!({ "recording": file }));
    *conn = spawn_live(app, session, Arc::clone(&state.rec));
    Ok(file)
}

/// Stops live data; returns the saved recording, if one was being written.
#[tauri::command]
pub async fn stop_live_data(state: State<'_, AppState>) -> CmdResult<Option<String>> {
    let mut conn = lock(&state.conn)?;
    stop_thread(&mut conn);
    let file = finish_recording(&state.rec);
    if file.is_none() {
        crate::applog::event("liveStop", serde_json::json!({}));
    }
    Ok(file)
}

/// The file being recorded now, if any: it must not be deleted or trimmed under the writer.
pub fn recording_now(state: &AppState) -> Option<String> {
    state.rec.lock().ok()?.as_ref().map(|r| r.file.clone())
}

#[tauri::command]
pub async fn add_mark(state: State<'_, AppState>, text: String) -> CmdResult<u64> {
    let mut guard = lock(&state.rec)?;
    let r = guard
        .as_mut()
        .ok_or_else(|| ui_error("not-recording", "not recording"))?;
    let t = r.start.elapsed();
    r.writer
        .mark(t, text.trim())
        .map_err(|e| ui_error("files", e.to_string()))?;
    Ok(u64::try_from(t.as_millis()).unwrap_or(u64::MAX))
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FaultCodeInfo {
    code: String,
    starts: u8,
}

/// Reads fault codes. During live data, streaming pauses for the read and then continues;
/// the codes go into the recording.
#[tauri::command]
pub async fn read_codes(app: AppHandle, state: State<'_, AppState>) -> CmdResult<Vec<FaultCodeInfo>> {
    let mut conn = lock(&state.conn)?;
    let was_live = stop_thread(&mut conn);
    let Conn::Ready(session) = &mut *conn else {
        return Err(ui_error("not-connected", "not connected"));
    };
    let result = session.ecu.fault_codes();
    if let (Ok(codes), Ok(mut guard)) = (&result, state.rec.lock()) {
        if let Some(r) = guard.as_mut() {
            let recs = codes
                .iter()
                .map(|c| CodeRec {
                    code: c.label(),
                    starts: c.starts,
                })
                .collect();
            let _ = r.writer.codes(r.start.elapsed(), recs);
            r.codes_seen.extend(codes.iter().map(|c| c.label()));
        }
    }
    if was_live {
        if let Conn::Ready(session) = std::mem::replace(&mut *conn, Conn::None) {
            *conn = spawn_live(app, session, Arc::clone(&state.rec));
        }
    }
    let codes = result?;
    Ok(codes
        .iter()
        .map(|c| FaultCodeInfo {
            code: c.label(),
            starts: c.starts,
        })
        .collect())
}

#[tauri::command]
pub async fn disconnect(state: State<'_, AppState>) -> CmdResult<Option<String>> {
    let mut conn = lock(&state.conn)?;
    stop_thread(&mut conn);
    let file = finish_recording(&state.rec);
    crate::applog::event("disconnect", serde_json::json!({}));
    if let Conn::Ready(session) = &mut *conn {
        let _ = session.ecu.stop();
    }
    *conn = Conn::None;
    Ok(file)
}

/// Saves a guided check result; while recording, also puts a mark with `summary` into the recording.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ClearResult {
    before: Vec<FaultCodeInfo>,
    after: Vec<FaultCodeInfo>,
}

/// Clears the engine ECU's fault codes on the user's explicit request. The codes are read and saved
/// to the checks log (and to the recording, if one is running) first, then cleared, then read
/// again; both lists are returned. Engine ECU only.
#[tauri::command]
pub async fn clear_codes(app: AppHandle, state: State<'_, AppState>) -> CmdResult<ClearResult> {
    let mut conn = lock(&state.conn)?;
    let was_live = stop_thread(&mut conn);
    let Conn::Ready(session) = &mut *conn else {
        return Err(ui_error("not-connected", "not connected"));
    };
    let result = clear_in(&app, &state, session);
    if was_live {
        if let Conn::Ready(session) = std::mem::replace(&mut *conn, Conn::None) {
            *conn = spawn_live(app, session, Arc::clone(&state.rec));
        }
    }
    result
}

fn clear_in(app: &AppHandle, state: &AppState, session: &mut Session) -> CmdResult<ClearResult> {
    if session.profile.id == consult::profile::elgrand_e50_at().id {
        return Err(ui_error("not-supported", "clearing A/T codes is not supported"));
    }
    let info = |codes: &[consult::codes::FaultCode]| -> Vec<FaultCodeInfo> {
        codes
            .iter()
            .map(|c| FaultCodeInfo {
                code: c.label(),
                starts: c.starts,
            })
            .collect()
    };
    let before = session.ecu.fault_codes()?;
    let note = |state: &AppState, text: &str, codes: &[consult::codes::FaultCode]| {
        if let Ok(mut guard) = state.rec.lock() {
            if let Some(r) = guard.as_mut() {
                let recs = codes
                    .iter()
                    .map(|c| CodeRec {
                        code: c.label(),
                        starts: c.starts,
                    })
                    .collect();
                let _ = r.writer.codes(r.start.elapsed(), recs);
                r.codes_seen.extend(codes.iter().map(|c| c.label()));
                let _ = r.writer.mark(r.start.elapsed(), text);
            }
        }
    };
    note(state, "codes before clearing", &before);
    let saved = serde_json::json!({
        "at": Local::now().to_rfc3339_opts(chrono::SecondsFormat::Secs, false),
        "check": "clearCodes",
        "summary": format!("codes before clearing: {}", before.iter().map(|c| c.label()).collect::<Vec<_>>().join(", ")),
        "recording": null,
        "data": { "before": info(&before), "partNumber": session.part_number },
    });
    // Nothing is cleared unless the codes were saved first.
    files::append_check(app, &saved)?;
    let list = |c: &[consult::codes::FaultCode]| c.iter().map(|c| c.label()).collect::<Vec<_>>();
    crate::applog::event("clearCodes", serde_json::json!({ "before": list(&before) }));
    session.ecu.clear_fault_codes()?;
    let after = session.ecu.fault_codes()?;
    crate::applog::event("codesCleared", serde_json::json!({ "after": list(&after) }));
    note(state, "codes after clearing", &after);
    let _ = files::append_check(
        app,
        &serde_json::json!({
            "at": Local::now().to_rfc3339_opts(chrono::SecondsFormat::Secs, false),
            "check": "clearCodes",
            "summary": format!("codes after clearing: {}", after.iter().map(|c| c.label()).collect::<Vec<_>>().join(", ")),
            "recording": null,
            "data": { "after": info(&after), "partNumber": session.part_number },
        }),
    );
    Ok(ClearResult {
        before: info(&before),
        after: info(&after),
    })
}

#[tauri::command]
pub async fn save_check(
    app: AppHandle,
    state: State<'_, AppState>,
    check: String,
    summary: String,
    data: serde_json::Value,
) -> CmdResult<()> {
    let mut recording = None;
    if let Ok(mut guard) = state.rec.lock() {
        if let Some(r) = guard.as_mut() {
            let _ = r.writer.mark(r.start.elapsed(), &summary);
            recording = Some(r.file.clone());
        }
    }
    let line = serde_json::json!({
        "at": Local::now().to_rfc3339_opts(chrono::SecondsFormat::Secs, false),
        "check": check,
        "summary": summary,
        "recording": recording,
        "data": data,
    });
    files::append_check(&app, &line)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn session(part_number: Option<&str>) -> Session {
        let profile = consult::profile::elgrand_e50();
        let mut ecu: Ecu<BoxLink> = Ecu::new(Box::new(DemoLink::new(None)));
        let init_byte = ecu.connect().expect("demo unit answers");
        Session {
            ecu,
            params: profile.params.clone(),
            profile,
            source: SIMULATOR.into(),
            simulated: true,
            part_number: part_number.map(str::to_owned),
            part_hex: None,
            init_byte,
            at: false,
            fast: Vec::new(),
            rts: false,
        }
    }

    /// Reading codes with live data off must not drop the connection (it did until 0.24.0).
    #[test]
    fn stopping_the_stream_keeps_an_idle_connection() {
        let mut conn = Conn::Ready(Box::new(session(None)));
        assert!(!stop_thread(&mut conn));
        assert!(matches!(conn, Conn::Ready(_)));
        let mut none = Conn::None;
        assert!(!stop_thread(&mut none));
        assert!(matches!(none, Conn::None));
    }

    #[test]
    fn link_comes_back_to_the_same_unit() {
        let demo_pn = {
            let mut s = session(None);
            s.ecu.part_number().expect("part number").text()
        };
        let mut s = session(demo_pn.as_deref());
        assert!(restore_link(
            &mut s,
            &AtomicBool::new(false),
            Duration::from_secs(5)
        ));
    }

    #[test]
    fn another_unit_is_not_taken_for_this_one() {
        let mut s = session(Some("23710-00000"));
        assert!(!restore_link(
            &mut s,
            &AtomicBool::new(false),
            Duration::from_secs(3)
        ));
    }

    #[test]
    fn stopping_ends_the_wait() {
        let mut s = session(None);
        assert!(!restore_link(
            &mut s,
            &AtomicBool::new(true),
            Duration::from_secs(5)
        ));
    }

    #[test]
    fn finder_sends_only_known_init_bytes() {
        let mut ecu = Ecu::new(consult::sim::SimEcu::e50());
        let found = probe_units(&mut ecu, |_, _| {});
        let answered: Vec<&str> = found.iter().filter(|u| u.answered).map(|u| u.unit).collect();
        assert_eq!(answered, ["engine"]);
        // Nothing but the stop byte and init sequences went out.
        let allowed: Vec<u8> = KNOWN_UNITS.iter().map(|(b, _)| *b).chain([0xFF, 0x30]).collect();
        assert!(ecu.link().written.iter().all(|b| allowed.contains(b)));
    }

    #[test]
    fn only_link_errors_are_retried() {
        for kind in ["timeout", "io", "echo", "integrity", "no-answer"] {
            assert!(link_error_kind(kind), "{kind}");
        }
        assert!(!link_error_kind("unsupported"));
    }
}
