---
# skills-e3d2
title: check_pr.py P12 reads FAIL on a gate that can only be read after the merge
status: todo
type: bug
priority: low
tags:
    - shawarma
created_at: 2026-12-02T10:32:59Z
updated_at: 2026-12-16T21:57:38Z
---

A brief may hold §5 rules that can only be read after the PR merges: a read-back of a one-off production step that needs the merged metadata first, whose settle clause says so (for example: once, after the post-merge step). The frozen brief passes freeze_check with such rules. At the PR, P12 demands each §5 rule's Verification row read PASS or be quoted by a §9 RULING, so it FAILs on every post-merge rule, although the run is following the rule's own settle clause. Seen on one run: 2 of 3 §5 rules were post-merge by design.

Options: P12 accepts a reading cell of the form 'NOT RUN (settle: after merge)' when the rule's settle clause names a post-merge step; or brief-template/plan step 5 says post-merge read-backs belong in §5's orchestrator follow-ups, not as rules, and freeze_check flags a rule whose settle clause is post-merge.



## Round 12 (2026-12-14, skill 0.12.0)

Not changed by round 12. It stays a script fix: scripts may be fixed between retros, with a failing test first, a patch version and a changelog line. A change to a checker rule also ships the replay's output over the records merged since the last retro marker.

## Second occurrence (2026-12-16)

This is a second occurrence of the same fault, reported by the owner: in the first, the rule's own settle clause puts the reading after the merge; here a ruling of the owner, recorded in the brief's §9, does.

The search for an open ticket, as the house rules ask before filing (run in this repository on 2026-12-16):

```
$ beans list --no-status completed --no-status scrapped -S '"check_pr.py" OR "P12"'
ID                 T  S  TITLE
───────────────────────────────────────────────────────────────────────────────
skills-pi0y         F   I   shawarma companion mod: live plan/run banner and ...
skills-mcfe         E   T   shawarma: plan wall-clock
├─ skills-lxpq      T   T   shawarma next retro: fewer ask rounds, measured
└─ skills-h8hp      T   T   shawarma: rule more without stopping — auto-rul...
skills-ehhw         B   T   check_pr P11: a gate command naming a one-segment...
skills-v22t         B   T   check_pr P14 fails a stale-commit reading that a ...
skills-q44n         B   T   shawarma check_pr: M1 fails a default the owner l...
skills-czn6         B   T   shawarma check_pr: M1 fails a run-time ask's id t...
skills-kxko         B   T   shawarma: the skill never says when to commit the...
skills-9ft8         T   T   shawarma: the hold, and round-11 candidates from ...
skills-e3d2         B   T   ↓ check_pr P12 fails a §5 rule whose settle clau...
```

This ticket is the match, so the report is added here and not filed again. The ticket takes the report's title.

### The report

Title: check_pr.py P12 reads FAIL on a gate that can only be read after the merge

Version: strandic 0.11.1, shawarma skill, check_pr.py

What happened
A brief had three gates, R1 to R3:
- R1 and R2 were read before the PR, and both read PASS.
- R3 checks a repository setting that only exists once the PR is merged: a branch ruleset that requires the status check the PR adds.

The human ruled during planning that R3 is read after the merge. Adding the rule before the merge would have blocked every open PR, because none of them yet ran the check. That ruling is recorded in the brief's §9 and in decisions.md.

At PR time, check_pr.py read FAIL (1). Its only failure was P12 on R3: P12 requires the gate's result cell to be exactly PASS, and R3 had no reading yet. Every other check passed.

Why it's a checker defect
- The brief has no way to mark a gate as "read after the merge by ruling", so P12 can't tell a gate that's due later from a gate that failed.
- The run had two choices. It could fill the cell in to satisfy the checker, which the skill forbids, or open the PR with a FAIL that is known to be false. It chose the second, pasted the checker output into the PR under Verification and explained it.
- After the merge, the gate was read as planned: FAIL before the setting changed, PASS after it.

Reproduce
1. Write a brief whose gates table includes a gate that, by a §9 RULING, is read after the merge.
2. Leave that gate's result cell without PASS at PR time, because it can't be read yet.
3. Run check_pr.py. P12 reports FAIL for that gate, and the run exits non-zero.

