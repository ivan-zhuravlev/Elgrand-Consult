//! What we know about a particular ECU. Only the Elgrand E50 exists so far; unknown part numbers
//! get it too, with nothing marked confirmed beyond what the E50 sessions showed.

use serde::Serialize;

use crate::params::{self, Decode, Param};

/// The E50 service manual all page numbers refer to.
pub const E50_MANUAL: &str =
    "Nissan Elgrand E50 1997–2002 (VG33E, VQ35DE, QD32ETi, ZD30DDTi), «Автонавигатор», Новосибирск, 2014";

/// Engine state a reference value applies to. The UI recognises it from live data.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum EngineState {
    /// Ignition on, engine stopped.
    KeyOn,
    /// Idle, throttle closed.
    Idle,
    /// About 2000 rpm.
    Rpm2000,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
#[serde(tag = "kind", rename_all = "camelCase", rename_all_fields = "camelCase")]
pub enum Expect {
    /// A tolerance the UI can judge.
    Range { min: f64, max: f64 },
    /// "Approximately": shown for comparison, not judged.
    About { value: f64 },
    /// The value must swing below `low_max` and above `high_min` (O2 sensors), judged over 10 s.
    Switching { low_max: f64, high_min: f64 },
}

/// A reference value from the service manual.
#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Reference {
    pub param: &'static str,
    pub state: EngineState,
    /// Only after warm-up (coolant ≥ 80 °C).
    pub warm: bool,
    pub expect: Expect,
    /// Unit of the expected value when it differs from the param's own (raw ignition timing).
    pub unit: Option<&'static str>,
    /// Extra condition, as a text id for the UI.
    pub note: Option<&'static str>,
    /// Page in [`E50_MANUAL`].
    pub page: u16,
}

/// How far a param's decoding has been checked.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Evidence {
    /// Against a measurement on the car.
    Car,
    /// Recorded values agree with the service manual's reference values.
    Manual,
}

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
    /// Params whose recorded values agree with the service manual.
    pub manual_consistent: &'static [&'static str],
    pub references: Vec<Reference>,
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

    pub fn evidence(&self, id: &str) -> Option<Evidence> {
        if self.confirmed.contains(&id) {
            Some(Evidence::Car)
        } else if self.manual_consistent.contains(&id) {
            Some(Evidence::Manual)
        } else {
            None
        }
    }

    pub fn references_for<'a>(&'a self, id: &'a str) -> impl Iterator<Item = &'a Reference> + 'a {
        self.references.iter().filter(move |r| r.param == id)
    }
}

/// Registers the E50 answers that are not in the generic table (meaning unknown).
pub const E50_UNKNOWN_REGS: [u8; 10] = [0x3B, 0x3D, 0x3E, 0x3F, 0x40, 0x43, 0x44, 0x45, 0x46, 0x47];

pub fn elgrand_e50() -> Profile {
    let mut params = params::engine();
    for p in &mut params {
        if p.id == "timing" {
            // `110 − x` gives 51–57° at idle, so the unit's byte is kept raw here and in recordings.
            // The UI shows it as `70 − x` with a note (fits the car's recordings, not checked with
            // a timing light) or by the user's own timing-light formula.
            p.decode = Decode::Raw;
            p.unit = "raw";
        }
    }
    params.extend(E50_UNKNOWN_REGS.iter().map(|&r| Param::raw(r)));
    Profile {
        id: "elgrand-e50-vg33e",
        vehicle: "Nissan Elgrand E50",
        engine: "VG33E",
        part_numbers: E50_VG33E_PARTS,
        params,
        fast: &[
            "rpm", "maf_b1", "coolant", "o2_b1", "o2_b2", "speed", "battery", "tps", "inj_b1", "inj_b2",
            "timing", "aac", "alpha_b1", "alpha_b2", "bits_13",
        ],
        // speed: matched GPS while driving (owner, 2026-12-02).
        confirmed: &["tps", "speed"],
        // docs/e50-reference.md: idle 760 rpm within 750 ± 50; MAF 0.29 V key-on and 1.36 V idle
        // against ≈0.3 / ≈1.3 V; bank 1 O2 swings 0.06–0.81 V as the manual describes.
        manual_consistent: &["rpm", "maf_b1", "o2_b1"],
        references: e50_references(),
        bits: &[
            ("bits_13", 0, "closed_throttle"),
            ("bits_13", 2, "park_neutral?"),
            ("bits_1e", 6, "fuel_pump?"),
            ("bits_21", 6, "bank2_lean?"),
        ],
    }
}

