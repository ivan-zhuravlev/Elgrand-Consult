# Elgrand Consult

[Русский](README.md) · **English** · [日本語](README.ja.md)

Diagnostics for the **Nissan Elgrand E50 (1997–2002)** through the Consult diagnostic connector and a
USB cable. The reference engine is the **VG33E**. Shows the ECU part number, fault codes, live data with reference
values from the service manual, records drives and builds a PDF report.

The app **only reads** data. The one exception is clearing fault codes, and only when you ask and confirm. It never switches anything on the car.

![Live data](docs/images/live-en.png)

## What you need

- A computer with **Windows 10 or 11**.
- A **Consult → USB cable** for the 14-pin Nissan connector (usually an FTDI FT232R chip). Windows
  installs the driver itself; if the cable does not show up as a COM port, install the FTDI VCP driver.

No car or cable? Press **Simulator**: it plays back a real Elgrand E50 recording.

## Engines

| Engine | What works |
|---|---|
| **VG33E** — reference | Everything: checked on a car, service-manual specs, code descriptions, guided checks, automatic analysis |
| **QD32ETi** (diesel) | Not checked on a car yet. Recognised by part number. No register map for the diesel unit has been published, so there are no petrol names (rpm, MAF, O2…): every register is shown as it is — number, value 0–255, hex and bits. You can name a register and give it a formula in the Advanced section. Codes are read and cleared as usual; the code table and the Consult tester's parameter list with reference values are in Reference, from the Nissan factory manual for the E50. Reference also has the ECU pin voltages (pp. 151–154); idle 700 rpm (2WD) / 750 (4WD), 825 with A/C; injection pump plunger lift 0.275 ± 0.02 mm; smoke opacity up to 40 % (p. 150) |
| **ZD30DDTi** (diesel) | Not checked on a car yet. As with the QD32ETi: recognised by part number, registers undecoded, codes read and cleared. Its codes are four-digit (0103…1004); the table and the start of the tester's parameter list are in Reference, from the Nissan factory manual for the E50. In Reference: ECU pin voltages (pp. 160–163); idle 700 rpm, 825 with A/C; smoke opacity below 25 % (p. 157) |
| **VQ35DE** | Most likely **will not connect**: per the Nissan factory manual the E50 VQ35DE unit (from 08.2000) works with the CONSULT-II tester — DDL2 connector, K-line, codes like P0100 — while this app speaks Consult I. The **"This is a VQ35DE"** button stays in case the unit does answer (the mark can be removed): parameters then come from the generic Nissan table without specs. Reference has, from the Japanese factory manual for the E50, the VQ35DE codes (P0100…P1335) and the CONSULT-II data monitor with reference values (idle 730 rpm, timing ≈15°), and from «Автонавигатор» the ECU pin voltages (pp. 167–171) |

Printed page numbers of the "Nissan Elgrand E50 1997–2002" manual, each engine from its own chapter.
Reference opens on the connected unit's engine; the VG33E / VQ35DE / QD32ETi / ZD30DDTi switch is at
the top.

**Other Nissans with Consult I.** The app speaks the generic Consult I protocol, so it should also
work with the engine ECU of other Nissan and Infiniti cars that have the grey 14-pin Consult
connector (roughly 1989–2001): part number, codes (as numbers) and live data from the generic
Nissan register table. Such an ECU shows up as "Nissan — engine not recognized", without specs,
code descriptions, checks or automatic analysis — those are written for the Elgrand E50 with the
VG33E. The app has not been tested on other cars, and parameter names may not match. Cars from
2000 on that use Consult II (even with the same connector) will not work.

