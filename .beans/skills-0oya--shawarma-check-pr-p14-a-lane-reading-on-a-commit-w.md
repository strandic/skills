---
# skills-0oya
title: 'shawarma check-pr P14: a lane reading on a commit whose source equals the PR head reads as stale'
status: completed
type: bug
priority: normal
created_at: 2026-12-02T15:33:38Z
updated_at: 2026-12-16T21:57:37Z
---

P14 fails a Verification row that names the commit a review lane read when a later commit only adds files under the plans folder (for example the lane's own report). Run step 6 says only a later commit or rebase outside the plans folder voids readings, so the lane's reading still stands, and the row must not be reworded to hide the commit it was read on.

Repro shape: tests commit, code commit A, then commit B touching only docs/plans/<plan>/reports/3a/report.md. Verification names head B for the suite and gate rows and the lane row says the lane read A, with 'git diff A B -- <source paths>' empty. check_pr prints 'FAIL P14 line N: a stale reading: Verification read head A, --head is B'.

Expected: P14 accepts a reading on an earlier commit when 'git diff <that commit> <head>' touches nothing outside the plans folder (the same test run step 6 applies), or the skill names how a plans-only commit after the lane is recorded.

Found 2026-12-02 during a briefed run (written under skill 0.11.1).



## Round 12 (2026-12-14, skill 0.12.0)

Fixed in 0.12.0 (D2). P14 no longer calls a reading stale when the repository holds the commit it was read on and every path changed since is a ticket file, or a Markdown file under the plans folder, that no gate command names. Any other file under the plans folder still voids the reading.

Run step 6 of the text still exempts any file under the plans folder that no §5 command reads. P14 exempts only the Markdown files there that no gate command names. The checker is narrower on purpose, because it cannot tell which files a gate reads. The owner accepted that choice on 2026-12-15. So a run that commits a reading as another kind of file can still fail P14. The difference is listed on the round-13 ticket (skills-agm2).
