# Development

## Rules

1. **Read-only, with one exception.** The application sends the read commands listed in
   `docs/protocol.md` §2, and `C1` (clear fault codes) only through the confirmed flow in §5a.
   Active tests are not implemented. Any new writing command needs its own written specification
   first, with the exact bytes, the source, a confirmation step in the UI and a test.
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

## Commands

The app is the Windows exe. These commands are for working on the code:

```
npm ci                       # install the interface's packages
npx tauri dev                # run the desktop app from source
npx tauri build --no-bundle  # build the exe
cargo test                   # protocol tests
npm run dev                  # interface only, in a browser, with a fake backend and fake data —
                             # for layout work and screenshots; it never talks to a car
```

## Checks

```
cargo fmt --all --check
cargo clippy --all-targets -- -D warnings
cargo test --all
```

GitHub Actions runs the same on Windows and Linux for every push.

## Releases

1. Raise the version in `package.json` and `Cargo.toml` (`[workspace.package]`) — they must match.
2. Add a section `## <version> — <date>` to `CHANGELOG.md` (what was added, changed, fixed).
3. Push to `main`. CI checks that the versions and the changelog agree, builds
   `Elgrand Consult <version>.exe` and, for a version not released yet, publishes a GitHub release
   `v<version>` with the exe and the changelog section as notes.
