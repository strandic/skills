---
# skills-hs05
title: 'check_pr P11: a ruled change to one gate rule fails every other rule that runs the same script'
status: todo
type: bug
tags:
    - shawarma
created_at: 2026-12-22T09:58:50Z
updated_at: 2026-12-22T09:58:50Z
---

Reported by a company project after runs under strandic shawarma 0.12.0 (2026-12-22). There, one script held 3 gate rules. A ruled change to one rule's cases and its printed count gave 2 FAIL lines, one for each rule that had not changed.

**What happens.** `gate_change_fails` (P11 with `--repo`) works rule by rule: it takes the files `gate_files` finds in the rule's command, diffs them from the freeze commit to the head, and fails the rule for each changed file unless `ruled(rec, rid)` finds a RULING row naming that rule. It compares whole files, so when several rules run one script, a ruled change to one rule's part fails every other rule. Seen under 0.11.1 too.

**Made-up case.** §5 holds R1 (`python3 tools/gate_lid.py --rule R1`) and R2 (`python3 tools/gate_lid.py --rule R2`). The script keeps R1's cases in `SPILL_CASES`, R2's in `SEAL_CASES`. After the freeze, a human-ruled §9 row A4 names §5 R2 ("R2 cases 2 → 5"). The fix commit changes `pot.py` (§3) and only `SEAL_CASES` and R2's printed count in the script. `check_pr.py plan.md body.md --repo repo --head HEAD` prints:

    FAIL P11 tools/gate_lid.py: changed since the freeze ee1d542e and §5 R1 runs it; no §9 RULING row names R1
    FAIL (1)

Control: the same record with R2 in its own script, `tools/gate_salt.py`, prints `PASS`. A change to `SPILL_CASES` under row A4 prints the same line, rightly.

**Direction.** False FAIL (an inconvenience). Today a run stops to ask the owner for a RULING on each unchanged rule, or pastes the FAIL under Verification as judged false with a ticket (run step 6), or plans one script per rule.

**Done when** P11 fails only the rules whose own part of a shared file changed, not every rule that runs the file. Or: the skill requires one gate file per rule, and `freeze_check.py` refuses two §5 rules that run one file. Tests cover:

- the accepted case: R2's cases change under a ruling naming R2; no P11 line for R1;
- the original failure: R1's cases change under that ruling; P11 still fails R1;
- shared code (a helper, an import) changes; P11 fails every rule no ruling names.

Risk: a fix that reads only a rule's own part of a file can pass a change to shared code, a false PASS on a real gate change. The third test guards it.

**Related.**

- skills-agm2, "shawarma round 13: open wording points and questions left by round 12": holds this fault as a question for the text (one record, round-12 replay).
- skills-fvpi, "check_pr P11: under a rule that runs a whole folder, 14 lines on one merged record from three causes": its group 4 is this fault, sent to skills-agm2.
- skills-dyav (reported 2026-12-17), "check_pr P11: a §3 row naming a folder (or a placeholder segment) does not exempt the files under it from a gate folder": same rule, another cause.
