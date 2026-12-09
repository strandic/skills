# skills-zthu run: fix-review lane 6 (on 9064a82, prose only), graded

Report: `reports/fix6/report.md`. Readings checked in the lane's scratch (`lane-fix6/*.out`):
- `t-w` `424 pass 1 fail` (W1 literal); `t-V1` `426 pass 10 fail` (Z7, W1 code, and the P literal and reading probes).
- No false claim in the changed text; fix5 F1–F3 fixed (P1, P2, P6 code readings match the new prose); readings equal on `54693fc` and `9064a82`.

| finding | what | label | change |
|---|---|---|---|
| fix6-W1 | `mods/shawarma-companion/hooks/register.tsx:251` a marker written while a session swap is open is never taken (the update stands down and the written paths go with it); README:38 says the first marker written becomes the ticket | TICKET skills-g5g8 ("a marker written while a session swap is open is never taken"); on a line this PR adds → DEFAULT at the gate stop (W4-D1) | none |
| fix6-S1 | "another" read for an update's read (which makes no swap) | DECLINE style (the lane does not grade it; readings P6, H3, K2 match the common reading) | none |

The review rounds end here: this round needs no change, so no further fix-review lane.
