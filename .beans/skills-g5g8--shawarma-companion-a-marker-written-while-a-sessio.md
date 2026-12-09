---
# skills-g5g8
title: 'shawarma-companion: a marker written while a session swap is open is never taken'
status: todo
type: bug
priority: low
created_at: 2026-12-09T17:48:01Z
updated_at: 2026-12-09T17:48:01Z
---

Found by the skills-zthu run's fix-review lane 6 (W1), on a line that run adds (register.tsx:251, `if (swapping > 0) return ownNow($)`). After a skill call that names no marker, a Write that lands while a session swap (session.load) is open is handed only to the update that stands down for the swap, so it is never taken; the next marker written becomes the ticket. README says the first marker written after the skill call becomes the ticket. Reproduction: docs/plans/2026-12-09-skills-zthu-resume-behind-another-hook/reports/fix6/report.md, W1 (lane-fix6/w.part; control with no swap takes the first marker). Low reach: a main-session write would rarely finish inside a /clear or /resume. Fix: carry the written paths to the update after the swap, or state it in the README.
