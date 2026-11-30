use std::fmt;
use std::io;

/// Everything that can go wrong talking to the ECU.
#[derive(Debug)]
pub enum Error {
    /// The port itself failed (unplugged cable, driver error).
    Io(io::Error),
    /// Neither `FF FF EF` nor `FF FF ED` got an answer.
    NoAnswer,
    /// The ECU stopped sending in the middle of something.
    Timeout(&'static str),
    /// A command was echoed with the wrong byte.
    Echo { sent: u8, expected: u8, got: u8 },
    /// The ECU answered `FE`: it does not have this register.
    Unsupported(u8),
    /// A single-shot answer failed the frame check twice (see `docs/protocol.md`, R-3).
    Integrity(&'static str),
}

impl Error {
    /// Stable identifier for the UI to pick a translated message.
    pub fn kind(&self) -> &'static str {
        match self {
            Error::Io(_) => "io",
            Error::NoAnswer => "no-answer",
            Error::Timeout(_) => "timeout",
            Error::Echo { .. } => "echo",
            Error::Unsupported(_) => "unsupported",
            Error::Integrity(_) => "integrity",
        }
    }
}

impl fmt::Display for Error {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Error::Io(e) => write!(f, "port error: {e}"),
            Error::NoAnswer => write!(f, "the ECU does not answer (ignition on? cable in the socket?)"),
            Error::Timeout(what) => write!(f, "no data from the ECU while waiting for {what}"),
            Error::Echo { sent, expected, got } => {
                write!(
                    f,
                    "unexpected echo: sent {sent:02X}, expected {expected:02X}, got {got:02X}"
                )
            }
            Error::Unsupported(reg) => write!(f, "the ECU has no register {reg:02X}"),
            Error::Integrity(what) => write!(f, "corrupted answer to {what} (twice)"),
        }
    }
}

impl std::error::Error for Error {
    fn source(&self) -> Option<&(dyn std::error::Error + 'static)> {
        match self {
            Error::Io(e) => Some(e),
            _ => None,
        }
    }
}

impl From<io::Error> for Error {
    fn from(e: io::Error) -> Self {
        Error::Io(e)
    }
}

pub type Result<T> = std::result::Result<T, Error>;
