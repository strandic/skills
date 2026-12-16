---
# skills-sfdg
title: 'plantime test: the cost ratio test fails under machine load'
status: todo
type: bug
priority: low
created_at: 2026-12-09T18:40:00Z
updated_at: 2026-12-16T21:57:38Z
---

scripts/test/plantime.test.mjs:394 ('cost: classifying four times the command or the notice costs at most six times the time (best of 3)') times bashKind/split on two input sizes and asserts the ratio <= 6. During the skills-zthu gate (load average about 8) it read 'AssertionError: stop notice' once (ℹ tests 681 / pass 678 / fail 1); run alone after, the file passed 3 of 3. The ratio of two sub-50 ms timings is noisy under load. Options: more repeats, a larger input, or a settle rule in the gate (skills-zthu W4-R1 read R2 as two of three).



## Round 12 (2026-12-14, skill 0.12.0)

Seen again during the checks of round 12, while other checks used the same machine. Two full runs of `node --test scripts/test/*.test.mjs` read `pass 681 · fail 1` on this test, with ratios of 34.33 and 9.96. A third reviewer read it fail with the assertion message `stop notice`, which only this test uses. Each time it passed when run again alone. Three more full runs failed with the test's name cut off. One read `actual: 0, expected: 1`, the shape of the detect-script test's assertion (the ticket on the graders test, skills-wn2q). The other two read an assertion that was false where true was expected, the shape of this test's ratio check and of many other tests. The last of the three was the first run of the release's final check. Just after it the machine's load average read 42. The four full runs that followed passed, and so did this file alone, six times. 0.12.0 sets the rule for its fix: a timing bound takes its margin from readings under load (`skills/shawarma/cost.md`), and the house rules say to run a timing test again alone before calling its failure a failure.
