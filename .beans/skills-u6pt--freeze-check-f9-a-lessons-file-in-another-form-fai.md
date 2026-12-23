---
# skills-u6pt
title: 'freeze_check F9: a lessons file in another form fails a planner who read it, and can pass one who did not'
status: todo
type: bug
tags:
    - shawarma
created_at: 2026-12-23T21:51:25Z
updated_at: 2026-12-23T21:51:25Z
---

Reported by a company project after a plan under strandic shawarma 0.12.0 (2026-12-23).

**Already known, and ruled once.** The round-13 ticket of open wording points (skills-agm2, "The lessons check, F9") holds this fault from the round-12 replay. The owner kept the check as it is on 2026-12-16: a repository with another lessons form adds a `## RETRO` line and writes new lessons as `- Lesson (<ticket>): …`. The reporting repository had not made that change. New here: the false PASS of case (b), and that no listing clears case (a). Options 1 and 2 below reverse that ruling and need the owner; option 3 does not.

**What happens.** `check()` reads the listing only as `N: - Lesson (<tag>)` lines; any other non-empty listing is UNUSABLE. With an empty listing, `lesson_lines()` reads the lessons file after its last `## RETRO` line (from the top when there is none), and `LESSON_LINE` takes a list item opening with the word Lesson or a date. Both forms are fixed in the script, while the skill leaves the file's form and the listing command to the house rules. Counting a dated item is the rule as designed (`test_f9_a_dated_line_after_the_marker_is_a_lesson`); the faults are the message and the lack of a way through. In the report, F9 counted 39 dated run-log items and none of 92 bold untagged lessons.

**Made-up case** (`build.py`: GOOD_BRIEF with `Lessons read: none`, skill 0.12.0, empty listing unless said):

- (a) `## Runs` / `- 2030-01-01 · run one · 3 commits` / `## Lessons` / `- **A sample lesson with no tag.** Its explanation.` prints `FAIL F9 --listing: empty input (0 lines) while kept.md holds 1 lesson line(s), the first at line 3; …`. Line 3 is the run-log item.
- (b) two bold untagged lessons, no dated line: `PASS`.
- (c) control, `- Lesson (soup-0): …`: FAIL empty; `PASS` listed and named.
- (d) this repository's `awk` listing prints nothing on (a).
- (e) (a) with the listing `5: - **A sample lesson with no tag.** …`: `UNUSABLE: --listing holds no ``N: - Lesson (tag): …`` line`.
- (f) (a) without `--listing`: `PASS`.
- (g) the two readers disagree: `lesson_lines()` counts a bold `- **Lesson (soup-0):** …` line, but the same line as a listing is UNUSABLE. A repository that writes lessons that way cannot pass F9 with `--listing`.

**Direction.** Both. False FAIL (a): the message names the wrong line, and no listing or header clears it (e). The only way past is to drop `--listing` (f), which turns F9 off. False PASS (b), the worse case: a planner who read nothing passes. Class of skills-q6f1 again.

**Options.**
1. The house rules declare the lesson line form and its section; F9 and the listing both use it. Skill text: waits for a retro. Risk: a declared form that matches nothing brings the false PASS back.
2. Under a `## Lessons` heading, count every top-level list item of that section only. Script only, but it changes what the owner ruled; fixes (a) and (b). Risk: a new fixed form; `## RETRO` is itself a level-2 heading, so the section ends at the first marker; the header check counts tags, so the plan must say what the header names for an untagged lesson; (e) stays UNUSABLE unless the listing parse widens too.
3. Keep the strict form; the message says the file's lessons are not `- Lesson (<tag>): …` and shows that form. Script only, low risk; leaves (b).

The report leans to 2 with the message of 3.

**Done when.**
- (b) fails, naming the form F9 looked for.
- (a) names the lessons the listing missed, not the run log, and a listing the planner can write passes it.
- (c) still passes; (e) passes, or fails naming the expected form.
- (g) passes with its listing.
- Tests: a, b, c, e, g red first; existing F9 tests pass.

**Related.**
- "a gate passes on empty input when the host repo's format differs" (skills-q6f1, completed): same class and check.
- "shawarma round 13: open wording points" (skills-agm2): no default lessons listing; option 1's text side.
- "freeze_check F11: no pre-0.12 reading" (skills-jrwt): same `SINCE` table.
