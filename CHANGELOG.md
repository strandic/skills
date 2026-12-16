# Changelog

All notable changes to the `strandic` plugin. The version is the one in
`.claude-plugin/plugin.json`. Marketplace users only get changes when it goes up.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Each
shawarma minor version is one retro round. The full rulings for each round are in the
bigbrain vault under `docs/retros/`.

## [Unreleased]

## [0.12.0] - 2026-12-16

Retro round 12. The method now says when a session waits for its owner, when it goes on and lists what it decided, and when it only logs it. The plan path reads about 2,200 more tokens (29%) and the run path about 2,500 (32%). The owner ruled that growth.

### Added
- `skills/shawarma/asks.md`: one list that sorts each decision of a plan or a run. Fourteen numbered clauses say when a decision waits for the human (a RULING). A second list says when the session goes on as it recommends and lists the decision at the top of its next report (a DEFAULT). Everything else is logged and never asked. When more than five decisions are listed and unanswered, the session stops and reports them. `plan` reads the file once a ticket is not trivial, and `run` reads it.
- `skills/shawarma/replay_checkers.py` replays `check_pr.py` and `freeze_check.py` over merged pull requests, in place of an agent that copied records by hand. It reads each record three ways: `check_pr.py` with the plan folder at the merge commit, which decides; at the pull request head, shown beside it; and `freeze_check.py` at the freeze commit. A second pass runs the rules that need the repository, in a clone at each merge commit. It copies regular files only and writes nothing into the repository it reads. Its scratch folder must be empty or its own, and it deletes only what it made. It refuses the folders that could damage what it reads. Among them: a bare repository, a folder inside a work tree, a scratch folder or an output inside the repository, the skill folder, the repository's git folder or any folder named `.git`, a repository, its git folder or the skill folder inside the scratch folder, a link in place of one of its own folders, an output inside the scratch folder, an output that is a folder, and a path it cannot reach or write. One form prints only rule ids and counts. The reference lists the refusals, under its exit codes: `skills/shawarma/replay_checkers.md`.
- `freeze_check.py --lessons FILE`, and a new reading of F9 on records written under 0.12: when the listing of lessons is empty while the lessons file holds a lesson line after its last `## RETRO` line, F9 fails, even when the brief says `Lessons read: none`. A lesson line is a list item, at any depth, that opens with the word Lesson or with a date. A line of the marker's own summary that opens that way counts as one; a line inside a fenced block does not, and a fenced `## RETRO` line is not the marker. A fence that nothing closes fences nothing. Without the option, the file read is `lessons.md` in the folder that holds the brief's folder.
- `check_pr.py --tickets FOLDER` names the tickets folder that P14 reads. The default is `.beans`.
- `scripts/size_paths.py` counts a sixth load path, `trivial`, and counts `asks.md` on the plan and run paths.

