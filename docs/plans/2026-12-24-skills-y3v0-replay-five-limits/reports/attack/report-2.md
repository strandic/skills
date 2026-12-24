# Second pass: sketch2

Of F1 to F10, seven are fixed: F1, F2, F3, F6, F7 (by exit code), F9 and the F5 reproduction as I gave it. F4, F8 and F10 are fixed in part. The statement "the freeze never reads another run's folder" is still false in four shapes (G1). The new backtick-free ticket pattern introduces two regressions (G2, G3).

Scripts are in `/private/tmp/claude-502/s/307678963060/scratchpad/lane/work`, outputs in `r2/<name>.txt` there. Run them with `SKN=sketch2 python3 -B <name>.py`. New scripts are `n1.py`, `n2.py` and `n3.py`; they print base, the first sketch (`sk1`) and sketch2 (`sk2`) side by side.

Hashes of the `.py` files in base, sketch and sketch2 are unchanged, no file in those folders is newer than my start, and the repository's `git status` is as before. `ReplayLimits` and `ReplayScriptRound12` on sketch2: 60 tests, OK.

## 1. F1 to F10 re-run

- **F1 fixed** (`own3`):
  - `token.py sketch2 rc 0 written_under 0.9 repo status ''`
  - `shlex.py` and `signal.py` print the same.
  - With seven shadowing modules in the current folder (`own1`, O2): `sketch2 0  0.9 ran None`
- **F2 fixed** (`own1`): `{'merge': (False, 'M1'), 'head': (False, 'M1'), 'freeze': ('0.9', 'F11'), 'repo': (False, 'P5, P9, P14, M1')} None`. `repo` now has the 4 failures of the direct run.
- **F3 fixed** (`a3`):
  - `foxtrot: merge^1 is the head: want [639f3ce …the brief] got [639f3ce …the brief] OK freeze=PASS`
  - `merge commit after head already in main: want [639f3ce …the brief] got [639f3ce …the brief] OK freeze=PASS`
- **F4 fixed when `note.md` is there** (`a7`):
  - `design.md` with `## Plan B`, `lanes.md`, and fenced + real each give `got …/note.md`, merge `PASS`, `direct PASS | same True`.
  - Fenced only: `got None … no ticket file and no note in a plan folder found`
  - O7 (`own1`): `{'kind': 'none', 'ticket': 'soup-ab12', 'error': 'no brief and no ticket file found', …}`
  - Not fixed without `note.md`: see G4.
- **F5 fixed for the reproduction given** (`own3`): `sketch2 …soup-ab12-new …soup-ab12-new/plan.md c29140f0…`. Other shapes: see G1.
- **F6 fixed**:
  - `a3`: `named id not held, merge commit: … freeze=not read the first line names no commit held freeze_read=False`
  - `a9`: `named commit not held IDENTICAL`, `first line names no commit IDENTICAL`
- **F7 fixed** (`own2`, TIMEOUT=3): `sketch2 TIMEOUT=3 rc 0 [] … not read  not read  not read … json written True 18.4s` (base 9.3 s). Such a record now costs twice the timeout per copy.
- **F8 mostly fixed** (`a6`):
  - Suffix, upper-case ticket file: `('apart', 'SOUP-AB12', '.beans/SOUP-AB12--x.md', …)`
  - Suffix, upper-case title: `('apart', 'soup-ab12', '.beans/soup-ab12--x.md', …)`
  - ``Ticket `…` · Brief `…` ``: `('brief', 'soup-ab12', …, 'PASS', None)`
  - Still open: a brief path in another letter case, with no ticket on the line or in the title: `('none', None, None, None, 'no brief and no ticket file found')`
- **F9 fixed**:
  - `trivial skeleton form, ticket without backticks | … | trivial t-0001 P4 | trivial t-0001 P4`
  - Folder with only `note.md`: `('apart', 'soup-ab12', '…-x/note.md', …)`
  - `less salt | sk2 | apart soup-ab12 docs/plans/2026-10-18-soup-ab12-lid`
