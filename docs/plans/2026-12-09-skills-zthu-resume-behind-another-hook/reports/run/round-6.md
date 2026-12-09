# skills-zthu run: fix-review lane 5 (on ddff29c, prose and Z31), graded

Report: `reports/fix5/report.md`. Readings checked in the lane's scratch (`lane-fix5/*.out`):
- `t-plain` `422 pass 0 fail`; `t-plainMK1` `421 pass 1 fail` (Z31).
- `t-fix` `427 pass 6 fail`: P1 literal, P2 literal, P5 not, P6 counts (the literal readings the findings show false), P6c check and P6c nocheck (reading probes with placeholder expectations; their Received values are the controls).
- `t-MS` flips P1 (literal passes, code fails) and turns Z29 red; `t-MP2` flips P2; `t-MK2` flips P6.

| finding | what | label | change |
|---|---|---|---|
| fix5-F1 | "the swap's own [read] that answers while a session swap is under way does not count": the hook's read answers inside its own swap and counts; the code checks only for another swap | RULING (§3 line, prose) | "while another session swap is under way" |
| fix5-F2 | "taken as the next session's it reads": the code takes the next session whose read counts | RULING (§3 line, prose) | "the next session whose id read counts" |
| fix5-F3 | the 15-second check's id read does not count during a swap, and is not named as an update | RULING (§3 line, prose) | name the 15-second check in README and the `seen` comment |
