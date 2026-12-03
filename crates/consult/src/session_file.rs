//! Session recordings (`.ecrec`), see docs/recording-format.md.
//!
//! A recording keeps the raw frames, not just values: the header carries the decoding of every
//! param as it was at recording time, so a file decodes the same way after formulas change, and
//! can be decoded again with corrected formulas.

use std::io::{self, Write};
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};

use crate::params::{Decode, Param};
use crate::recording::Recording;

pub const FORMAT: &str = "elgrand-consult-recording";
pub const VERSION: u32 = 1;
pub const EXTENSION: &str = "ecrec";

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ParamDef {
    pub id: String,
    pub regs: Vec<u8>,
    pub unit: String,
    pub decode: Decode,
}

impl From<&Param> for ParamDef {
    fn from(p: &Param) -> Self {
        ParamDef {
            id: p.id.clone(),
            regs: p.regs.clone(),
            unit: p.unit.to_owned(),
            decode: p.decode,
        }
    }
}

impl ParamDef {
    pub fn value(&self, bytes: &[u8]) -> f64 {
        self.decode.value(bytes)
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Header {
    pub format: String,
    pub version: u32,
    pub app: String,
    /// Local time with offset, RFC 3339.
    pub started_at: String,
    /// Port name or `simulator`.
    pub source: String,
    pub simulated: bool,
    pub vehicle: String,
    pub engine: String,
    pub profile: String,
    pub part_number: Option<String>,
    pub part_hex: Option<String>,
    pub init_byte: u8,
    pub params: Vec<ParamDef>,
    /// Register lists by index; a frame names its list.
    pub lists: Vec<Vec<String>>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct CodeRec {
    pub code: String,
    pub starts: u8,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "k", rename_all = "lowercase")]
pub enum Line {
    Header(Box<Header>),
    /// `t` ms since start, `l` list index, `f` frame bytes as hex.
    Frame {
        t: u64,
        l: usize,
        f: String,
    },
    Mark {
        t: u64,
        text: String,
    },
    Codes {
        t: u64,
        codes: Vec<CodeRec>,
    },
    End {
        t: u64,
        dropped: u64,
    },
}

fn to_hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02X}")).collect()
}

fn from_hex(s: &str) -> Option<Vec<u8>> {
    if !s.len().is_multiple_of(2) {
        return None;
    }
    (0..s.len())
        .step_by(2)
        .map(|i| u8::from_str_radix(s.get(i..i + 2)?, 16).ok())
        .collect()
}

/// Writes a recording line by line. Flushes at least once a second, so a crash or a pulled cable
/// loses at most the last second.
pub struct Writer<W: Write> {
    out: W,
    lists: Vec<Vec<String>>,
    last_flush: Instant,
}

impl<W: Write> Writer<W> {
    pub fn new(mut out: W, header: Header) -> io::Result<Self> {
        let lists = header.lists.clone();
        write_line(&mut out, &Line::Header(Box::new(header)))?;
        out.flush()?;
        Ok(Writer {
            out,
            lists,
            last_flush: Instant::now(),
        })
    }

    /// Index of the list carrying exactly these param ids.
    pub fn list_index(&self, ids: &[String]) -> Option<usize> {
        self.lists.iter().position(|l| l == ids)
    }

    pub fn frame(&mut self, t: Duration, list: usize, bytes: &[u8]) -> io::Result<()> {
        self.line(&Line::Frame {
            t: ms(t),
            l: list,
            f: to_hex(bytes),
        })
    }

    pub fn mark(&mut self, t: Duration, text: &str) -> io::Result<()> {
        self.line(&Line::Mark {
            t: ms(t),
            text: text.to_owned(),
        })?;
        self.flush()
    }

    pub fn codes(&mut self, t: Duration, codes: Vec<CodeRec>) -> io::Result<()> {
        self.line(&Line::Codes { t: ms(t), codes })?;
        self.flush()
    }

    pub fn end(mut self, t: Duration, dropped: u64) -> io::Result<W> {
        self.line(&Line::End { t: ms(t), dropped })?;
        self.flush()?;
        Ok(self.out)
    }

