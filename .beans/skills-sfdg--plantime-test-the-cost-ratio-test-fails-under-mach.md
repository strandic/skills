---
# skills-sfdg
title: 'plantime test: the cost ratio test fails under machine load'
status: todo
type: bug
priority: low
created_at: 2026-12-09T18:40:00Z
updated_at: 2026-12-09T18:40:00Z
---

scripts/test/plantime.test.mjs:394 ('cost: classifying four times the command or the notice costs at most six times the time (best of 3)') times bashKind/split on two input sizes and asserts the ratio <= 6. During the skills-zthu gate (load average about 8) it read 'AssertionError: stop notice' once (ℹ tests 681 / pass 678 / fail 1); run alone after, the file passed 3 of 3. The ratio of two sub-50 ms timings is noisy under load. Options: more repeats, a larger input, or a settle rule in the gate (skills-zthu W4-R1 read R2 as two of three).
