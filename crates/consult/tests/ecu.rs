//! Client behaviour against the simulated ECU. Rule ids refer to docs/protocol.md.

use std::time::Duration;

use consult::ecu::{cmd, MAX_REGISTERS};
use consult::profile::elgrand_e50;
use consult::sim::{SimConfig, SimEcu};
use consult::{live, Ecu, Error, Link, Pace, Plan};

fn e50() -> Ecu<SimEcu> {
    Ecu::new(SimEcu::e50())
}

fn fast_regs() -> Vec<u8> {
    let p = elgrand_e50();
    Plan::new(&p.params, p.fast).fast.expect("fast list").regs()
}

#[test]
fn connects_with_ef_and_never_tries_ed() {
    let mut ecu = e50();
    assert_eq!(ecu.connect().expect("connect"), cmd::INIT_ENGINE);
    assert!(!ecu.link().written.contains(&cmd::INIT_ENGINE_1996));
}

#[test]
fn falls_back_to_ed() {
    let mut sim = SimEcu::e50();
    sim.config.init_byte = cmd::INIT_ENGINE_1996;
    let mut ecu = Ecu::new(sim);
    assert_eq!(ecu.connect().expect("connect"), cmd::INIT_ENGINE_1996);
    assert_eq!(
        ecu.part_number().expect("part number").text().as_deref(),
        Some("23710-VE460")
    );
}

#[test]
fn silent_ecu_is_no_answer() {
    let mut sim = SimEcu::e50();
    sim.config.init_byte = 0x00;
    let mut ecu = Ecu::new(sim);
    let err = ecu.connect().expect_err("must fail");
    assert!(matches!(err, Error::NoAnswer), "{err}");
    // Silence is recorded as silence.
    assert!(ecu.init_heard().is_empty());
}

#[test]
fn part_number_and_fault_codes() {
    let mut ecu = e50();
    ecu.connect().expect("connect");
    assert_eq!(
        ecu.part_number().expect("part number").text().as_deref(),
        Some("23710-VE460")
    );
    let codes = ecu.fault_codes().expect("codes");
    assert_eq!(
        codes.iter().map(|c| (c.label(), c.starts)).collect::<Vec<_>>(),
        [("21".to_owned(), 9), ("34".to_owned(), 1)]
    );
}

#[test]
fn register_support() {
    let mut ecu = e50();
    ecu.connect().expect("connect");
    assert!(ecu.supports(0x08).expect("probe"));
    assert!(!ecu.supports(0x11).expect("probe"));
    // The ECU is usable after a rejected register.
    assert!(ecu.supports(0x0D).expect("probe"));
}

/// R-1: the E50 loses a byte of a long burst; pair-by-pair writing survives it.
#[test]
fn paced_list_survives_the_e50_overrun() {
    let regs = fast_regs();
    assert_eq!(regs.len(), 19);

    let mut ecu = e50();
    ecu.connect().expect("connect");
    let mut stream = ecu.stream(&regs).expect("stream");
    let frame = stream.next_frame().expect("frame");
    stream.stop().expect("stop");
    assert_eq!(frame.len(), regs.len());

    // The same list as one burst reproduces the failure seen in the car.
    let mut sim = SimEcu::e50();
    let mut ecu = Ecu::new(&mut sim);
    ecu.connect().expect("connect");
    let burst: Vec<u8> = regs.iter().flat_map(|&r| [cmd::READ_REGISTER, r]).collect();
    sim.discard_input().expect("discard");
    sim.write(&burst).expect("write");
    let echo: Vec<u8> = std::iter::from_fn(|| sim.read(Duration::ZERO).expect("read")).collect();
    let expected: Vec<u8> = regs.iter().flat_map(|&r| [!cmd::READ_REGISTER, r]).collect();
    assert_ne!(echo, expected);
}

/// R-2: a lost byte must never surface as a shifted value.
#[test]
fn lost_stream_byte_drops_the_frame_instead_of_shifting_it() {
    for lost in 40..80 {
        let mut sim = SimEcu::e50();
        sim.values[0x08] = 0x87; // 85 °C
        let regs = fast_regs();
        let truth: Vec<u8> = regs.iter().map(|&r| sim.values[usize::from(r)]).collect();
        let mut ecu = Ecu::new(sim);
        ecu.connect().expect("connect");
        let sent_so_far = 1; // the init answer
        ecu.link_mut().config.lose_sent_byte = Some(sent_so_far + 2 * regs.len() as u64 + lost);

        let mut stream = ecu.stream(&regs).expect("stream");
        for _ in 0..20 {
            assert_eq!(stream.next_frame().expect("frame"), truth, "lost byte {lost}");
        }
        stream.stop().expect("stop");
        assert!(ecu.dropped_frames() >= 1, "lost byte {lost}");
    }
}

