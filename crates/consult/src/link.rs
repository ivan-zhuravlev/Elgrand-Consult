//! The byte pipe between the client and the ECU.
//!
//! The desktop app implements [`Link`] over a serial port; tests use [`crate::sim::SimEcu`].

use std::io;
use std::time::Duration;

/// A blocking, byte-oriented link to an ECU.
pub trait Link {
    /// Writes all bytes.
    fn write(&mut self, bytes: &[u8]) -> io::Result<()>;

    /// Returns the next received byte, or `None` if nothing arrived within `timeout`.
    fn read(&mut self, timeout: Duration) -> io::Result<Option<u8>>;

    /// Throws away everything received but not yet read.
    fn discard_input(&mut self) -> io::Result<()>;
}

impl<L: Link + ?Sized> Link for &mut L {
    fn write(&mut self, bytes: &[u8]) -> io::Result<()> {
        (**self).write(bytes)
    }

    fn read(&mut self, timeout: Duration) -> io::Result<Option<u8>> {
        (**self).read(timeout)
    }

    fn discard_input(&mut self) -> io::Result<()> {
        (**self).discard_input()
    }
}

impl<L: Link + ?Sized> Link for Box<L> {
    fn write(&mut self, bytes: &[u8]) -> io::Result<()> {
        (**self).write(bytes)
    }

    fn read(&mut self, timeout: Duration) -> io::Result<Option<u8>> {
        (**self).read(timeout)
    }

    fn discard_input(&mut self) -> io::Result<()> {
        (**self).discard_input()
    }
}