The app recognizes a VG33E by its ECU part number. If yours is a VG33E with a different number, press
**"This is a VG33E — turn the specs on"**; the app remembers that number. For a VQ35DE there is a
**"This is a VQ35DE"** button next to it. Tried it on another engine?
Tell us in [Issues](https://github.com/ivan-zhuravlev/Elgrand-Consult/issues) and attach an exchange
log (Advanced → exchange log) — that is how its specs can be added.

## Download and run

1. Open **[Releases](https://github.com/ivan-zhuravlev/Elgrand-Consult/releases)** — the newest
   version is on top.
2. Under **Assets**, download `Elgrand.Consult.<version>.exe`. A single file, no installer.
3. Run it. Windows may warn that the file is not signed: **More info → Run anyway** (once).

## First connection

1. Plug the cable into the Consult connector (under the instrument panel, lower right) and into USB.
2. Switch the ignition on (the engine can stay off).
3. Pick the COM port — the FTDI cable is marked "looks like a Consult cable" — and press **Connect**.
4. The app shows the ECU part number (e.g. 23710-VE460) and checks which values the ECU provides.
   The first time takes a few seconds, later about one second.
5. **Start** — live data and recording.

## What it does

| | |
|---|---|
| **Live data** | Engine speed, MAF, coolant, O2 sensors, throttle, injection, timing and more; charts (engine speed as a chart or a tachometer); reference values on each tile ("OK" / "out of range") |
| **Charts** | The parameters you need, large — one to six charts — over the last 1, 5, 10 or 15 minutes, with marks; two parameters per chart; a reference recording as a grey line; injector duty (estimate) |
| **Diagnostics in 10 minutes** | A step-by-step wizard: codes → warm-up → idle → 2000 rpm → automatic analysis against the manual; all in one recording with marks |
| **Driving mode** | Four big numbers on a dark screen, marks on F1–F4 |
| **Own alarms** | The bell on a tile: "warn me if above / below" — the tile blinks and a beep sounds |
| **Unit finder** | Tries to connect to the units whose connect byte is published (A/T, S-HICAS, air conditioning, engine) and shows which answered |
| **Acceleration test** | 0–60, 0–100, 60–100, 80–120 km/h or your own range; a guide for comparing before and after |
| **Speed** | Checked against GPS; correction for non-stock wheels — from tyre sizes or a factor |
| **Advanced** | Register monitor (dec/hex/bits), your own formulas for registers, extra registers to read, your own fast list — all read-only |
| **Link** | If the cable slips out, the app gets the link back by itself (up to a minute) and keeps the same recording |
| **A/T** | Codes and live data from the A/T unit (gear, selector, fluid temperature, line pressure). On the author's car the A/T unit does not answer yet: it sends `00 00` back instead of the answer. The app then retries the connect byte by byte on its own (being tested); "Raise the cable's RTS line" stays in the advanced options, though it changed nothing on the author's car |
| **Fault codes** | With description, detection condition and "what to check": ECU terminals and expected voltages; clearing codes with confirmation, saved to the log first |
| **Checks** | Step by step: idle speed, O2 sensor switching, throttle sensor, timing light (with a formula to convert to degrees; until a timing-light check, VG33E timing is shown by "70 − byte" with a note), battery against a multimeter, compression |
| **Recordings** | Every drive is saved automatically; marks on the way; your own note per recording; search (title, date, note, codes); trimming and deleting; charts, comparing two recordings (before and after a repair), CSV export, playback in the simulator |
| **Automatic analysis** | The app finds idle, 2000 rpm and driving in a recording and checks them against the specs; checks warm-up and the thermostat; you can mark your own segment |
| **Report** | An A4 sheet with codes, checks, charts and notes — print or PDF for a workshop |
| **Reference** | Per engine (VG33E, VQ35DE, QD32ETi, ZD30DDTi): service specs and all ECU terminals; self-diagnosis without a scanner (CHK–IGN jumper), codes for VG33E / QD32ETi / ABS; A/T, 4WD and ABS self-diagnosis by their lamps, clearing ABS codes |
| **Log** | What the program did and what went wrong, in plain words, per program start; totals (connections, failures, time recorded), a "problems only" filter, a table for Excel |
| **Languages** | Русский, English, 日本語 |

![Fault codes](docs/images/codes-en.png)

![Recordings](docs/images/recordings-en.png)

## Where the files are

`Documents\Elgrand Consult\`:
- `Recordings\` — recordings (`2026-11-30 17-48 Elgrand E50.ecrec`), CSV next to them; deleted recordings and
  full copies of trimmed ones are in `Recordings\Deleted\`;
- `checks.jsonl` — check results;
- `Exchange logs\` — exchange logs, if enabled under Advanced;
- `program log.txt` — the program log: connections, recordings, code clearing, errors and crashes in
  plain words, in the program's language, one block per start; opens in Notepad. The Log page shows the
  same with totals and filters;
- `Developer archives\` — zips made with "Pack files for the developer" (Recordings page).

Folder and file names are in English since 0.20.0. Russian-named folders and files from earlier versions
(`Записи`, `Журналы обмена`, `Проверки.jsonl`…) are renamed and moved by the app on start; nothing is
deleted or overwritten.

## Safety

- The program only reads from the ECU. The one exception is clearing engine codes when you ask: the codes are saved to the log first. It has no other writing commands.
- It never goes online; nothing about you or the car is sent anywhere. To hear about new versions,
  use Watch → Custom → Releases on GitHub.
- All recordings stay on your computer.
- Download only from [Releases](https://github.com/ivan-zhuravlev/Elgrand-Consult/releases); how to
  check the file is in [SECURITY.md](SECURITY.md).
- Connect while parked; on the move, let a passenger watch the laptop.

## If something does not work

| You see | Do this |
|---|---|
| No COM ports | Replug the cable, press Refresh. If that does not help — FTDI VCP driver |
| "The ECU does not answer" | Ignition on? Connector fully in? Try again |
| "Communication glitch" or "answer corrupted" | Reconnect. If it repeats — enable the exchange log under Advanced and send the file |
| Windows blocks the app | More info → Run anyway |

If something went wrong: Recordings → **"Pack files for the developer"**, and attach the zip to a
message in [Issues](https://github.com/ivan-zhuravlev/Elgrand-Consult/issues). It holds the
recordings, logs, checks and the program log; the program itself never sends anything.

## Where the data comes from

Consult I protocol from public descriptions; reference values and codes from the "Nissan Elgrand E50
1997–2002" service manual («Автонавигатор», 2014), each engine from its own chapter, with page numbers. Details:
[protocol](docs/protocol.md), [E50 reference values](docs/e50-reference.md), [diesels](docs/diesel.md),
[recording format](docs/recording-format.md), [changelog](CHANGELOG.md),
[for developers](docs/DEVELOPMENT.md).

## License

MIT © 2026 Ivan Zhuravlev
