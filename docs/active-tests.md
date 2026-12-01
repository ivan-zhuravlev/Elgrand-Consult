# Active tests over Consult I — what is known (draft, nothing implemented)

Status: **documentation only.** The app does not send any of these commands. This file collects
what the sources say so the owner can decide whether one test is worth building, as the project
rules require (active tests only after documentation and approval; docs/DEVELOPMENT.md).

## Sources

| Id | Source | What it gives |
|---|---|---|
| [PLMS] | PLMS Developments, *Generic Nissan ECU Sensor or Data register table*, ver. 2 — <https://www.plmsdevelopments.com/images_ms/Generic_Nissan_ECU_Sensor_or_Data_register_table_Ver_2.pdf> | Engine ECU active test registers and values, under the heading "ACTIVE TESTS (0x0A)" |
| [NDS] | Nisscan, NDS I/III function pages — <https://nisscan.com/?p=2627>, <https://nisscan.com/nds-iii-windows-pc/> | How a commercial tool presents active tests; claims tests revert when stopped |
| [MAN] | Nissan Elgrand E50 1997–2002 workshop manual (Russian edition, the PDF in the project) | Pages 133–140 checked (engine management, ECU pinout, idle check): **no CONSULT active test section.** CONSULT is only mentioned as a tachometer for the compression test (p. 9). |

The Nissan Technical egroup "Consult Protocol & Commands" (issues 5/7), which is said to describe
the command sequence, could not be read: the mirror refused access and the other copy redirected to
an unrelated site.

## Engine ECU test registers [PLMS]

| Test | Register | Values given |
|---|---|---|
| Coolant temperature (simulated) | 80 | `50` = 30 °C, `32` = 0 °C, `00` = −50 °C |
| Injection, main signals | 81 | `64` = 0 %, `6E` = +10 %, `5A` = −10 % |
| Ignition timing | 82 | `05` = +5° BTDC, `FB` = −5° BTDC |
| IACV-AAC/V opening | 84 | `00` = 0 %, `8C` = 100 % |
| IACV opening | 85 | `00` = 0 %, `8C` = 100 % |
| IACV/FICD solenoid | 87 | `00` = off |
| Power balance (cylinder cut) | 88 | bit per cylinder, 1 = off, 0 = on (bit 0 = cyl 1 … bit 7 = cyl 8); **some ECUs (e.g. SR20) use `01`–`08` to pick a cylinder instead** |
| Fuel pump relay | 89 | `00` = off; **some ECUs (e.g. SR20) use `00` = on** |
| Pressure regulator control solenoid | 8A | `00` = off |
| Self-learn control | 8B | `00` = clear (clears the learned fuel trims) |
| IACV-AAC/V control | 8C | `00` = off |
| Valve timing solenoid | 8F | `00` = off |
| MAP switch solenoid | 90 | `00` = off |
| Cooling fan, low / high | 93 / 94 | `00` = off |

## What is not known (blocking)

1. **The byte sequence.** [PLMS] names the section "0x0A" but does not say whether the frame is
   `0A reg value`, how the ECU echoes it, or whether `F0` is needed to execute (as for `C1`).
2. **How a test stops.** [PLMS] does not say. Many entries list `00` = off/clear, which suggests
   writing `00` ends the test, but that is a guess. [NDS] says values return to the original when
   the test is stopped, the PC disconnected or the engine restarted — for their implementation,
   not confirmed for VG33E.
3. **Which variant VG33E uses** for the registers that differ between ECUs (88, 89).
4. **Which registers VG33E supports at all.** The ECU answers `FE FE` to unsupported *read*
   registers; whether the same holds for test registers is not documented.

## Risk per test (our assessment, for discussion)

| Test | Use | Risk |
|---|---|---|
| Self-learn clear (8B) | After replacing MAF/O2/injectors: start learning from zero | Low: the engine relearns while driving. Idle may be rough for a while. One-shot, nothing to stop. |
| Power balance (88) | Find a weak cylinder: rpm drop per cylinder | Medium: unburnt fuel reaches the catalyst; must be short (seconds), warm idle only. Wrong variant = wrong cylinder or several cut. |
| Fans (93/94), fuel pump (89) | Check the relay and the motor | Medium: fan off while hot overheats; pump off stalls the engine. Variant of 89 differs between ECUs. |
| Ignition timing (82), injection (81), AAC (84/85) | Response checks | Medium–high: wrong values run the engine lean/advanced. |
| Coolant temperature (80) | Simulate cold/hot | Medium: wrong mixture while active. |

## Proposed path

1. Owner picks one test (suggestion: **self-learn clear**, then **power balance**).
2. Find the command sequence in a primary source (the egroup document, or a capture from a known
   tool — e.g. the exchange log of NDS doing the same test on this car).
3. Implement in the simulator only, behind a switch with a warning; preconditions checked by the
   app (warm engine, idle, P/N); a visible Stop; automatic stop by timer; every action in the
   program log and as a recording mark.
4. One supervised try at the car, exchange log on. Only then enable it in the release.
