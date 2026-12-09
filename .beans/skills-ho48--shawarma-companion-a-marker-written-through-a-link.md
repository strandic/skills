---
# skills-ho48
title: 'shawarma-companion: a marker written through a link alias is never taken when its stat is held across a classic /clear'
status: todo
type: bug
created_at: 2026-12-09T15:20:00Z
updated_at: 2026-12-09T15:20:00Z
---

Found by the skills-zthu run's fix-review lane 1 (observation P6), present on the base and on 0.4.1. On an engine where the classic SessionStart reaches the mod, a marker the session writes through a link alias (a path whose directory's real path differs) is never taken as the ticket when the stat that resolves the alias is still running across a /clear and a refresh under the new id; the band ends with no rows. Reproduction: docs/plans/2026-12-09-skills-zthu-resume-behind-another-hook/reports/fix1/report.md, P6. Low reach: classic-only path, link alias, a held stat.
