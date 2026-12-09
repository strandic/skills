# Lessons

Appended at each run's cleanup; read at plan step 1 (lessons since the last retro marker).

## skills-v2tm (2026-11-02, PR #5)

- **Containment through links needs a design at plan time, not in review.** The brief froze a text-only check (D11) added after the plan's own security review. Review then needed five rounds (R1–R5) to settle symlinked, missing, slow and hanging plan folders. A plan that adds "this path must stay inside X" should spike, at plan step 2: every API that follows links (list, read, stat, exists); a link created, swapped or removed between two reads; a query that never answers. It should freeze one rule for all of them.
- **Write the test oracle from the contract's words.** Twice, tests forbade more than the contract did ("no file call there" against "nothing listed or read"; two first-call cost pins missed), and the implementer had to stop. Grep the existing tests for each bound and filter a ruling changes, in the same tests commit.
- **Run the mutants on each round's own lines.** Every round left uncaught mutants, some reading outside the tree on the real engine. A lane that lists the surviving mutants per changed line found them; the suite alone did not.

## skills-bnbu (2026-11-22, PR #12)

- **A stated wait counts every bounded call on the path, not only the ones the change touches.** The brief and its sketch said the first update waits "at most about 4 s" (the own read plus the clean-up). The same update also saves the session's claims under its own 2 s, so review measured 5.7 s and the docs needed a ruling round. Before freezing a sentence that states a bound, list every awaited call between the hook's start and its answer, and probe with all of them slow at once.
- **Probe a docs word against the values the code still treats the other way.** "An entry that reads as empty is skipped" covered null, "", [] and {}, which the code deletes; only an unset key is skipped. Name the exact value the code tests (`undefined` → "unset (no value)").

## skills-cm2l (2026-11-22, PR #13)

- **Enumerate every catch on the path that turns an error into an empty value, not only the awaits the ticket names.** The attack lines listed each await in `rowOf` that can reject. Both review lanes then found a fourth way into the ticket's own symptom: `markersOf` reads a failed `.shawarma` listing as "no markers", so the check still stops and the pane says no marker exists (ticket skills-3hy6). At plan step 2, grep the path from the timer to the draw for `.catch(` and `?? null`, and give each one an attack line.
- **Put the comments a change makes false into the sketch.** Review found six doc comments and README sentences that described the code before the change, and each rewrite was a new claim that needed its own run: two fix-review lanes went on prose alone. At plan step 2, grep the doc comments of every function the sketch touches and the README sections naming its behaviour, and rewrite them in the executed sketch.
- **Two open briefs on the same mod: rule the version at the gate, not at freeze.** The store clean-up PR merged first as 0.3.1, the version this brief had ruled, so the run needed a rebase, a second version ruling and one more review lane. When another plan dir names the same mod, freeze the version as "next after main at merge time" and read it at Wave 4.

## skills-lhwh (2026-11-22, PR #14)

- **Write a trivial note in the shape check_pr reads, and commit it before any code.** The note was headed `## Triage: trivial` and committed as `beans:`. At Wave 4, `check_pr.py` read no plan ending (it reads only `## Plan (<date>)`), and its P9 rule failed every code commit for lack of an earlier `plan(<ticket>)` commit. The unpushed branch had to be rebuilt and every reading taken again. Head the note `## Plan (<date>): trivial` and commit it as `plan(<ticket>): …` on the run branch's base.
- **Pass `--base` to check_pr when several sessions share the main checkout.** Its default base is the merge base with the local `main`. That `main` is not pulled while other sessions work in it, so the default pulled in eight commits already merged and failed P9 on each. Pass `--base origin/main` (its SHA) as read at Wave 0.

## skills-4eqz (2026-11-22, PR #15)

- **A fix that sends more paths through an old matcher re-probes how loose that matcher is.** The one-line fix sent each file under a gate folder through `in_s3`, which matches on a path suffix in both directions. A §3 row naming a bare root `pot.py` would then have exempted the gate's own `tools/kitchen/pot.py`, and P11 would have stayed silent on a real gate change. Before reusing a matcher on a wider input set, run one case where two different files share the name it compares.
- **Cut a run branch from the remote base, not a shared local main.** Several sessions committed plan notes to the same local main without pushing, and the remote main had taken the same work under other SHAs. A branch cut from local main carried 11 commits of other streams into the PR and conflicted on another stream's bean. Branch from `origin/main` after a fetch, and cherry-pick the plan's own plan-note commit so the `plan(<ticket>)` ancestor stays.

## skills-cb5t (2026-11-23, PR #16)

