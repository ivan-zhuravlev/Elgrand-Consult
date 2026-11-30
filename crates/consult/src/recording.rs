//! Recordings of decoded values (CSV), used as test evidence and to drive the demo simulator.

use crate::params::Param;
use crate::profile::Profile;
use crate::sim::Feed;

/// Column names of the 2026-11-30 E50 recordings → param ids.
const E50_COLUMNS: &[(&str, &str)] = &[
    ("rpm", "rpm"),
    ("mafLh", "maf_b1"),
    ("coolant", "coolant"),
    ("o2Lh", "o2_b1"),
    ("o2Rh", "o2_b2"),
    ("speed", "speed"),
    ("battery", "battery"),
    ("tps", "tps"),
    ("injLh", "inj_b1"),
    ("injRh", "inj_b2"),
    ("timing", "timing"),
    ("aac", "aac"),
    ("afAlphaLh", "alpha_b1"),
    ("afAlphaRh", "alpha_b2"),
    ("afLearnLh", "learn_b1"),
    ("afLearnRh", "learn_b2"),
    ("bits13", "bits_13"),
    ("bits1e", "bits_1e"),
    ("bits1f", "bits_1f"),
    ("mrFcMnt", "bits_21"),
];

#[derive(Debug, Clone)]
pub struct Recording {
    pub params: Vec<Param>,
    /// One row per sample, values in `params` order.
    pub rows: Vec<Vec<f64>>,
}

/// Parses a recording. Columns are `name [unit]`; names are param ids, `reg_XX`, or the
/// E50 2026-11-30 names. Columns without a param in `profile` are skipped.
pub fn parse_csv(text: &str, profile: &Profile) -> Result<Recording, String> {
    let mut lines = text.lines().filter(|l| !l.trim().is_empty());
    let header = lines.next().ok_or("empty recording")?;
    let mut cols = Vec::new();
    let mut params = Vec::new();
    for (i, h) in header.split(',').enumerate() {
        let name = h.split(' ').next().unwrap_or(h).trim();
        let id = E50_COLUMNS
            .iter()
            .find(|(c, _)| *c == name)
            .map_or(name, |(_, id)| id);
        if let Some(p) = profile.param(id) {
            cols.push(i);
            params.push(p.clone());
        }
    }
    let rows = lines
        .enumerate()
        .map(|(n, l)| {
            let fields: Vec<&str> = l.split(',').collect();
            cols.iter()
                .map(|&i| {
                    fields
                        .get(i)
                        .and_then(|f| f.trim().parse::<f64>().ok())
                        .ok_or_else(|| format!("row {}: bad value in column {}", n + 2, i + 1))
                })
                .collect()
        })
        .collect::<Result<_, _>>()?;
    Ok(Recording { params, rows })
}

impl Recording {
    /// A simulator feed that plays the rows one per frame, looping if `looped`.
    pub fn feed(&self, looped: bool) -> Feed {
        let params = self.params.clone();
        let rows = self.rows.clone();
        let mut next = 0;
        Box::new(move |values| {
            if rows.is_empty() || (!looped && next >= rows.len()) {
                return;
            }
            let row = &rows[next % rows.len()];
            next += 1;
            for (p, &v) in params.iter().zip(row) {
                for (&reg, b) in p.regs.iter().zip(p.decode.bytes(v)) {
                    values[usize::from(reg)] = b;
                }
            }
        })
    }
}

/// The E50 warm-idle recording of 2026-11-30, built in for the demo mode.
pub const E50_IDLE_CSV: &str = include_str!("../../../fixtures/e50/2026-11-30-idle.csv");

#[cfg(test)]
mod tests {
    use super::*;
    use crate::profile::elgrand_e50;

    #[test]
    fn parses_the_built_in_recording() {
        let rec = parse_csv(E50_IDLE_CSV, &elgrand_e50()).expect("parse");
        assert_eq!(rec.params.len(), 20);
        assert!(rec.rows.len() > 1000);
        assert_eq!(rec.params[0].id, "rpm");
    }

    #[test]
    fn reports_bad_values() {
        let err = parse_csv("rpm [rpm],tps [V]\n700,x\n", &elgrand_e50()).expect_err("bad");
        assert!(err.contains("row 2"), "{err}");
    }
}
