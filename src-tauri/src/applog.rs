//! The program log, kept two ways:
//!
//! * `Documents\Elgrand Consult\program log.txt` — plain sentences in the interface language,
//!   one block per program start, so anyone can open it in Notepad and follow what happened;
//! * `log.jsonl` in the app data folder — the same events as data, for the log screen in the app
//!   (filters, totals, a table for Excel) and for the developer bundle.
//!
//! Both stay on the computer. Writing never fails loudly: a log must not break the program.

use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::PathBuf;
use std::sync::{Mutex, OnceLock};

use chrono::{Datelike, Local, NaiveDate};
use serde_json::{json, Value};

pub const FILE: &str = "program log.txt";
pub const OLD: &str = "program log (previous).txt";
pub const DATA_FILE: &str = "log.jsonl";
pub const DATA_OLD: &str = "log (previous).jsonl";
pub const LANG_FILE: &str = "log language.txt";
/// Past this size a log starts over; the previous one is kept once.
const MAX_BYTES: u64 = 2 * 1024 * 1024;

struct Paths {
    text: PathBuf,
    data: PathBuf,
    lang: PathBuf,
}

static PATHS: OnceLock<Paths> = OnceLock::new();
struct State {
    lang: Lang,
    /// Date of the last line in the text log, so a new day gets its own heading.
    day: Option<NaiveDate>,
}
static STATE: Mutex<State> = Mutex::new(State {
    lang: Lang::Ru,
    day: None,
});

#[derive(Clone, Copy, PartialEq)]
enum Lang {
    Ru,
    En,
    Ja,
}

impl Lang {
    fn parse(s: &str) -> Self {
        match s.trim() {
            "en" => Lang::En,
            "ja" => Lang::Ja,
            _ => Lang::Ru,
        }
    }
    fn code(self) -> &'static str {
        match self {
            Lang::Ru => "ru",
            Lang::En => "en",
            Lang::Ja => "ja",
        }
    }
}

/// Remembers where the logs go, picks up the last interface language and installs the crash hook.
pub fn init(docs: PathBuf, data: PathBuf) {
    let _ = fs::create_dir_all(&data);
    let lang = data.join(LANG_FILE);
    if let Ok(s) = fs::read_to_string(&lang) {
        if let Ok(mut st) = STATE.lock() {
            st.lang = Lang::parse(&s);
        }
    }
    let _ = PATHS.set(Paths {
        text: docs.join(FILE),
        data: data.join(DATA_FILE),
        lang,
    });
    let default = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |info| {
        let place = info
            .location()
            .map(|l| format!("{}:{}", l.file(), l.line()))
            .unwrap_or_default();
        let what = info
            .payload()
            .downcast_ref::<&str>()
            .map(|s| s.to_string())
            .or_else(|| info.payload().downcast_ref::<String>().cloned())
            .unwrap_or_default();
        let thread = std::thread::current().name().unwrap_or("?").to_string();
        event("crash", json!({ "thread": thread, "place": place, "what": what }));
        default(info);
    }));
    event(
        "start",
        json!({
            "version": env!("CARGO_PKG_VERSION"),
            "os": format!("{} {}", std::env::consts::OS, std::env::consts::ARCH),
        }),
    );
}

fn rotate(path: &PathBuf, old: &str) {
    if fs::metadata(path).map(|m| m.len() > MAX_BYTES).unwrap_or(false) {
        let _ = fs::rename(path, path.with_file_name(old));
    }
}

fn append(path: &PathBuf, text: &str) {
    if let Ok(mut f) = OpenOptions::new().create(true).append(true).open(path) {
        let _ = f.write_all(text.as_bytes());
    }
}

/// Records one event: a data line and a readable line.
pub fn event(kind: &str, fields: Value) {
    let Some(paths) = PATHS.get() else { return };
    let Ok(mut st) = STATE.lock() else { return };
    let now = Local::now();

    let mut data = json!({ "at": now.to_rfc3339_opts(chrono::SecondsFormat::Secs, false), "kind": kind });
    if let (Some(d), Value::Object(f)) = (data.as_object_mut(), &fields) {
        for (k, v) in f {
            d.insert(k.clone(), v.clone());
        }
    }
    rotate(&paths.data, DATA_OLD);
    append(&paths.data, &format!("{data}\n"));

    rotate(&paths.text, OLD);
    let mut text = String::new();
    let day = now.date_naive();
    if kind == "start" {
        let rule = "═".repeat(64);
        text.push_str(&format!(
            "\r\n{rule}\r\n  {}\r\n{rule}\r\n",
            started(
                st.lang,
                &date(st.lang, day),
                &now.format("%H:%M").to_string(),
                &fields
            )
        ));
    } else if st.day != Some(day) {
        text.push_str(&format!("\r\n── {} ──\r\n", date(st.lang, day)));
    }
    st.day = Some(day);
    if kind != "start" {
        text.push_str(&format!(
            "{}  {}\r\n",
            now.format("%H:%M:%S"),
            sentence(st.lang, kind, &fields)
        ));
    }
    append(&paths.text, &text);
}

