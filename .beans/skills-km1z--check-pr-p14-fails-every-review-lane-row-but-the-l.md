---
# skills-km1z
title: check_pr P14 fails every review-lane row but the last, because a lane reads the commit before its fix round
status: todo
type: bug
tags:
    - shawarma
created_at: 2026-12-22T09:58:49Z
updated_at: 2026-12-22T09:58:49Z
---

Reported by a company project after runs under strandic shawarma 0.12.0 (2026-12-22).

## What happens

`head_fails` fails every `head <sha>` in Verification that is not `--head`, unless `only_records` finds that the commits since touched nothing but tickets and plans-folder Markdown. Lane rows get this rule too, the same as gate rows. Each lane runs on a commit, and its findings then lead to a fix round with new commits. So each lane row that names its commit fails, except the last one. This happens even when a later lane covered all the source changes since, and Unreviewed holds no commit.

## Made-up case

Built from `test_checks.py`'s fixtures. Commit A changes `src/pot.py`; lanes 3a and 3b read A. Fix round 1 makes B; fix-review lane 1 reads B. Fix round 2 makes C; fix-review lane 2 reads C. C is the head; gate rows read C. Unreviewed holds `git log C..HEAD -- src` and `empty`. Lane rows say `at head <sha>`. `check_pr.py plan.md body.md --repo repo` prints:

    FAIL P14 line 13: a stale reading: Verification read head 62ecd1c88, --head is e4aa9f46695a; src/pot.py differs and is not a ticket or a Markdown record under the plans folder (docs/plans)
    FAIL P14 line 14: a stale reading: Verification read head 62ecd1c88, --head is e4aa9f46695a; src/pot.py differs and is not a ticket or a Markdown record under the plans folder (docs/plans)
    FAIL P14 line 15: a stale reading: Verification read head 77ed3dc1f, --head is e4aa9f46695a; src/pot.py differs and is not a ticket or a Markdown record under the plans folder (docs/plans)
    FAIL (3)

Without the lane rows, or with `at <sha>` for `at head <sha>`, it prints PASS.

## Direction

False FAIL, on every run with more than one review round. One company pull request read 3 such lines, another 12. Today the run judges each line false, pastes it and files a checker ticket (run step 6), or drops `head` from lane rows. That hides the commit a lane read, which the plans-only lane ticket below rules out. It also shows a gap: P14 reads only rows that say `head`.

The skill's text is not of one mind here. The Verification comment of `check_pr.py --skeleton` says each lane reading is "taken on the PR head". Run steps 4 and 6 have one fix-review lane per round, and an Unreviewed section for what no lane saw. So this is a question for the text as well as for the checker.

## Done when

- A lane row may name a commit other than `--head` when both hold: its commit is an ancestor of the last lane row's commit, and the Unreviewed section's range starts at that last lane commit and re-runs empty at `--head`.
- The skeleton's comment says the same as the checker.
- Gate and suite rows keep today's rule.
- Tests cover the accepted case above, and the original failure: the same body with a source commit after the last lane, or a non-empty Unreviewed section, still fails P14. So does a body whose Unreviewed range starts after the last lane's commit: P5 only re-runs the pasted command, so an empty result alone proves nothing.
- Risk: the checker tells a lane row by its words; read too widely, a stale gate reading worded like a lane row passes. A test keeps a gate row at an old commit failing.

## Related

- skills-0oya, "shawarma check-pr P14: a lane reading on a commit whose source equals the PR head reads as stale" (fixed in 0.12.0): same rule, other cause; that fix covers record files only, not source changes.
- skills-agm2, the round-13 ticket of open wording points: it already holds P14 and run-step-6 wording points; the text question above belongs with them.
- skills-v22t, P14 fails a stale-commit reading that a §9 ruling accepts (open): same rule, another exemption.