/// R-3: a corrupted single-shot answer is retried once.
#[test]
fn corrupted_fault_code_answer_is_retried() {
    for lost in 0..14 {
        let mut ecu = e50();
        ecu.connect().expect("connect");
        let sent = 1 + 1; // init answer, `D1` echo
        ecu.link_mut().config.lose_sent_byte = Some(sent + lost);
        let codes = ecu.fault_codes().expect("codes");
        assert_eq!(codes.len(), 2, "lost byte {lost}");
    }
}

#[test]
fn live_run_visits_every_list_and_stops_cleanly() {
    let profile = elgrand_e50();
    let mut ecu = e50();
    ecu.connect().expect("connect");
    let supported: Vec<_> = profile
        .params
        .iter()
        .filter(|p| p.regs.iter().all(|&r| ecu.supports(r).expect("probe")))
        .cloned()
        .collect();
    let plan = Plan::new(&supported, profile.fast);
    assert!(plan.lists().all(|l| l.regs().len() <= MAX_REGISTERS));

    let mut seen = std::collections::HashSet::new();
    let mut n = 0;
    live::run(
        &mut ecu,
        &plan,
        Pace {
            fast_turn: Duration::ZERO,
            slow_frames: 2,
        },
        |s| {
            seen.extend(s.values.iter().map(|(id, _)| id.clone()));
            n += 1;
            n < 30
        },
    )
    .expect("run");

    assert_eq!(seen.len(), supported.len());
    assert!(!ecu.link().is_streaming());
    // Registers the E50 does not have were dropped by the probe.
    assert!(!seen.contains("iat") && !seen.contains("maf_b2"));
}

/// Nothing but read commands ever goes out.
#[test]
fn only_read_commands_are_sent() {
    let profile = elgrand_e50();
    let mut ecu = e50();
    ecu.connect().expect("connect");
    ecu.part_number().expect("part number");
    ecu.fault_codes().expect("codes");
    let plan = Plan::new(&profile.params[..5], profile.fast);
    let mut n = 0;
    live::run(&mut ecu, &plan, Pace::default(), |_| {
        n += 1;
        n < 5
    })
    .expect("run");

    let allowed = [
        cmd::FRAME_START,
        cmd::INIT_AT,
        cmd::INIT_ENGINE,
        cmd::INIT_ENGINE_1996,
        cmd::PART_NUMBER,
        cmd::FAULT_CODES,
        cmd::START,
        cmd::STOP,
    ];
    let written = &ecu.link().written;
    let mut i = 0;
    while i < written.len() {
        match written[i] {
            cmd::READ_REGISTER => i += 2,
            b => {
                assert!(allowed.contains(&b), "unexpected command byte {b:02X}");
                i += 1;
            }
        }
    }
}

/// `C1` goes out only from `clear_fault_codes`, exactly as `C1 F0 30`, and the codes are gone.
#[test]
fn clearing_codes_sends_only_the_clear_sequence() {
    let mut ecu = e50();
    ecu.connect().expect("connect");
    assert_eq!(ecu.fault_codes().expect("codes").len(), 2);
    let before = ecu.link().written.len();
    ecu.clear_fault_codes().expect("clear");
    assert_eq!(
        ecu.link().written[before..],
        [cmd::CLEAR_CODES, cmd::START, cmd::STOP]
    );
    assert!(ecu.fault_codes().expect("codes after").is_empty());
}

#[test]
fn custom_config_works_without_e50_defaults() {
    let sim = SimEcu::new(SimConfig {
        init_byte: cmd::INIT_ENGINE,
        part_number: b"0000000000000000AA502".to_vec(),
        codes: vec![],
        supported: vec![0x08],
        rx_burst_limit: None,
        lose_sent_byte: None,
        init_byte_by_byte: false,
    });
    let mut ecu = Ecu::new(sim);
    ecu.connect().expect("connect");
    assert!(ecu.fault_codes().expect("codes").is_empty());
    assert_eq!(
        ecu.part_number().expect("pn").text().as_deref(),
        Some("23710-AA502")
    );
}

