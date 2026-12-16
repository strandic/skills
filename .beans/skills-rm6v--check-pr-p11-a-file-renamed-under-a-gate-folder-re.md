---
# skills-rm6v
title: 'check_pr P11: a file renamed under a gate folder reads as changed even when §3 names it'
status: todo
type: bug
priority: normal
tags:
    - shawarma
created_at: 2026-11-22T12:44:13Z
updated_at: 2026-12-16T21:57:38Z
---

Found by the skills-4eqz plan (2026-11-22). gate_change_fails runs git diff --numstat with git's default rename detection, so a rename under a gate folder lists as 'tools/kitchen/{pot.py => lid.py}'. That path matches no §3 name, and P11 prints 'FAIL P11 tools/kitchen/{pot.py => lid.py}: changed since the freeze ...' even when §3 names both files. Executed in a scratch repo with git 2.48.1. Direction: false FAIL (inconvenience). Fix idea: pass --no-renames to the numstat call, so each side is listed and matched on its own.



## Round 12 (2026-12-14, skill 0.12.0)

Not changed by round 12. It stays a script fix: scripts may be fixed between retros, with a failing test first, a patch version and a changelog line. A change to a checker rule also ships the replay's output over the records merged since the last retro marker.