fn s<'a>(f: &'a Value, k: &str) -> &'a str {
    f.get(k).and_then(Value::as_str).unwrap_or("")
}
fn n(f: &Value, k: &str) -> f64 {
    f.get(k).and_then(Value::as_f64).unwrap_or(0.0)
}
fn codes(f: &Value, k: &str) -> String {
    f.get(k)
        .and_then(Value::as_array)
        .map(|a| a.iter().filter_map(Value::as_str).collect::<Vec<_>>().join(", "))
        .unwrap_or_default()
}

fn date(lang: Lang, d: NaiveDate) -> String {
    const RU: [&str; 12] = [
        "января",
        "февраля",
        "марта",
        "апреля",
        "мая",
        "июня",
        "июля",
        "августа",
        "сентября",
        "октября",
        "ноября",
        "декабря",
    ];
    const EN: [&str; 12] = [
        "January",
        "February",
        "March",
        "April",
        "May",
        "June",
        "July",
        "August",
        "September",
        "October",
        "November",
        "December",
    ];
    let m = d.month0() as usize;
    match lang {
        Lang::Ru => format!("{} {} {}", d.day(), RU[m], d.year()),
        Lang::En => format!("{} {} {}", d.day(), EN[m], d.year()),
        Lang::Ja => format!("{}年{}月{}日", d.year(), d.month(), d.day()),
    }
}

/// "23 min 05 s" and the like.
fn duration(lang: Lang, secs: f64) -> String {
    let t = secs.round() as u64;
    let (h, m, sec) = (t / 3600, t / 60 % 60, t % 60);
    match lang {
        Lang::Ru if h > 0 => format!("{h} ч {m:02} мин"),
        Lang::Ru if m > 0 => format!("{m} мин {sec:02} с"),
        Lang::Ru => format!("{sec} с"),
        Lang::En if h > 0 => format!("{h} h {m:02} min"),
        Lang::En if m > 0 => format!("{m} min {sec:02} s"),
        Lang::En => format!("{sec} s"),
        Lang::Ja if h > 0 => format!("{h}時間{m:02}分"),
        Lang::Ja if m > 0 => format!("{m}分{sec:02}秒"),
        Lang::Ja => format!("{sec}秒"),
    }
}

fn started(lang: Lang, day: &str, time: &str, f: &Value) -> String {
    let (v, os) = (s(f, "version"), s(f, "os"));
    match lang {
        Lang::Ru => format!("Запуск программы · {day}, {time} · версия {v} · {os}"),
        Lang::En => format!("Program started · {day}, {time} · version {v} · {os}"),
        Lang::Ja => format!("プログラム起動 · {day} {time} · バージョン {v} · {os}"),
    }
}

fn unit_name(lang: Lang, unit: &str) -> &'static str {
    match (lang, unit) {
        (Lang::Ru, "engine") => "двигатель (EF)",
        (Lang::Ru, "engine1996") => "двигатель, старый (ED)",
        (Lang::Ru, "at") => "АКПП (EA)",
        (Lang::Ru, "hicas") => "S-HICAS (E4)",
        (Lang::Ru, "aircon") => "кондиционер (DF)",
        (Lang::En, "engine") => "engine (EF)",
        (Lang::En, "engine1996") => "engine, older (ED)",
        (Lang::En, "at") => "A/T (EA)",
        (Lang::En, "hicas") => "S-HICAS (E4)",
        (Lang::En, "aircon") => "air conditioning (DF)",
        (Lang::Ja, "engine") => "エンジン (EF)",
        (Lang::Ja, "engine1996") => "エンジン旧型 (ED)",
        (Lang::Ja, "at") => "AT (EA)",
        (Lang::Ja, "hicas") => "S-HICAS (E4)",
        (Lang::Ja, "aircon") => "エアコン (DF)",
        _ => "?",
    }
}