    fn line(&mut self, line: &Line) -> io::Result<()> {
        write_line(&mut self.out, line)?;
        if self.last_flush.elapsed() >= Duration::from_secs(1) {
            self.flush()?;
        }
        Ok(())
    }

    fn flush(&mut self) -> io::Result<()> {
        self.last_flush = Instant::now();
        self.out.flush()
    }
}

fn ms(t: Duration) -> u64 {
    u64::try_from(t.as_millis()).unwrap_or(u64::MAX)
}

fn write_line(out: &mut impl Write, line: &Line) -> io::Result<()> {
    serde_json::to_writer(&mut *out, line)?;
    out.write_all(b"\n")
}

/// Time in ms and the latest value of every param at that moment.
pub type Row = (u64, Vec<Option<f64>>);

/// A recording read back.
#[derive(Debug, Clone)]
pub struct Session {
    pub header: Header,
    /// (t ms, list index, bytes)
    pub frames: Vec<(u64, usize, Vec<u8>)>,
    pub marks: Vec<(u64, String)>,
    pub codes: Vec<(u64, Vec<CodeRec>)>,
    /// `None` if the recording was cut off (crash, pulled cable).
    pub end: Option<(u64, u64)>,
    /// Lines that could not be read (a cut-off last line counts here).
    pub skipped_lines: usize,
}

/// Values of one param over time.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Series {
    pub id: String,
    pub unit: String,
    pub t: Vec<u64>,
    pub v: Vec<f64>,
}

impl Session {
    pub fn parse(text: &str) -> Result<Session, String> {
        let mut lines = text.lines().filter(|l| !l.trim().is_empty());
        let first = lines.next().ok_or("empty file")?;
        let header = match serde_json::from_str::<Line>(first) {
            Ok(Line::Header(h)) if h.format == FORMAT => *h,
            _ => return Err("not an Elgrand Consult recording".into()),
        };
        if header.version > VERSION {
            return Err(format!(
                "recording format {} is newer than this app",
                header.version
            ));
        }
        let mut s = Session {
            header,
            frames: Vec::new(),
            marks: Vec::new(),
            codes: Vec::new(),
            end: None,
            skipped_lines: 0,
        };
        for line in lines {
            match serde_json::from_str::<Line>(line) {
                Ok(Line::Frame { t, l, f }) => match from_hex(&f) {
                    Some(bytes) if s.list_len(l) == Some(bytes.len()) => s.frames.push((t, l, bytes)),
                    _ => s.skipped_lines += 1,
                },
                Ok(Line::Mark { t, text }) => s.marks.push((t, text)),
                Ok(Line::Codes { t, codes }) => s.codes.push((t, codes)),
                Ok(Line::End { t, dropped }) => s.end = Some((t, dropped)),
                Ok(Line::Header(_)) | Err(_) => s.skipped_lines += 1,
            }
        }
        Ok(s)
    }

    fn list_params(&self, l: usize) -> Option<Vec<&ParamDef>> {
        self.header
            .lists
            .get(l)?
            .iter()
            .map(|id| self.header.params.iter().find(|p| &p.id == id))
            .collect()
    }

    fn list_len(&self, l: usize) -> Option<usize> {
        Some(self.list_params(l)?.iter().map(|p| p.regs.len()).sum())
    }

    /// The part between `from` and `to` ms, its times starting again at 0. Marks and code reads
    /// outside the part are dropped; the end line gets the new length.
    pub fn trimmed(&self, from: u64, to: u64) -> Session {
        let inside = |t: u64| t >= from && t <= to;
        let last = self
            .frames
            .iter()
            .map(|f| f.0)
            .chain(self.marks.iter().map(|m| m.0))
            .chain(self.codes.iter().map(|c| c.0))
            .filter(|t| inside(*t))
            .max()
            .unwrap_or(from);
        Session {
            header: self.header.clone(),
            frames: self
                .frames
                .iter()
                .filter(|f| inside(f.0))
                .map(|(t, l, b)| (t - from, *l, b.clone()))
                .collect(),
            marks: self
                .marks
                .iter()
                .filter(|m| inside(m.0))
                .map(|(t, s)| (t - from, s.clone()))
                .collect(),
            codes: self
                .codes
                .iter()
                .filter(|c| inside(c.0))
                .map(|(t, c)| (t - from, c.clone()))
                .collect(),
            end: Some((
                self.end.map_or(last, |e| e.0.min(to).max(last)) - from,
                self.end.map_or(0, |e| e.1),
            )),
            skipped_lines: 0,
        }
    }

