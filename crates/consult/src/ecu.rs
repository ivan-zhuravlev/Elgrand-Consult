//! Read-only Consult I client. Rules R-1..R-6 refer to `docs/protocol.md`.

use std::time::{Duration, Instant};

use crate::codes::FaultCode;
use crate::error::{Error, Result};
use crate::link::Link;
use crate::part_number::PartNumber;

/// Command bytes this client sends. Writing commands (active tests `0A`, and `51`, which clears a
/// transient fault code before monitoring it) are deliberately absent; clearing stored codes is
/// the one exception, on the user's command.
pub mod cmd {
    pub const INIT_ENGINE: u8 = 0xEF;
    pub const INIT_ENGINE_1996: u8 = 0xED;
    /// Automatic transmission ECU ([PLMS] A/T table; docs/protocol.md §9).
    pub const INIT_AT: u8 = 0xEA;
    pub const READ_REGISTER: u8 = 0x5A;
    pub const PART_NUMBER: u8 = 0xD0;
    pub const FAULT_CODES: u8 = 0xD1;
    /// Clears stored fault codes. The only command that changes anything in the ECU; sent only by
    /// [`super::Ecu::clear_fault_codes`].
    pub const CLEAR_CODES: u8 = 0xC1;
    pub const START: u8 = 0xF0;
    pub const STOP: u8 = 0x30;
    pub const FRAME_START: u8 = 0xFF;
    pub const UNSUPPORTED: u8 = 0xFE;
    /// Answer to [`STOP`].
    pub const STOPPED: u8 = !STOP;
}

/// Maximum registers in one list (R-5).
pub const MAX_REGISTERS: usize = 20;

#[derive(Debug, Clone, Copy)]
pub struct Timing {
    /// Longest gap allowed between two bytes of one answer.
    pub byte: Duration,
    /// How long to wait for the init answer, per attempt.
    pub init: Duration,
    pub init_attempts: u32,
    /// Silence that confirms the ECU has really stopped after `CF`.
    pub quiet: Duration,
    /// Byte-by-byte init: how long to wait for an answer after each `FF` before the next byte.
    pub pace: Duration,
}

impl Default for Timing {
    fn default() -> Self {
        Timing {
            byte: Duration::from_millis(500),
            init: Duration::from_millis(600),
            init_attempts: 3,
            quiet: Duration::from_millis(60),
            pace: Duration::from_millis(30),
        }
    }
}

pub struct Ecu<L: Link> {
    link: L,
    timing: Timing,
    init_byte: Option<u8>,
    /// The last init that worked was the byte-by-byte one.
    paced_init: bool,
    dropped_frames: u64,
    /// Bytes that came back during the last failed init (at most 32), for diagnosing "no answer".
    init_heard: Vec<u8>,
}

impl<L: Link> Ecu<L> {
    pub fn new(link: L) -> Self {
        Self::with_timing(link, Timing::default())
    }

    pub fn with_timing(link: L, timing: Timing) -> Self {
        Ecu {
            link,
            timing,
            init_byte: None,
            paced_init: false,
            dropped_frames: 0,
            init_heard: Vec::new(),
        }
    }

    pub fn link(&self) -> &L {
        &self.link
    }

    pub fn link_mut(&mut self) -> &mut L {
        &mut self.link
    }

    pub fn into_link(self) -> L {
        self.link
    }

    /// The init byte that worked (`EF` or `ED`), once connected.
    pub fn init_byte(&self) -> Option<u8> {
        self.init_byte
    }

    /// Stream frames thrown away by the frame check (R-2) since the client was created.
    pub fn dropped_frames(&self) -> u64 {
        self.dropped_frames
    }

    /// Initialises the engine ECU: `EF` first, `ED` only if `EF` gets no answer (R-4, R-6).
    pub fn connect(&mut self) -> Result<u8> {
        self.connect_unit(&[cmd::INIT_ENGINE, cmd::INIT_ENGINE_1996])
    }

    /// Initialises the ECU answering one of `units`, tried in order (e.g. `[INIT_AT]`).
    /// Once connected, the working byte is remembered and tried alone on reconnect.
    pub fn connect_unit(&mut self, units: &[u8]) -> Result<u8> {
        let order: Vec<u8> = match self.init_byte {
            Some(b) if units.contains(&b) => vec![b],
            _ => units.to_vec(),
        };
        // A previous session may have left the ECU streaming.
        self.link.write(&[cmd::STOP])?;
        self.settle()?;
        self.init_heard.clear();
        for unit in order {
            if self.init(unit)? {
                self.init_byte = Some(unit);
                return Ok(unit);
            }
        }
        Err(Error::NoAnswer)
    }

