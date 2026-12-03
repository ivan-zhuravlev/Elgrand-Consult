# Elgrand E50 / VG33E — reference values and how our data compares

Source: **Nissan Elgrand E50 1997–2002** (VG33E, VQ35DE, QD32ETi, ZD30DDTi), «Автонавигатор»,
Novosibirsk, 2014 — section «Система управления двигателем», engine VG33E, book pages 131–144.
Page numbers below are the printed book pages. The manual itself is not kept in this repository.

The manual gives voltages at the ECU terminals measured with a tester, and service specs. The ECU
reports the same sensors over Consult, so where the units match the values are directly comparable.
"≈" means the manual says "прибл." (approximately) and gives no tolerance: the app shows such values
for comparison and does not judge them.

## Service specs (p. 138)

| Item | Spec | Conditions |
|---|---|---|
| Idle speed | 750 ± 50 rpm | Warm engine, A/T selector N or P |
| Base idle | 700 rpm | Feedback control off (throttle sensor connector unplugged) |
| Ignition timing | 15 ± 1° BTDC at 700 rpm | Base timing, same conditions; checked with a timing light |
| CO / HC | < 0.1 % / < 50 ppm | Warm idle |

Fuel pressure (p. 140): 0.25 MPa at idle, 0.29 MPa with the regulator vacuum hose off.

Other service data used by the app's reference page and checks:

| Item | Spec | Page |
|---|---|---|
| Compression | 1.20 MPa (12.2 kgf/cm²) at 300 rpm; limit 0.90 MPa; max difference 0.10 MPa. The manual says to read cranking rpm with CONSULT | 9 |
| Spark plug gap | 1.0–1.1 mm | 9 |
| Thermostat | opens at 82 °C; valve lift over 8 mm at 95 °C | 111 |
| Mixture feedback (mode 2) | warm engine at 2000 rpm: the CHECK lamp (O2 lean/rich) flashes at least 5 times in 10 s | 139 |

## ECU terminal voltages (pp. 141–144)

| Terminal | Signal | Key on | Idle | ≈2000 rpm | Consult param |
|---|---|---|---|---|---|
| 27 | MAF sensor | ≈0.3 V | ≈1.3 V | ≈1.8 V | `maf_b1` (reg 04/05) |
| 38 | Throttle position sensor | released ≈0.5 V, floored ≈4.4 V | | ≈0.65 V | `tps` (reg 0D) |
| 55 / 29 | Front O2, left / right | | swings 0–0.3 V ↔ 0.5–1 V | same | `o2_b1` / `o2_b2` (reg 09 / 0A) |
| 28 | Coolant temperature sensor | 20 °C ≈3.5 V, 80 °C ≈1.2 V | | | — (Consult gives °C) |
| 44 | N/P switch | N or P ≈0 V, other ≈4.8 V | | | bit 2 of reg 13? |
| 111 / 115 | O2 heater control, left / right | | ≈0.4 V (heater on) | supply voltage above 3200 rpm | — |
| 58 | Battery | supply voltage | | | `battery` (reg 0C) |

## Fault codes (p. 138)

11 crankshaft position sensor · 12 MAF sensor · 13 coolant temperature sensor · 21 ignition
system · 28 overheating · 33 O2 sensor left · 53 O2 sensor right · 34 knock sensor (the CHECK lamp
does **not** light) · 43 throttle position sensor · 54 A/T signal circuit · 55 no faults.

Codes 33/53 are only detected while driving: coolant 70–100 °C, 70–100 km/h and 1800–2650 rpm, with
the sensor output stuck between 0.2 and 0.4 V for over 45 s (or above 2 V for over 5 s). **An idle
session can never set them**, so "no code 53" does not clear the right-hand sensor.

## Our recordings of 2026-11-30 against the manual

| Param | Recorded | Manual | Result |
|---|---|---|---|
| Idle speed | 760 rpm (coolant 68 °C) | 750 ± 50 | Within spec → `rpm` decoding agrees |
| MAF | 0.29 V key on, 1.36 V idle | ≈0.3 / ≈1.3 V | Agrees → `maf_b1` decoding agrees |
| O2, bank 1 (reg 09) | swings 0.06–0.81 V at idle | 0–0.3 ↔ 0.5–1 V | Agrees → `o2_b1` decoding agrees |
| O2, bank 2 (reg 0A) | flat 0.29–0.33 V at idle | must swing 0–0.3 ↔ 0.5–1 V | **Does not switch.** Exactly the "stuck 0.2–0.4 V" pattern behind codes 33/53. Engine was not fully warm (68 °C), so re-check warm |
| Throttle sensor | 0.46 V closed, max 3.56 V in the pedal sweep | ≈0.5 V released, ≈4.4 V floored | Closed agrees. The 3.56 V maximum is below ≈4.4 V: either the pedal was not floored, or there is a fault. Re-check with the pedal to the floor |
| Ignition timing | raw 53–59 at idle (feedback on) | base 15 ± 1° at 700 rpm (feedback off) | Not comparable yet: base timing needs the throttle sensor unplugged. See the check below |

"Agrees" is weaker than a direct measurement: it shows the formula gives the values the manual
expects in two or more states. In the app these params get the outlined ✓ ("agrees with the manual"),
the throttle sensor keeps the filled ✓ (measured on the car).

## Which side is bank 2?