fn e50_references() -> Vec<Reference> {
    use EngineState::{Idle, KeyOn, Rpm2000};
    let r = |param, state, warm, expect, page| Reference {
        param,
        state,
        warm,
        expect,
        unit: None,
        note: None,
        page,
    };
    let o2 = Expect::Switching {
        low_max: 0.3,
        high_min: 0.5,
    };
    vec![
        // p. 138: standard idle after warm-up, selector in N or P.
        Reference {
            note: Some("selector_np"),
            ..r(
                "rpm",
                Idle,
                true,
                Expect::Range {
                    min: 700.0,
                    max: 800.0,
                },
                138,
            )
        },
        // p. 138: base timing 15 ± 1° BTDC at 700 rpm, measured with the throttle sensor unplugged
        // (feedback off). Live timing is raw, so this is shown, not judged.
        Reference {
            unit: Some("°BTDC"),
            note: Some("base_timing"),
            ..r("timing", Idle, true, Expect::About { value: 15.0 }, 138)
        },
        // p. 142, terminal 27.
        r("maf_b1", KeyOn, false, Expect::About { value: 0.3 }, 142),
        r("maf_b1", Idle, false, Expect::About { value: 1.3 }, 142),
        r("maf_b1", Rpm2000, false, Expect::About { value: 1.8 }, 142),
        // p. 142, terminal 38.
        Reference {
            note: Some("pedal_released"),
            ..r("tps", KeyOn, false, Expect::About { value: 0.5 }, 142)
        },
        Reference {
            note: Some("pedal_floored"),
            ..r("tps", KeyOn, false, Expect::About { value: 4.4 }, 142)
        },
        r("tps", Rpm2000, false, Expect::About { value: 0.65 }, 142),
        // p. 142, terminals 55 (left) and 29 (right): 0–0.3 V ↔ 0.5–1 V at idle and 2000 rpm.
        r("o2_b1", Idle, true, o2, 142),
        r("o2_b1", Rpm2000, true, o2, 142),
        r("o2_b2", Idle, true, o2, 142),
        r("o2_b2", Rpm2000, true, o2, 142),
    ]
}

/// The E50 automatic transmission ECU (init `EA`). Nothing confirmed yet.
pub fn elgrand_e50_at() -> Profile {
    use EngineState::KeyOn;
    let r = |param, value, note, page| Reference {
        param,
        state: KeyOn,
        warm: false,
        expect: Expect::About { value },
        unit: None,
        note: Some(note),
        page,
    };
    let params = params::automatic_transmission();
    Profile {
        id: "elgrand-e50-at",
        vehicle: "Nissan Elgrand E50",
        engine: "A/T",
        part_numbers: &[],
        fast: &[
            "at_gear",
            "at_lever",
            "at_speed",
            "at_vss_at",
            "at_vss_mtr",
            "at_rpm",
            "at_tps",
            "at_throttle",
            "at_fluid",
            "at_line_pressure",
            "at_tcc",
            "at_battery",
            "at_multi1",
            "at_multi2",
            "at_multi3",
        ],
        params,
        confirmed: &[],
        manual_consistent: &[],
        // p. 192, A/T ECU terminals: throttle sensor (VG33E) and fluid temperature sensor.
        references: vec![
            r("at_tps", 0.4, "pedal_released", 192),
            r("at_tps", 3.4, "pedal_floored", 192),
            r("at_fluid", 1.5, "fluid_20", 192),
            r("at_fluid", 0.5, "fluid_80", 192),
        ],
        bits: &[],
    }
}