- **Run check_pr's decisions check at the plan ending, not only at Wave 4.** The owner ruled ten plan-ending defaults, and each got a RULING line under its DEFAULT line, as the skill's State files rule says. freeze_check does not read decisions.md, so the conflict with check_pr's M1 ("each id once") first showed at the PR: ten FAIL lines judged false and a ticket against the checker (skills-q44n). Until that ticket is ruled, run `check_pr.py <brief> <draft body>` on the plan commit, and settle any M1 line with the owner before `run`.
- **Write the ticket's run note before the last readings, not after.** The note on the bean is a commit outside the plans folder, so it voided the gate readings and check_pr, and R1, R2 and the suite were taken a third time. Write the note, with the PR link added by an amend before pushing, then take the Wave 4 readings once.
- **check_pr's P12 reads the result cell as a token.** `PASS: tests 63 …` reads as not PASS. Put the counts in the reading cell and only `PASS` in the result cell.
- **Loop over argument strings under bash, not zsh.** zsh does not split an unquoted `$w`, so `probe … $w` received one argument and the date windows read wrong, at plan time and again at the gate. Run such loops with `bash -c`.

## skills-oz54 (2026-11-23, PR #17)

- **Re-run the enumeration at W0, not only the hunk diff, when the base changed a neighbour's behaviour.** The plan's B1 run (6 912 runs, 0 wrong labels) was taken before PR 13 kept the 15 s check running after a failed refresh. W0 checked only that the sketch's hunks applied unchanged, so the first review found a wrong label the new base opened. When the rebase brings in a change to the same state machine, re-run the plan's enumeration on the new base before the tests-first commit.
- **Decide a clean-up from the operation's own result, not from shared flags read after it.** Rounds 3 to 6 each found a problem the previous round's fix made: the turn end chose whether to clear its folder list from `isCwdLost` and `lastTrees`, which the 15 s check and subagent calls change while the turn end waits. The fix that held had `refresh` report whether its own claim step placed the folders. When a fix makes a hook keep or drop state, ask the fix-review lane in its first round for every concurrent writer of what the guard reads.
- **A ticket that says "pre-existing" quotes a reading on the run base.** skills-f7a9 was filed as pre-existing from a comparison with the previous round's code; its test passed on the base, so the loss came from this branch and was fixed in it. Run the reproduction on the run base before writing the word.
- **Write a decisions.md line with every §9 default row.** W0 and W3-C1 had §9 rows but no decisions.md line, and check_pr's M1 failed on both at the gate.
- **Run the repo's check_pr beside the installed one.** The installed plugin predated a P11 fix already merged (skills-4eqz) and failed four contract files falsely; the repo's checker read PASS on the same body.

## skills-ob78 (2026-11-23, PR #19)

- **Time a number the brief takes from the docs.** The brief said the kit lets a held call go "about ten seconds" after it starts, citing the type file's hook budget, and its Sources row noted the delay "was not timed". Review timed it with a `Date.now()` handler on the dropped call: about 5 s after the test ends. Fixing the changelog and the scan's header took a ruling and a fix-review lane. At the spike, give every figure a brief or a comment states a probe that logs it, and paste the reading beside the source.
- **Make the last plans-folder commit before the gate readings.** A §9 row committed after the gate moved the head, and `check_pr.py` failed P14 ("a stale reading") on every Verification row, so the whole gate was run again on a head with the same code. Write every §9 row and decisions line first, then take the gate readings on that head and open the PR from it.
- **A node test that spawns `node --test` unsets `NODE_TEST_CONTEXT`.** Without that, the inner run prints "run() is being called recursively … skipping running files" and writes nothing, so the test is red on the pre-fix code for the wrong reason. Read the failing line of every red before you count it.

## skills-gdwc (2026-12-01, PR #20)

- **When a ruling says "the row names the rule", spike every cell of the row.** Ruling G1 said a shared commit id counts only when "the cell" names the rule, and the sketch read only the was → now cell. Review found that a default row with section `§5 R2` then passed P11, a change to that rule's commit (W3-R2, one more ruling and a fix-review lane). When a check decides by "the row says X", put a case per cell in the spike's partition: id, section, was → now, why.
- **Stop a mutant run when a patch does not apply.** The plan's mutant loop passed each pattern through `read` without `-r`, which dropped the backslash in `\d`. Two mutants raised "not found", the loop went on, and the unmutated test's `OK` was logged as their reading. Make the patch step fail the run, and print the patched line before running the tests.
- **A version bump lists every file that pins the version.** §3 named `.claude-plugin/plugin.json` only; `scripts/test/marketplace.test.mjs` pins `.claude-plugin/marketplace.json` to the same version, so the bump needed a ruling at Wave 3 (W3-R1). At plan time, `grep -rn` the current version over the repo and name each hit in §3.

