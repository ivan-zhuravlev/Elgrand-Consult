//! The E50 recordings of 2026-11-30 played through the simulator: every value must come out of
//! the wire, the frame reader and the decoders exactly as it was recorded.

use std::path::PathBuf;

use consult::live::List;
use consult::profile::elgrand_e50;
use consult::recording::parse_csv;
use consult::{Ecu, SimEcu};

fn replay(name: &str, expected_params: usize) {
    let path = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("../../fixtures/e50")
        .join(name);
    let rec = parse_csv(&std::fs::read_to_string(path).expect("fixture"), &elgrand_e50()).expect("parse");
    assert_eq!(rec.params.len(), expected_params);

    // Lists of ≤ 20 registers, each checked against the whole recording.
    for (c, chunk) in rec.params.chunks(10).enumerate() {
        let mut ecu = Ecu::new(SimEcu::e50().with_feed(rec.feed(false)));
        ecu.connect().expect("connect");
        let list = List {
            params: chunk.to_vec(),
        };
        let mut stream = ecu.stream(&list.regs()).expect("stream");
        for (n, row) in rec.rows.iter().take(rec.rows.len() - 1).enumerate() {
            let values = list.decode(&stream.next_frame().expect("frame"));
            for (k, (id, v)) in values.iter().enumerate() {
                let want = row[c * 10 + k];
                assert!(
                    (v - want).abs() <= chunk[k].decode.resolution() / 2.0 + 1e-6,
                    "{name} row {n} {id}: got {v}, recorded {want}"
                );
            }
        }
        stream.stop().expect("stop");
        assert_eq!(ecu.dropped_frames(), 0);
    }
}

#[test]
fn warm_idle_recording() {
    replay("2026-11-30-idle.csv", 20);
}

#[test]
fn key_on_recording_with_unknown_registers() {
    replay("2026-11-30-key-on.csv", 30);
}