### Changed
- Shawarma text (round 12), asking: a message that asks opens with its asks; each ask ends on the recommendation and what it gives up; before asking, the session runs every check it can run in minutes and offers the obvious options; `unexecuted` needs the reason no quick check can read it. What waits is the list in `asks.md`; it replaces the one-sentence list of 0.11. Silence, a bare `go` or any answer that takes the recommendation leaves a DEFAULT a DEFAULT. An answer that changes it is a RULING under a new id that carries `reverses <id>`. On a trivial ticket, the ticket's questions are RULINGs and the rest of what it decides are DEFAULTs. At a questions ending the plan asks only what `asks.md` sorts as a wait, and an item asked as a RULING stays one whatever the answer. After the first question of a design interview, only such questions are asked; the rest are listed in the outcome. A `decisions.md` DEFAULT line carries `risk low|medium|high`; a RULING line carries `clause <n>` for each clause of `asks.md` that applies, or `clause -`.
- Shawarma text (round 12), review of a fix: `lanes.md` has a row for the fix-review lane. The lane re-runs every earlier reproduction of the run on the fix commit. It lists every call site and entry path that reaches a changed line, each with one executed attack or `NOT RUN (why)`. It names each environment the brief's live-data run names, run or `NOT RUN (why)`. A finding on wording alone that names no input does not reopen review; in a comment or docstring it is fixed by naming the symbol or test that holds the rule. A third or later review round is listed, not asked.
- Shawarma text (round 12), run: the run base is a fetched remote commit, named in the ticket's run note. The full suite is each suite command the house rules list, run by name. A failure already on the run base is named in Verification with the open ticket that owns it; skipping a hook or a whole check because of it still waits for the owner. A TICKET row follows a search of the open tickets, its command pasted; one on a line the change adds is sorted by `asks.md` and never only logged. `check_pr.py` runs on the records before each stop message. A later commit that touches only the plans folder and the tickets no longer voids the gate readings, unless a gate command reads the file. A finding is declined as `style` only with its reproduction pasted before and after, equal, or with the words `names no input`.
- Shawarma text (round 12), triage and retro: a reading called red names the test and reads it failing. A timing bound takes its margin from readings under load. A lesson is adopted, dropped, or carried once with a case dated since the last marker. In a retro, a proposition that changes a numbered ruling, a gate or a registered measure waits for the owner, and so does the growth of the load paths, ruled once for the slate; the other propositions are listed. The retro counts waits by clause, and each DEFAULT that a later RULING reverses. It reports six load paths. At install, the house rules of every repository that runs the method are searched for what the release removes. A checker rule added or changed ships with the replay's output over every record merged since the last marker. The skill's text changes only at a retro; its scripts may be fixed between two. The share of recommendations followed counts each answer once. The freeze command names `--ticket`, and the plan note is written on the ticket before it runs.
- `check_pr.py`, on records written under 0.12: M1 requires `clause <n>` (1 to 14, the clauses of `asks.md`) or `clause -` on each RULING line and `risk low|medium|high` on each DEFAULT line; a RULING line under the id of a DEFAULT fails and says to take a new id with `reverses <id>`; P3 refuses a `style` decline unless it holds the words `names no input`, or the words `before` and `after` with two pasted readings. With `--repo`, the check before the pull request opens, a §9 row that still reads `pending` fails P4: a ruling was asked and never recorded. A record with no version in its header reads as 0.12.
- `check_pr.py` P14, on every record: a reading taken on an earlier commit is not stale when the repository holds that commit and every path changed since is a ticket file, or a Markdown file under the plans folder, that no gate command names. Each must be a regular file: a link or a submodule entry voids the reading. A command names a path by the path itself, a folder above it (a bare name such as `pytest docs` too), a glob, or the value of an option or a variable. Any other file under the plans folder still voids the reading, because the checker cannot tell what a gate reads. The exemption holds only when `--repo` is the top folder of a work tree.
- `check_pr.py` P4: when a RULING asked at a stop is refused because §9 does not hold it yet, the message says how to record it: a §9 row whose "whose ruling" cell reads `pending`.
- The retro script's replay lane runs `replay_checkers.py`. The merge reading is the record's verdict. The head reading and the second pass's reading are reported beside it.

### Fixed
- `check_pr.py` M1 refused a record written under 0.11 in which an explicit `go` to a DEFAULT was recorded, as the method then required, by a RULING line under the same id. Such a pair now reads as one decision on records written before 0.12 (ticket skills-q44n): a default when the ruling took the recommendation, a ruling when it chose another option. A third line of the id still fails.
- `freeze_check.py` F10 refused the same shape at the freeze. On a record written before 0.12, an id whose first line in `decisions.md` is a DEFAULT is a default when the RULING line that follows took the recommendation.
- `check_pr.py` P14 called a lane reading stale when only the lane's report or a ticket was committed after it (ticket skills-0oya).
- `check_pr.py` M1 refused the id of an ask made during a run, which a §9 row names in its "whose ruling" cell, although P4 accepts it (ticket skills-czn6). The line must be of the row's kind: a RULING line for a ruling row, a DEFAULT line for a row marked `default`.
- `check_pr.py` and `freeze_check.py` read no version from a brief's header that wraps between the word `skill` and the number, so a brief written under an earlier version was read under the current one. Such a header is now read in the brief's own form: `(<model>; skill` on one line, `… 0.11.1)` on the next. The word comes right after the parenthesis's first semicolon, and the parenthesis closes right after the number.

## [0.11.1] - 2026-12-01

Script fix between retros: a failing test first and a patch version, per the owner's 2026-11-11 ruling. No skill text changed.

### Fixed
- `check_pr.py` P11 no longer fails a `default` §9 row that records a move of the run base when a §5 rule names the old base commit. A span that is only a commit id (7 to 40 lowercase hex characters, with a digit and a letter a–f) now counts only when the row's section or was → now cell names the rule. A rule's checksum quoted the same way is not caught (ticket skills-o7im).

