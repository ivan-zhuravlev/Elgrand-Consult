/// A stored fault code from `D1` (docs/protocol.md §5).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct FaultCode {
    /// The code as printed in Nissan manuals: byte `0x21` is code 21.
    pub code: u8,
    /// Engine starts since the fault was last seen.
    pub starts: u8,
}

/// "No malfunction".
pub const NO_MALFUNCTION: u8 = 0x55;

impl FaultCode {
    /// Pairs of (code, starts); "no malfunction" and a dangling odd byte are left out.
    pub fn from_frame(frame: &[u8]) -> Vec<FaultCode> {
        frame
            .chunks_exact(2)
            .map(|p| FaultCode {
                code: p[0],
                starts: p[1],
            })
            .filter(|c| c.code != NO_MALFUNCTION)
            .collect()
    }

    /// `"21"`.
    pub fn label(&self) -> String {
        format!("{:02X}", self.code)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn e50_codes() {
        let codes = FaultCode::from_frame(&[0x21, 9, 0x34, 1]);
        assert_eq!(
            codes.iter().map(FaultCode::label).collect::<Vec<_>>(),
            ["21", "34"]
        );
        assert_eq!(codes[0].starts, 9);
    }

    #[test]
    fn no_malfunction_is_empty() {
        assert!(FaultCode::from_frame(&[0x55, 0]).is_empty());
        assert!(FaultCode::from_frame(&[]).is_empty());
    }
}