/// What an error code means for the person at the car; the technical message follows in brackets.
fn error_text(lang: Lang, code: &str) -> &'static str {
    match (lang, code) {
        (Lang::Ru, "no-answer") => {
            "блок не отвечает. Проверьте: зажигание включено, кабель вставлен в разъём до конца"
        }
        (Lang::Ru, "timeout") => "блок перестал отвечать посреди обмена. Проверьте кабель и разъём",
        (Lang::Ru, "port") => "не удалось открыть порт: он занят другой программой или кабель отключён",
        (Lang::Ru, "io") => "ошибка порта — возможно, кабель выдернули",
        (Lang::Ru, "echo" | "integrity") => {
            "блок ответил с искажениями. Обычно помогает переподключиться; если повторяется — кабель"
        }
        (Lang::Ru, "files") => "не удалось прочитать или записать файл",
        (Lang::Ru, "busy") => "эта запись сейчас пишется — сначала остановите её",
        (Lang::Ru, _) => "ошибка",
        (Lang::En, "no-answer") => {
            "the unit does not answer. Check: ignition on, cable pushed fully into the socket"
        }
        (Lang::En, "timeout") => "the unit stopped answering mid-exchange. Check the cable and the socket",
        (Lang::En, "port") => "could not open the port: another program has it, or the cable is unplugged",
        (Lang::En, "io") => "port error — the cable may have been pulled out",
        (Lang::En, "echo" | "integrity") => {
            "the unit's reply was garbled. Reconnecting usually helps; if it repeats, suspect the cable"
        }
        (Lang::En, "files") => "could not read or write a file",
        (Lang::En, "busy") => "this recording is being written now — stop it first",
        (Lang::En, _) => "error",
        (Lang::Ja, "no-answer") => {
            "ユニットが応答しません。イグニッション ON とケーブルの差し込みを確認してください"
        }
        (Lang::Ja, "timeout") => {
            "通信中にユニットが応答しなくなりました。ケーブルとコネクタを確認してください"
        }
        (Lang::Ja, "port") => "ポートを開けません。他のプログラムが使用中か、ケーブルが外れています",
        (Lang::Ja, "io") => "ポートのエラー。ケーブルが抜けた可能性があります",
        (Lang::Ja, "echo" | "integrity") => {
            "応答が乱れました。再接続で直ることが多く、繰り返す場合はケーブルを疑ってください"
        }
        (Lang::Ja, "files") => "ファイルの読み書きに失敗しました",
        (Lang::Ja, "busy") => "この記録は書き込み中です。先に停止してください",
        (Lang::Ja, _) => "エラー",
    }
}