## [0.11.0] - 2026-11-20

### Added
- `scripts/leakscan.mjs` refuses a commit or a push that holds a term from a private list kept outside the repository. It reads added lines, file paths, commit messages and identities, and it can also scan the files as they are and the whole history. `scripts/hooks/` holds the three git hooks that call it. Reference: `scripts/leakscan.md`.

### Changed
- Shawarma text (round 11): a test-suite gate rule reads `failed: 0` and a ran count at or above N, the ran count on the sketch tree pasted in §5, and is exempt from the floor-and-margin form; a trivial go cites run step 3's full suite and lint readings; a TICKET row names another ticket and opens with `file:line`; each review round after the second is a RULING that gives the earlier rounds' counts; a later commit or rebase re-runs the gate and check_pr and pastes a `git range-diff` (a `git diff` from the old head when there was no rebase), each hunk reviewed or its commit left under Unreviewed; an ask letters its options; a RULING line in `decisions.md` opens its decision with the letter chosen and carries `reco <letter>` and, when it undoes a ruling, `reverses <id>`, which the retro reads; an explicit answer to a DEFAULT, `go` included, makes it a RULING.
- The retro script lists runs from `plan(<ticket>)` commits on every branch and every PR, each marked merged, open or abandoned; it lists merged PRs that no plan or trivial note covers, as `bump` or `other`; it splits the runs between its two auditors by one date rule; it takes row counts from `check_pr.py --counts`. The lessons file is context, never the run list. Its checker replay passes `--written-under` with the skill version in force at the merge for a trivial note, so an older note reads the newer rules as not applicable.
- `check_pr.py` checks more, on records written under 0.11 or later. P11: a `default` §9 row may not change a gate rule, and a file a gate command runs that changed since the freeze needs a RULING (a file §3 names is the planned change and is not diffed; added tests are not a change). P12: every gate rule has a Verification row that reads PASS, the rule's own dry-run value, or a value that meets the rule's comparisons (`ran 44` against `ran ≥ 40`); any other reading needs a RULING that quotes it. P13: a TICKET row opens with `file:line` and names another ticket. P14: Verification names the head it was read on, and it must be the PR head. P15: a new failure at the head needs a Findings row that names it. P16: a change to `decisions.md` or §9 after the merge fails. M1 needs each RULING line's decision to open with the letter chosen and to carry `reco <letter>` (`-` for none), checks that `reverses <id>` names an earlier line, and checks that each run-time id has a Decisions row with the same label. New options: `--counts` and `--merged`.
- `check_pr.py` id grammar: `X1 to Xn` is a range in the brief's `authority:` clause; a trivial note's ticket id comes from its `# <id> <title>` first line; an id that starts a line of the note counts as known; `## Plan (<date>, trivial)` and `## Plan (<date>): trivial` headings parse; of two `## Plan` notes, the latest is read.
- `freeze_check.py`: F12 a test-suite gate rule uses a floor (`ran ≥ n`), not an exact count; F13 the words "before merge" outside §5 fail (pasted lessons, fenced blocks and verbatim quotes are not read); F11 reads `DF1 to DF6` in the authority clause as a range.

### Removed
- `check_pr.py --asks`, its checks A0, A2 and A3, and the Ask convention they read. The retro script no longer reads a stop with no `## Ask` heading as a correction.

## [0.10.2] - 2026-11-12

Script fixes between retros, and one new script. The owner ruled on 2026-11-11 that the skill's
scripts may be fixed between retros, with a failing test first and a patch version. The skill's
text still changes only at a retro, and none changed here.

### Added
- `scripts/runmeter.mjs` reads Claude Code's session transcripts and prints, per session, each lane's model, effort, minutes and tokens, and the owner's turns. With `--prs` it adds the minutes from open to merge. With `--prompts` it writes each lane's prompt to a new folder outside any git repository. With `--labels` it names each session by the first two words of the command that opened it. Reference: `scripts/runmeter.md`.
- `freeze_check.py --ticket FILE`: F10 also reads the plan ending's `unruled:` lines on the ticket, a ruling asked on the ticket counts for the brief's lines, and F11 knows the ticket's ids. When F10 found no `unruled:` line to read it prints `F10 not checked`, so PASS no longer covers a check that read nothing.

