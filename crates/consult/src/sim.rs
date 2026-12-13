//! A simulated engine ECU behind the [`Link`] trait, for tests and for the app's demo mode.
//!
//! It answers instantly: a read with nothing to send returns `None` at once instead of
//! waiting for the timeout, so tests run in milliseconds.

use std::collections::VecDeque;
use std::io;
use std::time::Duration;

use crate::ecu::cmd;
use crate::link::Link;
use crate::profile::E50_UNKNOWN_REGS;

/// Updates register values before each register frame (replays, moving values).
pub type Feed = Box<dyn FnMut(&mut [u8; 256]) + Send>;

pub struct SimConfig {
    /// `EF` or `ED`: the init the ECU answers.
    pub init_byte: u8,
    pub part_number: Vec<u8>,
    /// (code, starts) pairs answered to `D1`.
    pub codes: Vec<(u8, u8)>,
    pub supported: Vec<u8>,
    /// Loses the byte at this index of any single write longer than it (the E50 overrun).
    pub rx_burst_limit: Option<usize>,
    /// Loses the n-th byte the ECU sends (0-based, counted over the whole session).
    pub lose_sent_byte: Option<u64>,
    /// Assumption about the E50 A/T unit, not seen working yet: before init it answers `00` to
    /// every `FF` and takes only the first byte of a longer write, so `FF FF EA` must come byte
    /// by byte.
    pub init_byte_by_byte: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Mode {
    Registers,
    PartNumber,
    FaultCodes,
    Clear,
}

pub struct SimEcu {
    pub config: SimConfig,
    pub values: [u8; 256],
    feed: Option<Feed>,
    /// Every byte the client wrote, after any simulated loss.
    pub written: Vec<u8>,
    out: VecDeque<u8>,
    sent: u64,
    ready: bool,
    streaming: bool,
    mode: Mode,
    list: Vec<u8>,
    register_pending: bool,
    last3: [u8; 3],
}

impl SimEcu {
    pub fn new(config: SimConfig) -> Self {
        SimEcu {
            config,
            values: [0; 256],
            feed: None,
            written: Vec::new(),
            out: VecDeque::new(),
            sent: 0,
            ready: false,
            streaming: false,
            mode: Mode::Registers,
            list: Vec::new(),
            register_pending: false,
            last3: [0; 3],
        }
    }

    /// The Elgrand E50 as seen on 2026-11-30: registers it answers, warm-idle values, codes 21 and 34.
    pub fn e50() -> Self {
        let mut supported = vec![
            0x00, 0x01, 0x04, 0x05, 0x08, 0x09, 0x0A, 0x0B, 0x0C, 0x0D, 0x13, 0x14, 0x15, 0x16, 0x17, 0x1A,
            0x1B, 0x1C, 0x1D, 0x1E, 0x1F, 0x21, 0x22, 0x23,
        ];
        supported.extend_from_slice(&E50_UNKNOWN_REGS);
        let mut part_number = vec![0x00; 17];
        part_number.extend_from_slice(b"VE460");
        let mut sim = SimEcu::new(SimConfig {
            init_byte: cmd::INIT_ENGINE,
            part_number,
            codes: vec![(0x21, 9), (0x34, 1)],
            supported,
            rx_burst_limit: Some(18),
            lose_sent_byte: None,
            init_byte_by_byte: false,
        });
        for (reg, value) in [
            (0x00, 0),
            (0x01, 61), // 762.5 rpm
            (0x04, 1),
            (0x05, 16),  // 1.36 V
            (0x08, 118), // 68 °C
            (0x09, 45),
            (0x0A, 30),
            (0x0B, 0),
            (0x0C, 174), // 13.92 V
            (0x0D, 23),  // 0.46 V
            (0x13, 5),
            (0x14, 1),
            (0x15, 128), // 3.84 ms
            (0x16, 55),
            (0x17, 33), // 16.5 %
            (0x1A, 100),
            (0x1B, 100),
            (0x1C, 96),
            (0x1D, 104),
            (0x1E, 64),
            (0x1F, 1),
            (0x21, 112),
            (0x22, 1),
            (0x23, 161), // 4.17 ms
            (0x3B, 20),
            (0x3D, 2),
            (0x3E, 2),
            (0x3F, 100),
            (0x40, 122),
            (0x43, 25),
            (0x44, 100),
            (0x45, 0),
            (0x46, 117),
            (0x47, 124),
        ] {
            sim.values[reg] = value;
        }
        sim
    }

