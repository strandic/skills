---
# skills-agm2
title: 'shawarma round 13: open wording points and questions left by round 12'
status: todo
type: task
priority: normal
tags:
    - shawarma
created_at: 2026-12-15T08:07:15Z
updated_at: 2026-12-24T11:36:57Z
---

Round 12 (skill 0.12.0) left these for the next retro. None is adopted. Each needs a case and a ruling, as usual.

## Wording points found by the review of the 0.12 draft

- A default changed after the brief is frozen: the text does not say whether the brief is frozen again.
- A ticket filed for a finding on a line the change did not touch: the text says to log it, and P13 asks for a decision id.
- "Frozen text" is used before the brief is frozen.
- The stop at more than five listed decisions has no state name for the marker, and "pending" does not say since when.
- Whether a trivial plan reads the brief template.
- What a review round is, a review pass or a fix commit. 0.12 lists a third or later round and does not define the word. Carried from the ticket on the hold and the round-11 candidates (skills-9ft8).
- Run step 6 exempts a later commit that touches only the tickets and files under the plans folder that no §5 command reads. P14 exempts only ticket files and Markdown files under the plans folder that no gate command names. The checker is narrower on purpose. A run that commits a reading as another kind of file still fails P14.

## What blind judges found hard to apply in `asks.md`

Five judges sorted 95 past stops by the 0.12 text. Two more sorted 19 of them again after ruling R7. They named these as hard to apply:

- A review fix that touches frozen text: the list makes it a listed decision, and sessions used to wait.
- Clause 13, on accepting a finding that the change makes reachable: what applies when a fix closes half of the finding, and how to read "reachable" for a gap that opens only when someone writes hostile code in a trusted source.
- Clause 2: what "the ticket has approved it" covers for a live system.
- Clause 12: what counts as a gate rule.
- Clause 8's exception for a failure already on the run base. One judge read it as allowing a skipped push hook. Ruling R7 settled that with eleven more words: skipping a hook or a whole check because of such a failure waits. Two judges then sorted the 19 stops the words could change, and only the skipped hook moved. What stays open: the trap bank was not run again on that sentence.
- Clause 8, "anything but a fix and a passing re-run": a re-run with no fix, after a failure nobody explained or a missed precondition, was hard to sort.
- Clause 5, when the owner's last message only asked for the same ask again, or for an explanation; and when a promise to bring something back as a ruling came from the session, not from the owner.
- Clause 8, "a rule that has the human asked less often": whether a cap on later review rounds is such a rule. Both judges after R7 named it.

## Older gaps in the text, found by a cold reader

Fifteen gaps older than round 12:

- The brief template records the run base as a commit subject; the freeze check wants an id.
- No text gives the forms of the ids.
- When decision lines are written, and where `risk` sits.
- Where a trivial run records its decisions.
- The marker and the listing of lessons are left to the house rules, and the defaults give none.
- Lane 0a is named and not defined.
- No step writes "awaiting go".
- "Those tables" and "that field" in run step 6.
- Whether the W0 row is always written.
- Which hunks a review round carries.
- "As in run step 6" for the claim of a trivial ticket.
- The Unreviewed section of a trivial pull request.
- "The two lane cells".
- Whether a finding stops the plan, or the spike finishes first.
- The trap bank and the escape measure are named and not defined.

## Classes named with one case each, and no item

- An ask that waited for days.
- Two runs sharing one machine (also on the ticket on parallel sessions, skills-oxf5).
- A gate count that drifted with no record.
- A listed lane skipped with no record. Clause 8 of `asks.md` now names it.
- A plan-time attack lane that ran five rounds.
- Five lesson lines with wrong counts.
- Run residue left stale.
- The retro's census command dropping one run's plan commits.
- The order of concurrent reads left open at design time.
- A failing suite run kept only as its last lines, so the failing test is not named: three full Node runs during the checks of round 12, one of them the first run of the release's final check.
- Live probes that cover one environment only: a second login, another set of plugins. The fix-review row now makes a lane name each environment the brief's live-data run names. It cannot make a lane reach an environment it does not have (ruling R3).