## skills-zugg (2026-12-03, PR #21)

- **Check the ticket's stated impact against the tool that reads the file.** The ticket said marketplace users might not be offered companion 0.3.x. `claude plugin validate .` showed that `plugin.json`'s version wins at install, so users already got 0.3.6; the real cost was a red test and a warning. Before writing the worst case, run the consumer's own validator or read its precedence rule.

## skills-1tr4 (2026-12-03, PR #22)

- **Set a timing ratio's bound from readings taken with every core busy.** W14 compares `clean`'s time at two input sizes. Its bound moved from 8 to 12 to 64 over three review rounds, because each bound came from idle readings and the next lane read correct code above it under load. Before writing such a bound, read correct code idle and with every core busy, and a quadratic mutant both ways; put the bound between the two and write the readings in the test's comment.
- **Check that a "quadratic" mutant really is quadratic before you count its kill.** In the plugin runtime `String.slice` costs O(1), so a mutant that sliced the text once per character read like linear code. Build such a mutant with an explicit inner loop over the characters, and read its time ratio before calling it a kill.
- **Write a limit in the unit the code counts.** The changelog said "about the first 1,000 characters" and "8 cells"; the code counts 1,024 UTF-16 units (93 family emoji, not 1,000) and the marker for a code point above U+FFFF is 9 cells. Both took a review round to fix. State a limit in the code's unit, or run one probe at the edge (emoji, a code point above U+FFFF) before writing it in plain words.

## skills-15ej (2026-12-03, PR #23)

- **A trivial note greps the version too.** The skills-gdwc lesson (name every file that pins the version) lives at plan step 3, which the trivial path skips. The 0.3.8 bump missed `.claude-plugin/marketplace.json` and the node marketplace test went red until the version commit was amended. When a trivial go bumps a version, `grep -rn` the current version over the repo first and bump every hit.
- **Run the post-merge check_pr from the worktree, with `--base` and `--tests-commit`.** Run from the main checkout, P14 read main's head as stale; without `--base`, P9 walked commits from earlier tickets. `--repo .worktrees/<ticket> --merged <sha> --base <run base> --tests-commit <sha>` read PASS.

## skills-4zmj (2026-12-05, PR #24)

- **Before fixing an engine event, read every path that raises it, live.** Round 1 fixed an in-process `/resume` by reading `$.session.id()` at classic `SessionStart`; that broke startup `--resume`, where the same event comes with the id already switched, and the session lost its ticket for the whole process (a second review round). The event's own `session_id` names the target on every path; `$.session.id()` lags on some. List each way the event fires (startup, in-process, `--continue`, the running session's own id), log the event and the API's answer on each, and test each order.
- **A new `await` between a check and the write it guards reopens the race the check closed.** Round 2 added one file lookup after the "is this write still current?" checks and before `setOwn`; a skill call, a resume or another write landing during it was overridden (a third round). Resolve before you check, or check again after the await.
- **A kit event sent without the engine's fields gets made-up ones.** `$.classic.SessionStart({ source: 'resume' })` carries a random `session_id` from the test kit, so tests and lane repros written that way named a session the process never switched to and read equal on the fix and the control. Send every field the engine sends on the path under test.
- **Run `check_pr.py` on the records at every review round, not only at the gate.** Ids like `W3R1` fail the checker's grammar (`W3-R1`), a plan-time DEFAULT followed by its RULING makes two lines for one id, and a reversal needs its own id; all were found at Wave 4 and fixed in a hygiene commit that moved the head and forced the gate readings again.

## skills-zthu (2026-12-09, PR #26)

- **Write a "which reads count" rule from the list of every path that reads the value.** Rounds 4 to 7 changed only the README and comments: each fix-review lane found a reader that the last sentence left out or misnamed (a skill call's read during a swap, the swap's own read, the 15-second check). Before writing such a rule, grep every call of the read (`$.session.id()` here), follow each caller path, give each path a name, and write the rule over those names. Tell the fix-review lane from the first round to grade a wording gap only when a reasonable reader would predict the wrong outcome.
- **Decide at design time which of two async reads wins: the one that started last or the one that answered last.** The fix kept the "last read" in a variable written when the read answers. Three review rounds found cases where a read answered late with an old id (out-of-order answers), and the owner accepted them as the rule. Name the ordering in the brief's §2 and test one case of each order before the review wave.
- **Give every gate rule that runs a whole suite a settle clause that allows re-reads.** R2 ran the repo's node suite with "read once"; a timing-ratio test in a file the branch does not touch failed under load, and the gate stopped for a ruling (W4-R1). At plan time, if the suite holds any timing test, write R2's settle like R1's: a FAIL is read twice more, and PASS needs two of three.
