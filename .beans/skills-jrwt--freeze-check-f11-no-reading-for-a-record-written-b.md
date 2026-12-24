---
# skills-jrwt
title: 'freeze_check F11: no reading for a record written before 0.12, where M1 and F10 have one'
status: scrapped
type: bug
priority: normal
tags:
    - shawarma
created_at: 2026-12-16T21:24:30Z
updated_at: 2026-12-24T13:43:53Z
---

Found by the round-12 retro (skill 0.12.0), in its replay over four of the owner's other repositories.

F11 is the freeze check's rule that every decision made before the freeze appears in the brief: each `decisions.md` line dated on or before the freeze needs its id in a §9 row, an `unruled:` line or the header's `authority:` clause.

## What the text said, and what it says now

- Up to 0.11.1, SKILL.md said of a DEFAULT (a listed decision): "an explicit answer, `go` included, or a strike makes it a RULING". So a go before the freeze made the listed decision a ruling. The log recorded it as a DEFAULT line, then a RULING line under the same id. The brief could then drop the id from its `unruled:` lines. The 0.11.1 brief template's `authority:` clause names "the ticket's rulings", and 0.11.1's plan step 4 put each answer of the questions ending, "go with reco" included, on the ticket's rulings. F11 counts only the ids that the clause names, so a clause that names the ticket's rulings without their ids covers none of them.
- From 0.12.0, SKILL.md says: "silence, a bare `go` or any answer that takes the recommendation leaves it a DEFAULT". So in a new record the id stays on its `unruled:` line, and F11 is right to refuse a record that drops it.