## An open question

One run made under 0.10 is the origin of about a third of the bug tickets filed here since 2026-11-20: 15 to 18 of 52, since two audits attribute a few differently. It wrote no lesson. Its classes reached the round-12 slate through its tickets. Nothing explains why one run produced that many.

## From the owner's other repositories

Four of the owner's other repositories run the method. A session there replayed the 0.12 draft's checkers over their merged records and sent back counts, checker rule ids and classes of failure in generic words. On 2026-12-16 the owner ruled that what it adds to the method goes on this ticket, not into 0.12.0. Nothing below is adopted. Each item needs a case and a ruling, as above. The counts are theirs, except where another source is named.

### Their review's 11 proposals

Their review proposed 11 changes. Each line gives the class, its count there, and the proposal in one clause.

- After history is rewritten (rebase, fold, squash), a commit can come back built on an older tree and undo changes to files the brief does not list: 1 case, merged. Proposed: after a rewrite, list every path that the rewritten range changes.
- Changes reach the main branch with no plan record at all: 46 of 113 merged pull requests, and at least 7 of the 46 change how the software behaves or is configured. Proposed: a required job on each pull request asks for the ticket and its plan commit or note.
- The merge must wait for a reading that does not exist yet, or a gate can be read only once the merge is done: 4 cases. Proposed: see "A gate that can only be read after the merge" below.
- A gate is read as a user, or on a setup, that differs from production's: 12 cases. Proposed: mark such a reading as a stand-in, and keep a go-live row open.
- A checker applies newer rules to a record whose version it cannot read: 8 records. Proposed: see "How a brief's version is read" below.
- Ruling lines miss the fields that the retro's measures count: 169 of 833 carry no letter. Proposed: the checker requires the letter and the recommendation on every ruling line.
- Decisions are added to a run's records once it is merged, where nothing checks them: 3 cases. Proposed: close a merged run's plan folder; a later decision opens a new ticket. See P16 under "Rule questions" below.
- The retro counts runs by walking commit ancestry or dates, and miscounts: 19 pull requests. Proposed: count from the merged pull requests listed since the marker.
- A ticket row placed on a line that the pull request adds: 20 rows. 2 had no decision id, and the checker passed both. Proposed: the checker finds each ticket row's line at the head of the pull request.
- Hand-written counts in lessons go stale (6 corrected), and 10 merged runs left no lessons entry: 16 cases. Proposed: a lessons entry names its class and the record that shows it, and gives no count.
- A gate's oracle shares code with what it grades, by import or by copy, so the two cannot disagree: 1 case. Proposed: extend to these the rule on an oracle that runs the graded component.

### Classes of lessons that no item of round 12 covers

Three of the repositories wrote 274 lessons since round 11. 33 are new to the method, in 7 classes:

- A gate's own tool reports success without doing its work: it prints a failure and still exits 0, takes a suite that did not load for a suite with no failures, checks a count against a minimum only, or loses an option in a wrapper. 13 lessons. Round 11 carried this class there, and it came back after its lesson was written.
- A check is green on a route, a user or a setup that production does not have: 10 lessons, and 2 of the 5 faults that git history shows fixed within a week of their merge (see "Ruling R8's measure where the bug tracker is out of reach" below). Ruling R3 leaves this class open.
- The plan commit exists, but not in the form the checker looks for. Fixing it changes every commit id, so the readings are void. 5 lessons. P9 (a plan commit before any code commit) refuses 13 merged runs for it.
- A merge condition lives only in a sentence, or a gate can be read only once the merge is done, and the merge goes ahead without it: 2 lessons.
- §9 is append-only, so a row that the checker refused stays refused even when a ruling adopts it later: 1 lesson. P11 (a gate change needs a ruling) refuses 2 records for it.
- A run is planned under one version of the method, then run or judged under the next: 1 lesson.
- A trivial run that takes a decision while it runs has nowhere to record it as a listed decision, so it has to ask: 1 lesson. See also the older gap above, "Where a trivial run records its decisions".

