# Consult I — protocol notes

This is the working specification for Elgrand Consult. Every fact has a source; anything not
confirmed is marked **unconfirmed** together with the way to check it.

Sources:

- **[NTE]** "Consult protocol", Nissan Technical eGroup, issue 5 (public, widely mirrored).
- **[PLMS]** PLMS Developments, "DIY Consult": protocol summary and generic ECU register table
  (public; the same table is reproduced on the RealDash forum, thread 921).
- **[E50]** Our own sessions on Nissan Elgrand E50 1999, VG33E, ECU 23710-VE460, 2026-11-30
  (`fixtures/e50/`).
- **[MAN]** Nissan Elgrand E50 1997–2002 service manual, «Автонавигатор», 2014; reference values and
  the comparison with our data are in `docs/e50-reference.md`.

## 1. Physical link

| Item | Value | Source |
|---|---|---|
| Connector | 14-pin grey Consult socket | [NTE] |
| Cable | USB FTDI FT232R (0403:6001), shows up as a COM port | [E50] |
| Serial | 9600 baud, 8 data bits, no parity, 1 stop bit | [NTE] |
| Integrity | none: no checksum on any frame | [NTE] |

## 2. Commands

Read commands, plus clearing fault codes on the user's explicit request (§5a). Active tests are
listed for completeness and are **not** sent by this application.

| Bytes | Meaning | Echo / answer | Source |
|---|---|---|---|
| `FF FF EF` | Initialise the engine ECU | `10` (bitwise NOT of `EF`) | [NTE], [E50] |
| `FF FF ED` | Initialise a 1996+ engine ECU (fallback) | `12` | [NTE] |
| `5A rr` | Add register `rr` to the read list | `A5 rr`; `FE` if `rr` is not supported | [NTE], [E50] |
| `D0` | ECU part number | `2F`, then frames | [NTE], [E50] |
| `D1` | Stored fault codes | `2E`, then frames | [NTE], [E50] |
| `F0` | End of a command list: start sending frames | frames `FF len data…` | [NTE] |
| `30` | Stop sending frames | `CF` | [NTE], [E50] |
| `C1` | Clear fault codes (then `F0`, then `30`) | `3E`; answer format not given | [NTE] — §5a |
| `0A …` | Active tests (actuators) | — | [NTE] — *not used* |
| `51` | Monitor a transient fault code — **clears** a transient code before monitoring it | — | [NTE] §3.2a — *not used*: not a pure read |

Every command byte is echoed as its bitwise NOT; a register byte is echoed as itself.

A frame is `FF`, a length byte, then `length` data bytes. Frames repeat until `30` is sent. The
answer to `30` is `CF`, but frames already on the wire may arrive before it.

## 3. Our rules on top of the protocol

These come from failures seen on the E50 and are part of the specification.

| ID | Rule | Why |
|---|---|---|
| R-1 | Write a register list one `5A rr` pair at a time and check that pair's echo before the next. | [E50]: the ECU lost a byte after ~18 bytes of a 40-byte burst; the echo broke with "unexpected echo". Written pair by pair, the same list works. |
| R-2 | Accept a stream frame only when its end is confirmed: the next bytes are `FF` with the same length, or `CF`. Otherwise drop it and count it. | No checksum. One lost byte shifts the frame: coolant `0x87` (85 °C) was read as `0xFF` (205 °C). Data bytes can be `FF`, so `FF` alone proves nothing. |
| R-3 | Single-shot answers (`D0`, `D1`) repeat until `30`; one is accepted only when two consecutive frames are identical. Otherwise the command is sent once more, then reported as a link error. Only read commands are ever retried. | Same as R-2; here the expected length is not known in advance, so a lost length byte can land on a false boundary. |
| R-4 | Try `FF FF EF` first; only if there is no answer, try `FF FF ED`. Remember which one worked. | The E50 answers `EF` ([E50]); some 1996+ ECUs answer only `ED` ([NTE]). |
| R-5 | At most 20 registers in one list; longer lists are split into pages. | Conservative limit for one frame. *Unconfirmed* whether the E50 accepts more. |
| R-6 | Before init, send `30` and discard input, in case the ECU is still streaming from a previous session. | Leftover frames would be read as an echo. |

