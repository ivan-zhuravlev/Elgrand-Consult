//! Read-only client for the Nissan Consult I diagnostic protocol, built for the Nissan Elgrand E50
//! (VG33E). The protocol and every rule the code follows are in `docs/protocol.md`.
//!
//! The client never sends writing commands: no clearing of fault codes, no active tests.

pub mod codes;
pub mod ecu;
pub mod error;
pub mod link;
pub mod live;
pub mod params;
pub mod part_number;
pub mod profile;
pub mod recording;
pub mod session_file;
pub mod sim;
pub mod trace;

pub use codes::FaultCode;
pub use ecu::{Ecu, Stream, Timing};
pub use error::{Error, Result};
pub use link::Link;
pub use live::{Pace, Plan, Sample};
pub use params::{Decode, Param};
pub use part_number::PartNumber;
pub use profile::Profile;
pub use sim::SimEcu;
