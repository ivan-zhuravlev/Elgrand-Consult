//! What we know about a particular ECU. Only the Elgrand E50 exists so far; unknown part numbers
//! get it too, with nothing marked confirmed beyond what the E50 sessions showed.

use crate::params::{self, Decode, Param};

#[derive(Debug, Clone)]
pub struct Profile {
    pub id: &'static str,
    pub vehicle: &'static str,
    pub engine: &'static str,
    pub part_numbers: &'static [&'static str],
    pub params: Vec<Param>,
    /// Params streamed continuously (one list, docs/protocol.md §7).
    pub fast: &'static [&'static str],
    /// Params whose decoding has been checked against a real measurement.
    pub confirmed: &'static [&'static str],
    /// Known bit meanings: (param id, bit, meaning id). Others are shown as "bit n".
    pub bits: &'static [(&'static str, u8, &'static str)],
}

impl Profile {
    pub fn param(&self, id: &str) -> Option<&Param> {
        self.params.iter().find(|p| p.id == id)
    }

    pub fn is_confirmed(&self, id: &str) -> bool {
        self.confirmed.contains(&id)
    }
}

/// Registers the E50 answers that are not in the generic table (meaning unknown).
pub const E50_UNKNOWN_REGS: [u8; 10] = [0x3B, 0x3D, 0x3E, 0x3F, 0x40, 0x43, 0x44, 0x45, 0x46, 0x47];

pub fn elgrand_e50() -> Profile {
    let mut params = params::engine();
    for p in &mut params {
        if p.id == "timing" {
            // `110 − x` gives 51–57° at idle; raw until a timing-light check.
            p.decode = Decode::Raw;
            p.unit = "raw";
        }
    }
    params.extend(E50_UNKNOWN_REGS.iter().map(|&r| Param::raw(r)));
    Profile {
        id: "elgrand-e50-vg33e",
        vehicle: "Nissan Elgrand E50",
        engine: "VG33E",
        part_numbers: &["23710-VE460"],
        params,
        fast: &[
            "rpm", "maf_b1", "coolant", "o2_b1", "o2_b2", "speed", "battery", "tps", "inj_b1", "inj_b2",
            "timing", "aac", "alpha_b1", "alpha_b2", "bits_13",
        ],
        confirmed: &["tps"],
        bits: &[
            ("bits_13", 0, "closed_throttle"),
            ("bits_13", 2, "park_neutral?"),
            ("bits_1e", 6, "fuel_pump?"),
            ("bits_21", 6, "bank2_lean?"),
        ],
    }
}

/// The profile for a part number such as `23710-VE460`.
pub fn for_part_number(_part_number: Option<&str>) -> Profile {
    elgrand_e50()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ecu::MAX_REGISTERS;

    #[test]
    fn e50_fast_list_fits_one_request() {
        let p = elgrand_e50();
        let regs: usize = p.fast.iter().map(|id| p.param(id).expect(id).regs.len()).sum();
        assert_eq!((p.fast.len(), regs), (15, 19));
        assert!(regs <= MAX_REGISTERS);
    }

    #[test]
    fn e50_timing_is_raw() {
        let p = elgrand_e50();
        assert_eq!(
            p.param("timing").map(|t| (t.decode, t.unit)),
            Some((Decode::Raw, "raw"))
        );
        assert_eq!(p.param("timing").map(|t| t.value(&[55])), Some(55.0));
    }

    #[test]
    fn only_tps_is_confirmed() {
        let p = elgrand_e50();
        assert!(p.is_confirmed("tps"));
        assert!(!p.is_confirmed("battery"));
    }
}