## 4. Part number (`D0`)

The E50 answers a 22-byte frame. The last five bytes are the ASCII suffix of the Nissan part number
`23710-xxxxx` ([NTE]; [E50]: `VE460`). The meaning of the other bytes is **unconfirmed**; they are
shown as hex.

## 5. Fault codes (`D1`)

The answer is a list of pairs: code byte, number of engine starts since the code was last seen
([NTE]). The code byte is read as two hex digits: `0x21` is code 21. Code `55` means "no
malfunction".

[E50], 2026-11-30: code **21**, 9 starts ago; code **34**, 1 start ago. Not cleared on purpose.

## 5a. Clearing fault codes (`C1`)

[NTE] gives only the sequence: `C1`, then `F0` to start, then `30` to stop. The echo of `C1` is
`3E` by the general rule. Whatever the ECU sends between `F0` and `CF` is not described, so the
app discards it.

How the app does it (`Ecu::clear_fault_codes`, `clear_codes` in the app):

1. Engine ECU only. The A/T ECU's codes are read differently, and clearing them is not documented.
2. The user presses "Clear codes…" and confirms in a dialog that lists the codes and says that
   clearing does not fix the fault.
3. The codes are read (`D1`) and saved to the checks log, and to the recording if one is running.
   If saving fails, nothing is cleared.
4. `C1` (echo checked), `F0`, a short wait, `30`. Never retried.
5. The codes are read again; both lists are shown and logged. A code that is still there means
   the clear did not work or the fault is present now.

Tests: `clearing_codes_sends_only_the_clear_sequence` (exactly `C1 F0 30`, codes gone in the
simulator) and `only_read_commands_are_sent` (the read paths never send `C1`).

*Unconfirmed on the E50:* whether `C1` resets anything besides the codes, for example the mixture
self-learning (registers `alpha_learn_*`). To check: note self-learning before and after a clear.

## 6. Engine registers

Generic table from [PLMS]. "E50" is what our recordings say about the register; "—" means not seen
yet. The ECU can answer `FE` for registers it does not have.

| Reg | Name | Conversion [PLMS] | E50 |
|---|---|---|---|
| 00,01 | Engine speed (CAS position) | (MSB·256+LSB) × 12.5 rpm | 760 rpm idle: within [MAN] 750 ± 50 |
| 02,03 | Engine speed (CAS reference) | (MSB·256+LSB) × 8 rpm | — |
| 04,05 | MAF voltage, bank 1 | (MSB·256+LSB) × 5 mV | 1.36 V idle, 0.29 V key-on: agrees with [MAN] ≈1.3 / ≈0.3 V |
| 06,07 | MAF voltage, bank 2 | (MSB·256+LSB) × 5 mV | — |
| 08 | Coolant temperature | x − 50 °C | 68–70 °C: plausible |
| 09 | Front O2 voltage, bank 1 (PLMS: "LH") | x × 10 mV | switches 0.06–0.81 V at idle: agrees with [MAN] |
| 0A | Front O2 voltage, bank 2 (PLMS: "RH") | x × 10 mV | flat 0.29–0.33 V at idle — see §8 |
| 0B | Vehicle speed | x × 2 km/h | 0 standing; matched GPS while driving (owner, 2026-12-02) |
| 0C | Battery voltage | x × 80 mV | 13.9 V idle, 11.0–11.5 V key-on: plausible, **unconfirmed** (multimeter) |
| 0D | Throttle position sensor | x × 20 mV | 0.46 → 3.56 V over a pedal sweep: **confirmed**; [MAN] floored ≈4.4 V — re-check |
| 11 | Intake air temperature | x − 50 °C | — |
| 13 | Switch bits 1 | bits | bit 0 follows a closed throttle: **confirmed**; bit 2 park/neutral: plausible |
| 14,15 | Injection time, bank 1 | (MSB·256+LSB) / 100 ms | 3.84 ms idle |
| 16 | Ignition timing | 110 − x ° BTDC | raw 53–59 at idle → 51–57°: **not plausible**. Stored raw, displayed as 70 − x pending a timing-light check ([MAN]: base 15 ± 1° at 700 rpm). |
| 17 | Idle air valve (AAC) | x / 2 % | 16.5 % idle |
| 1A | Air/fuel alpha, bank 1 | x % | moves around 100 |
| 1B | Air/fuel alpha, bank 2 | x % | fixed at 100 |
| 1C | Alpha self-learn, bank 1 | x % | 96 |
| 1D | Alpha self-learn, bank 2 | x % | 104 |
| 1E | Switch bits 2 | bits | bit 6 fuel pump relay: plausible |
| 1F | Switch bits 3 | bits | — |
| 21 | Fuel-control monitor bits | bits | bit 6 ("bank 2 lean" per [PLMS]) constantly set |
| 22,23 | Injection time, bank 2 | (MSB·256+LSB) / 100 ms | 4.17 ms idle |