- **F10 partly fixed** (`a7`):
  - Two spaces in the heading: `got …/note.md`, PASS. Note in `plan.md`: `got …/plan.md`, PASS.
  - Still not found: a note in a subfolder, and `docs/plans/<date>-<id>-x.md`.
  - A note deleted before the head is still unheld. The new wording "no ticket file and no note in a plan folder found" is true at the merge and head, though the note exists at the freeze.

## 2. Lines re-run

- **A1** (extra): 48 cells, 0 mismatches.
- **A2**: 780 sequences, 1758 readings, 196 substituted, 0 mismatches, 73 s.
- **A3**: the script prints four DIFF lines.
  - Two are the unheld ids, now `not read` as the new statement asks (my old expected value was "none").
  - Two are unchanged from the first pass: a side branch with code forked before the brief, and a hand-rebased branch with head == merge. Both stay on the design ending, `F1, F3, F6`.
- **A4**: `Closes ticket` is now `apart`, and so is `Release 1.4, no trivial note needed`. Still a refused brief: `Plan ending: none (release)`, plus the P1-shaped sentences you listed as known.
- **A5**: leaks `[]`, stderr empty.
- **A7**: as under F4 and F10. The other cases are unchanged.
- **A8**: no-version and wrapped headers under the 0.11 checkers get `0.10` and equal the direct run. A named version gets nothing.
- **A9**: 19 of 21 identical. The two differences are the missing `readings: {}` on kind `none`, and a plan line under a heading, now `apart`.

## Findings

### High

**G1 (listed): the freeze still reads another run's folder in four shapes** (`n1.py`, N1 to N4). All give freeze `PASS` on `2026-10-01-soup-ab12-old/plan.md` with no `freeze_read`. Base does the same.
- N1: the first line names the new folder, and the branch later archives the old one. `run_folder` tests "the head still holds it", so the old folder looks like a rename.
- N2: the data has no head commit, so `now` is empty and the guard never applies.
- N4: the new folder is on main but not in the head. The **head** reading also reads the old folder, because it uses `find_folder`.
- N3: the first line names only the ticket, no brief path. The **merge** reading, which decides, reads the old folder too.
- Fix direction: when the line names a folder that exists at the merge or head, accept another folder only if git shows a rename between them. Otherwise state the limit.

### Medium

**G2 (listed, regression from base): an ordinary word pair after `ticket` is taken as the id** (`n2.py`, N8).
- `Plan ending: brief commit <sha>, ticket follow-up in soup-ab12` gives `none follow-up`, and `(ticket re-opened)` gives `none re-opened`.
- Base and the first sketch read both as brief `soup-ab12`, `PASS`.
- Fix direction: accept the bare form only when a file or folder holds that id, else go on to the title.

**G3 (listed, new wrong pairing): a three-part id without backticks is cut** (`n2.py`, N9).
- `ticket soup-pot-bb22` becomes `soup-pot`, which matches `2026-10-01-soup-pot-aa11-x`. Another ticket's brief is read: merge `PASS`, freeze `PASS`.
- Base and the first sketch gave `none`. With backticks it is right.

**G4 (listed): without `note.md`, any file with the heading is still read as the note** (`n1.py`, N6).
- The note is on a tracker and the folder holds `design.md` with `## Plan B`. Result: `trivial …/design.md`, merge `P4`. Expected: not read, and counted. Base gave `none`.

**G5 (own): with two trivial runs of one ticket, the older note is read** (`n1.py`, N5).
- Both folders hold `note.md`. The merge and the freeze both read `…-old/note.md`, merge `P4`. The first sketch did the same; base read neither.

### Low