    /// True if the unit answered only the byte-by-byte init (see `init`).
    pub fn paced_init(&self) -> bool {
        self.paced_init
    }

    /// Sends `FF FF <unit>` and waits for the inverted byte. First in one write, as the engine
    /// ECU takes it. If that gets no answer, byte by byte with a pause after each `FF`: on the
    /// E50 the A/T unit sent back `00 00` to the burst and nothing more (2026-12-13), and one
    /// published A/T capture reads `FF FF EA` → `00 00 15` — as if the unit answers every byte and
    /// misses what arrives meanwhile. An assumption until a unit answers this way. The bytes sent
    /// are the same either way.
    fn init(&mut self, unit: u8) -> Result<bool> {
        let order = if self.paced_init {
            [true, false]
        } else {
            [false, true]
        };
        for paced in order {
            let attempts = if paced {
                self.timing.init_attempts.min(2)
            } else {
                self.timing.init_attempts
            };
            for _ in 0..attempts {
                if self.init_once(unit, paced)? {
                    self.paced_init = paced;
                    return Ok(true);
                }
            }
        }
        Ok(false)
    }

    fn init_once(&mut self, unit: u8, paced: bool) -> Result<bool> {
        self.link.discard_input()?;
        if paced {
            for _ in 0..2 {
                self.link.write(&[cmd::FRAME_START])?;
                // Whatever comes back is kept for the "no answer" report, not checked.
                if let Some(b) = self.link.read(self.timing.pace)? {
                    self.heard(b);
                }
            }
            self.link.write(&[unit])?;
        } else {
            self.link.write(&[cmd::FRAME_START, cmd::FRAME_START, unit])?;
        }
        let deadline = Instant::now() + self.timing.init;
        while let Some(left) = deadline.checked_duration_since(Instant::now()) {
            match self.link.read(left)? {
                Some(b) if b == !unit => {
                    self.settle()?;
                    return Ok(true);
                }
                Some(b) => self.heard(b),
                None => break,
            }
        }
        Ok(false)
    }

    fn heard(&mut self, b: u8) {
        if self.init_heard.len() < 32 {
            self.init_heard.push(b);
        }
    }

    /// Reads until the line has been silent for `quiet`, discarding everything.
    fn settle(&mut self) -> Result<()> {
        let deadline = Instant::now() + self.timing.byte * 4;
        while self.link.read(self.timing.quiet)?.is_some() {
            if Instant::now() > deadline {
                break;
            }
        }
        Ok(())
    }

    /// Sends `30` and waits for `CF` followed by silence. Frames already on the wire are discarded.
    pub fn stop(&mut self) -> Result<()> {
        self.link.write(&[cmd::STOP])?;
        self.drain_until_stopped()
    }

    fn drain_until_stopped(&mut self) -> Result<()> {
        let deadline = Instant::now() + self.timing.byte * 4;
        loop {
            let b = self.read_byte("the stop answer")?;
            // `CF` may also be a data byte, so it only counts when silence follows it.
            if b == cmd::STOPPED && self.link.read(self.timing.quiet)?.is_none() {
                return Ok(());
            }
            if Instant::now() > deadline {
                return Err(Error::Timeout("the stop answer"));
            }
        }
    }

    fn read_byte(&mut self, what: &'static str) -> Result<u8> {
        self.link.read(self.timing.byte)?.ok_or(Error::Timeout(what))
    }

    /// Writes one command unit and checks its echo (R-1).
    fn send(&mut self, unit: &[u8]) -> Result<()> {
        self.link.write(unit)?;
        for (i, &sent) in unit.iter().enumerate() {
            // The command byte is echoed inverted, its argument as is.
            let expected = if i == 0 { !sent } else { sent };
            let got = self.read_byte("an echo")?;
            if got == cmd::UNSUPPORTED && unit[0] == cmd::READ_REGISTER {
                // Swallow the rest of the rejection, then leave the ECU idle.
                self.settle()?;
                return Err(Error::Unsupported(unit[1]));
            }
            if got != expected {
                self.settle()?;
                return Err(Error::Echo { sent, expected, got });
            }
        }
        Ok(())
    }

    /// The answer to a single-shot command (`D0`, `D1`). The ECU repeats it, so it is accepted only
    /// when two consecutive frames are identical (R-3); otherwise the command is sent once more.
    fn single(&mut self, command: u8, what: &'static str) -> Result<Vec<u8>> {
        for _ in 0..2 {
            self.send(&[command])?;
            self.link.write(&[cmd::START])?;
            let first = self.read_frame()?;
            let same = self.read_byte(what)? == cmd::FRAME_START
                && self.read_byte(what)? as usize == first.len()
                && (0..first.len())
                    .map(|_| self.read_byte(what))
                    .collect::<Result<Vec<u8>>>()?
                    == first;
            if self.stop().is_err() {
                self.settle()?;
            }
            if same {
                return Ok(first);
            }
        }
        Err(Error::Integrity(what))
    }