Expected
A gate deferred to after the merge by a recorded RULING should read as "pending after merge", not as FAIL. For example, P12 could accept a marker in the result cell, such as post-merge, when a RULING names that gate. The final result could then show pending items apart from failures.

Possible fixes (for the maintainers to choose)
- A. Accept post-merge in the result cell only when a §9 RULING row names the gate. Otherwise the cell still reads FAIL.
- B. Add a separate "read after the merge" column or list to the brief template, and have P12 skip the gates in it.
- C. Leave P12 as it is and document that a deferred gate yields a known FAIL, to be explained in the PR body. This is the weakest option, because it trains people to ignore FAILs.

Note: I can't paste the checker's exact output line. The run's local reports folder was deleted when its worktree was removed. The reading above, FAIL (1) with the only failure being P12 on the gate deferred until after the merge, is as recorded in the PR body and in the issue tracker.

### What the checker does today

Facts, from eight made-up cases run on 2026-12-16 with the 0.11.1 checker and with the 0.12.0 checker. Both print the same P12 lines, with or without `--repo`.

- A way through exists. P12 passes a gate whose result cell holds words, such as `not read: after the merge` or `post-merge`, when a §9 RULING row of the brief names the gate and contains those same words. So the marker of the report's option A already passes today, when the ruling row holds it.
- An empty cell fails, even with such a row. A cell whose words no such row contains fails too:

      FAIL P12 line 14: §5 R3 reads 'post-merge', not PASS, and no §9 RULING row names R3 quoting it

- The case that passes. The Verification row of the pull request body:

      | §5 R3 the stove requires the lid check | `python3 tools/read_stove.py` | post-merge |

  and the §9 row of the brief:

      | A4 | 2026-10-18 | the human ("read R3 after the merge") | §5 R3 | read before the PR → `post-merge` | the setting exists only after the merge |

- That PASS looks the same as the PASS of a gate that was read. Nothing in the checker's output says that the gate is still unread.
- No step of a run and no checker reads a §5 rule after the merge. P16, the rule on commits after the merge, even refuses a commit that touches the brief's §9 then.

What the ticket still asks for: a state of its own for a gate that a ruling or its settle clause puts after the merge, apart from PASS and FAIL, and a place where the reading taken after the merge is recorded. The proposal of the owner's other repositories on the same class is on the ticket "shawarma round 13: open wording points and questions left by round 12".

## Design interview (2026-12-24)

Plan paused: 1 question. Triage: not settled. The ticket lists options and holds no ruling.

The two errors. A false PENDING lets an unread gate through as if it were allowed to wait. A false FAIL teaches people to ignore the checker. The first corrupts the record, so the rule must never err that way.

**Q1. What may put a gate's reading after the merge?** A: a ruling of the owner in the brief's §9, only. B: a ruling, or the rule's own settle clause. C: as A, and `freeze_check.py` refuses a brief whose settle clause says "after the merge" with no such ruling.

Readings, from `spike/mk.py` (makes a patched copy of the skill per option) and `spike/cases.py` (12 made-up cases) in the plan folder, on commit d465ba9, `python3 -B spike/cases.py <skill copy>`:

| case | today | A | B | C |
|---|---|---|---|---|
| settle clause says after the merge, no ruling | FAIL | FAIL | PENDING | FAIL, and FAIL at the freeze |
| a ruling quotes the cell | PASS, nothing said | PENDING | PENDING | PENDING |
| neither | FAIL | FAIL | FAIL | FAIL |
| a default row, not a ruling | FAIL | FAIL | FAIL | FAIL |
| settle clause "before the PR and again after the merge" | FAIL | FAIL | PENDING (wrong) | FAIL, and FAIL at the freeze |
| settle clause "never after the merge" | FAIL | FAIL | PENDING (wrong) | FAIL, and FAIL at the freeze (wrong reason) |
| ruled, merged (`--merged`), still unread | PASS, nothing said | FAIL | FAIL | FAIL |

- `test_checks.py` on each patched copy: `Ran 279 tests`, `OK`, for A, B and C.
- `replay_checkers.py` over pull requests 15, 17 to 24, 26 and 27: the verdicts of today, A and B are the same. No record there has a gate that waits for the merge, so this replay shows no harm and cannot show a benefit.
- C asks for a §9 row before `run`, while the brief template says §9 is appended to after `run`. It would need the skill's text, so it belongs to the round-13 ticket (skills-agm2).
