---
# skills-s28q
title: 'check_pr P11: a default row that quotes a rule''s FAIL reading counts as a change to the gate rule'
status: todo
type: bug
tags:
    - shawarma
created_at: 2026-12-22T09:58:50Z
updated_at: 2026-12-22T09:58:50Z
---

Reported by a company project after runs under strandic shawarma 0.12.0 (2026-12-22).

**What happens.** P11 forbids a §9 default row changing a §5 gate rule. `default_gate_fails` collects every backticked span of each rule's whole text. That text also holds the observed readings: dry run, FAIL, cannot run. A row's was → now cell counts as changing the rule when it shares any span with that set (commit ids aside, since 0.11.1). So a row that only quotes the rule's FAIL reading is a gate change. In the report, the row recorded a stub that let a new test file load, and quoted the tests commit's red reading. No rule field changed.

**Made-up case.** GOOD_BRIEF and GOOD_BODY of `test_checks.py`, with §9's D1 row replaced by:

    | D1 | 2026-10-18 | default | §4 | tests commit: test 1 cannot load, no reading → a stub `lid.py` added there; it reads `spill=3`, red as planned |

R1 says "FAIL reading (base): `spill=3`". `check_pr.py plan.md body.md` prints:

    FAIL P11 brief line 86: default row 'D1' changes §5 R1 ('tests commit: test 1 cannot load, no reading → a stub `lid.p'); a gate change is a RULING
    FAIL (1)

Unchanged, it prints `PASS`. Quoting the dry-run reading `spill=0` prints the same line. The line shows the cell's start, not the span.

**Direction.** False FAIL. §9 is append-only and a later RULING does not clear the row. The run asks the owner to rule on an unchanged gate, or discloses a FAIL it judges false under Verification.

**Done when.**
- A row that quotes a reading is told from a row that changes one. A span shared with the rule only through its FAIL-reading field, and found only on the "now" side of the → (or in a cell with no →), is not a gate change. The same span on the "was" side still is.
- The FAIL-reading field is found with a pattern of its own. `OBSERVED` in `meets_rule` will not do: it starts at the first of dataset, settle, dry run, cannot run or FAIL.
- Dry-run readings stay gate spans: the existing "value" case of `test_p11_a_default_row_that_changes_a_gate_rule` (`spill=0` → `spill=1`) pins that. Decide for cannot-run readings.
- Tests: the case above reads no P11; the existing value, dataset and settle cases still fail.
- Risk: the fix lets a real change pass. `spill=` sits in R1's "reads `spill=`" and its cannot-run reading: it stays a gate span. A row changing the FAIL reading itself (`spill=3` → `spill=5`) weakens the red check and still fails, because `spill=3` is on the "was" side. Test both cases.

**Related.**
- "check_pr P11: a default row that moves the run base fails when a §5 rule names the old base commit" (skills-gdwc, fixed in 0.11.1): same match, false FAIL, commit ids only.
- "check_pr P11: a default row changing a bare hex value a rule quotes (a checksum) passes when it does not name the rule" (skills-o7im, open): same match, false PASS.
- "check_pr P11: under a rule that runs a whole folder, 14 lines on one merged record from three causes" (skills-fvpi, open), group 2: a default row adopted later by a ruling; same function, another cause.