**G6 (listed): the fence pattern differs from Markdown and from `freeze_check.unfenced`** (`n1.py`, N7).
- Fenced heading still read as a note: `~~~` fence, indented fence, four backticks around three, and a block holding a line `` ```sh ``.
- Real note lost: a line starting with inline `` ```pot.py``` `` above the note and a fenced block below it give `no ticket file and no note in a plan folder found`.
- `freeze_check.unfenced` gives the right answer in all of these. Its docstring covers them.

**G7 (own): the list names the wrong source** (`n2.py`, N10). For the body ``Closes ticket `soup-ab12`.`` with title `the lid`, or `soup-zz99: x`, the output says `its title or branch names soup-ab12`. Neither does; the body's first line does.

**G8 (own): `apart` can be paired with any Markdown file** (`n2.py`, N11). A folder with only `asks.md` and `zz.md` prints `of …-lid/asks.md`. Naming the folder would be truer.

**G9 (own): a trivial run without a commit id is no longer checked** (`n2.py`, N12). ``Trivial note on ticket `soup-ab12` `` was `trivial`, `P1, P4`; it is now `apart`. This follows your new rule, but one refusal is lost from the count.

**G10 (own): a branch pushed as it is, with another person's code between the design and the brief** (`n3.py`, M1). The freeze stays on the design ending, `F1, F3, F6`, with no note. The same history with a merge commit finds the brief.

**G11 (own): a brief frozen in one folder and copied to a second, both kept, with the line naming the copy** (`n3.py`, M2). The freeze is now `not read, no brief at the freeze commit`. Base read it, `PASS`. This is the cost of the G1 guard, and rare.

## 3. New statements

- A ticket alone on the first line is no plan ending: **holds** (`apart`).
- A folder's note only when the line says `trivial note`: **holds** (O7). `note.md` first: **holds within one folder**, not across two (G5). Fences ignored: **holds only for plain ``` fences** (G6).
- The version of one copy is never given to another: **holds** in all three shapes run: freeze only, freeze + head, merge only (`own1` O1, `n3` M4 and M5).
- An id naming a folder beats a suffix: **holds**.
- The freeze never reads another run's folder: **false** (G1).
- A ticket may stand without backticks: **holds for two-part ids**. G2 and G3 are the side effects. `ticket: soup-ab12`, with a colon, is not read.

## 4. Reference and docstrings

False or incomplete:
- "outside a fenced block", and the same in the `note_file` docstring: G6.
- "When the title or the branch leads to a plan folder or a ticket file", and the `paired` entry: a ticket on the first line, or any Markdown file of a folder, also leads there (G7, G8).
- `run_folder` docstring, "None for another run's folder": false for an archived folder or a missing head (G1).
- `frozen_at` comment, "merged earlier: the branch's start is not known": the search from the named commit can stop at another person's code (G10). The reference does not mention this.
- "Known limit: like P1, this accepts a sentence that holds the word plan or brief and a commit id": incomplete. `Release 1.4: no trivial note since <sha>` is also accepted, and P1 refuses that one (`n2.py`, N12).
- "The ticket id: the `ticket` named on the body's first line": does not say that the bare form takes any `word-word` (G2).
- "A trivial note is read the same three ways from the ticket file": it may be a folder's note.
- `apart()` docstring still says "no file of the repository holds".

Checked and true:
- "older than 0.10 cannot be asked": 0.8.0 and 0.9.0 get nothing; 0.10.0, 0.10.1 and 0.10.2 get `0.9`.
- "each reading's `command` shows the option", and "the table shows the merge reading's, which the second pass uses too".
- The unheld and missing-commit rule, the two new `error` reasons, the kind `none` sentence, and the rename limit for a trivial note.
- `names_no_version` docstring: `-I` takes nothing from the current folder.

## NOT RUN

- The real 600 s timeout (lowered to 3 s), and fetching from a remote (no network).
- The new tests against mutants of sketch2.
- Sentences in unchanged parts of the reference.
- Freeze and repo readings of the 0.11 checkers against direct runs (merge only, as before).

