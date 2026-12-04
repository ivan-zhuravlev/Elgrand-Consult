//! The two byte pipes the app can talk through: a COM port, or the demo simulator.

use std::collections::VecDeque;
use std::io::{self, Read};
use std::time::Duration;

use consult::recording::{parse_csv, Recording, E50_IDLE_CSV};
use consult::{Link, SimEcu};
use serialport::{DataBits, FlowControl, Parity, SerialPort, StopBits};

/// A Consult cable on a serial port: 9600 baud, 8N1. `rts`: raise the cable's RTS line after
/// opening (an experiment for the A/T unit: in one capture it answered only with RTS on). Off
/// leaves the line as the driver sets it, as before.
pub struct SerialLink {
    port: Box<dyn SerialPort>,
    buf: VecDeque<u8>,
    timeout: Duration,
}

impl SerialLink {
    pub fn open(name: &str, rts: bool) -> io::Result<Self> {
        let timeout = Duration::from_millis(100);
        let port = serialport::new(name, 9600)
            .data_bits(DataBits::Eight)
            .parity(Parity::None)
            .stop_bits(StopBits::One)
            .flow_control(FlowControl::None)
            .timeout(timeout)
            .open()
            .map_err(io::Error::from)?;
        let mut port = port;
        if rts {
            port.write_request_to_send(true).map_err(io::Error::from)?;
        }
        Ok(SerialLink {
            port,
            buf: VecDeque::new(),
            timeout,
        })
    }
}

impl Link for SerialLink {
    fn write(&mut self, bytes: &[u8]) -> io::Result<()> {
        io::Write::write_all(&mut self.port, bytes)?;
        io::Write::flush(&mut self.port)
    }

    fn read(&mut self, timeout: Duration) -> io::Result<Option<u8>> {
        if let Some(b) = self.buf.pop_front() {
            return Ok(Some(b));
        }
        if timeout != self.timeout {
            self.port
                .set_timeout(timeout.max(Duration::from_millis(1)))
                .map_err(io::Error::from)?;
            self.timeout = timeout;
        }
        let mut chunk = [0u8; 256];
        match self.port.read(&mut chunk) {
            Ok(0) => Ok(None),
            Ok(n) => {
                self.buf.extend(&chunk[..n]);
                Ok(self.buf.pop_front())
            }
            Err(e) if e.kind() == io::ErrorKind::TimedOut => Ok(None),
            Err(e) => Err(e),
        }
    }

    fn discard_input(&mut self) -> io::Result<()> {
        self.buf.clear();
        self.port
            .clear(serialport::ClearBuffer::Input)
            .map_err(io::Error::from)
    }
}

/// The E50 simulator at the speed of a real 9600-baud link, replaying a recording: one of the
/// user's, or the built-in 2026-11-30 idle.
pub struct DemoLink {
    sim: SimEcu,
    owed: Duration,
}

/// One byte at 9600 baud, 8N1 (10 bits).
const BYTE_TIME: Duration = Duration::from_micros(1042);

impl DemoLink {
    pub fn new(recording: Option<Recording>) -> Self {
        let mut sim = SimEcu::e50();
        let recording = recording
            .filter(|r| !r.rows.is_empty())
            .or_else(|| parse_csv(E50_IDLE_CSV, &consult::profile::elgrand_e50()).ok());
        if let Some(rec) = recording {
            sim = sim.with_feed(rec.feed(true));
        }
        DemoLink {
            sim,
            owed: Duration::ZERO,
        }
    }
}

impl DemoLink {
    /// The E50 A/T ECU simulator (values from the PLMS table, not recorded on the car).
    pub fn at() -> Self {
        DemoLink {
            sim: SimEcu::e50_at(),
            owed: Duration::ZERO,
        }
    }
}

impl Link for DemoLink {
    fn write(&mut self, bytes: &[u8]) -> io::Result<()> {
        self.sim.write(bytes)
    }

    fn read(&mut self, timeout: Duration) -> io::Result<Option<u8>> {
        let b = self.sim.read(timeout)?;
        if b.is_some() {
            self.owed += BYTE_TIME;
            if self.owed >= Duration::from_millis(15) {
                std::thread::sleep(self.owed);
                self.owed = Duration::ZERO;
            }
        }
        Ok(b)
    }

    fn discard_input(&mut self) -> io::Result<()> {
        self.sim.discard_input()
    }
}
