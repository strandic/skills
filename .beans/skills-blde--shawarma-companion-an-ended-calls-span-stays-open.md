---
# skills-blde
title: 'shawarma-companion: an ended call''s span stays open in windows/turnWindows (an abandoned call, or a failed end-time clock read), so other sessions'' new markers are claimed'
status: scrapped
type: bug
priority: normal
tags:
    - shawarma
created_at: 2026-11-22T20:04:11Z
updated_at: 2026-11-22T20:04:11Z
---

When a writing call ends for the engine without its span closing, the span keeps to = Infinity in windows and turnWindows until a main turn end and 64 writes have both happened. Meanwhile any new marker another session writes is claimed: an over-claim after the call ended. Two ways in: a hook above answers the call first while the call beneath never settles (the .finally never runs), and an end-time $.clock.now() that rejects or never answers (span.to stays Infinity). Pre-existing on 1f961fb; skills-5w5c removes the span from its own openWindows set in both cases but leaves these lists alone (its ruling D3). Repro: docs/plans/2026-11-22-skills-5w5c-open-span-eviction/reports/attack2/report.md, F1 (K4a: base 123/147, skills-5w5c sketch 127/147) and reports/attack/report.md, F2 (K1b clockReject, clockHang). A candidate (attack2 h2): set span.to to the clock time on abort; it still over-claims when the call beneath writes and then settles (L1 A-b soon).

Also (from skills-5w5c ruling R2, 2026-11-23): `turnWindows` is cleared only at a main turn end whose worktree list came from git (register.tsx `if (isMain && lastTrees?.isFromGit === true)`). A main turn end on the fallback list (git failed) leaves an ended call's span there, so it counts past a turn end and 64 writes. Repro: skills-5w5c reports/review-fix1/report.md, AB6b (claimed) against AB6c (git working: not claimed); base the same.

## Closed (2026-12-05): no longer applicable

shawarma-companion 0.4.0 (skills-4zmj, PR 24, merged as eae64bf) removed worktree claims, time windows, open spans and the claim store (ruling Q3 of that plan). The code this ticket is about is gone.