/// Any other engine ECU — another E50 engine (VQ35DE, QD32ETi, ZD30DDTi), an unlisted VG33E or another
/// Nissan with Consult I: the generic register table, nothing marked as checked, no reference values.
/// Whatever registers the ECU reports are shown. The vehicle is just "Nissan": it is not known.
pub fn generic_engine() -> Profile {
    let mut params = params::engine();
    for p in &mut params {
        if p.id == "timing" {
            p.decode = Decode::Raw;
            p.unit = "raw";
        }
    }
    let e50 = elgrand_e50();
    Profile {
        id: GENERIC_ENGINE,
        vehicle: "Nissan",
        engine: "",
        part_numbers: &[],
        params,
        fast: e50.fast,
        confirmed: &[],
        manual_consistent: &[],
        references: Vec::new(),
        bits: &[],
    }
}

pub const GENERIC_ENGINE: &str = "generic-engine";
pub const VQ35DE_ENGINE: &str = "elgrand-e50-vq35de";

/// A part number the user marked as VQ35DE. Petrol registers from the generic Nissan table under
/// their names; the manual's VQ35DE chapter gives only ECU pin voltages, not data-monitor values,
/// so there are no references and none of the VG33E ones. Timing stays raw, as in the generic one.
pub fn vq35de() -> Profile {
    Profile {
        id: VQ35DE_ENGINE,
        vehicle: "Nissan Elgrand E50",
        engine: "VQ35DE",
        ..generic_engine()
    }
}
pub const DIESEL_ENGINE: &str = "diesel-engine";

/// Diesel E50 units (QD32ETi, ZD30DDTi). They answer Consult I like the petrol ones, but their
/// registers carry other signals (fuel temperature, control sleeve, needle lift…) and no map for
/// them is published. So every register of the petrol table is read and shown as a raw byte,
/// never under a petrol name. The user can name them in the advanced section.
pub fn diesel_engine(engine: &'static str) -> Profile {
    let mut regs: Vec<u8> = params::engine()
        .iter()
        .flat_map(|p| p.regs.iter().copied())
        .collect();
    regs.sort_unstable();
    regs.dedup();
    Profile {
        id: DIESEL_ENGINE,
        vehicle: "Nissan Elgrand E50",
        engine,
        part_numbers: &[],
        params: regs.into_iter().map(Param::raw).collect(),
        fast: &[],
        confirmed: &[],
        manual_consistent: &[],
        references: Vec::new(),
        bits: &[],
    }
}

/// Elgrand E50 VG33E engine ECUs. VE460: the reference car. The rest: Nissan parts catalogue (EPC),
/// frames E-/GF-ALE50 and E-/GF-ALWE50 — see docs/e50-reference.md.
pub const E50_VG33E_PARTS: &[&str] = &[
    "23710-VE460",
    "23710-VE400",
    "23710-VE401",
    "23710-VE410",
    "23710-VE411",
    "23710-VG015",
    "23710-VG005",
];

/// Elgrand E50 ECUs of the other engines: the engine is named, but there are no reference values
/// for it. ZD30DDTi: Nissan parts catalogue (ATE50, ATWE50). VE320: E50 owners (QD32ETi, 2WD).
pub const E50_OTHER_PARTS: &[(&str, &str)] = &[
    ("23710-VE320", "QD32ETi"),
    ("23710-VG100", "ZD30DDTi"),
    ("23710-VG102", "ZD30DDTi"),
    ("23710-VG104", "ZD30DDTi"),
    ("23710-VG110", "ZD30DDTi"),
    ("23710-VG112", "ZD30DDTi"),
    ("23710-VG114", "ZD30DDTi"),
    ("23710-VG115", "ZD30DDTi"),
    ("23710-VG117", "ZD30DDTi"),
    ("23710-VG119", "ZD30DDTi"),
    ("23710-VG123", "ZD30DDTi"),
    ("23710-VG182", "ZD30DDTi"),
];

