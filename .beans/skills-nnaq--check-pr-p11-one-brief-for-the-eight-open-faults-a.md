---
# skills-nnaq
title: 'check_pr P11: one brief for the eight open faults, and a ruling on what counts as a gate change'
status: todo
type: epic
priority: normal
tags:
    - shawarma
created_at: 2026-12-24T10:53:52Z
updated_at: 2026-12-24T13:46:30Z
---

Filed on 2026-12-24 after a step back on why the checkers keep drawing fault reports. This ticket is the one to plan from: one brief and one pull request for the P11 group, because its tickets share the same functions of `check_pr.py` (`gate_files`, `gate_change_fails`, `default_gate_fails`, `brief_records`).

## Why one ticket

P11 says: a change to a gate rule after the freeze needs a ruling. It has drawn 15 of the 58 checker faults counted to date, in 11 tickets (2 fixed, 1 duplicate, 8 open). The checker cannot see "a gate changed" directly, so it judges by four stand-ins:

- a changed file sits under a folder that a §5 command names;
- a default row of §9 shares a quoted span with a §5 rule;
- a file that a rule runs differs at all between the freeze and the head;
- the range from the freeze commit to the head, whatever else landed in it.

Each open ticket is a case where one stand-in is wrong. Fixed one at a time, each fix accepted one more way of writing something, and the next report brought the next one.

## The tickets in the group

False FAIL:
- skills-dyav: a §3 row naming a folder, or a placeholder segment, does not exempt the files under it.
- skills-e3vp: a later §3 name written from a higher folder reads as a changed gate file.
- skills-rm6v: a file renamed under a gate folder reads as changed even when §3 names it.
- skills-fvpi: 14 lines on one merged record from three causes (a short path in §3, a run base that moved, a ruling row that names no gate).
- skills-hs05: a ruled change to one rule fails every other rule that runs the same script.
- skills-s28q: a default row that quotes a rule's FAIL reading counts as a gate change.

False PASS:
- skills-o7im: a default row changing a bare hex value that a rule quotes passes when it does not name the rule.
- skills-ehhw: a gate command naming a one-segment folder is never checked.

## The design question, for the owner

What counts as "a gate changed"? The interview should settle at least:

1. Which files belong to a rule: the script it names, every file under a folder it names, or only files the brief lists as gate tools.
2. How §3 exempts a file: by full path only, or also by folder row and short name, and what the freeze check refuses.
3. Whether a rule owns a part of a shared script, or the skill asks for one script per rule.
4. Which fields of a rule a default row may not touch (command, dataset, threshold, settle clause), and how a quoted reading differs from a changed one.
5. Which commits count: all from the freeze to the head, or only this run's own.

## Order of work

1. Tests on whole records first. Today all 279 tests bend one toy record with one contract file, one rule and one script. Add records of real shape in made-up names: a folder gate with several contract files, three rules in one script, a default row that quotes a reading, a run base that moves. Each open ticket's case goes red on them.
2. Then the fix, against the answers to the design question.
3. The replay of the changed rule on merged records ships with the pull request, as `retro.md` asks. No refusal the replay finds ships as a known limit.

## Limits

- Script only: failing test first, patch version, changelog line, in the same pull request. Any answer that needs the skill's text (the brief template, the run steps) is listed for round 13 in the ticket of open wording points (skills-agm2), not changed here.
- Not in this group: P14 on lane rows (skills-km1z, skills-v22t), P9 and carried commits (skills-jwv1, skills-tr4n, skills-kxko), P12 after the merge (skills-e3d2), F9 and F11 (skills-u6pt, skills-jrwt), M1 on a run-time ask's id (skills-czn6), the replay script (skills-y3v0).

## Done when

- Each of the eight tickets has a red test that turns green, or a ruling that closes it another way.
- The existing P11 tests still pass, or the design answers say why one flips.
- The replay prints no P11 refusal of a record the method allows.


## Design interview (2026-12-24)

Q1 (RULING), which files belong to a gate rule that runs a folder. Options: A every file under it, B test files and `conftest.py` only, C only files the command names, D a list in each brief (skill text, round 13). Prototype over 14 merged records and 13 made-up cases, 6 of them real gate changes: A missed 0, B 3, C 5. Owner: "go with reco, count every file in the folder" → **A**. A file is excused when §3 names it or a ruling row names it. How folder, `*` and short names in §3 excuse a file is a later question. Gap no option closes: a `conftest.py` above the folder is not seen (today too).

Q2 (open), what a folder, `*` or `<x>` name in §3 excuses. Prototype over 5 harmless and 6 real gate changes, made up (no brief in this repository uses such a name in §3's file column): any file, 0 false alarms and 6 missed; any but existing test files, 0 and 3; only files added since the freeze, 2 and 0; nothing, 5 and 0.

Plan paused: 1 question (Q2). Records: `docs/plans/2026-12-24-skills-nnaq-p11-gate-change/`.


Q2 (RULING). Owner: "Go with reco" → **A**: a folder, `*` or `<x>` name in §3 excuses only files added since the freeze; an existing file is named by its path or a brace list, or a ruling row names it.

Q3 (open), short names in §3. Prototype, P11 lines on PR 13 / PR 10: full paths only 14 / 7, excused when one file fits 8 / 3, the one that changed when several fit 2 / 2. Of 4 made-up real gate changes the last misses 2, the others 0. The first option of skills-e3vp, read literally (the root reading always counts as a match), still fails that ticket's own case. Also found: §3 `gate_lid.py` excuses a changed `tools/gate_lid.py` today (`in_s3` matches by suffix), a false PASS that each option closes.

Plan paused: 1 question (Q3).