### Changed
- The retro's two proposers have no quota: proposing nothing is a valid result. A proposer that returns nothing at all stops the retro, and so does a consolidator that returns no proposition for what was proposed. With nothing proposed, the retro ends after the consolidation.
- The retro's replay records a crashed checker as `CRASH`, runs `freeze_check.py` again with `--ticket` when F10 was not checked, and its prompt states the limits its redaction check enforces.
- README: who writes the code, the size rule, what a plan ending lists, what has been measured, the run meter.

### Fixed
- `freeze_check.py` crashed on a brief with no §3, §5 or §7. F1 now reports the missing section.
- `check_pr.py` P5 crashed on a pasted `git log` command with an unbalanced quote. It now fails P5 and re-runs nothing, as it does for a command that holds a NUL byte. The re-run no longer waits on the checker's own input, and a head that holds a backslash fails P5 instead of raising an error.
- A checker that crashes prints a `CRASH` line and exits 3. It used to exit 1, FAIL's code. A missing `git` or a file that cannot be opened is unusable input (exit 2). Output no longer fails on a console that is not UTF-8.
- `scripts/size_paths.py` deleted whatever folder it was given as output. It now replaces only a new or empty folder, or its own earlier output with nothing added, and reads the whole skill before it replaces anything.
- The retro script built paths with a double slash when a folder was given with a trailing or doubled slash, and its own redaction check then dropped the replay.
- `test_f8_a_rule_read_on_sub_items` built its fixture with a replace that matched nothing. The unsafe-option test of P5 wrote to a path outside its temporary folder.
- `marketplace.json` still named 0.9.0 after v0.10.0 and v0.10.1, which left one test red on `main`.

## [0.10.1] - 2026-11-09

### Fixed
- Retro checker replay: with extra repos read, a host record must be `#<PR number>`; a ticket-shaped host record is refused, since the repo label is the agent's own claim and could carry another repo's id.

## [0.10.0] - 2026-11-09

shawarma round 10.

