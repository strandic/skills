---
# skills-wn2q
title: 'graders test: body-buffer-shared detect script sometimes does not fire on the seeded service under the full parallel run'
status: todo
type: bug
priority: low
created_at: 2026-12-01T20:19:39Z
updated_at: 2026-12-16T21:57:38Z
---

Seen during the skills-gdwc gate (2026-12-01). That branch changes nothing under `scripts/` or `evals/`.

One full run of `node --test scripts/test/*.test.mjs` read `ℹ tests 681 ℹ pass 677 ℹ fail 2 ℹ skipped 2`; besides the known marketplace failure (skills-zugg):

    ✖ every detect script fires on the seeded service, is silent on the clean one, and survives the feature (937.816625ms)
      AssertionError [ERR_ASSERTION]: body-buffer-shared: does not fire on the seeded service — the defect is not there
      0 !== 1
      at … scripts/test/graders.test.mjs:1594:14

The next full run read `pass 678 · fail 1` (marketplace only), and the test alone (`node --test --test-name-pattern="every detect script fires" scripts/test/graders.test.mjs`) passed 3 of 3. It fails only sometimes under the full parallel run: likely a timing or shared-resource dependence in the `body-buffer-shared` detect script or its seeded service.



## Seen again (2026-12-15)

The same test failed in several runs during the checks of the round-12 retro, on a branch that changes nothing this test reads: nothing under `evals/`, and under `scripts/` only `size_paths.py` and that script's test. The command was `node --test scripts/test/*.test.mjs`, run while other checks used the same machine. Two reviewers read `tests 684 · pass 681 · fail 1`, in three full runs in all. The failing test is "every detect script fires on the seeded service, is silent on the clean one, and survives the feature" (`scripts/test/graders.test.mjs`, line 1562):

    clienterror-code-leak: does not fire on the seeded service
    0 !== 1

One reviewer then ran the file alone three times. It failed twice (`pass 65 · fail 1`) and passed once. For the other reviewer it passed alone. Three more full runs failed with the test's name cut off; one of them read `actual: 0, expected: 1`, the shape of this test's assertion. The other full runs read `pass 682 · fail 0`, or failed only the clock-time test of the ticket on the plantime test (skills-sfdg).

This ticket's title names one detect script. Here another one failed the same way. So the cause is not in one script. A busy machine is the likely factor, not a proven one.