    /// The E50 A/T ECU as the [PLMS] table describes it, parked with the engine idling.
    /// Values are illustrative, not recorded on the car.
    pub fn e50_at() -> Self {
        let mut sim = SimEcu::new(SimConfig {
            init_byte: cmd::INIT_AT,
            part_number: Vec::new(),
            codes: Vec::new(),
            supported: vec![
                0x00, 0x01, 0x02, 0x03, 0x04, 0x06, 0x08, 0x09, 0x0A, 0x0C, 0x0D, 0x0E, 0x0F, 0x10, 0x11,
            ],
            rx_burst_limit: Some(18),
            lose_sent_byte: None,
            init_byte_by_byte: false,
        });
        for (reg, value) in [
            (0x02, 23),  // 0.46 V
            (0x03, 40),  // 0.80 V
            (0x04, 174), // 13.92 V
            (0x06, 24),  // 768 rpm
            (0x0A, 0x80),
            (0x0C, 0),
            (0x0D, 0x83), // N/P
            (0x10, 45),
        ] {
            sim.values[reg] = value;
        }
        sim
    }

    pub fn with_feed(mut self, feed: Feed) -> Self {
        self.feed = Some(feed);
        self
    }

    pub fn is_streaming(&self) -> bool {
        self.streaming
    }

    fn receive(&mut self, b: u8) {
        self.last3 = [self.last3[1], self.last3[2], b];
        if !self.ready {
            if self.last3 == [cmd::FRAME_START, cmd::FRAME_START, self.config.init_byte] {
                self.ready = true;
                self.out.push_back(!self.config.init_byte);
            } else if self.config.init_byte_by_byte && b == cmd::FRAME_START {
                self.out.push_back(0x00);
            }
            return;
        }
        if self.streaming {
            if b == cmd::STOP {
                self.streaming = false;
                self.list.clear();
                self.out.push_back(cmd::STOPPED);
            }
            return;
        }
        if self.register_pending {
            self.register_pending = false;
            if self.config.supported.contains(&b) {
                self.out.extend([!cmd::READ_REGISTER, b]);
                self.list.push(b);
            } else {
                self.out.extend([cmd::UNSUPPORTED, cmd::UNSUPPORTED]);
            }
            return;
        }
        match b {
            cmd::READ_REGISTER => {
                self.register_pending = true;
                self.mode = Mode::Registers;
            }
            cmd::PART_NUMBER => {
                self.mode = Mode::PartNumber;
                self.out.push_back(!b);
            }
            cmd::FAULT_CODES => {
                self.mode = Mode::FaultCodes;
                self.out.push_back(!b);
            }
            cmd::CLEAR_CODES => {
                self.mode = Mode::Clear;
                self.out.push_back(!b);
            }
            // Assumption: the codes are gone once `F0` follows `C1`, and no frames are sent.
            cmd::START if self.mode == Mode::Clear => {
                self.config.codes.clear();
                self.mode = Mode::Registers;
            }
            cmd::START => {
                self.streaming = self.mode != Mode::Registers || !self.list.is_empty();
            }
            cmd::STOP => self.out.push_back(cmd::STOPPED),
            _ => {}
        }
    }

    fn push_frame(&mut self) {
        let data: Vec<u8> = match self.mode {
            Mode::Registers => {
                if let Some(feed) = self.feed.as_mut() {
                    feed(&mut self.values);
                }
                self.list.iter().map(|&r| self.values[usize::from(r)]).collect()
            }
            Mode::PartNumber => self.config.part_number.clone(),
            Mode::FaultCodes if self.config.codes.is_empty() => vec![0x55, 0x00],
            Mode::FaultCodes => self.config.codes.iter().flat_map(|&(c, s)| [c, s]).collect(),
            Mode::Clear => Vec::new(),
        };
        self.out.push_back(cmd::FRAME_START);
        self.out.push_back(data.len() as u8);
        self.out.extend(data);
    }
}

impl Link for SimEcu {
    fn write(&mut self, bytes: &[u8]) -> io::Result<()> {
        for (i, &b) in bytes.iter().enumerate() {
            if self
                .config
                .rx_burst_limit
                .is_some_and(|limit| bytes.len() > limit && i == limit)
            {
                continue;
            }
            if self.config.init_byte_by_byte && !self.ready && i > 0 {
                continue;
            }
            self.written.push(b);
            self.receive(b);
        }
        Ok(())
    }

    fn read(&mut self, _timeout: Duration) -> io::Result<Option<u8>> {
        loop {
            if self.out.is_empty() && self.streaming {
                self.push_frame();
            }
            let Some(b) = self.out.pop_front() else {
                return Ok(None);
            };
            let n = self.sent;
            self.sent += 1;
            if self.config.lose_sent_byte != Some(n) {
                return Ok(Some(b));
            }
        }
    }

    fn discard_input(&mut self) -> io::Result<()> {
        self.out.clear();
        Ok(())
    }
}
