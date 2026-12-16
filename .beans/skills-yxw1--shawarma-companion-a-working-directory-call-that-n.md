---
# skills-yxw1
title: 'shawarma-companion: a working-directory call that never answers holds the tool call'
status: scrapped
type: bug
priority: low
tags:
    - shawarma
created_at: 2026-11-20T13:15:53Z
updated_at: 2026-12-16T21:57:38Z
---

Found by the skills-s6qg run's review lane (X6, pre-existing on the base). `$.session.cwd()` is awaited without the 2 s race the mod uses for git, file and (since s6qg Q6) session and store calls; a cwd call that never answers leaves the writing tool call unanswered. Fix: race it with `within()` like the others.



## Round 12 (2026-12-15)

Closed as a duplicate of the ticket on a `session.cwd` call that never answers (skills-oz54), which pull request #17 fixed. Each `$.session.cwd()` call of the mod is now raced against 2 s by `bounded()`:

    $ grep -c 'bounded(\$, \$.session.cwd())' mods/shawarma-companion/hooks/register.tsx
    4
    $ grep -n 'session\.cwd()' mods/shawarma-companion/hooks/*.ts* | grep -v 'bounded('
    (no output)
