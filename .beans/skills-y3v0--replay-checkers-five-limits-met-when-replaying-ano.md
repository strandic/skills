---
# skills-y3v0
title: 'replay_checkers: five limits met when replaying another host''s records'
status: in-progress
type: bug
priority: normal
tags:
    - shawarma
created_at: 2026-12-16T21:24:30Z
updated_at: 2026-12-24T11:37:03Z
---

Found by the round-12 retro (skill 0.12.0). The retro replayed the 0.12.0 checkers over the merged pull requests of four of the owner's other repositories, with the 0.12.0 draft's `replay_checkers.py`. The replay met five limits of that script. The counts below come from that replay and were not run again here. Each made-up case below was run with the 0.12.0 draft's script:

    replay_checkers.py repo <skill dir> <scratch dir> <out.json> <numbers> --pr-data prs.json --no-second-pass

The `--pr-data` file holds the made-up pull requests. The tickets, folders and branches (`soup-…`) are made up.

None of the five is new with 0.12.0. Limit 1 gets worse with it for a run that is open when the plugin is updated (see limit 1). Limits 1 and 2 make the replay refuse records the method allows. Limit 3 makes it read pull requests that are not runs as briefs, and refuse them. Limits 4 and 5 make it skip records, so their readings are missing, not wrong.

## 1. A brief that names no version is read under the current rules

The script passes `--written-under` only for a trivial note. For a brief it passes nothing (replay_checkers.md: "The script passes nothing for a brief"). A brief whose header gives the checker no version is then read as the checker's own version, so rules younger than the record apply to it.

Count. Of 117 briefs there, the 0.11.1 header pattern reads no version from 10. In 7 of them the version stands across a line break; 0.12.0's header fix reads those. 3 are left: 2 name no version, and 1 names an older version without the word `skill`. Among the older briefs whose version is not read, the replay counts these refusals: M1, the form of the decision log's lines (8 records); P3, the labels and reasons of the body's rows (5); P12, the reading of each gate rule (7); P13, the form of a ticketed finding (8); P14, the head the readings were taken on (1); P15, more failures at the head than at the base (1); F12, a gate rule that pins a test count (2). These figures come from the draft before the header fix, and include the 5 older wrapped briefs. How they split between those 5 and the other 3 was not counted. What the checkers say of the 5 once the fix reads their version was not run.

The same holds for a run in flight when the plugin is updated. A brief written under 0.11 whose header names no version passes 0.11.1, which reads it as 0.11. It fails 0.12.0, which reads it as 0.12. On 2026-12-16 the owner ruled to handle this by hand for 0.12.0: before a plugin update, each open run's header is checked, and a run whose version is not read is merged first or checked with `--written-under`. Another option was offered with that ruling and not chosen for 0.12.0: the freeze check would refuse a new brief whose version it cannot read, and the replay would read an old brief under the release in force at its plan commit (the fix proposed below). It stays open, as a question on the ticket "shawarma round 13: open wording points and questions left by round 12". Until it is settled, the same check by hand is needed at each plugin update.

Made-up case. A brief in the 0.11 form, with a header that names no version (`planned 2026-10-18 at base …`). Its `decisions.md` lines carry no `clause` or `risk` field, and a `style` decline in its body has no before and after readings. The replay prints `P3, M1 (4)` at the merge, among them:

    FAIL M1 decisions.md:1: Q1 RULING carries no `clause <n>` (each clause of asks.md that applies, `-` when only a step names the ruling)

`check_pr.py plan.md body.md --written-under 0.11` on the same record prints `PASS`.

Proposed fix (not ruled; see the round-13 ticket): for a brief whose header gives no version, the replay passes the release in force at its plan commit, as it already does for a trivial note, and says so in its output.

## 2. A first line that names an earlier plan ending

The script takes the first commit id on the body's first line as the freeze commit (replay_checkers.md, "The freeze commit"). When that line names an earlier plan ending, such as a design or questions ending, the freeze check reads the wrong commit.

Count: 1 record, refused at the freeze by F1 (the nine numbered sections exist), F5 (each row of §2's partition table fills its last column), F6 (the review lanes' cells hold their fixed text) and F10 (the form of the open-decision lines). The brief passes when it is read at the commit where it was actually frozen.

Made-up case. The branch holds `plan(soup-mn12): design ending` (a brief with sections 1 to 4 only), then `plan(soup-mn12): the brief`, then the code commit. The first line names the design ending's commit. The replay prints `F1, F3, F6 (7)` at the freeze; F3 checks that each reading not run is named in a lane cell. Among the lines:

    FAIL F1 §5: section `## 5.` missing

`freeze_check.py` on the brief at the second commit prints `PASS`. When the earlier ending holds no numbered section at all, the freeze reading is `UNUSABLE` instead.

Fix: the replay reads the brief at the last commit that changed it before the first code commit, and prints which commit it read when that is not the one the first line names.