    /// The recording as file text, lines in time order.
    pub fn to_text(&self) -> String {
        let mut lines: Vec<(u64, Line)> = Vec::new();
        for (t, l, b) in &self.frames {
            lines.push((
                *t,
                Line::Frame {
                    t: *t,
                    l: *l,
                    f: to_hex(b),
                },
            ));
        }
        for (t, text) in &self.marks {
            lines.push((
                *t,
                Line::Mark {
                    t: *t,
                    text: text.clone(),
                },
            ));
        }
        for (t, codes) in &self.codes {
            lines.push((
                *t,
                Line::Codes {
                    t: *t,
                    codes: codes.clone(),
                },
            ));
        }
        // Stable: at equal times frames stay before marks and codes, as they were written.
        lines.sort_by_key(|(t, _)| *t);
        let mut out = Vec::new();
        let _ = write_line(&mut out, &Line::Header(Box::new(self.header.clone())));
        for (_, line) in &lines {
            let _ = write_line(&mut out, line);
        }
        if let Some((t, dropped)) = self.end {
            let _ = write_line(&mut out, &Line::End { t, dropped });
        }
        String::from_utf8(out).unwrap_or_default()
    }

    /// Codes read during the recording, each once.
    pub fn codes_seen(&self) -> Vec<String> {
        let mut out: Vec<String> = self
            .codes
            .iter()
            .flat_map(|(_, c)| c.iter().map(|r| r.code.clone()))
            .collect();
        out.sort();
        out.dedup();
        out
    }

    pub fn duration_ms(&self) -> u64 {
        self.end
            .map(|e| e.0)
            .or_else(|| self.frames.last().map(|f| f.0))
            .unwrap_or(0)
    }

    /// Every param over time, in header order (params never streamed have empty series).
    pub fn series(&self) -> Vec<Series> {
        let mut out: Vec<Series> = self
            .header
            .params
            .iter()
            .map(|p| Series {
                id: p.id.clone(),
                unit: p.unit.clone(),
                t: Vec::new(),
                v: Vec::new(),
            })
            .collect();
        let lists: Vec<Vec<(usize, &ParamDef)>> = (0..self.header.lists.len())
            .map(|l| {
                self.list_params(l)
                    .unwrap_or_default()
                    .into_iter()
                    .filter_map(|p| Some((self.header.params.iter().position(|q| q.id == p.id)?, p)))
                    .collect()
            })
            .collect();
        for (t, l, bytes) in &self.frames {
            let mut at = 0;
            for &(i, p) in &lists[*l] {
                let n = p.regs.len();
                out[i].t.push(*t);
                out[i].v.push(p.value(&bytes[at..at + n]));
                at += n;
            }
        }
        out
    }

    /// One row per frame with the latest known value of every param (empty before the first one).
    pub fn rows(&self) -> (Vec<&ParamDef>, Vec<Row>) {
        let params: Vec<&ParamDef> = self.header.params.iter().collect();
        let mut current: Vec<Option<f64>> = vec![None; params.len()];
        let mut rows = Vec::with_capacity(self.frames.len());
        for (t, l, bytes) in &self.frames {
            let mut at = 0;
            for p in self.list_params(*l).unwrap_or_default() {
                let n = p.regs.len();
                if let Some(i) = params.iter().position(|q| q.id == p.id) {
                    current[i] = Some(p.value(&bytes[at..at + n]));
                }
                at += n;
            }
            rows.push((*t, current.clone()));
        }
        (params, rows)
    }

    /// CSV with `t [s]` and one `id [unit]` column per param; readable by `recording::parse_csv`.
    pub fn to_csv(&self) -> String {
        let (params, rows) = self.rows();
        let mut out = String::from("t [s]");
        for p in &params {
            out.push_str(&format!(",{} [{}]", p.id, p.unit));
        }
        out.push('\n');
        for (t, values) in rows {
            out.push_str(&format!("{:.3}", t as f64 / 1000.0));
            for v in values {
                out.push(',');
                if let Some(v) = v {
                    out.push_str(&format!("{}", (v * 1000.0).round() / 1000.0));
                }
            }
            out.push('\n');
        }
        out
    }

