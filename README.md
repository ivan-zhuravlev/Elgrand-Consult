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
| Desktop app (Tauri), portable Windows EXE | next |
| Session recording and playback, charts | planned |
| Russian / English UI | planned |

## Hardware

14-pin Consult socket, USB cable with an FTDI FT232R chip (shows up as a COM port).

## Docs

- [`docs/protocol.md`](docs/protocol.md) — the protocol, our rules on top of it, the E50 register
  table and open questions.
- [`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md) — rules and checks.

## License

MIT © 2026 Ivan Zhuravlev
