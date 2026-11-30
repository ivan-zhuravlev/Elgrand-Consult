# Elgrand Consult

Диагностика по протоколу Nissan Consult I для Nissan Elgrand E50 (VG33E): номер ЭБУ, коды
неисправностей, живые данные, запись поездок. Только чтение — программа ничего не стирает и не
управляет исполнительными механизмами.

Diagnostics over Nissan Consult I for the Nissan Elgrand E50 (VG33E): ECU part number, fault codes,
live data, session recording. Read-only.

## Status

| Part | State |
|---|---|
| Protocol client (Rust), simulator, tests on E50 recordings | done |
| Desktop app (Tauri): connect, ECU part number, fault codes, live data, simulator mode | done |
| Portable Windows EXE from CI | done |
| Russian / English UI | done |
| Session recording (`.ecrec`), marks, playback with charts, CSV export | done |
| Remembered registers per ECU (fast connect), exchange log for debugging | done |
| E50 reference values from the service manual: idle, timing, MAF, TPS, O2, fault codes | done |
| Guided checks from the manual, fault code help, reference page (specs, CHK–IGN, ECU terminals) | done |
| Report to print or save as PDF | done |
| Japanese interface | next |
| A/T fault codes, comparing two recordings, automatic recording analysis | planned |

## Download

[Releases](https://github.com/ivan-zhuravlev/ElgrandConsult/releases) — the newest version is on top,
with the list of changes (also in [`CHANGELOG.md`](CHANGELOG.md)). Download `Elgrand Consult <version>.exe`
from **Assets** and run it: a single file, no installer. Windows 10/11 already has the WebView2 runtime
it needs. The file is not signed, so SmartScreen asks once: "More info" → "Run anyway".

## Hardware

14-pin Consult socket, USB cable with an FTDI FT232R chip (shows up as a COM port).

## Docs

- [`docs/protocol.md`](docs/protocol.md) — the protocol, our rules on top of it, the E50 register
  table and open questions.
- [`docs/e50-reference.md`](docs/e50-reference.md) — E50 reference values from the service manual and how our data compares.
- [`docs/recording-format.md`](docs/recording-format.md) — recordings: where they are, names, format.
- [`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md) — rules and checks.

## License

MIT © 2026 Ivan Zhuravlev
