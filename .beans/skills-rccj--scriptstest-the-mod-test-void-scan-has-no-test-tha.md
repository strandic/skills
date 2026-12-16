---
# skills-rccj
title: 'scripts/test: the mod-test void scan has no test that it still flags a void line'
status: todo
type: task
priority: normal
tags:
    - shawarma
created_at: 2026-11-23T16:30:12Z
updated_at: 2026-12-16T21:57:38Z
---

Found by the skills-ob78 fix review (observation O1).

`scripts/test/mod-tests.test.mjs` fails on a mod test line starting with `void`, but nothing in the suite checks that it still flags one: the real tree has no such line, and the fixture in `scripts/test/mod-tests-root.test.mjs` holds none. Mutant: change `/^\s*void\b/` to `/^NEVER$/`, then `node --test scripts/test/mod-tests.test.mjs scripts/test/mod-tests-root.test.mjs` passes everything (reading from the review lane, 2026-11-23).

Possible fix: a fixture line `void x()` in the root test's temporary tree, expecting `pass 1` / `fail 1` with that line listed.



## Round 12 (2026-12-14, skill 0.12.0)

Read at round 12: this is a matter of the repository's scripts, not of the method's text. No change.