Registers the E50 answers that are not in the generic table: `3B`, `3D`–`40`, `43`–`47`. They are
recorded raw; their meaning is **unknown**. Car, 2026-12-01: with codes 21 and 34 stored they read
20, 2, 2, 100, 122, 25, 100, 0, 117, 124 and did not change over 18 minutes of warm-up; the first
read after clearing the codes (`C1`) gave `55` in all ten, and they stayed `55` after a reconnect.
`55` is the "no malfunction" value, so this is probably self-diagnosis memory (data stored with the
codes), not sensors — **unconfirmed**.

Bit names inside `13`, `1E`, `1F`, `21` beyond the ones above are **unconfirmed** for the E50 and
are shown as "bit n" in the original tiles. See §6a for the separate candidate panel.

## 6a. VG33E switch history (display only)

Read existing raw bytes in Live and Recordings. Bit 0 is the least significant bit.
The panel displays the last sampled bit, its byte and time. A change happened somewhere
between two samples. It may include multiple physical operations. A jump on a recording
brings the register and the comparison channel to the top of the chart. The ten-second
gap limit is a display heuristic for the slow polling group (§7). Restart markers and
longer gaps break comparison. An unchanged bit cannot prove a device remained inactive.

| Register.bit | Interpretation to check | Related E50 circuit [MAN] | Compare with |
|---|---|---|---|
| 13.0 | Throttle closed, observed | TPS, p. 142 | TPS trace during a pedal sweep |
| 13.1 | START input? | 43, p. 143 | Marked start and first rpm rise |
| 13.2 | Park or neutral? | — | Known selector positions in a marked session |
| 13.3 | Steering pressure switch? | 34, p. 142 | Steering load marks and AAC |
| 13.4 | A/C request? | 46, p. 142 | A/C button marks |
| 1E.7 | A/C relay command? | 9, p. 141 | Request and independently observed compressor operation |
| 1E.6 | Fuel pump relay command? | 18, p. 141 | Key-on and idle logs |
| 1F.0 | EGR cut solenoid command? | 102, p. 144 | Independent reference scanner data |
| 21.7 / 21.6 | Lean flags for channels 1 / 2? | — | 09 / 0A respectively in repeated warm recordings |

