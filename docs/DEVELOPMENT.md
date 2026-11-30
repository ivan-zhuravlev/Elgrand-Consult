# Development

## Rules

1. **Read-only.** The application only sends the read commands listed in `docs/protocol.md` §2.
   Clearing fault codes and active tests are not implemented. Adding either needs its own written
   specification first, with the exact bytes, the source, and a confirmation step in the UI.
2. **No guessing.** Every register, formula, bit meaning and reference value has a source in
   `docs/protocol.md`. What is not confirmed is marked so in the code and in the UI, together with
   the way to check it.
3. **Every rule in `docs/protocol.md` has a test** against the simulator (`crates/consult/tests`).
4. **Recordings are evidence.** Data from the car goes into `fixtures/`, with conditions in its
   README, and gets a test.

## Layout

| Path | What |
|---|---|
| `crates/consult` | Protocol client, register tables, ECU profiles, live streaming plan, simulator |
| `src-tauri` | Desktop app backend: COM port, demo simulator, commands for the UI |
| `ui` | Interface (React + TypeScript), Russian and English |
| `assets` | Emblem (source and transparent version used for the icons) |
| `fixtures/` | Recordings from the car |
| `docs/` | Protocol specification and these notes |

## Checks

```
cargo fmt --all --check
cargo clippy --all-targets -- -D warnings
cargo test --all
```

GitHub Actions runs the same on Windows and Linux for every push.