### Added
- `check_pr --asks` counts an ask once per heading; a plan or PR stop with no matching ask reads `UNPARSED`; one answer form.
- `check_pr` P9: a code commit with no plan commit among its ancestors fails (the trivial path's note precedes its code).
- `check_pr` P10: a disclosed known limit with no ticket fails. `freeze_check` F11: a decision dated before the freeze needs its brief row.
- `freeze_check` F10 fails a RULING left on an `unruled:` line; M1 fails a RULING answered only by the run command.
- `--written-under X.Y`: a check newer than a record's format reads `not applicable`.
- The retro workflow builds its inputs by command, stops on a null checker replay or an undisposed item, and replays at the PR head.

### Changed
- A claim of what a user sees, or a command handed to the human, needs its reading like a number does.
- An option or change added while relaying the human's answer is a new DEFAULT, recorded as relayed.
- The state marker names the wait at a stop and is deleted when the work ends, not at every stop.
- A gate rule prints graded/expected and reads cannot-run below it; an empty input a checker requires fails.
- `style` declines need a reproduction showing no behaviour difference; a ticket on the PR's own new lines is a DEFAULT at the gate.
- The attack lane flags a test's expected value that is not independent of the sketch. Ranges with markup on each end expand fully.

### Removed
- The skill-repo porcelain check (the checkers no longer write bytecode) and the review-commit author rule.

## [0.9.0] - 2026-11-02

shawarma round 9.

### Added
- `check_pr.py <ticket> <body>` reads a trivial run's ticket note: P4 takes ids from its `unruled:` lines; rules that need §9 read `not applicable (trivial)`.
- One id grammar, written in `check_pr.py`'s docstring with a test per form; wave ranges such as `W9-R1–R6` expand fully.
- A mirror check between `decisions.md` and §9 plus the `unruled:` ids; a base reading must name its SHA; a §5 gate id may not also be a §9 id.
- `check_pr --asks`: the `plan-ending` kind, `**<id>**` question lines, `UNPARSED:` lines with a non-zero exit, and the blockquote check; `freeze_check.py` F10 checks `unruled:` lines.
- The retro replays its checkers over the records since the last two markers before installing them (`retro-workflow.js`).
- A list input grows its count, each item's size and the total (spike.md).

### Changed
- A checker FAIL the run judges false is disclosed with a ticket, the records unchanged; the skill's files are read-only to a run, and `git status` on the skill repo is checked at the gate.
- run.md's PR-body section list moved into `check_pr.py --skeleton`.
- A failure is named by a line quoted from its own output.
- A pre-existing (c)/(d) finding with no fold is a TICKET row, not a stop.
- The marker is `.shawarma/active-<ticket>`, also written on a trivial go, with any tool; `decisions.md` lines read `<date> | <id> RULING|DEFAULT | <decision> | <why>`.
- Every ask opens with a plain `> **What this is about:**` blockquote.
- A lane's report is its final message, saved by the orchestrator; variant liveness moved to lanes.md.
- `plan.md`: `unruled: <id> <item> — default <x>`, one line per item.

### Removed
- The trivial note's input-alphabet clause.

## [0.8.0] - 2026-10-19

shawarma round 8.

### Added
- `freeze_check.py` runs plan step 5's mechanical freeze conditions on a brief, checks F1–F9:
  - the nine sections exist, in order;
  - each attack line has a reading or reads `NOT RUN`, and each `NOT RUN` is in the review
    lane's cell;
  - Sources and Partition rows have readings;
  - the lane cells match lanes.md;
  - every class word has a line id (FAIL in §3 and the lane cells, WARN in code comments);
  - every §5 rule has its fields (`--fields` prints them);
  - the header names every lesson in the listing (`--listing`).

  Plan step 5's freeze list is now one sentence plus this script.
- `check_pr.py` checks a PR body, checks P1–P6:
  - its sections;
  - the Decisions and Findings tables and their labels;
  - every RULING/DEFAULT id is one the brief records;
  - the pasted `git log` is re-run;
  - every test the tests commit added but HEAD lacks is named in §9.

  run.md's PR-key sentences moved into its `--skeleton`. `test_checks.py` holds 36 tests
  for both scripts.
- Asks go on the ticket under `## Ask <date> · <kind>` and are counted by
  `check_pr.py --asks`. The hand-kept stats lines are gone.

### Changed
- Spike and plan:
  - an outside writer is one of the unit kinds;
  - enumerations come from the consumer's spec;
  - framed text is parsed by the consumer's grammar;
  - older releases still running count as writers;
  - a red needs a reason the unfixed code cannot also produce;
  - options are executed at the values offered.
- §2 planner-saw items and attack lines carry ids. §9 is the record of decisions.
- An unsettled re-read is a RULING stop. The triggers for a fresh review lane are named.
- Retro: escapes are attributed at any age, and a PR's own known residues are counted.
- Load paths (tokens):

  | path | before | after |
  |---|---|---|
  | plan | ~7.1k | ~7.1k |
  | interview | ~7.3k | ~7.4k |
  | run | ~7.1k | ~6.9k |
  | retro | ~1.8k | ~1.9k |

## [0.7.0] - 2026-10-15

shawarma round 7.

### Changed
- shawarma is split by load path. SKILL.md keeps the core (house rules, asking, triage) and a
  Dispatch section; plan, run, retro, the design interview, the lane cells and cost probes
  each have their own file, read when the command reaches them. Text moved verbatim. Plan
  load ~9.4k → ~7.1k tokens; retro ~5.1k → ~1.8k; run ~6.9k → ~7.1k.
- Retro: tokens per load path (`scripts/size_paths.py`) replace the word-count rule; the
  trap-bank replay decides each cut. The evidence lanes also count escapes (bugs traced
  to a merged PR).
- Review: before committing a review round, one RULING stop carries every hunk that
  touches frozen text, read from a pasted `git diff`.
- Design interview: a ruled question whose options later research widens is re-asked.
- Lanes check each named oracle: one sharing a parser, a ref or an environment with what
  it grades is a finding, not run. A §5 rule reads a trace that its guarded step ran.
- The plan-time lane flags ticket checklist items with no owner in the brief.
- PR body: an "Unreviewed since the last lane" field with pasted `git log`; run step 1's
  base-moved row built from pasted `git diff --name-only`. Brief header pastes the lessons
  listing with a verdict per lesson.

Also in this release:

### Changed
- README: seven-steps-primer is marked retired, with its reasons and a summary of its
  eval findings. shawarma now leads the Skills table and has its own section. The
  primer's files are still in the repo. (daffef1)

### Fixed
- `.claude-plugin/marketplace.json` now lists version 0.6.1. It had stayed at 0.2.0
  while `plugin.json` moved from 0.3.0 to 0.6.1.

## [0.6.1] - 2026-10-09

### Fixed
- shawarma: the `description:` in `SKILL.md` is now quoted. In 0.6.0 it held an
  unquoted `: `, so the frontmatter did not parse as YAML. The skills CLI then skipped
  the skill, and `npx skills update` printed "Failed to update shawarma" with no
  reason. (4e0b49a)

### Added
- `scripts/test/frontmatter.test.mjs`: fails when any skill's frontmatter has an
  unquoted value that contains `: `, ends in `:`, or starts with a YAML indicator.

## [0.6.0] - 2026-10-09

Round-6 retro. (0f5fa13)

### Changed
- shawarma:
  - Fixes made during a review round get a fresh review lane, so no commit ships
    unreviewed.
  - Factor pairs now include settings that contradict each other and settings carried
    over from before.
  - Each bound is stated beside the range actually observed.
  - Findings that predate the ticket go into new tickets. They are not folded into the
    current one.
  - Drift in the base branch is checked at wave 0.
  - Research covers design alternatives, current versions, and differences in default
    limits.
  - Lessons from one ticket are no longer carried into the next.
  - The retro script is checked to parse.

## [0.5.0] - 2026-10-05

Round-5 retro. (62ec88a)

### Changed
- shawarma:
  - Research is a required plan step. It must be sourced and quoted verbatim, and the
    attack lane re-reads it. A spike's input is never counted as a reading.
  - A DEFAULT that touches a ruling, residue, cited lesson or 3(c) shape is a RULING.
  - Cost probes say which clock they measure, head or base.
  - Enumerations are sourced, and each member is shown to be hit.
  - An oracle built on a shared component cannot grade.
  - Gate data must be reachable from a fresh worktree.
  - Every ending, including stop and scrap, prints a stats line.

### Removed
- shawarma: the unused test and implementer lanes, and model labels.

## [0.4.0] - 2026-10-03

Round-4 retro. (54cf11f)

### Changed
- shawarma:
  - The trivial path allows a read-only check, and rejects its own readings that show
    wrong output.
  - There are now exactly two paths.
  - Variants are checked to be live.
  - In-band markers must use characters from the alphabet.
  - Cost tests assert counts or ratios.
  - Figures appear beside the commands that produced them.
  - Measurements name their sources.
  - A check confirms that dropped coverage was really covered elsewhere.
  - Wrong output that cannot be reached is a DEFAULT.

## [0.3.0] - 2026-10-01

Round-3 retro. (11647bf)

### Changed
- shawarma:
  - Executed text is committed as it runs.
  - Cost probes account for memory.
  - Sequences are enumerated.
  - Error rows cover each path.
  - A grep at freeze catches class words.
  - The review lane starts with its own attacks.
  - Leak checks were added.
  - Decisions and Findings tables were added.

## [0.2.0] - 2026-09-24

### Added
- shawarma, a method skill with three commands: plan, run and retro. Its files are
  `SKILL.md`, `spike.md`, `brief-template.md` and `retro-workflow.js`. (1546f9e,
  PR #2)

### Changed
- seven-steps-primer (these changes were committed after 0.1.0, but marketplace users
  first got them in 0.2.0):
  - Step 3: TODO markers go in the source at every site. A list in a planning doc
    does not count. A Deliverables section was added. (8111417)
  - Step 4: recon must build and run the code, and a defect it finds is fixed in the
    earlier step that owns it. Worktree isolation and per-gate checkpoints became
    one optional setup choice. (0d61bc7)
  - The default artifact home is `docs/plans/<feature>/`. Saved setup preferences are
    used as the defaults and confirmed instead of asked again. Step 4 was split into
    seven named rules. (64e4b9f)
  - The setup choices are asked at gate 0, not before step 0. Before this change,
    agents stopped to ask and produced nothing. (80f4938)
  - The gate rule is repeated at step 0 and at the end. (ce5814d)

## [0.1.0] - 2026-07-08

### Added
- seven-steps-primer, published as a Claude Code plugin. (cb311a2)
- The repo layout for more than one skill, `strandic/skills`. (eb64e0b)

[Unreleased]: https://github.com/strandic/skills/compare/4e0b49a...HEAD
