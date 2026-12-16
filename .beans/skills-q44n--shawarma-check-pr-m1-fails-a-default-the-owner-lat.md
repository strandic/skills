---
# skills-q44n
title: 'shawarma check_pr: M1 fails a default the owner later ruled, which the skill records as two lines'
status: completed
type: bug
priority: normal
tags:
    - shawarma
created_at: 2026-11-23T06:57:34Z
updated_at: 2026-12-16T21:57:38Z
---

The skill's State files rule says each RULING and DEFAULT appends a line `<date> | <id> RULING|DEFAULT | …` to decisions.md, and that an explicit answer to a DEFAULT makes it a RULING. So a plan-ending default that the owner then rules has a DEFAULT line and a later RULING line. `check_pr.py` M1 (strandic 0.11.0, `check_pr.py:1243-1245`) requires each id once and prints `FAIL M1 decisions.md:<n>: <id> has a second line`.

Seen on skills-cb5t: D1–D10 were listed as defaults at plan ending (DEFAULT lines), then ruled "go with reco on all defaults" (RULING lines appended). `check_pr.py <brief> <body> --repo <tree> --tests-commit f62c976 --base origin/main` → ten `FAIL M1 … D<n> has a second line`. freeze_check passed on the same file.

Either the checker should accept a DEFAULT line followed by a RULING line for the same id (the later one wins), or the skill text should say a ruled default replaces its line. A ruling for the owner.



## Round 12 (2026-12-14, skill 0.12.0)

Fixed in 0.12.0 (ruling R2). From 0.12 on, silence, a bare `go` or any answer that takes the recommendation leaves a DEFAULT a DEFAULT, so `decisions.md` holds one line for its id. An answer that changes it is a RULING under a new id that carries `reverses <id>`. On a record written before 0.12, M1 and the freeze check's F10 read a DEFAULT line followed by a RULING line of the same id as one decision: a default when the ruling took the recommendation, a ruling when it chose another option.