    /// The recording as simulator input: rows from the first row where every param is known.
    pub fn to_recording(&self, profile_params: &[Param]) -> Recording {
        let (params, rows) = self.rows();
        let keep: Vec<(usize, Param)> = params
            .iter()
            .enumerate()
            .filter_map(|(i, d)| Some((i, profile_params.iter().find(|p| p.id == d.id)?.clone())))
            .collect();
        let rows = rows
            .into_iter()
            .filter_map(|(_, values)| keep.iter().map(|(i, _)| values[*i]).collect::<Option<Vec<f64>>>())
            .collect();
        Recording {
            params: keep.into_iter().map(|(_, p)| p).collect(),
            rows,
        }
    }
}

/// File name for a new recording: `2026-11-30 17-48 Elgrand E50.ecrec`.
pub fn file_name(date: &str, time_hm: &str, vehicle_short: &str, simulated_label: Option<&str>) -> String {
    match simulated_label {
        Some(label) => format!("{date} {time_hm} {vehicle_short} ({label}).{EXTENSION}"),
        None => format!("{date} {time_hm} {vehicle_short}.{EXTENSION}"),
    }
}

/// File name with a user title appended: `… Elgrand E50 — прогрев.ecrec`. The title is cleaned
/// of characters Windows does not allow in file names.
pub fn renamed(base_without_title: &str, title: &str) -> String {
    let clean: String = title
        .chars()
        .map(|c| {
            if "<>:\"/\\|?*".contains(c) || c.is_control() {
                ' '
            } else {
                c
            }
        })
        .collect::<String>()
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ");
    if clean.is_empty() {
        format!("{base_without_title}.{EXTENSION}")
    } else {
        format!("{base_without_title} — {clean}.{EXTENSION}")
    }
}

