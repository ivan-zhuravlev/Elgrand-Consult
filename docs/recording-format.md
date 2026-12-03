# Recordings (`.ecrec`)

## Where and how they are named

`Documents\Elgrand Consult\Recordings\`

```
2026-11-30 17-48 Elgrand E50.ecrec                  live data from the car
2026-11-30 17-48 Elgrand E50 (simulator).ecrec      simulator, never mixed up with real data
2026-11-30 17-48 Elgrand E50 — warm-up.ecrec        after renaming in the app
```

Date and time first, so files sort chronologically in Explorer. Renaming only changes the part
after ` — `. Characters Windows does not allow in file names are replaced with spaces.

A recording starts with **Start** on the live data screen and ends with **Stop**, disconnect, or a
link error. It is flushed to disk at least once a second.

## Format

UTF-8 text, one JSON object per line (JSON Lines). The field `k` says what the line is.

| `k` | Fields | Meaning |
|---|---|---|
| `header` | see below | Always the first line |
| `frame` | `t`, `l`, `f` | `t` ms since start; `l` index into `lists`; `f` frame bytes as hex |
| `mark` | `t`, `text` | A mark set by the user while recording |
| `codes` | `t`, `codes: [{code, starts}]` | Fault codes read during the recording |
| `end` | `t`, `dropped` | Clean end; `dropped` = frames dropped by the frame check (R-2) |

Header fields: `format` (`elgrand-consult-recording`), `version` (1), `app`, `startedAt` (local
time with offset), `source` (port or `simulator`), `simulated`, `vehicle`, `engine`, `profile`,
`partNumber`, `partHex`, `initByte`, `params` (`id`, `regs`, `unit`, `decode`), `lists` (param ids
per register list).

**Raw frames are the record.** Values are computed when the file is read, using `decode` from the
header. So a file always reads the same, and when a formula is confirmed later (ignition timing,
battery) old recordings can be decoded again with the corrected formula.

A file without an `end` line was cut off (crash, pulled cable); everything before the cut is kept.
An unreadable line is skipped and counted.

## CSV export

`t [s]` plus one `id [unit]` column per param, one row per frame, each param holding its latest
value (empty until the first one). Written next to the recording with the same name and `.csv`.
