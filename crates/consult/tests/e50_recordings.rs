//! The E50 recordings of 2026-11-30 played through the simulator: every value must come out of
//! the wire, the frame reader and the decoders exactly as it was recorded.

use std::path::PathBuf;
use std::sync::{Arc, Mutex};

use consult::profile::elgrand_e50;
use consult::{Ecu, Param, SimEcu};

/// Recording column → param id.
const COLUMNS: &[(&str, &str)] = &[
    ("rpm", "rpm"),
    ("mafLh", "maf_b1"),
    ("coolant", "coolant"),
    ("o2Lh", "o2_b1"),
    ("o2Rh", "o2_b2"),
    ("speed", "speed"),
    ("battery", "battery"),
    ("tps", "tps"),
    ("injLh", "inj_b1"),
    ("injRh", "inj_b2"),
    ("timing", "timing"),
    ("aac", "aac"),
    ("afAlphaLh", "alpha_b1"),
    ("afAlphaRh", "alpha_b2"),
    ("afLearnLh", "learn_b1"),
    ("afLearnRh", "learn_b2"),
    ("bits13", "bits_13"),
    ("bits1e", "bits_1e"),
    ("bits1f", "bits_1f"),
    ("mrFcMnt", "bits_21"),
];

struct Recording {
    params: Vec<Param>,
    rows: Vec<Vec<f64>>,
}

fn load(name: &str) -> Recording {
    let path = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("../../fixtures/e50")
        .join(name);
    let text = std::fs::read_to_string(&path).expect("fixture");
    let mut lines = text.lines();
    let header: Vec<&str> = lines
        .next()
        .expect("header")
        .split(',')
        .map(|h| h.split(' ').next().unwrap_or(h))
        .collect();
    let profile = elgrand_e50();
    let mut cols = Vec::new();
    let mut params = Vec::new();
    for (i, h) in header.iter().enumerate() {
        let id = COLUMNS
            .iter()
            .find(|(c, _)| c == h)
            .map(|(_, id)| (*id).to_owned())
            .or_else(|| h.starts_with("reg_").then(|| (*h).to_owned()));
        if let Some(p) = id.and_then(|id| profile.param(&id).cloned()) {
            cols.push(i);
            params.push(p);
        }
    }
    let rows = lines
        .map(|l| {
            let f: Vec<&str> = l.split(',').collect();
            cols.iter()
                .map(|&i| f[i].parse::<f64>().expect("number"))
                .collect()
        })
        .collect();
    Recording { params, rows }
}

fn replay(name: &str, expected_params: usize) {
    let rec = load(name);
    assert_eq!(rec.params.len(), expected_params);
    let rows = Arc::new(Mutex::new(rec.rows.clone().into_iter()));
    let params = rec.params.clone();
    let feed_rows = Arc::clone(&rows);
    let sim = SimEcu::e50().with_feed(Box::new(move |values| {
        if let Some(row) = feed_rows.lock().expect("lock").next() {
            for (p, v) in params.iter().zip(row) {
                for (r, b) in p.regs.iter().zip(p.decode.bytes(v)) {
                    values[usize::from(*r)] = b;
                }
            }
        }
    }));

    // One list per ≤ 20 registers, each checked against the whole recording.
    let mut ecu = Ecu::new(sim);
    ecu.connect().expect("connect");
    for chunk in rec.params.chunks(10) {
        *rows.lock().expect("lock") = rec.rows.clone().into_iter();
        let offset = rec.params.iter().position(|p| p == &chunk[0]).expect("offset");
        let regs: Vec<u8> = chunk.iter().flat_map(|p| p.regs.clone()).collect();
        let list = consult::live::List {
            params: chunk.to_vec(),
        };
        let mut stream = ecu.stream(&regs).expect("stream");
        for (n, row) in rec.rows.iter().take(rec.rows.len() - 1).enumerate() {
            let values = list.decode(&stream.next_frame().expect("frame"));
            for (k, (id, v)) in values.iter().enumerate() {
                let p = &chunk[k];
                let want = row[offset + k];
                assert!(
                    (v - want).abs() <= p.decode.resolution() / 2.0 + 1e-6,
                    "{name} row {n} {id}: got {v}, recorded {want}"
                );
            }
        }
        stream.stop().expect("stop");
    }
    assert_eq!(ecu.dropped_frames(), 0);
}

#[test]
fn warm_idle_recording() {
    replay("2026-11-30-idle.csv", 20);
}

#[test]
fn key_on_recording_with_unknown_registers() {
    replay("2026-11-30-key-on.csv", 30);
}
