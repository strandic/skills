# Attack lane report: replay_checkers.py sketch (skills-y3v0)

Every reproduction is a script in `/private/tmp/claude-502/s/307678963060/scratchpad/lane/work` (`lib.py` holds the fixtures). Run them there with `python3 -B <name>.py`. Raw output is in the `.txt` file of the same name; `own3.py` printed to the console only.

`sketch` and `base` hashes are unchanged, and the repository's `git status` is the same as at the start. The sketch's `ReplayLimits` and `ReplayScriptRound12` classes: 55 tests, OK.

**One slip of mine.** A mistyped command made an empty file `x` in the user's `$TMPDIR`, outside my folder. I checked it was new (birth time equal to my command) and deleted it. I also ended the stuck `cat` I had started.

## Lines

- **A1** (`a1.py`): 4 header forms x 6 plan days x 2 merge days = 48 cells, 0 mismatches.
  - The merge, head and freeze output lines equal the direct runs, using the option derived by hand from the dates.
  - A plan before the first release gets nothing.
  - Oracle weakness: the direct runs use the same `check_pr.py` that decides "no version". Which forms are versionless was therefore fixed by construction.
- **A2** (`a2.py`): all 780 sequences, 1758 readings, 196 substituted, 0 mismatches, 43 s. `frozen_at` was called in-process and the rule was written separately.
- **A3** (`a3.py`): expected commit read in 12 of 18 shapes.
  - OK: merge commit, main merged in, squash after main merged in, squash, rebase merge with the original head, fast-forward, plan on main, rename (line names the old or the new folder), no code commit, code in the root commit, and named id not held with head == merge (stays `not read`).
  - DIFF:
    - merge^1 is the head, and merge commit later than the real merge (F3)
    - side branch with code forked before the brief: stays on the design ending, `F1, F3, F6`
    - hand-rebased branch with head == merge: stays on the old design commit, `F1, F3, F6`
    - named id not held, with a merge commit (F6)
    - an older run of the same ticket (F5)
- **A4** (`a4.py`): 30 first lines, each with and without an id in the title. With the id in the title:
  - True runs that go `apart`: plan line under a heading, unclosed comment, `Brief: path` without backticks, 6-hex id, upper-case id, `Design ending: <sha>`. Without the id they are `none`. P1 line 1 refuses the same bodies.
  - Non-runs counted as refused briefs (`P1, P14, P12`): ``Closes ticket `soup-ab12`.``, `Release plan for 20261028`, `Plan ending: none (release)`, `A brief release, everything since abc1234.`
  - Non-run read as a trivial note: `Release 1.4, no trivial note needed` gives `UNUSABLE`.
  - Correct: filled skeleton, blank line first, comment first, CRLF, CR only, BOM, bold, non-ASCII, empty, null, `Release plan for 1.4`.
- **A5** (`a5.py`): 5 records redacted, stderr empty, leaks `[]`.
- **A6** (`a6.py`): case-only pairs and the prefix pair resolve correctly, and regex characters are harmless. Failures are F8 and F9.
- **A7** (`a7.py`): correct for one note, link beside a real note, `plan.md` beside a note, note missing at the freeze (`no ticket at the freeze commit`), and a ticket file with no `## Plan`. Failures are F4 and F10.
- **A8** (`a8.py`): with the 0.11 checkers, both the no-version and the wrapped header are read as `None` and get `0.10`. The output equals the direct run with `--written-under 0.10` and differs from the plain run. A named version gets nothing.
- **A9** (`a9.py`): 21 fixtures, 17 identical in JSON, stdout and stderr. The 4 differences:
  - nothing found: the empty `readings: {}` key is gone
  - named commit not held: `not read` becomes `PASS` (F6)
  - first line names no commit: `not read` becomes `PASS` (F6)
  - plan line under a heading: refused brief `P1, P14, P12 (7)` becomes `apart`
- **A10**: false or incomplete sentences are listed after the findings.

## Findings

### High

**F1 (own): the version probe runs code from the current folder.** `python -c` puts the current folder on `sys.path` ahead of the standard library, and `retro-workflow.js` tells the lane to run the script at each repo's root.
- Repro (`own3.py`, O2b): a replayed repository holding `shlex.py`, `signal.py` or `token.py` at its root. The sketch executes that file, and my fixture then wrote `?? shlex.py.RAN` into the repository. Base does not.
- With `token.py` the probe also fails silently: `written_under None`, where `0.9` is due.
- This breaks "writes nothing into the repository it reads".
- Fix direction: give the probe's `run` a neutral `cwd` (its record folder), or use `-I` with an explicit path insert.

**F2 (own): the second pass uses a version meant for another copy.** When only the freeze (or head) copy lacks the version, `rec["written_under"]` is still set, and `second_pass` passes it to a merge brief that names its own version.
- Repro (`own1.py`, O1): brief frozen without a version, `skill 0.11.1` added to the header later.
- `merge` runs with no option. `repo` runs with `--written-under 0.9` and gives `P5, P9, M1`; the direct run without the option also gives P14, which the replay loses.
- The table shows `0.9 (… at the plan commit)` beside a merge verdict read under 0.11.

### Medium

**F3 (listed, A3): a brief changed after the code is shown as the frozen one.** When the head is already an ancestor of the merge commit's first parent, `base..head` is empty, so `last` stays at the head.
- Repro (`a3.py`, "foxtrot" and "merge commit after head already in main"): want `639f3ce the brief`, got `3ffe4b2 §9 D2`, verdict `PASS`.