/// The VG33E profile for its known part numbers (built in, plus any the user marked as VG33E),
/// the VQ35DE one for numbers the user marked as VQ35DE, the diesel one for the catalogue diesel
/// numbers, the generic one otherwise.
pub fn for_part_number(part_number: Option<&str>, user_vg33e: &[String], user_vq35de: &[String]) -> Profile {
    let e50 = elgrand_e50();
    match part_number {
        Some(pn) if e50.part_numbers.contains(&pn) || user_vg33e.iter().any(|u| u == pn) => e50,
        Some(pn) if user_vq35de.iter().any(|u| u == pn) => vq35de(),
        Some(pn) => match E50_OTHER_PARTS.iter().find(|(p, _)| *p == pn) {
            Some(&(_, engine)) => diesel_engine(engine),
            None => generic_engine(),
        },
        None => generic_engine(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ecu::MAX_REGISTERS;

    #[test]
    fn user_marked_vq35de_gets_no_vg33e_references() {
        let p = for_part_number(Some("23710-XX111"), &[], &["23710-XX111".into()]);
        assert_eq!(
            (p.id, p.engine, p.vehicle),
            (VQ35DE_ENGINE, "VQ35DE", "Nissan Elgrand E50")
        );
        assert!(p.references.is_empty() && p.confirmed.is_empty());
        assert_eq!(p.param("timing").map(|t| t.unit), Some("raw"));
        // A VG33E mark wins if a number was marked both ways.
        let both = for_part_number(
            Some("23710-XX111"),
            &["23710-XX111".into()],
            &["23710-XX111".into()],
        );
        assert_eq!(both.id, "elgrand-e50-vg33e");
    }

    #[test]
    fn diesel_units_get_raw_registers_only() {
        let p = for_part_number(Some("23710-VE320"), &[], &[]);
        assert_eq!((p.id, p.engine), (DIESEL_ENGINE, "QD32ETi"));
        assert!(!p.params.is_empty());
        assert!(p
            .params
            .iter()
            .all(|x| x.id.starts_with("reg_") && x.regs.len() == 1));
        assert!(p.references.is_empty());
        assert_eq!(for_part_number(Some("23710-VG100"), &[], &[]).engine, "ZD30DDTi");
    }

    #[test]
    fn unknown_part_numbers_get_no_vg33e_references() {
        assert_eq!(
            for_part_number(Some("23710-VE460"), &[], &[]).id,
            "elgrand-e50-vg33e"
        );
        assert_eq!(for_part_number(Some("23710-XX000"), &[], &[]).id, GENERIC_ENGINE);
        assert_eq!(for_part_number(None, &[], &[]).id, GENERIC_ENGINE);
        assert_eq!(
            for_part_number(Some("23710-XX000"), &["23710-XX000".into()], &[]).id,
            "elgrand-e50-vg33e"
        );
        let g = generic_engine();
        assert!(g.references.is_empty() && g.confirmed.is_empty() && g.manual_consistent.is_empty());
        assert_eq!(g.param("timing").map(|t| t.unit), Some("raw"));
        assert_eq!(g.vehicle, "Nissan");
        // Catalogue VG33E numbers get the specs; the diesel units are named and read raw.
        assert_eq!(
            for_part_number(Some("23710-VE401"), &[], &[]).id,
            "elgrand-e50-vg33e"
        );
        assert_eq!(
            for_part_number(Some("23710-VG005"), &[], &[]).id,
            "elgrand-e50-vg33e"
        );
        let zd = for_part_number(Some("23710-VG123"), &[], &[]);
        assert_eq!(
            (zd.id, zd.engine, zd.vehicle),
            (DIESEL_ENGINE, "ZD30DDTi", "Nissan Elgrand E50")
        );
        assert!(zd.references.is_empty());
        assert_eq!(for_part_number(Some("23710-VE320"), &[], &[]).engine, "QD32ETi");
    }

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
    fn references_name_existing_params() {
        let p = elgrand_e50();
        for r in &p.references {
            assert!(p.param(r.param).is_some(), "{}", r.param);
            assert!(r.page >= 131 && r.page <= 144, "{}", r.param);
        }
        let at = elgrand_e50_at();
        for r in &at.references {
            assert!(at.param(r.param).is_some(), "{}", r.param);
        }
        assert_eq!(p.evidence("tps"), Some(Evidence::Car));
        assert_eq!(p.evidence("maf_b1"), Some(Evidence::Manual));
        assert_eq!(p.evidence("o2_b2"), None);
    }

    #[test]
    fn only_tps_is_confirmed() {
        let p = elgrand_e50();
        assert!(p.is_confirmed("tps"));
        assert!(!p.is_confirmed("battery"));
    }
}
