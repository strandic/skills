---
# skills-jwv1
title: check_pr P9 fails a stacked pull request on the commit it carries from another open run
status: todo
type: bug
tags:
    - shawarma
created_at: 2026-12-22T09:58:50Z
updated_at: 2026-12-22T09:58:50Z
---

Reported by a company project after runs under strandic shawarma 0.12.0 (2026-12-22). The run read 1 FAIL line, although a ruling in its brief recorded the stacking.

## What happens

A stacked pull request's branch is cut from another open pull request's branch, whose commits it carries first.

P9 (a plan commit before any code commit) is `plan_ancestry()` in `check_pr.py`. For each commit in `<base>..<head>` that touches a path outside `docs/`, `.beans/` and `*.md`, it wants an ancestor commit whose subject is `plan(<ticket>)` for the run's own ticket. The default base is the merge base with `main` (`default_base()`), so the range holds the carried code commit. That commit sits below this run's plan commit. P9 fails it and reads no record of the stacking.

## Made-up case

Branch `soup-2` (another run's open branch) holds `plan(soup-2): the brief`, then `fix(soup-2): the lid fits the pot` (changes `lid.py`). Branch `work`, cut from `soup-2`, holds `plan(soup-1): the brief`, then `fix(soup-1): the pot stays on the stove` (changes `pot.py`). Ruling row W0-R1 of the brief's §9 records the stacking. `check_pr.py plan.md body.md --repo repo --head work` prints:

    FAIL P9 79a8ce9a: touches ['lid.py'] with no `plan(soup-1)` commit among its ancestors

`79a8ce9a` is the carried commit. Cut from `main`, or run with `--base soup-2`, `work` gets no P9 line. The P5 and P14 lines also printed come from placeholder commits.

## Direction

A false FAIL, with a way out the text half gives. Run step 1 says the run base is a remote commit named in the ticket's run note, and that `check_pr.py --base` takes it. For a stacked run that base is the other branch's head, and `--base` at it clears P9, as the case shows. But the check command of run step 6 leaves `--base` out. Without it, P9 and P13 both fall back to the merge base with `main`. No text says what the run base of a stacked run is. A run that misses this discloses the FAIL in the pull request.

## Done when

The preferred route: the checker gets the run base without being told twice. Either step 6's command carries `--base <run base>` and the text says a stacked run's base is the other branch's head, or `check_pr.py` reads the run base from the run note and says so when the default base differs from it. The carried commit is then outside the range.

Failing that, P9 lets a carried commit through when one of these holds:

- the commit's subject names its own ticket, it has a `plan(<its own ticket>)` commit among its ancestors, and the brief (§9 or the run note) says, in a form the checker can read, that this branch is stacked on the other one;
- the checker is given `--carried <sha>` for that commit.

Tests: the case above, red first, then passing by each route; and the same carried commit with no stacking record and no `--carried`, still failing.

Risk: a real fault passes. A commit carried by accident, from a branch another session moved, must still fail, and so must this run's own code commit made before its plan commit under another ticket's name. This conflicts with the ticket on carried commits (skills-tr4n), which wants every commit of another run in the range refused. Both hold only when `--base` is the run base, which is why that route comes first.

## Related tickets

- "check_pr: no rule refuses a pull request that carries another run's commits" (skills-tr4n): same situation; it wants carried commits flagged.
- "shawarma check_pr: M1 fails a run-time ask's id…" (skills-czn6), point 1: P9's default base prefers a stale local `main`. Same rule, another cause.
- "shawarma: the skill never says when to commit the plan note…" (skills-kxko), round-12 note: P9 refuses a plan commit written in the repository's own subject form. Same rule, another cause.
- "shawarma check_pr trivial path: P9 reads a note.md ticket as 'note'…" (skills-0vqz): same rule, another cause, completed.
