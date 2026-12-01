//! Where the app keeps its files, and the commands for recordings on disk.

use std::fs;
use std::io::{Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};

use consult::session_file::{self, Line, Series, Session, EXTENSION};
use serde::Serialize;
use tauri::{AppHandle, Manager};
use tauri_plugin_opener::OpenerExt;

use crate::session::{ui_error, CmdResult};

pub const RECORDINGS_DIR: &str = "Записи";
pub const TRACES_DIR: &str = "Журналы обмена";
pub const BUNDLES_DIR: &str = "Для разработчика";

/// `Documents\Elgrand Consult\<sub>`, created if missing.
pub fn app_dir(app: &AppHandle, sub: &str) -> CmdResult<PathBuf> {
    let docs = app
        .path()
        .document_dir()
        .map_err(|e| ui_error("files", e.to_string()))?;
    let base = docs.join("Elgrand Consult");
    let dir = if sub.is_empty() { base } else { base.join(sub) };
    fs::create_dir_all(&dir).map_err(|e| ui_error("files", format!("{}: {e}", dir.display())))?;
    Ok(dir)
}

/// A file inside the recordings folder; refuses anything that would leave it.
fn recording_path(app: &AppHandle, file: &str) -> CmdResult<PathBuf> {
    let name = Path::new(file);
    let plain = name.components().count() == 1 && name.extension().is_some_and(|e| e == EXTENSION);
    if !plain {
        return Err(ui_error("files", format!("not a recording: {file}")));
    }
    Ok(app_dir(app, RECORDINGS_DIR)?.join(name))
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RecordingInfo {
    file: String,
    title: Option<String>,
    started_at: String,
    duration_ms: u64,
    simulated: bool,
    part_number: Option<String>,
    size_bytes: u64,
    cut_off: bool,
    /// The user's note, for the search.
    note: Option<String>,
    /// Codes read during the recording; `None` until the recording has been opened once
    /// (recordings made before 0.15.0).
    codes: Option<Vec<String>>,
}

/// Header and last line only, so long recordings list quickly.
fn summarize(path: &Path) -> Option<RecordingInfo> {
    let mut f = fs::File::open(path).ok()?;
    let size = f.metadata().ok()?.len();
    let mut head = String::new();
    (&mut f).take(1 << 20).read_to_string(&mut head).ok()?;
    let header = match serde_json::from_str::<Line>(head.lines().next()?) {
        Ok(Line::Header(h)) if h.format == session_file::FORMAT => h,
        _ => return None,
    };
    let tail_len = size.min(4096);
    f.seek(SeekFrom::End(-(tail_len as i64))).ok()?;
    let mut tail = String::new();
    f.read_to_string(&mut tail).ok()?;
    let mut duration = 0;
    let mut cut_off = true;
    for line in tail.lines().rev() {
        match serde_json::from_str::<Line>(line) {
            Ok(Line::End { t, .. }) => {
                duration = t;
                cut_off = false;
                break;
            }
            Ok(Line::Frame { t, .. } | Line::Mark { t, .. } | Line::Codes { t, .. }) => {
                duration = t;
                break;
            }
            _ => {}
        }
    }
    let file = path.file_name()?.to_string_lossy().into_owned();
    let title = file
        .strip_suffix(&format!(".{EXTENSION}"))
        .and_then(|stem| stem.split_once(" — "))
        .map(|(_, t)| t.to_owned());
    let meta = read_meta(path);
    Some(RecordingInfo {
        note: meta
            .get("note")
            .and_then(|n| n.as_str())
            .filter(|n| !n.is_empty())
            .map(str::to_owned),
        codes: meta
            .get("codes")
            .and_then(|c| c.as_array())
            .map(|a| a.iter().filter_map(|c| c.as_str().map(str::to_owned)).collect()),
        title,
        file,
        started_at: header.started_at,
        duration_ms: duration,
        simulated: header.simulated,
        part_number: header.part_number,
        size_bytes: size,
        cut_off,
    })
}

#[tauri::command]
pub async fn list_recordings(app: AppHandle) -> CmdResult<Vec<RecordingInfo>> {
    let dir = app_dir(&app, RECORDINGS_DIR)?;
    let mut list: Vec<RecordingInfo> = fs::read_dir(&dir)
        .map_err(|e| ui_error("files", e.to_string()))?
        .filter_map(|e| e.ok())
        .map(|e| e.path())
        .filter(|p| p.extension().is_some_and(|e| e == EXTENSION))
        .filter_map(|p| summarize(&p))
        .collect();
    list.sort_by(|a, b| b.file.cmp(&a.file));
    Ok(list)
}

fn read_session(app: &AppHandle, file: &str) -> CmdResult<Session> {
    let path = recording_path(app, file)?;
    let text = fs::read_to_string(&path).map_err(|e| ui_error("files", format!("{file}: {e}")))?;
    Session::parse(&text).map_err(|e| ui_error("files", format!("{file}: {e}")))
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Mark {
    t: u64,
    text: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CodesAt {
    t: u64,
    codes: Vec<session_file::CodeRec>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LoadedRecording {
    file: String,
    started_at: String,
    source: String,
    simulated: bool,
    vehicle: String,
    engine: String,
    part_number: Option<String>,
    duration_ms: u64,
    dropped: Option<u64>,
    cut_off: bool,
    skipped_lines: usize,
    series: Vec<Series>,
    marks: Vec<Mark>,
    codes: Vec<CodesAt>,
}

#[tauri::command]
pub async fn load_recording(app: AppHandle, file: String) -> CmdResult<LoadedRecording> {
    let s = read_session(&app, &file)?;
    // Older recordings learn their codes for the search the first time they are opened.
    if let Ok(path) = recording_path(&app, &file) {
        if read_meta(&path).get("codes").is_none() {
            store_codes_seen(&path, s.codes_seen());
        }
    }
    Ok(LoadedRecording {
        duration_ms: s.duration_ms(),
        dropped: s.end.map(|e| e.1),
        cut_off: s.end.is_none(),
        skipped_lines: s.skipped_lines,
        series: s.series(),
        marks: s
            .marks
            .iter()
            .map(|(t, text)| Mark {
                t: *t,
                text: text.clone(),
            })
            .collect(),
        codes: s
            .codes
            .iter()
            .map(|(t, codes)| CodesAt {
                t: *t,
                codes: codes.clone(),
            })
            .collect(),
        file,
        started_at: s.header.started_at,
        source: s.header.source,
        simulated: s.header.simulated,
        vehicle: s.header.vehicle,
        engine: s.header.engine,
        part_number: s.header.part_number,
    })
}

/// Sets the title after ` — `; returns the new file name.
#[tauri::command]
pub async fn rename_recording(app: AppHandle, file: String, title: String) -> CmdResult<String> {
    let from = recording_path(&app, &file)?;
    let new_name = session_file::renamed(session_file::base_of(&file), &title);
    if new_name == file {
        return Ok(file);
    }
    let to = recording_path(&app, &new_name)?;
    if to.exists() {
        return Err(ui_error("exists", new_name));
    }
    fs::rename(&from, &to).map_err(|e| ui_error("files", e.to_string()))?;
    // The notes file follows its recording.
    let (meta_from, meta_to) = (meta_path(&from), meta_path(&to));
    if meta_from.exists() {
        let _ = fs::rename(meta_from, meta_to);
    }
    Ok(new_name)
}

/// `<recording>.meta.json`: the user's note and hand-picked segments for a recording.
fn meta_path(recording: &Path) -> PathBuf {
    recording.with_extension("meta.json")
}

fn read_meta(recording: &Path) -> serde_json::Value {
    fs::read_to_string(meta_path(recording))
        .ok()
        .and_then(|t| serde_json::from_str(&t).ok())
        .filter(serde_json::Value::is_object)
        .unwrap_or_else(|| serde_json::json!({}))
}

fn write_meta(recording: &Path, meta: &serde_json::Value) -> CmdResult<()> {
    let text = serde_json::to_string_pretty(meta).map_err(|e| ui_error("files", e.to_string()))?;
    fs::write(meta_path(recording), text).map_err(|e| ui_error("files", e.to_string()))
}

/// Remembers which codes were read during a recording, next to the user's note.
pub fn store_codes_seen(recording: &Path, codes: Vec<String>) {
    let mut meta = read_meta(recording);
    meta["codes"] = serde_json::json!(codes);
    let _ = write_meta(recording, &meta);
}

pub const DELETED_DIR: &str = "Удалённые";

/// A free name in `Записи\Удалённые\` for `name` (adds " (2)", " (3)"… if taken).
fn deleted_target(app: &AppHandle, name: &str) -> CmdResult<PathBuf> {
    let dir = app_dir(app, RECORDINGS_DIR)?.join(DELETED_DIR);
    fs::create_dir_all(&dir).map_err(|e| ui_error("files", e.to_string()))?;
    let stem = name.strip_suffix(&format!(".{EXTENSION}")).unwrap_or(name);
    let mut path = dir.join(name);
    let mut n = 2;
    while path.exists() || meta_path(&path).exists() {
        path = dir.join(format!("{stem} ({n}).{EXTENSION}"));
        n += 1;
    }
    Ok(path)
}

fn not_recording_now(state: &crate::session::AppState, file: &str) -> CmdResult<()> {
    if crate::session::recording_now(state).as_deref() == Some(file) {
        return Err(ui_error("busy", format!("{file} is being recorded")));
    }
    Ok(())
}

/// Moves a recording with its note and CSV to `Записи\Удалённые\`: out of the list, but not
/// gone — the user can move it back in Explorer.
#[tauri::command]
pub async fn delete_recording(
    app: AppHandle,
    state: tauri::State<'_, crate::session::AppState>,
    file: String,
) -> CmdResult<()> {
    not_recording_now(&state, &file)?;
    let from = recording_path(&app, &file)?;
    let to = deleted_target(&app, &file)?;
    fs::rename(&from, &to).map_err(|e| ui_error("files", e.to_string()))?;
    if meta_path(&from).exists() {
        let _ = fs::rename(meta_path(&from), meta_path(&to));
    }
    if from.with_extension("csv").exists() {
        let _ = fs::rename(from.with_extension("csv"), to.with_extension("csv"));
    }
    crate::applog::event("recordingDeleted", serde_json::json!({ "file": file }));
    Ok(())
}

/// Keeps only `from_ms`..`to_ms` of a recording. The full original goes to
/// `Записи\Удалённые\` first, so nothing is lost by a wrong cut.
#[tauri::command]
pub async fn trim_recording(
    app: AppHandle,
    state: tauri::State<'_, crate::session::AppState>,
    file: String,
    from_ms: u64,
    to_ms: u64,
) -> CmdResult<()> {
    not_recording_now(&state, &file)?;
    if to_ms <= from_ms {
        return Err(ui_error("files", "empty part"));
    }
    let path = recording_path(&app, &file)?;
    let s = read_session(&app, &file)?;
    let mut cut = s.trimmed(from_ms, to_ms);
    if let Ok(t) = chrono::DateTime::parse_from_rfc3339(&cut.header.started_at) {
        let shifted = t + chrono::Duration::milliseconds(i64::try_from(from_ms).unwrap_or(0));
        cut.header.started_at = shifted.to_rfc3339_opts(chrono::SecondsFormat::Secs, false);
    }
    let stem = file.strip_suffix(&format!(".{EXTENSION}")).unwrap_or(&file);
    let backup = deleted_target(&app, &format!("{stem} (до обрезки).{EXTENSION}"))?;
    fs::copy(&path, &backup).map_err(|e| ui_error("files", e.to_string()))?;
    let mut meta = read_meta(&path);
    let _ = write_meta(&backup, &meta);
    fs::write(&path, cut.to_text()).map_err(|e| ui_error("files", e.to_string()))?;
    // Hand-picked segments move with the time; those outside the part go.
    if let Some(segs) = meta.get_mut("segments").and_then(|v| v.as_array_mut()) {
        let span = (to_ms - from_ms) as f64;
        let from = from_ms as f64;
        segs.retain_mut(|seg| {
            let (Some(a), Some(b)) = (seg["t0"].as_f64(), seg["t1"].as_f64()) else {
                return false;
            };
            let (a, b) = ((a - from).max(0.0), (b - from).min(span));
            if b <= a {
                return false;
            }
            seg["t0"] = serde_json::json!(a);
            seg["t1"] = serde_json::json!(b);
            true
        });
    }
    meta["codes"] = serde_json::json!(cut.codes_seen());
    write_meta(&path, &meta)?;
    let _ = fs::remove_file(path.with_extension("csv"));
    crate::applog::event(
        "recordingTrimmed",
        serde_json::json!({ "file": file, "fromMs": from_ms, "toMs": to_ms }),
    );
    Ok(())
}

/// The recording's meta as stored (JSON object), or `{}`.
#[tauri::command]
pub async fn get_meta(app: AppHandle, file: String) -> CmdResult<serde_json::Value> {
    Ok(read_meta(&recording_path(&app, &file)?))
}

#[tauri::command]
pub async fn set_meta(app: AppHandle, file: String, mut meta: serde_json::Value) -> CmdResult<()> {
    let path = recording_path(&app, &file)?;
    // The codes index belongs to the app; keep it whatever the interface sends.
    if let Some(codes) = read_meta(&path).get("codes").cloned() {
        meta["codes"] = codes;
    }
    write_meta(&path, &meta)
}

/// Writes `<same name>.csv` next to the recording and shows it in Explorer.
#[tauri::command]
pub async fn export_csv(app: AppHandle, file: String) -> CmdResult<String> {
    let s = read_session(&app, &file)?;
    let path = recording_path(&app, &file)?.with_extension("csv");
    // A BOM lets Excel detect UTF-8.
    let mut text = String::from("\u{FEFF}");
    text.push_str(&s.to_csv());
    fs::write(&path, text).map_err(|e| ui_error("files", e.to_string()))?;
    let _ = app.opener().reveal_item_in_dir(&path);
    Ok(path
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_default())
}

pub const LOG_TABLE: &str = "журнал программы (таблица).csv";

/// Saves the log screen's table (built by the interface in its language) next to the program log
/// and shows it in Explorer. The name is fixed, so the interface cannot write anywhere else.
#[tauri::command]
pub async fn save_log_table(app: AppHandle, csv: String) -> CmdResult<String> {
    let path = app_dir(&app, "")?.join(LOG_TABLE);
    let mut text = String::from("\u{FEFF}");
    text.push_str(&csv);
    fs::write(&path, text).map_err(|e| ui_error("files", e.to_string()))?;
    let _ = app.opener().reveal_item_in_dir(&path);
    Ok(LOG_TABLE.to_string())
}

#[tauri::command]
pub async fn open_folder(app: AppHandle, which: String) -> CmdResult<()> {
    let sub = match which.as_str() {
        "traces" => TRACES_DIR,
        "bundles" => BUNDLES_DIR,
        "home" => "",
        _ => RECORDINGS_DIR,
    };
    let dir = app_dir(&app, sub)?;
    app.opener()
        .open_path(dir.to_string_lossy(), None::<&str>)
        .map_err(|e| ui_error("files", e.to_string()))
}

/// The recording as simulator input.
pub fn simulator_source(app: &AppHandle, file: &str) -> CmdResult<Session> {
    read_session(app, file)
}

pub const CHECKS_FILE: &str = "Проверки.jsonl";

/// Appends a guided check result to `Documents\Elgrand Consult\Проверки.jsonl`.
pub fn append_check(app: &AppHandle, line: &serde_json::Value) -> CmdResult<()> {
    use std::io::Write;
    let path = app_dir(app, "")?.join(CHECKS_FILE);
    let mut f = fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(&path)
        .map_err(|e| ui_error("files", e.to_string()))?;
    writeln!(f, "{line}").map_err(|e| ui_error("files", e.to_string()))
}

/// All saved guided check results, newest first. Unreadable lines are skipped.
#[tauri::command]
pub async fn list_checks(app: AppHandle) -> CmdResult<Vec<serde_json::Value>> {
    let path = app_dir(&app, "")?.join(CHECKS_FILE);
    let text = fs::read_to_string(&path).unwrap_or_default();
    let mut out: Vec<serde_json::Value> = text
        .lines()
        .filter_map(|l| serde_json::from_str(l).ok())
        .collect();
    out.reverse();
    Ok(out)
}

/// Packs everything the app keeps (recordings, notes, exchange logs, checks, the program log, the
/// register cache) plus `info.txt` into one zip in `Для разработчика\`, for the user to send.
/// Nothing leaves the computer by itself.
#[tauri::command]
pub async fn export_bundle(app: AppHandle) -> CmdResult<String> {
    use std::io::Write as _;
    use zip::write::SimpleFileOptions;

    let err = |e: &dyn std::fmt::Display| ui_error("files", e.to_string());
    let base = app_dir(&app, "")?;
    let name = format!(
        "Elgrand Consult {} {}.zip",
        env!("CARGO_PKG_VERSION"),
        chrono::Local::now().format("%Y-%m-%d %H-%M")
    );
    let path = app_dir(&app, BUNDLES_DIR)?.join(&name);
    let mut zip = zip::ZipWriter::new(fs::File::create(&path).map_err(|e| err(&e))?);
    let opts = SimpleFileOptions::default().compression_method(zip::CompressionMethod::Deflated);

    zip.start_file("info.txt", opts).map_err(|e| err(&e))?;
    let info = format!(
        "Elgrand Consult {}\r\nOS: {} {}\r\nPacked: {}\r\nFolder: {}\r\n",
        env!("CARGO_PKG_VERSION"),
        std::env::consts::OS,
        std::env::consts::ARCH,
        chrono::Local::now().to_rfc3339_opts(chrono::SecondsFormat::Secs, false),
        base.display()
    );
    zip.write_all(info.as_bytes()).map_err(|e| err(&e))?;

    let mut files = Vec::new();
    collect(&base, &base, &mut files);
    if let Ok(cache) = app.path().app_data_dir().map(|d| d.join("registers.json")) {
        if cache.is_file() {
            files.push((cache, "registers.json".to_string()));
        }
    }
    for data in crate::applog::data_files() {
        let inside = data
            .file_name()
            .map(|n| n.to_string_lossy().into_owned())
            .unwrap_or_default();
        files.push((data, inside));
    }
    let count = files.len();
    for (file, inside) in files {
        let Ok(bytes) = fs::read(&file) else { continue };
        zip.start_file(inside, opts).map_err(|e| err(&e))?;
        zip.write_all(&bytes).map_err(|e| err(&e))?;
    }
    zip.finish().map_err(|e| err(&e))?;
    crate::applog::event("bundle", serde_json::json!({ "file": name, "count": count }));
    Ok(name)
}

/// Every file under `dir`, with its path inside the zip; earlier bundles are left out.
fn collect(root: &Path, dir: &Path, out: &mut Vec<(PathBuf, String)>) {
    let Ok(entries) = fs::read_dir(dir) else { return };
    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_dir() {
            // Earlier bundles and deleted recordings stay out.
            if path != root.join(BUNDLES_DIR) && path != root.join(RECORDINGS_DIR).join(DELETED_DIR) {
                collect(root, &path, out);
            }
        } else if let Ok(rel) = path.strip_prefix(root) {
            let inside = rel
                .components()
                .map(|c| c.as_os_str().to_string_lossy())
                .collect::<Vec<_>>()
                .join("/");
            out.push((path, inside));
        }
    }
}
