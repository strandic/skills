---
# skills-fvpi
title: 'check_pr P11: under a rule that runs a whole folder, 14 lines on one merged record from three causes'
status: todo
type: bug
tags:
    - shawarma
created_at: 2026-12-15T09:34:54Z
updated_at: 2026-12-15T09:34:54Z
---

Found by the checker replay of the round-12 retro. With the 0.12.0 checkers, `check_pr.py --repo` at the merge commit of pull request #13 (skills-cm2l), given the head, the merge commit and the base as the replay script passes them, prints 14 `FAIL P11` lines. The 0.11.1 checkers print the same 14. The run judged its P11 lines false and merged with them (its §5 amendment W4-R3).

§5's rules G1 and G2 run the folder `mods/shawarma-companion`. P11 then reads every file changed in that folder since the freeze commit as a change to a gate file, unless §3 names it. Seven files, two rules each, from three causes:

1. Ten lines: the contract's own five files. §3 names them by their path inside that folder (`hooks/register.tsx`, `README.md`). The fix of the ticket on a suite rule whose command names a folder (skills-4eqz, pull request #15) exempts a file §3 names only when §3 gives its path from the repository root.
2. Two lines: `hooks/model.ts`. Only another run changed it (pull request #12). That run merged after this run's freeze commit and before its run base. P11 compares the freeze commit with the head, so it reads the other run's change as this run's.
3. Two lines: `types/index.d.ts`. Only this run changed it, outside §3, under two §9 rows: W3-Db, which the owner ruled, and W3-Dd, a default. Both rows name §2. Neither names G1 or G2.

Reproduction, from the repository root, with a new scratch folder and an output, both outside the repository:

    python3 skills/shawarma/replay_checkers.py . skills/shawarma <scratch folder> <out.json> 13

Expected, cause by cause:

1. No P11 line for a file the contract names, however §3 spells its path, when the name fits one file only. A fault of the checker.
2. A choice to make: P11 leaves out what the run base brought, or the text says that a base that moved over a file a gate runs needs a §9 row. The run base is the commit the run was last rebased onto: here, the merge base of `--head` and `--base`. It is not `--base` itself. This pull request was merged by rebase, so the first parent of its merge commit, which the replay passes as `--base`, is the run's own commit before the last.
3. A question for the text first: when a §9 row changes a file under a folder that a gate runs, must the row name the gate rule? If it must, these two lines are right and the record is at fault. If not, P11 needs a rule that tells the product's files from the gate's tools.

The method says that a refusal of a record it allows becomes a red test, and that the retro's draft fixes it or narrows its scope. These lines were classified after the review of the 0.12 scripts, and the draft does not fix them. They are carried here. Causes 1 and 2 are script matters: they can land between retros, with a failing test first, a patch version, a changelog line and the replay's output over the records merged since the last retro marker. Cause 3 waits for the next retro if it needs a change of text.

## The three causes as made-up cases

Run with the 0.12.0 `check_pr.py plan.md body.md --repo repo --head <head> --base <base>`. In each case the brief's §5 rule R1 runs `python3 -m pytest tools/kitchen`, and the freeze commit holds `tools/kitchen/pot.py`, `lid.py` and `types.py`. The checker also prints a P16 NOT RUN line, and FAIL lines of P5 and P14 because the cases hold placeholder commits; they are left out here.

1. §3 names the files by their path inside the folder: `` `pot.py`, `lid.py` ``. One commit changes both. With `--head HEAD --base HEAD~1` the checker prints:

       FAIL P11 tools/kitchen/lid.py: changed since the freeze 85354349 and §5 R1 runs it; no §9 RULING row names R1
       FAIL P11 tools/kitchen/pot.py: changed since the freeze 85354349 and §5 R1 runs it; no §9 RULING row names R1

2. §3 names `tools/kitchen/pot.py`. After the freeze, another run's commit on `main` changes `tools/kitchen/lid.py`. The run's branch `work` is cut from that commit and changes only `pot.py`. With `--head work --base main` the checker prints:

       FAIL P11 tools/kitchen/lid.py: changed since the freeze 85354349 and §5 R1 runs it; no §9 RULING row names R1

3. §3 names `tools/kitchen/pot.py`. The run also changes `tools/kitchen/types.py`, under this §9 row, which names §2 and no gate rule:

       | A4 | 2026-10-18 | the human ("add the kind") | §2 | `tools/kitchen/types.py` gets a second kind | the pot grew |

   With `--head HEAD --base HEAD~1` the checker prints:

       FAIL P11 tools/kitchen/types.py: changed since the freeze 85354349 and §5 R1 runs it; no §9 RULING row names R1

## Seen on the owner's other repositories (round 12)

The round-12 replay ran the 0.12.0 checkers over the merged records of four other repositories. There P11 refuses 13 records, and the method allows all 13. P11 is the rule that asks for a §9 ruling row before a run changes a gate rule or a file that a gate command runs. The 0.11.1 checkers refuse as many records by P11 in each repository, so this is not new with 0.12.0. The counts below come from that replay. They were not run again here.

The 13 records split four ways:

1. **Short forms in §3: 7 records** (only when the checker is given the repository, with `--repo`). A gate command names a folder, so P11 refuses each changed file under it unless §3 gives the file's full path. These 7 records hold 64 such files. For 62 of them, §3 names the file in a form P11 does not expand:
   - 29 in a brace list, such as `tools/kitchen/{pot,lid}.py`;
   - 27 under a star form, such as `tools/kitchen/*.py`;
   - 5 under a folder written with a closing slash, such as `tools/kitchen/`;
   - 1 as the second name in a §3 cell. P11 reads it under the folder of the cell's first name, which is not where the file is.

   The other 2 files are test files in a folder that the brief's tests section names. Whether P11 is wrong on these 2 was not checked: it already exempts a test file whose diff only adds lines, and the count does not say whether these 2 only added lines.
2. **A default row adopted later by a ruling: 2 records** (with and without `--repo`). The run first wrote a gate change as a §9 row marked default. A ruling row appended later adopted it. P11 reads each default row alone. §9 is append-only, so the record cannot be repaired.
3. **Housekeeping files: 3 records** (with `--repo` only). 7 housekeeping files under a folder that a gate command runs, such as a readme, a change log or a version file. There, every change to a package updates them. The method's text counts housekeeping as something to log, not as a gate change. These records also changed 2 files that §3 names in a brace list, as in group 1.
4. **One script for several rules: 1 record** (with `--repo` only). Three gate rules run the same script. A ruled change to it names one rule; P11 judges the whole file and asks for a ruling row on the other two.

The short forms of group 1 and group 2 are faults of the checker, and this ticket holds them. Groups 3 and 4 are questions for the text first: does a row that changes such a file need to name the gate rule? They go to the ticket "shawarma round 13: open wording points and questions left by round 12", not here. Group 3 is close to cause 3 above.

### Made-up cases, run with the 0.12.0 draft's `check_pr.py`

The command: `check_pr.py plan.md body.md --repo repo --head HEAD --base HEAD~1`. The case's repository has two commits: the freeze commit, then one commit that changes `tools/kitchen/pot.py` and `tools/kitchen/lid.py`. The checker also prints lines of two other rules, because the case's commit ids are placeholders: P5 (the re-run of the pasted command that lists the unreviewed commits) and P14 (the head that the readings name). They are not part of the case.

Short forms (group 1). The brief's §5 rule R1 runs `python3 -m pytest tools/kitchen`. Its §3 row names the two files in one of three ways: `tools/kitchen/{pot,lid}.py`, `tools/kitchen/*.py` or `tools/kitchen/`. Each of the three prints:

    FAIL P11 tools/kitchen/lid.py: changed since the freeze 8ae742a7 and §5 R1 runs it; no §9 RULING row names R1
    FAIL P11 tools/kitchen/pot.py: changed since the freeze 8ae742a7 and §5 R1 runs it; no §9 RULING row names R1

With the full paths, `` `tools/kitchen/pot.py`, `tools/kitchen/lid.py` ``, the checker prints no P11 line.

Expected: P11 expands §3's brace lists, star forms and folder names against the files of the commit before it compares. A file that one of them names is the contract's own change.

A default row adopted later (group 2). This case needs no repository: `check_pr.py plan.md body.md`. The brief's §9 holds these two rows:

    | D2 | 2026-10-18 | default | §5 R1 | `python3 tools/gate_lid.py` → `python3 tools/gate_lid.py --deep` | the pot grew |
    | A5 | 2026-10-19 | the human ("keep D2") | §5 R1 | adopts D2: `python3 tools/gate_lid.py --deep` | the pot grew |

The checker prints:

    FAIL P11 brief line 87: default row 'D2' changes §5 R1 ('`python3 tools/gate_lid.py` → `python3 tools/gate_lid.py --d'); a gate change is a RULING

Expected: a default row that changes a gate rule passes when a later ruling row names both that row's id and the rule.

The second name in a cell (group 1, 1 file) was not built as a case.
