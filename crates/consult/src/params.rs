//! Engine parameters: which registers they come from and how to turn bytes into values.
//! The table follows docs/protocol.md §6.

use serde::{Deserialize, Serialize};

/// How register bytes become a value.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum Decode {
    /// Two registers, MSB first, times `scale`.
    Word { scale: f64 },
    /// One register: `x * scale + offset`.
    Byte { scale: f64, offset: f64 },
    /// `offset - x` (generic ignition timing).
    Reversed { offset: f64 },
    /// The byte as is, meaning unknown.
    Raw,
    /// A byte of switch bits.
    Bits,
}

impl Decode {
    pub fn value(&self, bytes: &[u8]) -> f64 {
        let b0 = f64::from(bytes.first().copied().unwrap_or(0));
        match *self {
            Decode::Word { scale } => {
                let b1 = f64::from(bytes.get(1).copied().unwrap_or(0));
                (b0 * 256.0 + b1) * scale
            }
            Decode::Byte { scale, offset } => b0 * scale + offset,
            Decode::Reversed { offset } => offset - b0,
            Decode::Raw | Decode::Bits => b0,
        }
    }

    /// The bytes that decode closest to `value` (used by the simulator and replays).
    pub fn bytes(&self, value: f64) -> Vec<u8> {
        let clamp = |x: f64| x.round().clamp(0.0, 255.0) as u8;
        match *self {
            Decode::Word { scale } => {
                let raw = (value / scale).round().clamp(0.0, 65535.0) as u16;
                raw.to_be_bytes().to_vec()
            }
            Decode::Byte { scale, offset } => vec![clamp((value - offset) / scale)],
            Decode::Reversed { offset } => vec![clamp(offset - value)],
            Decode::Raw | Decode::Bits => vec![clamp(value)],
        }
    }

