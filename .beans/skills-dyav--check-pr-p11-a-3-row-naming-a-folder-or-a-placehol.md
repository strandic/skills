---
# skills-dyav
title: 'check_pr P11: a §3 row naming a folder (or a placeholder segment) does not exempt the files under it from a gate folder'
status: todo
type: bug
priority: normal
tags:
    - shawarma
created_at: 2026-12-17T17:45:34Z
updated_at: 2026-12-17T17:45:34Z
---

Reported by a company project after a full run under strandic shawarma 0.11.1 (2026-12-17). At PR time `check_pr.py` read `FAIL (61)`, all of them P11. The owner's run disclosed them under Verification with the records unchanged (run.md step 6). This is the ticket against the checker.

**What happens.** A §5 lint rule runs `npx eslint <components folder> <mocks folder>`. `gate_files` returns both folders, and `git diff --numstat` from the freeze to the head lists every changed file under them. §3's contract table names that work by folder: one row per new component folder (`<components folder>/newWidget/`), plus rows with a placeholder for a family of folders (`<components folder>/<panels>/` and `<panels>Inner/`). `s3_paths` (skills-4eqz, D1) exempts only an exact file path, so every changed file of the contract reads as a changed gate tool: `FAIL P11 <file>: changed since the freeze … and §5 G3 runs it; no §9 RULING row names G3`. The lint's command, its config and its package versions were unchanged since the freeze (`git diff <freeze> <head> -- eslint.config.js package.json package-lock.json` printed 0 lines).

**Direction.** False FAIL (an inconvenience). Answering it today takes a §9 RULING on the lint rule, which asks the owner about a gate that did not change, or a §3 that lists dozens of file paths at plan time.

**Fix ideas.**
- A §3 row ending in `/` exempts the files under that folder. That is safe, because §3 contracts the folder's contents.
- Expand a `<…>` placeholder segment as a wildcard of one path segment, or require §3 to name the folders and document that.
- The renamed-file case (`{a => b}`) in the same run is skills-rm6v.

**Reproduction shape (generic).** A brief whose §3 lists `src/widgets/foo/` with a §5 rule `npx eslint src/widgets`. Add `src/widgets/foo/foo.js` after the freeze. `check_pr.py plan.md body.md --repo .` prints `FAIL P11 src/widgets/foo/foo.js …`.