fn sentence(lang: Lang, kind: &str, f: &Value) -> String {
    use Lang::*;
    let unit = |at: bool| match (lang, at) {
        (Ru, false) => "блок двигателя",
        (Ru, true) => "блок АКПП",
        (En, false) => "engine unit",
        (En, true) => "A/T unit",
        (Ja, false) => "エンジン ECU",
        (Ja, true) => "AT ECU",
    };
    match kind {
        "connect" => {
            let src = if f.get("simulated").and_then(Value::as_bool) == Some(true) {
                match lang {
                    Ru => "симулятор",
                    En => "simulator",
                    Ja => "シミュレータ",
                }
            } else {
                s(f, "source")
            };
            let at = s(f, "unit") == "at";
            let rts = if f.get("rts").and_then(Value::as_bool) == Some(true) {
                match lang {
                    Ru => ", линия RTS включена",
                    En => ", RTS line on",
                    Ja => "、RTS 線 ON",
                }
            } else {
                ""
            };
            match lang {
                Ru => format!("Подключение: {src}, {}{rts}", unit(at)),
                En => format!("Connecting: {src}, {}{rts}", unit(at)),
                Ja => format!("接続開始: {src}、{}{rts}", unit(at)),
            }
        }
        "connected" => {
            let (pn, veh, eng) = (s(f, "partNumber"), s(f, "vehicle"), s(f, "engine"));
            let (p, miss) = (n(f, "params"), n(f, "missing"));
            let paced = if f.get("pacedInit").and_then(Value::as_bool) == Some(true) {
                match lang {
                    Ru => ". Блок ответил только на подключение по одному байту",
                    En => ". The unit answered only the byte-by-byte init",
                    Ja => "。1 バイトずつの初期化にのみ応答",
                }
            } else {
                ""
            };
            match lang {
                Ru => format!(
                    "✓ Связь есть: {veh}{}, номер ЭБУ {pn}. Параметров: {p}{}{paced}",
                    if eng.is_empty() {
                        " (двигатель не распознан)".into()
                    } else {
                        format!(" {eng}")
                    },
                    if miss > 0.0 {
                        format!(", не отдаёт: {miss}")
                    } else {
                        String::new()
                    }
                ),
                En => format!(
                    "✓ Connected: {veh}{}, ECU part number {pn}. Parameters: {p}{}{paced}",
                    if eng.is_empty() {
                        " (engine not recognised)".into()
                    } else {
                        format!(" {eng}")
                    },
                    if miss > 0.0 {
                        format!(", not given: {miss}")
                    } else {
                        String::new()
                    }
                ),
                Ja => format!(
                    "✓ 接続完了: {veh}{}、ECU 品番 {pn}。項目数 {p}{}{paced}",
                    if eng.is_empty() {
                        "（エンジン不明）".into()
                    } else {
                        format!(" {eng}")
                    },
                    if miss > 0.0 {
                        format!("、未対応 {miss}")
                    } else {
                        String::new()
                    }
                ),
            }
        }
        "initHeard" => {
            let b = s(f, "bytes");
            match (lang, b.is_empty()) {
                (Ru, true) => "  Блок молчит: в ответ не пришло ни одного байта".into(),
                (Ru, false) => format!("  Что-то пришло, но не тот ответ: {b}"),
                (En, true) => "  The unit is silent: not a single byte came back".into(),
                (En, false) => format!("  Something came back, but not the expected answer: {b}"),
                (Ja, true) => "  応答なし: 1 バイトも返ってきません".into(),
                (Ja, false) => format!("  応答はありましたが想定外です: {b}"),
            }
        }
        "error" => {
            let code = s(f, "code");
            let msg = s(f, "message");
            let head = match lang {
                Ru => "✗ ОШИБКА",
                En => "✗ ERROR",
                Ja => "✗ エラー",
            };
            format!("{head}: {} [{msg}]", error_text(lang, code))
        }
        "liveStart" => {
            let rec = s(f, "recording");
            match (lang, rec.is_empty()) {
                (Ru, true) => "▶ Живые данные (без записи)".into(),
                (Ru, false) => format!("▶ Живые данные, идёт запись «{}»", rec.trim_end_matches(".ecrec")),
                (En, true) => "▶ Live data (not recording)".into(),
                (En, false) => format!("▶ Live data, recording “{}”", rec.trim_end_matches(".ecrec")),
                (Ja, true) => "▶ データモニタ開始（記録なし）".into(),
                (Ja, false) => format!("▶ データモニタ開始、記録「{}」", rec.trim_end_matches(".ecrec")),
            }
        }
        "recordingSaved" => {
            let (file, secs, dropped) = (
                s(f, "file").trim_end_matches(".ecrec"),
                n(f, "seconds"),
                n(f, "dropped"),
            );
            let d = duration(lang, secs);
            match lang {
                Ru => format!(
                    "■ Запись сохранена: «{file}», {d}, {}",
                    if dropped > 0.0 {
                        format!("потеряно кадров: {dropped}")
                    } else {
                        "без потерь".into()
                    }
                ),
                En => format!(
                    "■ Recording saved: “{file}”, {d}, {}",
                    if dropped > 0.0 {
                        format!("frames lost: {dropped}")
                    } else {
                        "nothing lost".into()
                    }
                ),
                Ja => format!(
                    "■ 記録を保存: 「{file}」、{d}、{}",
                    if dropped > 0.0 {
                        format!("欠落フレーム {dropped}")
                    } else {
                        "欠落なし".into()
                    }
                ),
            }
        }
        "liveStop" => match lang {
            Ru => "■ Живые данные остановлены".into(),
            En => "■ Live data stopped".into(),
            Ja => "■ データモニタ停止".into(),
        },
        "linkLost" => match lang {
            Ru => "⚠ Связь с блоком пропала — программа пробует восстановить её сама".into(),
            En => "⚠ Lost the link to the unit — the program is trying to get it back".into(),
            Ja => "⚠ ユニットとの通信が途切れました。自動で復旧を試みています".into(),
        },
        "linkRestored" => {
            let secs = n(f, "seconds");
            match lang {
                Ru => format!("✓ Связь восстановлена через {secs} с, запись продолжается"),
                En => format!("✓ Link restored after {secs} s, the recording goes on"),
                Ja => format!("✓ {secs} 秒後に通信が復旧し、記録を続けています"),
            }
        }
        "linkGaveUp" => {
            let secs = n(f, "seconds");
            match lang {
                Ru => format!("✗ Связь не вернулась за {secs} с — живые данные остановлены, запись сохранена. Проверьте кабель и зажигание"),
                En => format!("✗ The link did not come back within {secs} s — live data stopped, the recording is saved. Check the cable and the ignition"),
                Ja => format!("✗ {secs} 秒以内に通信が復旧しませんでした。データモニタを停止し、記録は保存しました。ケーブルとイグニッションを確認してください"),
            }
        }
        "recordingDeleted" => {
            let file = s(f, "file").trim_end_matches(".ecrec");
            match lang {
                Ru => format!("Запись «{file}» перенесена в «Recordings\\Deleted»"),
                En => format!("Recording “{file}” moved to “Recordings\\Deleted”"),
                Ja => format!("記録「{file}」を「Recordings\\Deleted」へ移動"),
            }
        }
        "recordingTrimmed" => {
            let file = s(f, "file").trim_end_matches(".ecrec");
            let (a, b) = (n(f, "fromMs") / 1000.0, n(f, "toMs") / 1000.0);
            match lang {
                Ru => format!("Запись «{file}» обрезана: оставлено с {a:.0} по {b:.0} с, полная копия — в «Recordings\\Deleted»"),
                En => format!("Recording “{file}” trimmed to {a:.0}–{b:.0} s; the full copy is in “Recordings\\Deleted”"),
                Ja => format!("記録「{file}」をトリミング（{a:.0}〜{b:.0} 秒）。元の記録は「Recordings\\Deleted」にあります"),
            }
        }
        "unitsFound" => {
            let names = |k: &str| -> String {
                f.get(k)
                    .and_then(Value::as_array)
                    .map(|a| {
                        a.iter()
                            .filter_map(Value::as_str)
                            .map(|u| unit_name(lang, u))
                            .collect::<Vec<_>>()
                            .join(", ")
                    })
                    .unwrap_or_default()
            };
            let (yes, no) = (names("answered"), names("silent"));
            // Units that did not answer the init but sent something back.
            let heard = f
                .get("heard")
                .and_then(Value::as_array)
                .map(|a| {
                    a.iter()
                        .map(|h| format!("{}: {}", unit_name(lang, s(h, "unit")), s(h, "bytes")))
                        .collect::<Vec<_>>()
                        .join(", ")
                })
                .filter(|x| !x.is_empty())
                .map(|x| match lang {
                    Ru => format!("; пришли байты — {x}"),
                    En => format!("; bytes came back — {x}"),
                    Ja => format!("、受信バイト — {x}"),
                })
                .unwrap_or_default();
            let dash = |x: String| if x.is_empty() { "—".to_string() } else { x };
            let rts = if f.get("rts").and_then(Value::as_bool) == Some(true) {
                match lang {
                    Ru => " (линия RTS включена)",
                    En => " (RTS line on)",
                    Ja => "（RTS 線 ON）",
                }
            } else {
                ""
            };
            match lang {
                Ru => format!(
                    "Поиск блоков{rts}: отвечают — {}; молчат — {}{heard}",
                    dash(yes),
                    dash(no)
                ),
                En => format!(
                    "Unit finder{rts}: answering — {}; silent — {}{heard}",
                    dash(yes),
                    dash(no)
                ),
                Ja => format!(
                    "ユニット検索{rts}: 応答あり — {}、応答なし — {}{heard}",
                    dash(yes),
                    dash(no)
                ),
            }
        }
        "disconnect" => match lang {
            Ru => "Отключение".into(),
            En => "Disconnected".into(),
            Ja => "切断".into(),
        },
        "clearCodes" => {
            let c = codes(f, "before");
            match lang {
                Ru => format!(
                    "Стирание кодов по вашей команде. Было: {}",
                    if c.is_empty() {
                        "нет кодов".into()
                    } else {
                        c
                    }
                ),
                En => format!(
                    "Clearing codes at your command. Before: {}",
                    if c.is_empty() { "none".into() } else { c }
                ),
                Ja => format!(
                    "指示によりコード消去。消去前: {}",
                    if c.is_empty() { "なし".into() } else { c }
                ),
            }
        }
        "codesCleared" => {
            let c = codes(f, "after");
            match (lang, c.is_empty()) {
                (Ru, true) => "✓ После стирания кодов нет".into(),
                (Ru, false) => {
                    format!("После стирания остались: {c} — неисправность, скорее всего, есть сейчас")
                }
                (En, true) => "✓ No codes after clearing".into(),
                (En, false) => {
                    format!("Still there after clearing: {c} — the fault is most likely present now")
                }
                (Ja, true) => "✓ 消去後のコードなし".into(),
                (Ja, false) => format!("消去後も残ったコード: {c}（現在も故障している可能性が高い）"),
            }
        }
        "bundle" => {
            let (file, count) = (s(f, "file"), n(f, "count"));
            match lang {
                Ru => format!("Собран архив для разработчика: «{file}», файлов: {count}"),
                En => format!("Developer bundle packed: “{file}”, {count} files"),
                Ja => format!("開発者向けファイルを作成: 「{file}」、{count} 件"),
            }
        }
        "crash" => {
            let (what, place) = (s(f, "what"), s(f, "place"));
            match lang {
                Ru => format!("✗✗ СБОЙ ПРОГРАММЫ: {what} [{place}]. Пришлите архив для разработчика."),
                En => format!("✗✗ PROGRAM CRASH: {what} [{place}]. Please send the developer bundle."),
                Ja => {
                    format!("✗✗ プログラム異常終了: {what} [{place}]。開発者向けファイルを送ってください。")
                }
            }
        }
        _ => {
            let text = s(f, "text");
            match lang {
                Ru => format!("Заметка программы: {text}"),
                En => format!("Program note: {text}"),
                Ja => format!("プログラムのメモ: {text}"),
            }
        }
    }
}