[PLMS v2, digital table](https://vacated.net/carstuff/Generic_Nissan_ECU_Sensor_or_Data_register_table_Ver_2.pdf#page=2)
gives the bit offsets. [ECR33 observations, Japanese](https://gproducts.net/2011/03/nissan-consult-diagnostic-connector-r33.html?lang=ja)
support the START, neutral, steering, A/C, relay and EGR candidates. The R33 table leaves
13.0 blank, so the E50 pedal sweep matters. [Nissan DataScan](https://nisscan.com/NDSI/download/Nissan_Datascan_User_Manual_1.0.pdf)
and its [Russian translation](https://studfile.net/preview/4646524/) group signals by register.
The translation is not independent evidence. The [2000 Frontier VG33E manual](https://boredmder.com/FSMs/Nissan/Frontier/2000.0/VG33E/EC.pdf#page=119)
documents monitoring these inputs, but does not establish E50 bit positions. The
[A32 Maxima VQ30DE study](https://pccar.ru/attachment.php?attachmentid=19893&d=1294851871)
reports several departures from the generic map. No engine-specific scaling was imported.

[E50] key-on has four 13.0 changes. In the idle file 21.7 changes 86 times, 21.6 remains
set, 1E.6 is set and 1F.0 stays set. These are sample counts, not a diagnosis of a lean
mixture, relay contacts or valve movement. Keep all candidates marked until verified
independently. The engine protocol, recording format and polling lists are unchanged.

Run `node --experimental-strip-types --test scripts/test-switches.mjs` on Node 22.14+
to reproduce the two fixture checks, bit isolation, gap handling and long series test.

## 7. Streaming plan

The E50 set has more registers than fit in one list (R-5). Re-sending a list costs ~0.4 s because of
R-1, so lists are not rotated every frame:

- the *fast* list (≤ 20 registers: the values watched live) streams for 5 s;
- then every other list gets 3 frames;
- repeat.

### 7b. Unit finder (0.16.0)

The finder sends `30` and `FF FF xx` for each known init byte, nothing else, and reports which unit
answered with `~xx`. Known bytes: `EF`, `ED` (engine, this document), `EA` (A/T), and from the PLMS
"Generic Nissan ECU register table" `E4` (S-HICAS) and `DF` (A/C). It never sweeps all 256 bytes: a
unit that is already initialised takes the third byte as a command (`C1` = clear codes, `D0`, `D1`,
`5A`…). The ABS and airbag init bytes are not in any source we have, so they are not tried.

### 7a. Getting a lost link back (0.15.0)

When streaming stops on a link error (timeout, port error, bad echo, two garbled frames), the app
does not end live data at once. For up to 60 s, once a second, it:

1. asks for the part number (`D0`) — a unit that only lost a few bytes is still initialised;
2. if that fails, sends `30` and the init (`FF FF EF`), as when connecting; if the port itself is gone
   (USB pulled out), opens it again first;
3. accepts the link only if the part number is the one it had (another unit is never mixed in).

Then streaming starts again into the same recording, with the marks `link lost` / `link restored`.
Whether a unit that is still initialised answers a repeated init is **not documented**; the simulator
does not, which is why step 1 comes first. Check at the car: pull the cable for 2–3 s while streaming.

## 9. Automatic transmission ECU

Source: [PLMS] A/T table; [MAN] p. 192 shows the E50 A/T ECU wired to the Consult line (RX, CLK, TX).

| Item | Value | Status |
|---|---|---|
| Init | `FF FF EA`, answer `15` | [PLMS]; car, 2026-12-01: **no answer** (twice, engine ECU on the same cable answered `EF` just before). Whether any bytes came back was not logged |
| Fault codes | `D1`, same framing as the engine | [PLMS]; **meaning of the code bytes unknown** — shown raw |
| Part number | not asked (the PLMS entry is garbled) | — |
| Live data | `5A rr` + `F0`, as for the engine | assumed from the engine; to confirm |

| Reg | Name | Conversion [PLMS] |
|---|---|---|
| 00 | Vehicle speed, A/T sensor | km/h |
| 01 | Vehicle speed, meter | km/h |
| 02 | Throttle sensor | x / 50 V |
| 03 | Fluid temperature sensor | x / 50 V ([MAN]: 20 °C ≈1.5 V, 80 °C ≈0.5 V) |
| 04 | Battery | x × 0.08 V |
| 06 | Engine speed | x × 32 rpm |
| 08, 09, 0A | Switch bits | [PLMS v2 p. 4, as re-read 2026-12-03 — not checked on a car]: 08 — bit 7 kickdown, 6 closed throttle, 5 power shift, 4 wide-open throttle, 3 cruise OD cut, 2 cruise, 1 reverse, 0 OD; 09 — bit 3 hold, 2 overrun clutch solenoid, 1 shift solenoid B, 0 shift solenoid A; 0A — bit 7 P/N, 6 D, 5 "2", 4 "1" |
| 0C | Gear | x + 1 |
| 0D | Selector | 80 D, 81 2, 82 1, 83 N/P, 87 R |
| 0E | Vehicle speed | km/h |
| 0F | Throttle opening | x / 2.55 % |
| 10 | Line pressure solenoid duty | x × 0.64 % |
| 11 | Lock-up solenoid duty | % |

Without a scanner, the A/T reports faults by flashing the POWER indicator: 11 circuits in a fixed
order ([MAN] p. 195), listed in the app's Reference page.

## 8. Open questions

| Question | How to check |
|---|---|
| Ignition timing formula (register 16) | Timing light at warm idle; compare with the raw value. Research 2026-12-03: no VG33E-specific formula published; other Nissan ECUs are reported to use 110 − x, 70 − x or 80 − x (forum), and ECUTalk / NIStune have a per-ECU timing offset setting. Several raw/timing-light pairs are needed to fix both offset and slope. Recordings 2026-12-01…12-13 (about 100 000 frames, cold start to 3500 rpm): with the engine running the raw byte stays within 20…70 (0 only while the engine is stopped or cranking); warm idle 55 (53–57), cold idle 45, light load at 1500 rpm 27–31, 3000–3500 rpm under load about 50. With 70 − x that is 15° at warm idle (the manual's 15 ± 1°), 0…50° over the whole range; with 110 − x it would be 40…90°. So 70 − x fits everything seen, but it stays an assumption until one timing-light reading confirms it. Since 0.26.0 the app shows VG33E timing as 70 − x with a note saying so; the register stays raw in the profile and in recordings, and the user's timing-light formula replaces it when switched on. |
| Battery formula (register 0C) | Multimeter on the battery at the same moment. |
| Which O2 is which (09, 0A) | Car, 2026-12-01: both switch (0–0.9 V; at 2000 rpm 8 and 9 switches in 10 s), so the earlier "bank 2 flat" is gone. Sides: the manual names left (terminal 55, code 33) and right (terminal 29, code 53); PLMS calls 0A "RH" — **unconfirmed**: back-probe terminals 55 and 29 at warm idle and compare. |
| Undocumented registers 3B, 3D–40, 43–47 | Probably self-diagnosis memory (see §6). Check: let a code be stored again and see whether they change from `55`. |
| Does `C1` reset anything else? | Car, 2026-12-01: self-learning (registers 1C, 1D) unchanged across the clear (94 / 102); registers 3B–47 became `55`. |
| Link restore after a pulled cable (§7a) | Car: pull the cable for 2–3 s during live data; the log page shows "link restored" and after how many seconds. |
| E50 reference values | Done for idle speed, timing, MAF, TPS, O2 from [MAN] — `docs/e50-reference.md`. |
| A/T ECU over Consult (§9) | `EA` got no answer (2026-12-01). Next: try again with the exchange log on (0.13.3+ also logs what came back) — silence vs. other bytes. [MAN] p. 192 lists a CLK line for the A/T ECU; if it needs the Consult clock, an async USB cable may not be enough. Research 2026-12-03: the Hitachi HDM-3000 tool list says the E50 4-speed A/T is read over the old DDL1 link; one generic Nissan A/T capture (TECU, 2014, car unknown) answered `FF FF EA` only with the cable's RTS line on — since 0.24.0 the connect panel's advanced options have "Raise the cable's RTS line" to try it (the exchange log then starts with `# cable RTS line: on`). Car test 2026-12-13 (0.24.0): RTS makes no difference. Of three A/T connects, two got `00 00` back to `FF FF EA` and never `15` (one without RTS, one with it); one got nothing. (The exchange log of the A/T connect was lost: the next connect in the same minute overwrote it — fixed in 0.25.0.) The published capture reads `FF FF EA` → `00 00 15`, so the unit seems to send `00` for each `FF` and to miss the byte that arrives meanwhile. Since 0.25.0 the init is retried byte by byte (30 ms for an answer after each `FF`) when the burst gets no answer — not yet tried on the car. |
