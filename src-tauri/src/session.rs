//! Connection state and the commands the UI calls.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread::JoinHandle;

use consult::profile::{for_part_number, Profile};
use consult::{live, Ecu, Link, Pace, Param, Plan};
use serde::Serialize;
use tauri::{AppHandle, Emitter, State};

use crate::links::{DemoLink, SerialLink};

pub const SIMULATOR: &str = "simulator";

type BoxLink = Box<dyn Link + Send>;

struct Session {
    ecu: Ecu<BoxLink>,
    profile: Profile,
    params: Vec<Param>,
}

enum Conn {
    None,
    Ready(Box<Session>),
    Live {
        stop: Arc<AtomicBool>,
        join: JoinHandle<Box<Session>>,
    },
}

pub struct AppState(Mutex<Conn>);

impl Default for AppState {
    fn default() -> Self {
        AppState(Mutex::new(Conn::None))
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
        UiError {
            kind: e.kind(),
            message: e.to_string(),
        }
    }
}

fn ui_error(kind: &'static str, message: impl Into<String>) -> UiError {
    UiError {
        kind,
        message: message.into(),
    }
}

type CmdResult<T> = Result<T, UiError>;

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
    confirmed: bool,
    fast: bool,
    bits: Vec<BitInfo>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ConnectInfo {
    source: String,
    simulated: bool,
    init_byte: u8,
    part_number: Option<String>,
    part_hex: Option<String>,
    vehicle: &'static str,
    engine: &'static str,
    params: Vec<ParamInfo>,
    missing: Vec<String>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct Progress {
    stage: &'static str,
    done: usize,
    total: usize,
}

fn stop_live(conn: &mut Conn) {
    if let Conn::Live { stop, join } = std::mem::replace(conn, Conn::None) {
        stop.store(true, Ordering::Relaxed);
        if let Ok(session) = join.join() {
            *conn = Conn::Ready(session);
        }
    }
}

#[tauri::command]
pub async fn connect(app: AppHandle, state: State<'_, AppState>, source: String) -> CmdResult<ConnectInfo> {
    let mut conn = state.0.lock().map_err(|_| ui_error("internal", "state lock"))?;
    stop_live(&mut conn);
    *conn = Conn::None;

    let simulated = source == SIMULATOR;
    let link: BoxLink = if simulated {
        Box::new(DemoLink::new())
    } else {
        Box::new(SerialLink::open(&source).map_err(|e| ui_error("port", format!("{source}: {e}")))?)
    };
    let progress = |stage, done, total| {
        let _ = app.emit("progress", Progress { stage, done, total });
    };

    let mut ecu = Ecu::new(link);
    progress("init", 0, 1);
    let init_byte = ecu.connect()?;
    progress("partNumber", 0, 1);
    let part = ecu.part_number().ok();
    let part_number = part.as_ref().and_then(|p| p.text());
    let profile = for_part_number(part_number.as_deref());

    let regs: BTreeSet<u8> = profile
        .params
        .iter()
        .flat_map(|p| p.regs.iter().copied())
        .collect();
    let mut supported = BTreeSet::new();
    for (i, &reg) in regs.iter().enumerate() {
        progress("probe", i, regs.len());
        if ecu.supports(reg)? {
            supported.insert(reg);
        }
    }
    progress("probe", regs.len(), regs.len());

    let (params, missing): (Vec<Param>, Vec<Param>) = profile
        .params
        .iter()
        .cloned()
        .partition(|p| p.regs.iter().all(|r| supported.contains(r)));
    let info = ConnectInfo {
        source,
        simulated,
        init_byte,
        part_hex: part.as_ref().map(|p| p.hex()),
        part_number,
        vehicle: profile.vehicle,
        engine: profile.engine,
        params: params
            .iter()
            .map(|p| ParamInfo {
                id: p.id.clone(),
                unit: p.unit,
                confirmed: profile.is_confirmed(&p.id),
                fast: profile.fast.contains(&p.id.as_str()),
                bits: profile
                    .bits
                    .iter()
                    .filter(|(id, _, _)| *id == p.id)
                    .map(|&(_, bit, meaning)| BitInfo { bit, meaning })
                    .collect(),
            })
            .collect(),
        missing: missing.into_iter().map(|p| p.id).collect(),
    };
    *conn = Conn::Ready(Box::new(Session { ecu, profile, params }));
    Ok(info)
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FaultCodeInfo {
    code: String,
    starts: u8,
}

#[tauri::command]
pub async fn read_codes(state: State<'_, AppState>) -> CmdResult<Vec<FaultCodeInfo>> {
    let mut conn = state.0.lock().map_err(|_| ui_error("internal", "state lock"))?;
    stop_live(&mut conn);
    let Conn::Ready(session) = &mut *conn else {
        return Err(ui_error("not-connected", "not connected"));
    };
    let codes = session.ecu.fault_codes()?;
    Ok(codes
        .iter()
        .map(|c| FaultCodeInfo {
            code: c.label(),
            starts: c.starts,
        })
        .collect())
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct SampleEvent {
    at_ms: u64,
    values: BTreeMap<String, f64>,
    dropped: u64,
}

#[tauri::command]
pub async fn start_live(app: AppHandle, state: State<'_, AppState>) -> CmdResult<()> {
    let mut conn = state.0.lock().map_err(|_| ui_error("internal", "state lock"))?;
    if matches!(*conn, Conn::Live { .. }) {
        return Ok(());
    }
    let Conn::Ready(mut session) = std::mem::replace(&mut *conn, Conn::None) else {
        return Err(ui_error("not-connected", "not connected"));
    };
    let stop = Arc::new(AtomicBool::new(false));
    let stop_flag = Arc::clone(&stop);
    let join = std::thread::spawn(move || {
        let plan = Plan::new(&session.params, session.profile.fast);
        let result = live::run(&mut session.ecu, &plan, Pace::default(), |s| {
            let _ = app.emit(
                "sample",
                SampleEvent {
                    at_ms: s.at.as_millis() as u64,
                    values: s.values.iter().cloned().collect(),
                    dropped: s.dropped,
                },
            );
            !stop_flag.load(Ordering::Relaxed)
        });
        if let Err(e) = result {
            let _ = app.emit("live-error", UiError::from(e));
        }
        session
    });
    *conn = Conn::Live { stop, join };
    Ok(())
}

#[tauri::command]
pub async fn stop_live_data(state: State<'_, AppState>) -> CmdResult<()> {
    let mut conn = state.0.lock().map_err(|_| ui_error("internal", "state lock"))?;
    stop_live(&mut conn);
    Ok(())
}

#[tauri::command]
pub async fn disconnect(state: State<'_, AppState>) -> CmdResult<()> {
    let mut conn = state.0.lock().map_err(|_| ui_error("internal", "state lock"))?;
    stop_live(&mut conn);
    if let Conn::Ready(session) = &mut *conn {
        let _ = session.ecu.stop();
    }
    *conn = Conn::None;
    Ok(())
}