0.12.0 gives an older record its own reading in two other rules. M1 (the form of the decision log's lines) reads a DEFAULT line followed by one RULING line of the same id as one decision. F10 (the form of the `unruled:` lines) does the same on a record older than 0.12. F11 has no such reading. It refuses the older record, although the text in force when it was written made the go a ruling and put it on the ticket's rulings, which the `authority:` clause names without ids.

## Count

1 record there: the owner said go to a listed decision before the freeze, and the brief then left it out of its open list. F11 refuses 3 records there in all: this one, one whose open list is kept on a tracker ticket that the replay cannot read, and one that is a true refusal. The 0.11.1 freeze check refuses this record the same way, so it is not new with 0.12.0. Whether that record wrote the go as a second line of the same id was not checked; the made-up case assumes it did, as 0.11.1 asked.

## Made-up case, run with the 0.12.0 draft's `freeze_check.py plan.md`

The brief's header names `(a model; skill shawarma 0.11.1)`, and its freeze date is 2026-10-18. No §9 row, `unruled:` line or `authority:` clause names E2. `decisions.md`, beside the brief, ends with:

    2026-10-17 | E2 DEFAULT | a wooden spoon | as recommended
    2026-10-17 | E2 RULING | A · a wooden spoon · reco A | the human: "go"

The checker prints:

    FAIL F11 decisions.md:4: E2 is dated on or before the freeze (2026-10-18) and is in no §9 row, `unruled:` line or authority clause
    FAIL F11 decisions.md:5: E2 is dated on or before the freeze (2026-10-18) and is in no §9 row, `unruled:` line or authority clause
    FAIL (2)

Without the two E2 lines, the same brief prints `PASS`. A brief whose header names 0.12.0, with only the E2 DEFAULT line, prints one F11 line. That refusal is right under the 0.12 text.

## Where to look (freeze_check.py at 0.12.0)

- Lines 1084-1087: the F11 loop. It checks every line, whatever the record's version.
- Line 646: `SINCE`, the table of the version at which each newer check or reading starts. It holds "F9 lessons" and "F10 go", and nothing for F11.
- Lines 1050-1059: F10's reading of an older record, through `older("F10 go", ver)`. It is the model for an F11 reading.
- Lines 99-105: the docstring's "Format versions" paragraph, which names the two readings that start at 0.12. An F11 reading would be named there too.
- In check_pr.py: lines 1547-1557, M1's reading of a DEFAULT line followed by its RULING line, gated by `M1c` in `SINCE` (lines 246-250).

## Expected

For a record older than 0.12, F11 reads a DEFAULT line followed, on or before the freeze, by one RULING line of the same id in a way of its own, as M1 and F10 do. A newer record reads as now.

One choice comes with the fix. M1 and F10 give such a pair the kind DEFAULT when the RULING line took the recommendation, as in the case above. Read that way, E2 is still a default, and a default belongs on an `unruled:` line. The fix has to say whether F11 follows the 0.11 text (a go made it a ruling, so the brief may drop it) or the kind M1 and F10 give it.

## Route

A script matter. It can land between retros, with a failing test first, a patch version, a changelog line and the replay's output over the records merged since the last retro marker.

## Plan paused (2026-12-24): 1 question

Triage: not trivial (it relaxes a checker, and its worst case is a check that wrongly passes), and not settled (the choice named under Expected). Nothing is coded. Base: `d465ba9`.

Readings, each run on that base:

- The made-up case, through both checkers (`python3 -B probe.py skills/shawarma`): `freeze_check.py` prints the two F11 lines above, and `check_pr.py` prints `FAIL M1 decisions.md: E2 is in no §9 row, "whose ruling" cell, `unruled:` line or authority clause`. M1's 0.12 reading of a pair settles its kind, not whether the brief may leave it out.
- The same case with E2 named in the `authority:` clause: F11 and M1 both pass.
- The same go written as one RULING line, with no DEFAULT line before it: F11 and M1 both refuse it.
- F11 changed alone, in a scratch copy: the freeze passes and M1 still refuses the record at the pull request.
- F11 and M1 both changed, in a scratch copy: both pass. They also pass when the owner chose another option than the recommended one and the brief never names it.
- The suite, `python3 test_checks.py`: `Ran 279 tests`, `OK` with either change. On the unchanged base, one of three full runs had one failure, while two other runs shared the machine. Its output was cut, so the test is not named. The two other runs read `OK`.
- Old records in this repository (`python3 -B pairs.py`): 10 such pairs dated on or before the freeze, all in one brief (skills-cb5t, skill 0.11.0). Its `authority:` clause names them, `D1–D10`, and F11 passes.
- `replay_checkers.py --no-second-pass` over the 19 merged pull requests that have a record: 0 F11 failures on the base. 57 readings, none changed with F11 and M1 both changed.

What 0.11.1 said: SKILL.md made an explicit go a ruling. Its brief template asked the clause for "the ticket's rulings", without asking for ids. Its F11 and M1 already asked for the id in §9, an `unruled:` line or the clause.

Not read: the reported record itself, which is in another repository. So it is unknown whether it holds the pair, and whether M1 refuses it too.

### Q1 RULING: does an old record still have to name such a decision?

> **What this is about:** when you said go to a listed decision under the old method, some briefs then left that decision out. The checker refuses those old briefs. We can keep refusing them, or let them pass. Letting them pass means loosening two checks for records nobody writes any more. The recommendation is to keep refusing and close this ticket. It gives up a clean reading on one old record.

- **A (recommended). Keep the refusal, close the ticket as not a fault.** No code changes.
- **B. Let the pair pass in F11 and M1, before 0.12.** Clears the made-up case, and hides a changed decision that the brief never names.
- **C. As B, only when the ruling took the recommendation.** Run in a scratch copy: the made-up case passes both checkers, the changed decision is still refused by both, and the suite reads `Ran 279 tests`, `OK`. The best form if you want the old record to pass. It still changes M1.
- **D. Change F11 only, as the ticket asks.** The same record is then refused by M1 at the pull request.

Residue: none under A.

unruled: none

## Closed (2026-12-24): not a fault

Q1 ruled A by the owner: "keep the refusal and close the ticket". F11 and M1 stay as they are, and no code changed. A record written before 0.12 still names a ruled default by its id: in a §9 row, an `unruled:` line or the `authority:` clause.

Open tickets that name this one: skills-u6pt (F9 on a lessons file in another form) and skills-nnaq (the P11 umbrella), each as a pointer only. Nothing rests on it.

unruled: none
