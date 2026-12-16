# Plans — house rules

This folder holds one brief per ticket, at
`docs/plans/<date>-<ticket>-<name>/plan.md`. A ticket is a bean in `.beans/`.
Planning tools that read house rules read this file before any branch. Where a
rule here differs from the tool's default, the rule here wins.

`docs/plans/primer-evals/<feature>/` is the home of seven-steps-primer runs, not
of shawarma briefs.

## This repository is public

Everything committed here is published. Nothing from a private or company
project enters this repository: no names, ticket ids, commit ids, paths or
quoted text. Fixtures and examples use made-up names.

Every commit and push runs leakscan through the hooks described in
`scripts/leakscan.md`. A pull request body is not a commit: scan its draft with
`node scripts/leakscan.mjs --files <draft>` before posting it.

No record names a home directory. Write `$HOME`, a path from the repository
root, or the command's name, never an absolute path under a home folder.

## The run base

Run `git fetch origin` first. The run base is the commit that `origin/main`
then names. Write its id in the ticket's run note, the `## Run (<date>)`
section that a run adds to its ticket. Cut the branch and the
worktree from that commit, never from the local `main`, which another session
may have moved:
`git worktree add .worktrees/<name> -b <branch> <base id>`. Diff against that
commit, and give it to the checker:
`python3 skills/shawarma/check_pr.py … --base <base id>`.

## Suites

The full suite is these commands, each run by name from the repository root:

- `python3 skills/shawarma/test_checks.py`
- `node --test scripts/test/*.test.mjs`
- `CLAUDE_CONFIG_DIR=$HOME/.claude-personal $HOME/.local/bin/claude plugin test mods/shawarma-companion`
  (the shell's `claude` may be a function that refuses: this line calls the
  binary)

A test that compares clock times can fail on a busy machine. Before calling
such a failure a failure, run the test again alone and record both readings.
A failure that passes alone is still named in the pull request's Verification,
with the open ticket that owns it. File that ticket when none exists. Whether the
run may go on past it is clause 8 of `skills/shawarma/asks.md`: it may when the
same failure is read on the run base and cited with its open ticket. Otherwise
the owner decides.

## Tickets

A plan ending is written on the ticket under `## Plan (<date>)`, a trivial
one under `## Plan (<date>, trivial)`. Write the note before the freeze check,
which reads it:
`python3 skills/shawarma/freeze_check.py <brief> --repo <the tree that holds the brief> --ticket <the ticket file> --listing <file>`.
`<file>` is the output of the lessons listing below, saved to a file.
Then add the check's PASS line to the note.

Before filing a ticket for a finding, search the open ones for the file and
the symbol, and paste the command with its output:
`beans list --no-status completed --no-status scrapped -S '"<file name>" OR "<symbol>"'`.
A match is cited, not filed again. A pull request that fixes a ticket closes it.

## Changes to a skill's scripts

A change under `skills/<skill>/` between two retros ships with a failing test
first, a patch version and a changelog line, in the same pull request. A retro
ships a minor version. The text of a skill changes only at its retro.

A change to a rule of `check_pr.py` or `freeze_check.py` also ships the output
of `replay_checkers.py` over every pull request merged since the last
`## RETRO` line of `docs/plans/lessons.md`, pasted in the pull request:
`python3 skills/shawarma/replay_checkers.py . skills/shawarma <scratch folder> <out.json> <pull request numbers>`.
The scratch folder is new or empty. It and the output lie outside the
repository, and the output lies outside the scratch folder
(`skills/shawarma/replay_checkers.md`).

## Lane reports

`reports/` means `docs/plans/<plan>/reports/`. It holds what the plan and
review lanes produce: their written reports, their probe scripts, the output
of those scripts, and the suite and gate readings.

The written reports are committed: every `.md` file under `reports/`. They
record what a lane looked for and what it found, so that a later reader can
see why a decision was made. Everything else under `reports/` is in
`.gitignore` and stays local.

A written report may name a file that stays local. So the brief and the PR's
Verification quote each reading's command and counts inline, never a path
alone.

A plan's output goes under `reports/` and nowhere else. A folder such as
`readings/` beside the brief would be committed in full. What stays beside the
brief is the plan's own material: the code sketch, the gate scripts and their
fixtures, and the spike record.

## Lessons and retros

Lessons go in `docs/plans/lessons.md`, one line per lesson:
`- Lesson (<ticket>): <date> #<PR> …`. The lessons since the last retro marker
(a brief pastes this in its header, after `Lessons read:`):
`awk '/^## RETRO/{n=NR} {l[NR]=$0} END{for(i=n+1;i<=NR;i++) if(l[i]~/^- Lesson \(/) print i": "l[i]}' docs/plans/lessons.md`.
After an append, run the listing: a count that did not grow means the new line
is in another form. A retro adds a `## RETRO <date> (round <n>)` line as its
marker. A list item of the marker's own summary never opens with a date or
with the word Lesson: the freeze check would count it as a lesson.

Retros of the skills are held in the host project that uses them, not here. A
retro may read this repository's records: briefs, trivial notes, lane reports,
lessons, beans and pull request bodies. What a retro of a private project
writes back here is limited to what its own house rules let leave it.

The open-ticket query for a retro:
`beans list --no-status completed --no-status scrapped`.
