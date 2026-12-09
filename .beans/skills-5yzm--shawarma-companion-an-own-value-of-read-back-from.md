---
# skills-5yzm
title: 'shawarma-companion: an own value of {} read back from session state rewrites a saved ticket entry with no ticket field'
status: todo
type: bug
created_at: 2026-12-09T14:53:31Z
updated_at: 2026-12-09T14:53:31Z
---

Found by the skills-zthu run's adversarial lane (round 1, finding F6), present on the base 1e80a84 and on 0.4.1. When the `$.state` copy of `own` reads back as `{}` (corrupted state), the next update under a session with a saved ticket rewrites that entry with `at` only, no `ticket` field. Reproduction: the lane's hostile corpus H3 "empty object" (docs/plans/2026-12-09-skills-zthu-resume-behind-another-hook/reports/3a/report.md). Low severity: needs corrupted state.
