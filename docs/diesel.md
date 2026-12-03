# Diesel E50 engines (QD32ETi, ZD30DDTi)

What the app knows about the diesel units and where it comes from.

## Sources

Nissan factory service manuals for the Elgrand E50, Japanese, scanned:

- QD32ETi, system description: `E50-QD32ETi1.pdf` —
  https://kiroku.bufsiz.jp/kiroku/syuurisyo2/NISSAN/E50-QD32ETi1.pdf
  - self-diagnosis code table: file pages 8–9 (and the Consult list on page 11);
  - CONSULT data monitor list with reference values: file pages 12–13.
- QD32ETi, inspection: `E50-QD32ETi2.pdf` — each circuit page names its code
  ("自己診断で47表示" etc.), which agrees with the table above.
- ZD30DDTi: `E50-ZD30DDTi.pdf` —
  https://kiroku.bufsiz.jp/kiroku/syuurisyo2/NISSAN/E50-ZD30DDTi.pdf
  - self-diagnosis: pp. EC-38–39; code table: pp. EC-39–41;
  - CONSULT-II data monitor reference values: p. EC-41 (the scan ends there, so only the start of
    the list).

The «Автонавигатор» manual (2014) has the diesel ECU pin voltages and idle specs, but no code
tables for the diesels.

## Codes

- **QD32ETi**: two-digit codes, like the VG33E. 25 entries, 55 = no faults. Codes in brackets in the
  manual (15, 18, 22, 25, 27, 31) are latched until the key has been off for 4 s or more. Code 16
  (barometric sensor) is shown by the CONSULT tester only with program card JJ953 or later.
- **ZD30DDTi**: four-digit codes on the CHECK lamp — first two digits as long flashes (0.6 s), last
  two as short ones (0.3 s); 0505 = no faults.

What is **not known**: how the ZD30DDTi's four-digit codes come over Consult (`D1`). The app shows
the bytes as it gets them and does not match them to the table. For the QD32ETi the app shows the
table's descriptions; that the Consult numbers match the table has not been checked on a car.

## Data monitor

The manuals list what the CONSULT tester shows (engine speed from the TDC and pump sensors,
coolant and fuel temperature, accelerator sensor and switches, control sleeve position, actual
injection timing, timing valve duty, MAF, barometric pressure, relays…) with reference values.
They do **not** give register numbers or formulas. The app shows every register of the diesel unit
raw; to decode them, a recording from a real diesel E50 is needed: compare the bytes with known
values (tachometer, temperature gauge, pedal position) while the engine idles, revs and warms up.