**F4 (listed, A7): the wrong Markdown file is taken as the note.** The first file by name with `## Plan` wins.
- `design.md` with `## Plan B`, `lanes.md` with `## Plan of the lanes`, or `howto.md` with the heading only in a fence each beat `note.md`. The merge reading is `P4`; the direct run on `note.md` is `PASS`. This invents refusals.
- Related (`own1.py`, O7): a brief line whose folder holds only `design.md` with `## Plan` is read as a trivial note, `P4 (4)`.

**F5 (own): the freeze can read another run's brief.** Two folders hold the same ticket id, and the first line names the new folder, which has no `plan.md` yet at the named commit.
- Repro (`own3.py`, O12): the freeze reads `2026-10-01-soup-ab12-old/plan.md`, with no `freeze_read`. Base does the same, but this is the case limit 2 is meant to fix.

**F6 (listed, A3/A9): a replacement is also read when the named commit is not held, or none is named.** Base said `not read`; the sketch gives `PASS` with `freeze_read`. The reference explains the replacement only as "an earlier ending". Either state this case or keep `not read`.

**F7 (own): one slow header crashes the whole replay.** `names_no_version` does not catch `TimeoutExpired`.
- Repro (`own2.py`, O8, with TIMEOUT lowered to 3 s): the sketch exits 3 and writes no JSON. Base exits 0 with `not read`.
- The time grows about fourfold per doubling: `skill ` x 20000 on one line takes 30 s. Reaching the real 600 s needs a line of about 500 KB (extrapolated, not run), so it is unlikely.

**F8 (listed, A6): limit 5 is only partly fixed.** All of these still give `none`:
- suffix only: title `(ab12)` with `.beans/SOUP-AB12--x.md`, and title `(AB12)` with `.beans/soup-ab12--x.md`
- ``Ticket `…` · Brief `…` `` with capitals: `names_ending` ignores case, but `find_ticket` and `find_folder` do not
- a brief path written in another case

**F9 (listed, A4/A6): runs lost or wrongly described.**
- The skeleton comment's own trivial form, `ticket t-0001` without backticks, is reported as "no file of the repository holds this trivial note" while `.beans/t-0001--x.md` holds it. With another id in the title, that other ticket is read (`UNUSABLE`).
- A pull request with no plan line whose folder holds only `note.md` is `none`, not `apart`, although its ticket is found.
- `soup-ab12: less salt` is paired with `stew-salt`, because a four-letter word beats a full id that names a folder. The pairing is old, but the new list now prints it as fact.

### Low

**F10 (listed, A7):** the "no file holds" count is false for `##  Plan` with two spaces (`check_pr.py` accepts it), a note in a subfolder, `docs/plans/<date>-<id>-x.md`, a trivial note in `plan.md`, and a note held at the freeze but deleted before the head (`own1.py`, O6).

**F11 (own):** a design ending that already has all nine headings, with sections 5 to 9 as stubs, counts as whole. The freeze shows `F3, F6` and no substitution (`own1.py`, O4).

**F12 (own):** a header naming `0.11.1` without the word `skill` is read as `0.9` when planned under 0.9 (`own3.py`, O13). This matches statement (1), but the output does not show the disagreement.

**F13 (own):** with the 0.9.0 and 0.8.0 checkers no version is passed and nothing says so. 0.10.2 works (`own3.py`, O11).

**F14 (own), speed:** 1000 docs commits before the code take 11.9 s in `frozen_at`. A 64,000-character body of unclosed `<!--` takes 5 s in `first_line`.

**Already in base:** `fix-soup-ab12-lid`, `jo_soup-ab12` and the folder `soup-ab12_x` are not paired.

## A10: sentences to correct

- Limits, "A trivial note's ticket file is chosen once, from the paths at the merge and at the head taken together": now false. It is chosen at the merge, else the head. On a rename the merge reads `PASS` and the head is `not read`; base was the reverse (`own1.py`, O5).
- "An id is compared … with letter case ignored", and the same in the `find_ticket` docstring: false for the suffix path (F8).
- "When no whole brief … is at that commit, the line names an earlier ending": false for an unheld or missing id (F6).
- "A run that was merged with no plan line is listed there too": false when no pairing is found, or the folder holds only a note (F9).
- "A trivial note that no file of the repository holds": false in the F9 and F10 cases.
- "The script writes nothing into the repository it reads": false under F1.
- "The header is read anew in each copy": true for the first pass, not for `repo` (F2).
- `frozen_at` docstring, "the last commit of the branch": it can be a commit on main made before the branch (A3, plan on main).
- The `error` list under Output omits the two new reasons, for `apart` and `unheld`.

## Existing tests whose expected value is the sketch's own output

I judged this by reading; I have no record of how the values were made.
- No checker verdict is copied: those tests compare with direct runs or with commit ids built in the fixture.
- The literal text lines are the sketch's own wording, with no other source: `listed apart, …: 1`, `  #7  its title or branch names …`, `trivial notes not read, …: 1`, and `0.11 (changelog given, at the plan commit)`.
- `test_with_no_whole_brief…` only checks that `F1` is in the verdict.
- No test covers F1 to F5, F7 or F8.

## NOT RUN

- The real 600 s timeout (too long; lowered to 3 s).
- Fetching a missing commit from a remote (no network).
- Checkers older than 0.8.0.
- A8's freeze and repo readings were not compared with direct 0.11 runs; only the merge reading was.
- A10 was not run sentence by sentence. The sentences above come from the attacks, and I did not separately execute the rest.
- Writes outside the scratch folder: I checked only the repository, `base` and `sketch`, not the whole disk.

