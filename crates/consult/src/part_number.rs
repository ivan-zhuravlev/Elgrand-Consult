/// The answer to `D0`. Only the last five bytes are understood (docs/protocol.md §4).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PartNumber {
    pub frame: Vec<u8>,
}

impl PartNumber {
    pub fn from_frame(frame: Vec<u8>) -> Self {
        PartNumber { frame }
    }

    /// `23710-VE460`, or `None` if the suffix is not printable ASCII.
    pub fn text(&self) -> Option<String> {
        let suffix = self.frame.get(self.frame.len().checked_sub(5)?..)?;
        suffix
            .iter()
            .all(|b| b.is_ascii_alphanumeric())
            .then(|| format!("23710-{}", String::from_utf8_lossy(suffix)))
    }

    pub fn hex(&self) -> String {
        self.frame
            .iter()
            .map(|b| format!("{b:02X}"))
            .collect::<Vec<_>>()
            .join(" ")
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn suffix_is_the_last_five_bytes() {
        let mut frame = vec![0x00; 17];
        frame.extend_from_slice(b"VE460");
        assert_eq!(
            PartNumber::from_frame(frame).text().as_deref(),
            Some("23710-VE460")
        );
    }

    #[test]
    fn garbage_has_no_text() {
        assert_eq!(PartNumber::from_frame(vec![0xFF, 0x00, 1, 2, 3]).text(), None);
        assert_eq!(PartNumber::from_frame(vec![b'A'; 3]).text(), None);
    }
}