## 3. A pull request that is not a run, paired with a run's folder

When the body's first line names no plan ending, the script looks for a ticket id in the title or the branch name, and pairs the pull request with any plan folder that holds that id.

Count: 3 pull requests that are not runs, such as a release. The replay read each as a brief, and P1 (the body's first line links the plan ending, and its sections are in order) refused it. One refusal each under P9 (a plan commit before any code commit), P12, P14 and M1 comes from them too. The first version of the replay script, which the retro ran before the 0.12.0 draft's version, paired 11 such pull requests.

Made-up case. A pull request titled `release 1.4 (soup-ab12 and two more)`, with the body `Release 1.4.` and no plan line. The replay reads it as a brief of `soup-ab12` and prints `P1, P14, P12 (7)` at the merge, among them:

    FAIL P1 line 1: first line does not link the plan ending (brief/plan + commit)

Fix: a pull request whose first line names no plan ending is listed apart, as paired by its title or branch, with the pairing shown, and is not counted as a refused brief.

## 4. Trivial notes kept where the replay does not look

The script finds a trivial note only as a ticket file in the repository (`<id>--<name>.md` or `<id>.md`). retro.md says that each checker runs over every trivial note merged since the last two markers.

Count: 29 trivial runs not read. Those notes are kept as a file in a plan folder or on a tracker ticket. No rule fires, because the notes are not read. The checkers' effect on those runs is not measured.

Made-up case. The trivial note is `docs/plans/2026-10-21-soup-ef56-salt/note.md`, and the first line reads ``Plan ending: [trivial note f9547d5](…) · ticket `soup-ef56` · brief: none (triaged trivial)``. The replay prints kind `none` and `[no brief and no ticket file found]`.

Fix: the replay also reads a trivial note from the plan folder that holds the ticket id, and reports a note that lives only on a tracker as not read, with its count.

## 5. Ids paired with their letter case

The script reads a ticket id from a title or branch in lower case only, and compares it with folder names with letter case kept.

Count: 1 plan folder. Its pull request was merged with no plan line. Its branch names the id in lower case and its folder in upper case, so the replay did not find the folder. No rule fires. Read by hand, both checker versions call that record unusable, so the record is at fault too.

Made-up case. The folder is `docs/plans/2026-10-20-SOUP-CD34-pan`, the branch `soup-cd34-pan`, and the body has no plan line. The replay prints kind `none` and `[no brief and no ticket file found]`.

Fix: compare ticket ids with folder and file names without letter case.

## Route

A script matter. It can land between retros, with a failing test first, a patch version, a changelog line and the replay's output over the records merged since the last retro marker.


## Plan (2026-12-24)

Plan paused: 2 questions. Triage: not trivial (five changes). The spike is done; no brief is frozen. The sketch, with its tests and the reference, is `docs/plans/2026-12-24-skills-y3v0-replay-five-limits/sketch.patch`, on base `d465ba9`. The attack lane's two reports are in `reports/attack/` beside it.

Readings, all on the final sketch unless said otherwise:

- `test_checks.py`, run by class in parallel parts: ran 295, failed 0 (base: 279). 16 tests are new. With the sketch out and the tests in, 11 of the 16 are red.
- 29 mutants of the sketch: each turns at least one new test red. Two survived a first run and were read again after a test and a mutant were corrected.
- `replay_checkers.py` over 26 merged pull requests of this repository, base against sketch: 2 change. #3 (its brief names no version) is read under 0.7: 18 refusal lines at the merge become 12. #25 (it only closes a ticket) is listed apart instead of refused with 19 lines.
- `node --test scripts/test/*.test.mjs`: 684 tests, 682 pass, 0 fail, on the first sketch; the later edits touch only the replay script, its reference and `test_checks.py`. The companion's tests: NOT RUN (the change touches no file of it).
- Limits 4 and 5 were found in repositories this session does not read: their fixes ran on made-up cases only.

**Q1, limit 1.** The ticket marks the fix "not ruled", and on 2026-12-16 the owner chose the check by hand for 0.12.0. A: the replay passes the release in force on the brief's plan date when the header gives no version (#3: 12 lines). B: leave it by hand (#3: 18 lines). Recommended: A.

**Q2, limit 2.** The ticket's fix reads the last commit that changed the brief before the first code commit. Over the 14 merged briefs here that name a freeze commit, it reads another commit for 5 (#4, #10, #17, #18, #22). For #4, #17 and #22 that commit already holds changes made during the run, and #22 goes from PASS to a false F10. A: do so only when the commit named holds no whole brief (0 of 14 change; the ticket's made-up case passes). B: the ticket's rule. C: no change. Recommended: A.

unruled: D1 a pull request with no plan line is listed apart and read by no checker — default yes
unruled: D2 two rare cases of the wrong or no frozen brief stay, stated in the reference — default yes
unruled: D3 the new output names `apart`, `paired`, `unheld`, `freeze_read` — default yes