    /// Size of one step of the value.
    pub fn resolution(&self) -> f64 {
        match *self {
            Decode::Word { scale } | Decode::Byte { scale, .. } => scale.abs(),
            Decode::Reversed { .. } | Decode::Raw | Decode::Bits => 1.0,
        }
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct Param {
    /// Stable id, also the key for translated names in the UI.
    pub id: String,
    pub regs: Vec<u8>,
    pub unit: &'static str,
    pub decode: Decode,
}

impl Param {
    pub fn new(id: &str, regs: &[u8], unit: &'static str, decode: Decode) -> Self {
        Param {
            id: id.to_owned(),
            regs: regs.to_vec(),
            unit,
            decode,
        }
    }

    /// A register outside the table, shown as its raw byte.
    pub fn raw(reg: u8) -> Self {
        Param {
            id: format!("reg_{reg:02X}"),
            regs: vec![reg],
            unit: "raw",
            decode: Decode::Raw,
        }
    }

    pub fn value(&self, bytes: &[u8]) -> f64 {
        self.decode.value(bytes)
    }
}

const fn byte(scale: f64) -> Decode {
    Decode::Byte { scale, offset: 0.0 }
}

const TEMP: Decode = Decode::Byte {
    scale: 1.0,
    offset: -50.0,
};

/// The generic engine table ([PLMS]).
pub fn engine() -> Vec<Param> {
    vec![
        Param::new("rpm", &[0x00, 0x01], "rpm", Decode::Word { scale: 12.5 }),
        Param::new("rpm_ref", &[0x02, 0x03], "rpm", Decode::Word { scale: 8.0 }),
        Param::new("maf_b1", &[0x04, 0x05], "V", Decode::Word { scale: 0.005 }),
        Param::new("maf_b2", &[0x06, 0x07], "V", Decode::Word { scale: 0.005 }),
        Param::new("coolant", &[0x08], "°C", TEMP),
        Param::new("o2_b1", &[0x09], "V", byte(0.01)),
        Param::new("o2_b2", &[0x0A], "V", byte(0.01)),
        Param::new("speed", &[0x0B], "km/h", byte(2.0)),
        Param::new("battery", &[0x0C], "V", byte(0.08)),
        Param::new("tps", &[0x0D], "V", byte(0.02)),
        Param::new("iat", &[0x11], "°C", TEMP),
        Param::new("bits_13", &[0x13], "bits", Decode::Bits),
        Param::new("inj_b1", &[0x14, 0x15], "ms", Decode::Word { scale: 0.01 }),
        Param::new("timing", &[0x16], "°BTDC", Decode::Reversed { offset: 110.0 }),
        Param::new("aac", &[0x17], "%", byte(0.5)),
        Param::new("alpha_b1", &[0x1A], "%", byte(1.0)),
        Param::new("alpha_b2", &[0x1B], "%", byte(1.0)),
        Param::new("learn_b1", &[0x1C], "%", byte(1.0)),
        Param::new("learn_b2", &[0x1D], "%", byte(1.0)),
        Param::new("bits_1e", &[0x1E], "bits", Decode::Bits),
        Param::new("bits_1f", &[0x1F], "bits", Decode::Bits),
        Param::new("bits_21", &[0x21], "bits", Decode::Bits),
        Param::new("inj_b2", &[0x22, 0x23], "ms", Decode::Word { scale: 0.01 }),
    ]
}

/// Automatic transmission ECU ([PLMS] A/T table). None of these scalings is confirmed on the
/// E50 yet; selector codes: 0x80 D, 0x81 2, 0x82 1, 0x83 N/P, 0x87 R.
pub fn automatic_transmission() -> Vec<Param> {
    vec![
        Param::new("at_vss_at", &[0x00], "km/h", byte(1.0)),
        Param::new("at_vss_mtr", &[0x01], "km/h", byte(1.0)),
        Param::new("at_tps", &[0x02], "V", byte(0.02)),
        Param::new("at_fluid", &[0x03], "V", byte(0.02)),
        Param::new("at_battery", &[0x04], "V", byte(0.08)),
        Param::new("at_rpm", &[0x06], "rpm", byte(32.0)),
        Param::new("at_multi1", &[0x08], "bits", Decode::Bits),
        Param::new("at_multi2", &[0x09], "bits", Decode::Bits),
        Param::new("at_multi3", &[0x0A], "bits", Decode::Bits),
        Param::new(
            "at_gear",
            &[0x0C],
            "gear",
            Decode::Byte {
                scale: 1.0,
                offset: 1.0,
            },
        ),
        Param::new("at_lever", &[0x0D], "lever", Decode::Raw),
        Param::new("at_speed", &[0x0E], "km/h", byte(1.0)),
        Param::new("at_throttle", &[0x0F], "%", byte(1.0 / 2.55)),
        Param::new("at_line_pressure", &[0x10], "%", byte(0.64)),
        Param::new("at_tcc", &[0x11], "%", byte(1.0)),
    ]
}

#[cfg(test)]
mod tests {
    use super::*;

    fn get(id: &str) -> Param {
        engine().into_iter().find(|p| p.id == id).expect("param")
    }

    #[test]
    fn conversions() {
        assert_eq!(get("rpm").value(&[0x00, 61]), 762.5);
        assert_eq!(get("coolant").value(&[0x76]), 68.0);
        assert!((get("battery").value(&[174]) - 13.92).abs() < 1e-9);
        assert_eq!(get("timing").value(&[55]), 55.0);
        assert!((get("inj_b1").value(&[0x01, 0x80]) - 3.84).abs() < 1e-9);
    }

    #[test]
    fn bytes_round_trip() {
        for p in engine() {
            for raw in [0u8, 1, 77, 200, 255] {
                let bytes = if p.regs.len() == 2 {
                    vec![raw / 3, raw]
                } else {
                    vec![raw]
                };
                assert_eq!(p.decode.bytes(p.value(&bytes)), bytes, "{}", p.id);
            }
        }
    }

    #[test]
    fn ids_and_registers_are_unique() {
        let table = engine();
        let mut regs: Vec<u8> = table.iter().flat_map(|p| p.regs.clone()).collect();
        let mut ids: Vec<&str> = table.iter().map(|p| p.id.as_str()).collect();
        let (n_regs, n_ids) = (regs.len(), ids.len());
        regs.sort_unstable();
        regs.dedup();
        ids.sort_unstable();
        ids.dedup();
        assert_eq!((regs.len(), ids.len()), (n_regs, n_ids));
    }
}
