---
# skills-e3vp
title: 'check_pr P11: a later §3 name written from a higher folder (src/lid.py) reads as a changed gate file'
status: todo
type: bug
tags:
    - shawarma
created_at: 2026-12-22T09:58:50Z
updated_at: 2026-12-22T09:58:50Z
---

Reported by a company project after runs under strandic shawarma 0.12.0 (2026-12-22).

**What happens.** A §5 rule runs a whole folder. P11 (`gate_change_fails`) lists every file changed in that folder since the freeze commit and skips one only when `Records.s3_paths` holds its exact path. `brief_records` fills `s3_paths` with each §3 name as written, plus each later name in a cell joined to the folder of the cell's first name. That works for a bare file name (`lid.py`). It fails for a later name that holds a folder and is written from a higher folder: `src/lid.py` after `tools/kitchen/src/pot.py` becomes `tools/kitchen/src/src/lid.py`. So the contract's own file reads as a changed gate file. `in_s3` filters only the paths the rule names.

**Made-up case.** Fixtures of `test_checks.py`. §5 R1 runs `python3 -m pytest tools/kitchen`. One commit after the freeze changes `tools/kitchen/src/pot.py` and `tools/kitchen/src/lid.py`. §3's row reads `` `tools/kitchen/src/pot.py`, `src/lid.py` ``. `check_pr.py plan.md body.md --repo repo` prints:

    FAIL P11 tools/kitchen/src/lid.py: changed since the freeze 58b6ab3d and §5 R1 runs it; no §9 RULING row names R1

With `tools/kitchen/src/lid.py` or a bare `lid.py` in the cell, it prints no P11 line. (P5 and P14 also fail there: placeholder commit ids.)

**Direction.** False FAIL. The company run read 2 such lines: one per gate rule that runs the file. Today it costs a §9 RULING row per gate rule that runs the folder: an ask about a gate that did not change.

**Done when** one of these holds:

1. A later §3 name holding a `/` also resolves against each higher folder of the cell's first name, and is exempt when exactly one file matches. Matches are counted in the freeze tree and in the head tree, and the name read from the repository root always counts as one of them, even for a file the run has yet to add.
2. The brief template says each later §3 name is a bare file name or a full path, and `freeze_check.py` refuses a row that breaks this. The ticket's plan must say how `freeze_check.py` tells a full path from a short one, since a file the run will add does not exist yet.

Tests: the case above passes; the full-path and bare-name rows still pass; a changed file the cell does not name still fails. Risk: a wider match could exempt a real gate file. If `src/lid.py` also resolves to a gate tool `tools/src/lid.py`, that tool's change would pass. A test must pin that two matches exempt neither. The existing test that reads a bare first name `pot.py` as the root file stays green.

**Related.**

- skills-fvpi, "P11: under a rule that runs a whole folder, 14 lines from three causes": its round-12 count holds one file of this form, with no case built. Same fault as its cause 1 (a §3 name given by its path inside the gate folder); its "Expected 1" (no P11 line for a file the contract names, however §3 spells its path, when the name fits one file only) covers this case. This ticket adds the case and the two ways to close it.
- skills-dyav (reported 2026-12-17), "P11: a §3 row naming a folder or a placeholder segment does not exempt the files under it": another short form, same family.
- skills-4eqz, "P11: a suite rule whose command names a folder flags the contract's own files" (completed): added the join. Its plan named this limit as the accepted worst case: a path relative to another folder still fails, and the author answers with a full path in §3.
- skills-rm6v, "P11: a file renamed under a gate folder reads as changed": same rule, another cause.