The manual names O2 sensors by side: terminal 55 / code 33 = **left**, terminal 29 / code 53 =
**right**. PLMS calls register 0A "RH", which matches the right side in the same left/right naming.
So register 0A is **probably** the right-hand sensor (terminal 29), but this is still unconfirmed.

**Check:** engine at idle, live data on, unplug one O2 sensor connector — the register that drops to
≈0 V is that sensor. Plug it back in.

## Checks for the next visit to the car

1. **Warm-up first**: coolant at least 80 °C, then record idle and a steady 2000 rpm for 30 s each,
   with marks. The app judges idle speed and O2 switching automatically.
2. **O2 bank 2**: if still flat when warm, identify its side (above), check the connector and the
   heater (terminal 111/115 ≈0.4 V at idle).
3. **Throttle sensor**: key on, engine off, floor the pedal slowly: expect ≈4.4 V.
4. **Ignition timing**: warm engine, unplug the throttle sensor connector (feedback off), set the
   timing light: the manual expects 15 ± 1° BTDC at 700 rpm. Note the raw value in the app at the same
   moment: that gives the first calibration point for register 16. On ALL-Time 4WD models unplugging
   the sensor lights the 4WD warning and stores a code (p. 139). Engine ECU codes can be cleared in the
   app (Codes → Clear codes); if the 4WD warning stays on, use the manual's procedure, CHK–IGN on
   the diagnostic connector (p. 138) — which unit stores that code is not confirmed.
5. **Battery**: multimeter on the battery while the app shows `battery`.

## ECU part numbers

The app picks its profile by the engine ECU part number (`D0`). VG33E numbers get the VG33E specs;
the other E50 engines are named but get no specs.

| Part number | Engine | Frame / period | Source |
|---|---|---|---|
| 23710-VE460 | VG33E | 1999, 2WD | the reference car |
| 23710-VE410 | VG33E | ALE50 (2WD) 05.1997–11.1997 | Nissan EPC (JDMCAT mirror) |
| 23710-VE411 | VG33E | ALE50 (2WD) 11.1997–08.1999 | Nissan EPC (JDMCAT, amayama); used units |
| 23710-VG015 | VG33E | ALE50 (2WD) 08.1999–08.2000 | Nissan EPC (JDMCAT); used units |
| 23710-VE400 | VG33E | ALWE50 (4WD) 05.1997–11.1997 | Nissan EPC (JDMCAT) |
| 23710-VE401 | VG33E | ALWE50 (4WD) 11.1997–08.1999 | Nissan EPC (JDMCAT, PartSouq by frame) |
| 23710-VG005 | VG33E | ALWE50 (4WD) 08.1999–08.2000 | Nissan EPC (JDMCAT, Nengun) |
| 23710-VE320 | QD32ETi | 2WD | E50 owners (chat), matches breakers' listings |
| 23710-VG100, -VG102, -VG104 | ZD30DDTi | ATE50 (2WD) 08.1999–06.2000 | Nissan EPC (epc-data) |
| 23710-VG110, -VG112, -VG114, -VG115, -VG117, -VG119, -VG123, -VG182 | ZD30DDTi | ATWE50 (4WD) 08.1999–2002 | Nissan EPC (epcdata) |

Not complete: the catalogue pages could only be read in search excerpts, and the reference car's
own VE460 is not among them (the ECU reports its original number; the catalogue lists current
ones). QD32ETi 4WD and VQ35DE (APE50, APWE50) numbers were not found. Unknown numbers still work:
"This is a VG33E" remembers a number on that computer.

## What the app does with this

| Feature | Where | Pages |
|---|---|---|
| Reference values on live data tiles, judged for idle speed and O2 switching | Live data | 138, 142 |
| Lean→rich swing counter on O2 tiles (the Consult version of the mode-2 lamp test) | Live data | 139 |
| Fault codes with detection conditions, CHECK lamp behaviour, and "what to check": ECU terminals with expected voltages and the live params for that code | Fault codes | 138, 140–144 |
| Guided checks: idle speed, mixture feedback at 2000 rpm, throttle sensor sweep, base timing with a timing light (saves raw ↔ degrees points), battery against a multimeter, which O2 register is which side, compression with Consult as tachometer | Checks | 9, 138–144 |
| Service specs, self-diagnosis without a scanner (CHK–IGN), ECU terminal table with search | Reference | 9, 111, 136–144 |

Check results go to `Documents\Elgrand Consult\checks.jsonl` (one JSON object per line) and, while
recording, also into the recording as a mark.

## VQ35DE (E50 from 08.2000)

Nissan factory manual for the E50, Japanese, scanned: `VQ35DEsystem.pdf` —
https://kiroku.bufsiz.jp/kiroku/syuurisyo2/NISSAN/VQ35DEsystem.pdf

- CONSULT-II self-diagnosis codes P0100…P1335 with condition, lamp and trips: pp. EC-10–11.
- CONSULT-II data monitor with reference values: pp. EC-13–14 (idle 730 rpm in N or P, timing
  ≈15° at idle and ≈33° at 2000 rpm, MAF ≈1.4 / 1.9 V, base injection ≈3.3–3.6 ms…).
- The unit works with the CONSULT-II tester (DDL2 connector, K-line). This app speaks Consult I,
  so a VQ35DE unit most likely will not answer it; no register map for the VQ35DE is used.
