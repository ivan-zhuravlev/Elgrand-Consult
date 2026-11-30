//! Live data: splitting params into register lists and streaming them (docs/protocol.md §7).

use std::time::{Duration, Instant};

use crate::ecu::{Ecu, MAX_REGISTERS};
use crate::error::Result;
use crate::link::Link;
use crate::params::Param;

/// One register list and the params it carries.
#[derive(Debug, Clone, PartialEq)]
pub struct List {
    pub params: Vec<Param>,
}

impl List {
    pub fn regs(&self) -> Vec<u8> {
        self.params.iter().flat_map(|p| p.regs.iter().copied()).collect()
    }

    /// Values of a frame of this list, in param order.
    pub fn decode(&self, frame: &[u8]) -> Vec<(String, f64)> {
        let mut at = 0;
        self.params
            .iter()
            .map(|p| {
                let n = p.regs.len();
                let v = p.value(frame.get(at..at + n).unwrap_or(&[]));
                at += n;
                (p.id.clone(), v)
            })
            .collect()
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct Plan {
    /// Streamed most of the time; `None` if no fast params were given.
    pub fast: Option<List>,
    pub slow: Vec<List>,
}

impl Plan {
    /// `fast` ids go first (in that order) into one list; everything else is packed into
    /// further lists of at most [`MAX_REGISTERS`] registers.
    pub fn new(params: &[Param], fast: &[&str]) -> Plan {
        let mut fast_list = Vec::new();
        let mut used = 0;
        for id in fast {
            if let Some(p) = params.iter().find(|p| p.id == *id) {
                if used + p.regs.len() <= MAX_REGISTERS {
                    used += p.regs.len();
                    fast_list.push(p.clone());
                }
            }
        }
        let rest: Vec<Param> = params
            .iter()
            .filter(|p| !fast_list.contains(p))
            .cloned()
            .collect();
        Plan {
            fast: (!fast_list.is_empty()).then_some(List { params: fast_list }),
            slow: pack(rest),
        }
    }

    pub fn lists(&self) -> impl Iterator<Item = &List> {
        self.fast.iter().chain(self.slow.iter())
    }
}

fn pack(params: Vec<Param>) -> Vec<List> {
    let mut lists: Vec<List> = Vec::new();
    for p in params {
        match lists.last_mut() {
            Some(l) if l.regs().len() + p.regs.len() <= MAX_REGISTERS => l.params.push(p),
            _ => lists.push(List { params: vec![p] }),
        }
    }
    lists
}

#[derive(Debug, Clone, Copy)]
pub struct Pace {
    /// How long the fast list streams before the slow lists get a turn.
    pub fast_turn: Duration,
    /// Frames each slow list gets per turn.
    pub slow_frames: u32,
}

impl Default for Pace {
    fn default() -> Self {
        Pace {
            fast_turn: Duration::from_secs(5),
            slow_frames: 3,
        }
    }
}

/// One confirmed frame.
#[derive(Debug, Clone, PartialEq)]
pub struct Sample {
    /// Time since streaming started.
    pub at: Duration,
    pub regs: Vec<u8>,
    pub frame: Vec<u8>,
    pub values: Vec<(String, f64)>,
    /// Frames dropped by the frame check so far (link quality).
    pub dropped: u64,
}

/// Streams `plan` until `on_sample` returns `false`, then stops the ECU cleanly.
pub fn run<L: Link>(
    ecu: &mut Ecu<L>,
    plan: &Plan,
    pace: Pace,
    mut on_sample: impl FnMut(&Sample) -> bool,
) -> Result<()> {
    let start = Instant::now();
    let lists: Vec<&List> = plan.lists().collect();
    if lists.is_empty() {
        return Ok(());
    }
    // A single list never needs re-sending.
    let continuous = lists.len() == 1;
    loop {
        for (i, list) in lists.iter().enumerate() {
            let is_fast = i == 0 && plan.fast.is_some();
            let regs = list.regs();
            let mut stream = ecu.stream(&regs)?;
            let turn_start = Instant::now();
            let mut frames = 0;
            loop {
                let frame = stream.next_frame()?;
                let sample = Sample {
                    at: start.elapsed(),
                    values: list.decode(&frame),
                    regs: regs.clone(),
                    frame,
                    dropped: stream.dropped_frames(),
                };
                if !on_sample(&sample) {
                    return stream.stop();
                }
                frames += 1;
                let turn_over = if is_fast {
                    turn_start.elapsed() >= pace.fast_turn
                } else {
                    frames >= pace.slow_frames
                };
                if turn_over && !continuous {
                    break;
                }
            }
            stream.stop()?;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::profile::elgrand_e50;

    #[test]
    fn e50_plan() {
        let p = elgrand_e50();
        let plan = Plan::new(&p.params, p.fast);
        let fast = plan.fast.as_ref().expect("fast list");
        assert_eq!(fast.params.len(), 15);
        assert_eq!(fast.regs().len(), 19);
        assert!(plan.slow.iter().all(|l| l.regs().len() <= MAX_REGISTERS));
        let total: usize = plan.lists().map(|l| l.params.len()).sum();
        assert_eq!(total, p.params.len());
    }

    #[test]
    fn decode_splits_words_and_bytes() {
        let p = elgrand_e50();
        let list = List {
            params: vec![
                p.param("rpm").cloned().expect("rpm"),
                p.param("tps").cloned().expect("tps"),
            ],
        };
        assert_eq!(list.regs(), [0x00, 0x01, 0x0D]);
        let v = list.decode(&[0, 61, 23]);
        assert_eq!(v[0], ("rpm".to_owned(), 762.5));
        assert!((v[1].1 - 0.46).abs() < 1e-9);
    }
}