/// The part of a recording's file name before ` — title` and the extension.
pub fn base_of(file_name: &str) -> &str {
    let stem = file_name
        .strip_suffix(&format!(".{EXTENSION}"))
        .unwrap_or(file_name);
    stem.split(" — ").next().unwrap_or(stem)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::live::Plan;
    use crate::profile::elgrand_e50;

    fn header() -> Header {
        let p = elgrand_e50();
        let plan = Plan::new(&p.params, p.fast);
        Header {
            format: FORMAT.into(),
            version: VERSION,
            app: "test".into(),
            started_at: "2026-11-30T17:48:00+07:00".into(),
            source: "simulator".into(),
            simulated: true,
            vehicle: p.vehicle.into(),
            engine: p.engine.into(),
            profile: p.id.into(),
            part_number: Some("23710-VE460".into()),
            part_hex: None,
            init_byte: 0xEF,
            params: p.params.iter().map(ParamDef::from).collect(),
            lists: plan
                .lists()
                .map(|l| l.params.iter().map(|p| p.id.clone()).collect())
                .collect(),
        }
    }

    #[test]
    fn round_trip() {
        let h = header();
        let fast_len: usize = h.lists[0]
            .iter()
            .map(|id| h.params.iter().find(|p| &p.id == id).map_or(0, |p| p.regs.len()))
            .sum();
        let mut w = Writer::new(Vec::new(), h).expect("header");
        let mut frame = vec![0u8; fast_len];
        frame[1] = 61; // rpm LSB
        w.frame(Duration::from_millis(40), 0, &frame).expect("frame");
        w.mark(Duration::from_millis(50), "2500 об/мин").expect("mark");
        w.codes(
            Duration::from_millis(60),
            vec![CodeRec {
                code: "21".into(),
                starts: 9,
            }],
        )
        .expect("codes");
        frame[1] = 62;
        w.frame(Duration::from_millis(80), 0, &frame).expect("frame");
        let bytes = w.end(Duration::from_millis(100), 3).expect("end");

        let s = Session::parse(std::str::from_utf8(&bytes).expect("utf8")).expect("parse");
        assert_eq!(s.frames.len(), 2);
        assert_eq!(s.marks, [(50, "2500 об/мин".to_owned())]);
        assert_eq!(s.end, Some((100, 3)));
        assert_eq!(s.skipped_lines, 0);
        let rpm = s.series().into_iter().find(|x| x.id == "rpm").expect("rpm");
        assert_eq!(rpm.t, [40, 80]);
        assert_eq!(rpm.v, [762.5, 775.0]);
        let csv = s.to_csv();
        assert!(csv.starts_with("t [s],rpm [rpm],"), "{csv}");
        assert!(csv.lines().nth(2).expect("row").starts_with("0.080,775,"));
    }

    #[test]
    fn trimming_keeps_the_part_and_restarts_time() {
        let h = header();
        let fast_len: usize = h.lists[0]
            .iter()
            .map(|id| h.params.iter().find(|p| &p.id == id).map_or(0, |p| p.regs.len()))
            .sum();
        let mut w = Writer::new(Vec::new(), h).expect("header");
        let frame = vec![0u8; fast_len];
        for ms in [0, 1000, 2000, 3000, 4000] {
            w.frame(Duration::from_millis(ms), 0, &frame).expect("frame");
        }
        w.mark(Duration::from_millis(500), "before").expect("mark");
        w.mark(Duration::from_millis(2500), "inside").expect("mark");
        w.codes(
            Duration::from_millis(2600),
            vec![CodeRec {
                code: "34".into(),
                starts: 1,
            }],
        )
        .expect("codes");
        let bytes = w.end(Duration::from_millis(4200), 2).expect("end");
        let s = Session::parse(std::str::from_utf8(&bytes).expect("utf8")).expect("parse");

        let cut = s.trimmed(1000, 3000);
        assert_eq!(
            cut.frames.iter().map(|f| f.0).collect::<Vec<_>>(),
            [0, 1000, 2000]
        );
        assert_eq!(cut.marks, [(1500, "inside".to_owned())]);
        assert_eq!(cut.end, Some((2000, 2)));
        assert_eq!(cut.codes_seen(), ["34"]);
        let back = Session::parse(&cut.to_text()).expect("parse again");
        assert_eq!(back.frames, cut.frames);
        assert_eq!(back.marks, cut.marks);
        assert_eq!(back.end, cut.end);
        assert_eq!(back.skipped_lines, 0);
    }

    #[test]
    fn cut_off_recording_keeps_what_was_written() {
        let mut w = Writer::new(Vec::new(), header()).expect("header");
        w.mark(Duration::from_millis(10), "a").expect("mark");
        let mut bytes = w.out.clone();
        bytes.extend_from_slice(br#"{"k":"frame","t":20,"l":0,"f":"00"#);
        let s = Session::parse(&String::from_utf8(bytes).expect("utf8")).expect("parse");
        assert_eq!(s.marks.len(), 1);
        assert_eq!(s.end, None);
        assert_eq!(s.skipped_lines, 1);
    }

    #[test]
    fn rejects_other_files() {
        assert!(Session::parse("").is_err());
        assert!(Session::parse("rpm [rpm]\n700\n").is_err());
        let mut h = header();
        h.version = VERSION + 1;
        let w = Writer::new(Vec::new(), h).expect("header");
        assert!(Session::parse(std::str::from_utf8(&w.out).expect("utf8")).is_err());
    }

    #[test]
    fn names() {
        assert_eq!(
            file_name("2026-11-30", "17-48", "Elgrand E50", None),
            "2026-11-30 17-48 Elgrand E50.ecrec"
        );
        assert_eq!(
            file_name("2026-11-30", "17-48", "Elgrand E50", Some("simulator")),
            "2026-11-30 17-48 Elgrand E50 (simulator).ecrec"
        );
        let base = base_of("2026-11-30 17-48 Elgrand E50 — прогрев.ecrec");
        assert_eq!(base, "2026-11-30 17-48 Elgrand E50");
        assert_eq!(
            renamed(base, " холостой: ход? "),
            "2026-11-30 17-48 Elgrand E50 — холостой ход.ecrec"
        );
        assert_eq!(renamed(base, "  "), "2026-11-30 17-48 Elgrand E50.ecrec");
    }
}