/// A live session written to a recording reads back with the same values, and plays back
/// through the simulator.
#[test]
fn recorded_session_reads_back_and_replays() {
    use consult::session_file::{Header, ParamDef, Session, Writer, FORMAT, VERSION};

    let profile = elgrand_e50();
    let mut ecu = e50();
    ecu.connect().expect("connect");
    let supported: Vec<_> = profile
        .params
        .iter()
        .filter(|p| p.regs.iter().all(|&r| ecu.supports(r).expect("probe")))
        .cloned()
        .collect();
    let plan = Plan::new(&supported, profile.fast);
    let header = Header {
        format: FORMAT.into(),
        version: VERSION,
        app: "test".into(),
        started_at: "2026-11-30T20:00:00+07:00".into(),
        source: "simulator".into(),
        simulated: true,
        vehicle: profile.vehicle.into(),
        engine: profile.engine.into(),
        profile: profile.id.into(),
        part_number: None,
        part_hex: None,
        init_byte: 0xEF,
        params: supported.iter().map(ParamDef::from).collect(),
        lists: plan
            .lists()
            .map(|l| l.params.iter().map(|p| p.id.clone()).collect())
            .collect(),
    };
    let mut w = Writer::new(Vec::new(), header).expect("writer");
    let mut seen = Vec::new();
    let mut n = 0;
    live::run(
        &mut ecu,
        &plan,
        Pace {
            fast_turn: Duration::ZERO,
            slow_frames: 1,
        },
        |s| {
            let ids: Vec<String> = s.values.iter().map(|(id, _)| id.clone()).collect();
            let l = w.list_index(&ids).expect("list");
            w.frame(s.at, l, &s.frame).expect("frame");
            seen.extend(s.values.clone());
            n += 1;
            n < 12
        },
    )
    .expect("run");
    let bytes = w.end(Duration::from_secs(1), ecu.dropped_frames()).expect("end");

    let session = Session::parse(std::str::from_utf8(&bytes).expect("utf8")).expect("parse");
    assert_eq!(session.frames.len(), 12);
    let series = session.series();
    for (id, v) in &seen {
        let s = series.iter().find(|s| &s.id == id).expect("series");
        assert!(s.v.contains(v), "{id}");
    }
    let rec = session.to_recording(&profile.params);
    assert_eq!(rec.params.len(), supported.len());
    assert!(!rec.rows.is_empty());
}

/// A unit that takes the init only byte by byte (an assumption about the E50 A/T unit): the
/// burst gets `00` back and fails, the paced init connects, and the next connect starts paced.
#[test]
fn init_byte_by_byte_when_the_burst_gets_no_answer() {
    let mut sim = SimEcu::e50_at();
    sim.config.init_byte_by_byte = true;
    let mut ecu = Ecu::new(sim);
    assert_eq!(ecu.connect_unit(&[cmd::INIT_AT]).expect("connect"), cmd::INIT_AT);
    assert!(ecu.paced_init());
    // Three bursts lost all but their first byte, then FF, FF, EA one at a time.
    let w = &ecu.link().written;
    assert_eq!(
        &w[w.len() - 3..],
        [cmd::FRAME_START, cmd::FRAME_START, cmd::INIT_AT]
    );
    assert!(ecu.fault_codes().expect("codes").is_empty());

    // The engine ECU keeps connecting with the burst.
    let mut engine = e50();
    engine.connect().expect("connect");
    assert!(!engine.paced_init());
    assert_eq!(
        engine.link().written,
        [cmd::STOP, cmd::FRAME_START, cmd::FRAME_START, cmd::INIT_ENGINE]
    );
}

/// The A/T ECU answers its own init and the same read commands.
#[test]
fn automatic_transmission_unit() {
    use consult::live::List;
    use consult::profile::elgrand_e50_at;

    let mut ecu = Ecu::new(SimEcu::e50_at());
    // The engine init gets no answer from this unit.
    assert!(matches!(ecu.connect(), Err(Error::NoAnswer)));
    assert_eq!(ecu.connect_unit(&[cmd::INIT_AT]).expect("connect"), cmd::INIT_AT);
    assert!(ecu.fault_codes().expect("codes").is_empty());

    let profile = elgrand_e50_at();
    let plan = Plan::new(&profile.params, profile.fast);
    let fast = plan.fast.expect("fast list");
    assert!(fast.regs().len() <= MAX_REGISTERS);
    let list = List {
        params: fast.params.clone(),
    };
    let mut stream = ecu.stream(&list.regs()).expect("stream");
    let values = list.decode(&stream.next_frame().expect("frame"));
    stream.stop().expect("stop");
    let get = |id: &str| values.iter().find(|(k, _)| k == id).map(|(_, v)| *v);
    assert_eq!(get("at_gear"), Some(1.0));
    assert_eq!(get("at_lever"), Some(f64::from(0x83)));
    assert_eq!(get("at_rpm"), Some(768.0));
}