### Points their critics raised with no proposal

13 points:

- A session can decide alone that a checker failure is false. Nothing verifies that it filed the ticket against the checker: 1 case.
- That side registered no measure for round 13 in the full form, and picked its round-12 readings once it had seen the data.
- For a large pull request the merging person is the only check, and is not shown which changed paths fall outside the brief's list.
- §3, the frozen list of files, is the section amended most often: 55 of 163 amendment rows. No measure counts it.
- A deploy made from a branch before its merge is invisible to any check on the pull request.
- The retro script runs without requiring a fetch of the remote main branch.
- Commit subjects and pull request bodies are not scanned for personal data or secrets.
- When a plan started is not recorded: in 19 of 33 briefs, the brief is the first commit of its folder, so the length of planning cannot be measured.
- Adopting every proposal their lean critic keeps or modifies would lengthen the run path by about 5% and the retro path by about 6%. This is an estimate; nothing was run.
- Their lean critic would delete three sentences, about 60 words, and says the runs support it: the comparison of ranges over the brief's files after a rewrite; the counts of earlier rounds in the ask for a third or later round (skipped in 3 of 4 runs); and the retro's count of tickets fixed in a file that the last release shipped (always 0 where a release ships only the method's files).
- A check that already runs on each pull request might have shown the change that the rewrite above undid. Not checked.
- A review lane's prompt is written by the session under review, and nothing reads the committed prompt.
- Nothing counts how many times a lesson has been carried, so "carried once" cannot be enforced for the lessons that round 11 carried.

### Wait-list decisions that were hard to sort

Three readers, not blind, sorted 464 past decisions of 24 runs by the 0.12 wait list in `asks.md`. They found 57 of them hard to sort. The five borders they name: clause 12 (a gate rule) against clause 8 (getting past a failed gate); "reachable" under clause 13; under clause 11, stored data against what a live system keeps about its users; the exception in clause 6 (a plan line a run proved wrong); and clause 5 when the owner's own message shaped the proposal. They also ask whether clause 14 (flipping a test's expected result) covers a test added earlier in the same run. One reader on this side grouped the 57: 14 on clause 12, 10 on clause 13, 6 on clause 6, 5 on clause 5, 5 on clauses 7 and 10, 4 on clause 4, 3 on clause 11, 2 each on clauses 1, 2 and 14, 2 on one go that answers several decisions, 1 on clause 8 and 1 on a change to the house rules. The readers sorted clause 8 before ruling R7 added its words on a skipped hook or check.

### Rule questions among the refusals

The replay found four kinds of refusal where the text and a checker disagree, in three questions. Neither 0.11.1 nor 0.12.0 accepts these records. Each line ends with a made-up case.

- P13 (a ticket row needs a decision id) wants an id on a ticket row whose file is in §3 but untouched by the pull request. The text asks for one only on a line the pull request adds. 1 record. This is the wording point above. Case: a ticket row on line 3 of `pot.py`, a listed file that the pull request leaves unchanged.
- P14 (a commit after the readings voids them) refuses a file under the plans folder that is not Markdown; run step 6 allows any file there that no gate command reads. 1 record: the readings' own logs, committed after the readings. This is the wording point above. The proposal is that run step 6 moves to the checker's form, "a Markdown file under the plans folder", and P14 stays. Case: `gate-r1.log` committed under the plan folder after the readings.
- P11 (a change to a file a gate runs needs a ruling) on housekeeping files: 3 records, with 7 such files (a readme, a change log or a version file, for example) under a folder that a gate command runs. The text logs housekeeping and does not make it a gate change. Case: `tools/kitchen/CHANGELOG.md` under a folder that gate rule R1 runs.
- P11 on one script that serves several gate rules: 1 record. A ruled change added cases for one rule, and P11 asks for a ruling row for each other rule that runs the script. Case: three rules run `tools/gates.py`, and the one ruling row names R1, so P11 fails for R2 and R3.