    /// Reads `FF len data…` from the current position.
    fn read_frame(&mut self) -> Result<Vec<u8>> {
        loop {
            if self.read_byte("a frame")? == cmd::FRAME_START {
                break;
            }
        }
        let len = self.read_byte("a frame length")? as usize;
        (0..len).map(|_| self.read_byte("frame data")).collect()
    }

    pub fn part_number(&mut self) -> Result<PartNumber> {
        Ok(PartNumber::from_frame(
            self.single(cmd::PART_NUMBER, "the part number request")?,
        ))
    }

    pub fn fault_codes(&mut self) -> Result<Vec<FaultCode>> {
        Ok(FaultCode::from_frame(
            &self.single(cmd::FAULT_CODES, "the fault code request")?,
        ))
    }

    /// What came back during the last init that got no answer: empty means silence; other bytes
    /// point to a wrong unit byte, speed or wiring.
    pub fn init_heard(&self) -> &[u8] {
        &self.init_heard
    }

    /// Clears the stored fault codes: `C1`, `F0`, then `30` ([NTE] gives no answer format, so
    /// whatever the ECU sends before the stop is discarded). Never retried: read the codes again
    /// to see the result.
    pub fn clear_fault_codes(&mut self) -> Result<()> {
        self.send(&[cmd::CLEAR_CODES])?;
        self.link.write(&[cmd::START])?;
        // Give the ECU a moment before stopping; bytes that arrive meanwhile are dropped.
        let _ = self.link.read(self.timing.byte)?;
        if self.stop().is_err() {
            self.settle()?;
        }
        Ok(())
    }

    /// Whether the ECU has `reg`: asks for it alone and reads one frame.
    pub fn supports(&mut self, reg: u8) -> Result<bool> {
        match self.stream(&[reg]) {
            Ok(mut s) => {
                s.next_frame()?;
                s.stop()?;
                Ok(true)
            }
            Err(Error::Unsupported(_)) => Ok(false),
            Err(e) => Err(e),
        }
    }

    /// Starts streaming `regs` (at most [`MAX_REGISTERS`]). Stop with [`Stream::stop`].
    pub fn stream(&mut self, regs: &[u8]) -> Result<Stream<'_, L>> {
        assert!(
            !regs.is_empty() && regs.len() <= MAX_REGISTERS,
            "1..={MAX_REGISTERS} registers"
        );
        for &reg in regs {
            self.send(&[cmd::READ_REGISTER, reg])?;
        }
        self.link.write(&[cmd::START])?;
        Ok(Stream {
            ecu: self,
            len: regs.len(),
            in_sync: false,
        })
    }
}

/// An active register stream. Frames come out only after their end has been confirmed (R-2).
pub struct Stream<'a, L: Link> {
    ecu: &'a mut Ecu<L>,
    len: usize,
    /// `FF len` of the next frame has already been read.
    in_sync: bool,
}

impl<L: Link> Stream<'_, L> {
    /// The next confirmed frame: one byte per requested register, in request order.
    pub fn next_frame(&mut self) -> Result<Vec<u8>> {
        loop {
            if !self.in_sync {
                self.sync()?;
            }
            let data: Vec<u8> = (0..self.len)
                .map(|_| self.ecu.read_byte("frame data"))
                .collect::<Result<_>>()?;
            let next = self.ecu.read_byte("the next frame")?;
            if next == cmd::FRAME_START && self.ecu.read_byte("the next frame")? as usize == self.len {
                self.in_sync = true;
                return Ok(data);
            }
            self.ecu.dropped_frames += 1;
            self.in_sync = false;
        }
    }

    /// Finds `FF len`. A data byte `FF` can fool it once; the boundary check then drops that frame.
    fn sync(&mut self) -> Result<()> {
        let mut prev = self.ecu.read_byte("a frame")?;
        loop {
            let b = self.ecu.read_byte("a frame")?;
            if prev == cmd::FRAME_START && b as usize == self.len {
                self.in_sync = true;
                return Ok(());
            }
            prev = b;
        }
    }

    pub fn stop(self) -> Result<()> {
        self.ecu.stop()
    }

    /// See [`Ecu::dropped_frames`].
    pub fn dropped_frames(&self) -> u64 {
        self.ecu.dropped_frames
    }
}