/// The interface tells the log which language to write in; remembered for the next start.
#[tauri::command]
pub fn set_log_lang(lang: String) {
    let l = Lang::parse(&lang);
    if let Ok(mut st) = STATE.lock() {
        st.lang = l;
    }
    if let Some(p) = PATHS.get() {
        let _ = fs::write(&p.lang, l.code());
    }
}

/// For the UI: script errors and anything the interface wants on record.
#[tauri::command]
pub fn app_log(line: String) {
    let line: String = line.chars().take(2000).collect();
    event("note", json!({ "text": format!("ui: {line}") }));
}

/// Events for the log screen, oldest first: the previous file, then the current one.
#[tauri::command]
pub fn read_app_log() -> Vec<Value> {
    let Some(p) = PATHS.get() else { return Vec::new() };
    let mut out = Vec::new();
    for path in [p.data.with_file_name(DATA_OLD), p.data.clone()] {
        let Ok(text) = fs::read_to_string(&path) else {
            continue;
        };
        out.extend(text.lines().filter_map(|l| serde_json::from_str::<Value>(l).ok()));
    }
    out
}

/// The data log's path, for the developer bundle.
pub fn data_files() -> Vec<PathBuf> {
    PATHS
        .get()
        .map(|p| vec![p.data.with_file_name(DATA_OLD), p.data.clone()])
        .unwrap_or_default()
        .into_iter()
        .filter(|p| p.is_file())
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sentences_read_plainly() {
        let f = json!({ "file": "2026-12-01 11-23 Elgrand E50.ecrec", "seconds": 1385.0, "dropped": 0 });
        assert_eq!(
            sentence(Lang::Ru, "recordingSaved", &f),
            "■ Запись сохранена: «2026-12-01 11-23 Elgrand E50», 23 мин 05 с, без потерь"
        );
        let e = json!({ "code": "no-answer", "message": "the ECU does not answer" });
        assert!(sentence(Lang::En, "error", &e).starts_with("✗ ERROR: the unit does not answer"));
        assert_eq!(
            sentence(Lang::Ru, "codesCleared", &json!({ "after": [] })),
            "✓ После стирания кодов нет"
        );
        assert_eq!(
            date(
                Lang::Ja,
                NaiveDate::from_ymd_opt(2026, 12, 1).expect("valid date")
            ),
            "2026年12月1日"
        );
        assert_eq!(duration(Lang::En, 42.0), "42 s");
    }
}
