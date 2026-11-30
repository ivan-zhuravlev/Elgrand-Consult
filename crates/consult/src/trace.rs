//! Exchange log: every byte to and from the ECU with a timestamp, for debugging link problems.
//!
//! ```text
//! +0.000 → FF FF EF
//! +0.031 ← 10
//! ```
//! Received bytes are grouped into one line until a gap of 20 ms or 32 bytes. Failures to write
//! the log are ignored: the log must never break the link.

use std::io::{self, Write};
use std::time::{Duration, Instant};

use crate::link::Link;

const GAP: Duration = Duration::from_millis(20);
const MAX_PER_LINE: usize = 32;

pub struct TraceLink<L: Link, W: Write> {
    inner: L,
    log: W,
    start: Instant,
    rx: Vec<u8>,
    rx_start: Instant,
    rx_last: Instant,
}

impl<L: Link, W: Write> TraceLink<L, W> {
    pub fn new(inner: L, log: W) -> Self {
        let now = Instant::now();
        TraceLink {
            inner,
            log,
            start: now,
            rx: Vec::new(),
            rx_start: now,
            rx_last: now,
        }
    }

    fn stamp(&self, at: Instant) -> String {
        format!("+{:.3}", at.duration_since(self.start).as_secs_f64())
    }

    fn flush_rx(&mut self) {
        if self.rx.is_empty() {
            return;
        }
        let line = format!("{} ← {}\n", self.stamp(self.rx_start), hex(&self.rx));
        let _ = self.log.write_all(line.as_bytes());
        self.rx.clear();
    }

    fn note(&mut self, text: &str) {
        self.flush_rx();
        let line = format!("{} {}\n", self.stamp(Instant::now()), text);
        let _ = self.log.write_all(line.as_bytes());
    }
}

fn hex(bytes: &[u8]) -> String {
    bytes
        .iter()
        .map(|b| format!("{b:02X}"))
        .collect::<Vec<_>>()
        .join(" ")
}

impl<L: Link, W: Write> Link for TraceLink<L, W> {
    fn write(&mut self, bytes: &[u8]) -> io::Result<()> {
        self.note(&format!("→ {}", hex(bytes)));
        let result = self.inner.write(bytes);
        if let Err(e) = &result {
            self.note(&format!("! write error: {e}"));
        }
        result
    }

    fn read(&mut self, timeout: Duration) -> io::Result<Option<u8>> {
        let result = self.inner.read(timeout);
        match &result {
            Ok(Some(b)) => {
                let now = Instant::now();
                if !self.rx.is_empty() && (now - self.rx_last > GAP || self.rx.len() >= MAX_PER_LINE) {
                    self.flush_rx();
                }
                if self.rx.is_empty() {
                    self.rx_start = now;
                }
                self.rx.push(*b);
                self.rx_last = now;
            }
            Ok(None) => {}
            Err(e) => {
                let text = format!("! read error: {e}");
                self.note(&text);
            }
        }
        result
    }

    fn discard_input(&mut self) -> io::Result<()> {
        self.note("(input discarded)");
        self.inner.discard_input()
    }
}

impl<L: Link, W: Write> Drop for TraceLink<L, W> {
    fn drop(&mut self) {
        self.flush_rx();
        let _ = self.log.flush();
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{Ecu, SimEcu};

    #[test]
    fn logs_the_init_exchange() {
        let mut log = Vec::new();
        {
            let mut ecu = Ecu::new(TraceLink::new(SimEcu::e50(), &mut log));
            ecu.connect().expect("connect");
        }
        let text = String::from_utf8(log).expect("utf8");
        assert!(text.contains("→ FF FF EF"), "{text}");
        assert!(text.contains("← 10"), "{text}");
        assert!(text.lines().all(|l| l.starts_with('+')), "{text}");
    }
}