Three more kinds are refusals the method backs, and the other side still asks whether the rule is right:

- P16 (nothing writes into a run's decisions after the merge): 9 records, 15 commits. The commits log rulings made once the run was merged, on work that continued: tests of acceptance, checks before going live, follow-ups. The method stops at the merge and has no place for them. Case: a commit after the merge appends a ruling to `docs/plans/soup-1/decisions.md`.
- M1 (one line per decision id in the decision log) on a listed decision that the same session later changes or withdraws without changing its id. At the merge: 1 record, with 2 such ids. Read at every commit of the pull requests: 9 such lines, and 3 more where a ruling was revised or followed by a default. Case: `D1` written as a default, then a second `D1` default line that revises it.
- M1 on decisions carried from another ticket's run: 1 record, 6 lines, each under the other ticket's number and the old id. No id form reads that shape, and the text names earlier rulings only in the brief's `authority:` clause. Case: a log line with id `1234-D3`.

The counts are the other side's, from its replay of each merged record, and each refusal is sorted by its own reading. For the second M1 kind, the 2 ids are read at the merge; the 9 lines come from a reading of every commit of the pull requests in three of the repositories.

### A gate that can only be read after the merge

A gate rule may read something that can only be set once the pull request is merged, such as a repository setting. P12 (each gate rule reads PASS, or a ruling quotes it) then fails at the pull request. The other side counts 4 cases: 1 record merged two such rules as not run, 1 run was merged although the condition set by its own ruling was not met, and 2 lessons. Their proposal has two forms. In one, such a rule must read PASS at the opening of the pull request unless a ruling moves it to the follow-ups. In the other, a blocking row keeps the pull request a draft until the rule reads PASS. The checker side is on the ticket "check_pr.py P12 reads FAIL on a gate that can only be read after the merge" (skills-e3d2). It holds two cases: one where the rule's own settle clause puts the reading after the merge, and one, reported on 2026-12-16, where a ruling of the owner does.

### Cautions on four listed items, and "partly" on one ruling

- D1 (the retro replays the checkers over merged records): the replay script needs changes before it stands in for a reading by an agent. The other side met five limits; they are on the ticket "replay_checkers: five limits met when replaying another host's records".
- D2 (a later commit of plan records leaves the readings standing): the exemption should be decided by the paths a commit touches, not by how the commit is labelled: 1 commit labelled as a plan commit also changed files outside the plan records. Also, no step of the trivial path runs the freeze check, so 16 trivial notes fail F10 (each open decision has a plain-words opening) at the head of their pull request.
- D12 (how the share of recommendations taken is counted): one message of the owner can accept several decisions, each with its own id and letter, and the text gives no way to count that. 598 decision lines were 464 decisions.
- D13 (the freeze command's ticket option): where tickets live in a tracker, the option has no file to read. For 14 of 110 briefs the open decisions are on the tracker, and for 2 trivial runs the whole note is.
- Ruling R2 (a bare go leaves a listed decision a default) brings round 11's class back "partly": with a bare go left a default, the log stops showing which listed decisions the owner actually answered. In 13 of 64 logs, 78 default lines hold an acceptance in the owner's words.

### Ruling R8's measure where the bug tracker is out of reach

Ruling R8 reads every bug ticket filed in the 7 days after a merge for its cause. In the other repositories the tickets live in a tracker the retro could not reach, so the measure was not run there. Git history stood in for it: 5 faults were fixed within a week of the merge that introduced them. No fix review had passed any of the 5 commits at fault, and none goes back to a decision logged as a default. A sixth fix, on the day of its merge, undid a choice the owner had accepted with a go. R1's measure counts it only if its ticket is a bug ticket, which was not read. Until their house rules give a query of the tracker, the measure cannot be read there at round 13.

## From the checks of round 12 itself

### A trivial run and the wait list

A trivial run does not load `asks.md`: SKILL.md loads it "once Triage reads not Trivial". SKILL.md says that on a trivial ticket "its questions are RULINGs", and that anything beyond the ticket's words is a one-line question. It does not say which other decisions of a trivial run are questions. Under 0.11.1, the definition of a RULING stood in SKILL.md and bound every path: a change to a numbered ruling or a gate, among others, waited. Under 0.12.0 the list of what waits is in `asks.md`, which a trivial run does not load. So a trivial run reads no rule that says whether reversing a ruling or skipping a hook waits. Found by a critic of round 12 on 2026-12-16. It did not block the install. See also the older gaps above on the trivial path.

### The lessons check, F9

F9 at the freeze reads a list item that opens with the word Lesson or with a date as a lesson. In one of the other repositories, the 35 lines it reads that way are dated run figures, not lessons. No lessons file of the four uses the line form that the freeze check's listing reads, `- Lesson (<ticket>): …`; their lessons open with a bold title, which F9 does not read. The owner kept the check as it is on 2026-12-16, and those repositories change how they mark and write lessons. Open for round 13: whether F9 should read only lines that open with the word Lesson. That changes ruling D16 and flips one test.

### How a brief's version is read

A checker reads the skill version from the brief's header and applies only the rules of that version. A brief whose version it cannot read is read as the checker's own version.

- 0.12.0 fixed one shape: a header wrapped once, in the brief's own form, `(<model>; skill` on one line and `… 0.11.1)` on the next. On the other side the fix reads all 7 wrapped headers of 117 and changes none of the 107 other readings.
- Still read as the current version: two semicolons before the word `skill`; a parenthesis in the model's name; two line breaks; a header that names no version at all. On the other side 3 of the 117 headers still give no version: 2 name none, and 1 names an older version without the word `skill`. A brief written under 0.11 with no readable version passes 0.11.1 and fails 0.12.0.
- One false reading comes with the fix: the same form earlier in the header, such as `(lid first; skill` with `0.5)` on the next line, gives its number as the version. So does that form in a header that names no version. An older version makes the checker skip rules and print nothing. None of the 645 real headers that were read is read wrongly because of it. The code states the limit, and a test holds it. The reading on one line can also give a false older version in a few made-up headers; 0.11.1 reads those the same way.
- Two smaller limits come with the fix, both seen on made-up headers only. A second line that is a very long run of dotted numbers makes the reading slow: about 17 seconds at 40,000 characters, where the reading without the fix takes a few milliseconds. A one-token change to the pattern removes it; it was tried and not applied. And `check_pr.py` and `freeze_check.py` cut the header at different places, so on three made-up briefs that leave the template they read different versions; on every real brief read, the two agree.
- Proposed by the other side and by a critic of round 12: the freeze check refuses a new brief whose version it cannot read, and the replay reads an old brief under the release in force when it was planned. The owner ruled on 2026-12-16 to handle 0.12.0 by hand: each open run's header is checked before a plugin update. Open: whether to settle the proposal before the next release ships, since that release will again read such a brief as its own version.

## Due at round 13

- The measure registered with ruling R1: bug tickets filed within 7 days of a merge whose cause is a decision the run took as listed. Every bug ticket filed in the window is read for its cause (ruling R8). On the runs made before 0.12, no ticket traces fully to a listed decision. Three trace in part, all from one run. Its consequence, as registered: one or more such tickets at round 13 means the kind of listed decision that let it go on comes back to the owner as a ruling at that retro.
- The whole list of `asks.md` is read again after about 100 more decision stops, before any wait clause is released.
- The bug tickets of the round-12 windows that were not read for that measure.
- The 15 lessons carried once below the first marker of `docs/plans/lessons.md`.
- The open items carried at round 12, each on its own ticket: run state kept in a second store (skills-1ngg), what to take from the gauntlet loop (skills-4ne8), what to take from the elephant-goldfish method (skills-8yf4), the hold and the round-11 candidates (skills-9ft8), one naming format for agent-launch descriptions (skills-d2le), when to commit the plan note (skills-kxko), plan wall-clock (skills-mcfe), the session id in the marker (skills-mvfd), parallel sessions on shared resources (skills-oxf5), repeatable evals and a smaller plan load (skills-sp16), and the trap bank in the retro (skills-x895).
- The rule for both, from 0.12.0: "Each lesson and open item since the last marker is adopted into the method or the house rules, dropped, or carried once, under the same ticket, with a case dated since the last marker." So round 13 adopts or drops each of them. Six of these items were carried at round 12 with no case, as the slate ruled, although that rule asks for one: the second store, the naming format, plan wall-clock, the session id in the marker, repeatable evals, and the gauntlet loop.
- Round 13 is the first live run of the retro script's replay lane with `replay_checkers.py`. The reviewers of 0.12 did not run that lane with an agent, did not run the replay script against GitHub themselves, and did not write out and check the trivial path under 0.12.
- In the owner's other repositories: the measure of ruling R8, which needs a query of their bug tracker (see above); 40 of the 64 decision logs of three of the repositories, and the 7 of the fourth, which were not sorted for the wait list; and the 28 lessons of the fourth repository, which have no disposition yet.
- Open: whether the proposal to refuse, at the freeze, a brief whose version cannot be read is settled before the next release ships (see "How a brief's version is read").

## What the checker replay still refuses

The replay with the 0.12.0 checkers over this repository's 15 merged records leaves four refusals. Three are faults of the records. The other one, listed first, is not a fault of the record alone:

- Pull request #13, 14 lines of P11, from three causes: carried on the ticket filed with this one, on P11 under a rule that runs a whole folder (skills-fvpi). Ten lines are a fault of the checker. Two come from a base that moved. For the last two, the text does not say whether the record or the checker is right.
- Pull request #10, one line of P5: the branch was rewritten after the last review lane, so the commit the body names is no ancestor of the merged head. A fault of the record.
- Pull requests #15 and #23, one line of F10 each: the trivial note's `unruled:` line has no "What this is about" above it. A fault of the record.

## House rules this repository does not give yet

0.12.0 leaves these to the house rules, and `docs/plans/README.md` does not give them: a lint command and a file check, or the words that there is none; the opt-in that loads a spike's sketch; what a commit's subject holds and what goes in a ticket commit; the cleanup steps after a merge; what counts as documentation for the retro; a throwaway worktree for a spike. A host's house rules may also lack what 0.12 newly asks of them: an ask kind for the stop at more than five listed decisions, and the open-ticket search of run step 4. The search that the retro runs at install finds what a version removes, not what it adds.

## Known limits of the 0.12 scripts, left as they are

- `freeze_check.py` F9 pairs fence lines by a simple rule. A fence that nothing closes fences nothing, where Markdown reads the rest of the file as code, and after one forgotten closing line the pairs that follow shift. A fence indented by a tab or by four spaces, an HTML comment, and a list item that opens with a fence are not read as Markdown reads them.
- "Took the recommendation", on records written before 0.12: a chosen letter written as `**a**`, in backticks or as `Option A:` is not read. Such a pair is read as a ruling, and M1 or F10 fails on a record written before 0.12.
- `check_pr.py` P14 cannot see a Markdown file under the plans folder that a gate reads without naming it. A later commit of such a file leaves the reading fresh.
- `replay_checkers.py`: its folder guards do not see a parent repository whose git folder is not named `.git`, and do not read access-control lists.


## From the plan of skills-y3v0 (the replay script's five limits), 2026-12-24

If that ticket ships as sketched, the retro script's replay prompt is out of date on three points. It says a trivial note is read from "the ticket file"; it can also be a note in the plan folder. It does not say what to do with the pull requests the script lists apart (their first line names no plan ending), nor with the count of trivial notes not found. The lane should report both lists.
