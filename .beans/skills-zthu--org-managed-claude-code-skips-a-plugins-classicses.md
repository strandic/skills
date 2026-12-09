---
# skills-zthu
title: 'shawarma-companion: classic.SessionStart hook skipped in the work session, another plugin stops the event first'
status: completed
type: bug
priority: normal
created_at: 2026-12-09T11:39:02Z
updated_at: 2026-12-09T14:53:53Z
---

In the work session (Claude Team subscription), Claude Code 2.1.340 shows:

```
∷ shawarma-companion: its classic.SessionStart hook was skipped. "cc-plugin-sec-default" runs first and sent the event on past it.
```

Claude Code 2.1.337 showed a different message for the same thing: "Its hooks on classic.SessionStart do not run here: where an organization manages Claude Code, these events pass over the plugins you install. Only a plugin that counts as your organization's own runs hooks on these events. An administrator sets that up in managed settings."

What happens: `cc-plugin-sec-default` is Claude Code's built-in guard (`sec-default@builtin`), not an organization's own plugin. It loads on a machine with managed settings or in a session on a Team or Enterprise `/login`, and it never runs a user-installed mod's hooks on `classic.*` events (and some others, such as `session.compact`). So our hook never runs in that session. Source: https://code.claude.com/docs/en/plugins/mods/admin, "Know which hooks of a user's mod don't run".

What we lose: the installed mod (0.4.0, `hooks/register.tsx` line 830) uses `classic.SessionStart` with source `resume` to catch a `/resume` inside a running process (review round 1 of skills-4zmj, finding 3a-F1). Without it, after an in-process `/resume` the band keeps the previous session's ticket until something else refreshes it. Startup `--resume`, `/clear` and the other hooks (`session.start`, `tool.call`, `turn.complete`, `command.run`, `ui.render`) are not affected.

To do:
1. Confirm in the work session: run `/resume` to another session and see whether the band shows the old ticket.
2. Find a way to catch an in-process `/resume` without `classic.SessionStart`. For example, read the session id at each `ui.render` or refresh and treat a change as a resume. lessons.md warns that `$.session.id()` lags on some paths, so test each path.
3. Or accept the gap in organization-managed setups and note it in the mod README.


## Design interview (2026-12-09)

Research (Claude Code 2.1.340, plugin-authoring `types/claude-code.d.ts`; the admin page above):
- The hook chain runs in five tiers: prepend, user, append, builtin, core. The guard sits in prepend; a user's mod in user.
- `session.load` fires when `/resume`, `/clear`, `/branch`, `/rewind` or a plan swaps this process's conversation; `next(e)` resolves to `{ id }`, the id now bound (d.ts:6808-6822). It is not on the admin page's list of skipped events. The page says the guard also skips a user's hooks "in some other cases" it does not list, so this needs a live reading in a Team-login session.
- Of the mod's hooks, only `classic.SessionStart` is on the skipped list; `session.start`, `tool.call`, `turn.complete`, `command.run`, `ui.render` are not.
- Not found: which Claude Code version first has `session.load` (no older type file on disk).

Error directions: a resume missed leaves the band on the previous session's ticket; a resume seen where none happened shows a ticket the session does not own. Both are wrong output; the frozen rule errs neither way.

Q1 RULING (owner: "Go with reco"): A. Catch an in-process resume on `session.load`, with the new id from `next(e)`; keep `classic.SessionStart` as a fallback; both go through the one resume handler. The README says an administrator can install the mod as the organization's own to let its classic hooks run.


## Plan paused: 2 questions (2026-12-09)

Spike finding Z0 (plan step 3 (d): silently wrong results the ticket did not weigh). When the classic event never reaches the mod, an in-process `/resume` does more than leave the band stale: the next refresh stores the old session's ticket under the resumed session's id, overwriting what that session had stored. Probe on `origin/main` (`2b153c9`), worktree `.worktrees/skills-zthu-spike`: the W3-1 test with the `classic.SessionStart` line removed (store `ticket:X` = main-1; session Y runs `run wt-1`; one call; the id becomes X; one call). Command: `CLAUDE_CONFIG_DIR=$HOME/.claude-personal /Users/jonathan/.local/bin/claude plugin test mods/shawarma-companion`. Output: `Z0 rows ["other tree: wt-1 · trivial"] ticket:X {"ticket":"wt-1","at":1792152120000} ticket:Y {"ticket":"wt-1","at":1792152120000}`; suite `391 pass` / `0 fail`. X's stored main-1 is lost. Cause: `settle` (register.tsx:224-272) sees the new id, `restore` keeps the ticket already set (`isOwnSet`), and the write goes under the new id.

A startup `--continue` without the classic event is not hit: no ticket is set before the id changes (read from W3-16's steps, `unexecuted` without the event).

Q1's fix covers this only where `session.load` reaches the mod. Wherever it does not (the guard skipping it, a Claude Code without it), the loss remains. Hence Q2.

Q3: the live readings Q1 needs (does `session.load` reach a user's mod in a Team-login session; what `e` and `next(e)` carry on `/resume`, `/clear`, `/branch`, `/rewind`; whether `$.session.id()` has switched when `next(e)` resolves) can only be taken in a session on the work login.


## Plan paused: 1 question (2026-12-09)

Correction to the Z0 note above: the spike worktree was cut at `1e80a84` (origin/main after the beans push), not `2b153c9`; the two hold the same mod code.

Live readings (Claude Code 2.1.340, a logging probe mod via `--plugin-dir`; raw logs in the planner's scratch):
- Work login (guard on): no `classic.SessionStart` reaches a user's mod at all. `session.load` does. `/clear`: e `{messages: []}`; `/resume <id>`: e `{id}`; `/branch`: e `{messages: [3 rows]}`, `session.end` reason `resume`; rewind: e `{id: <running>, messages: []}`, id unchanged. `next(e)` resolves `{ id }`, and `$.session.id()` already answers it then.
- Personal login (no guard): `classic.SessionStart` (sources clear, resume, fork) fires inside `session.load`, while the old id still answers.
- Startup `--continue`: the id is the continued one at `session.start`. In a subagent's `tool.call`, `$.session.id()` answers the main session's id.
- Gate script `gate/live-resume.sh` (beside the brief), `graded <n>/4`: base 0.4.0 work login `1/4` (after `/resume` and a fresh `--resume` the band shows the other session's ticket); base personal `2/4` (band empty after `/clear` and after `/resume`, stored tickets intact); sketch v1 (`dcbd09b`) work `4/4`, personal `4/4`.

Test kit limit (2.1.340): a test hook may answer `session.load` only with `{ skip }`; nothing beneath answers `{ id }`, so no kit test reaches the code after a successful swap. Sketch v1 therefore moved the resume handling into `settle` (Q2's rule), with a `swapping` hold and a `kept` id for `/clear` and `/branch`.

Attack lane on sketch v1 (report: `reports/attack/report.md`): four paths still store one session's ticket under another session's id (plan step 3 (c)): a failed first store read (A6b), a `session.start` or reload during or after a change (A4b, A4c), a stale `kept` id after a rewind or an unrestored `/clear` (A5b, A5c). A skill call that is the first event after an unannounced change is wiped (A1; 2954-sequence enumeration A2, class C1). The README's "never" and the changelog's "any" are false as written. Cause: v1 decides from `restoredFor` and `kept`, which reset and go stale. Hence Q4.


## Plan (2026-12-09): brief

Owner, verbatim: "Go with reco". So Q4 is ruled A (`decisions.md`). Sketch v2 (`738cd37` in `.worktrees/skills-zthu-spike`): the ticket carries the session id it was set for, kept in session state; stored only under that id; `/clear` and `/branch` move it; any other change is a resume. On v2: suite `405 pass` / `0 fail`; the attack lane's harness re-run: none of its overwrite cases remain, and the enumeration's 384 remaining differences all need two id changes with no update between (D1); 12 of 13 mutants killed (V3 kept, D6); live gate `graded 4/4` on the work login (twice) and on the personal login. The base reads `graded 1/4` on the work login.

The brief is `docs/plans/2026-12-09-skills-zthu-resume-behind-another-hook/plan.md`. `freeze_check.py plan.md --repo .worktrees/skills-zthu-spike --listing <lessons grep>` prints `PASS`. Next step: `run skills-zthu`.

unruled: D1 two unsettled id changes on the classic-only path — default accept
unruled: D2 a ticket with an unknown session is adopted — default accept
unruled: D3 W3-1 middle assertion flipped — default accept
unruled: D4 T31 and W3-2 send the engine's session_id — default accept
unruled: D5 bound session.load path read live only — default accept
unruled: D6 surviving mutant V3, check kept — default keep
unruled: D7 version 0.4.1 at merge time — default accept
unruled: D8 session.load shapes not read live — default accept


## Run (2026-12-09): review round 1, paused for a ruling

Branch `fix/zthu-resume-unannounced`. Tests `fe3ed78` (the 12 predicted reds, each with the brief's failure text), fix `de43354` (equals the sketch). Wave 2: suite `405 pass` / `0 fail` (base 390/0), validate passes, node `681 / 679 pass / 0 fail / 2 skipped` (same skips as the base). Review round 1: lanes 3a and 3b, 10 findings, graded in `reports/run/round-1.md`. The lanes found cases where one session's saved ticket is still overwritten (two overlapping refreshes; a stale /clear mark; a failed id read), and that the README's D1 and D2 sentences are false. A prototype (W3-1 to W3-5) fixes all but two narrow cases. Waiting on the owner's ruling. New ticket: skills-5yzm (corrupted session state rewrites a saved entry, pre-existing).

## Run (2026-12-09): review rounds 2 to 7, gate next

Review rounds 2 to 7 ran a fresh fix-review lane on each round's commits (reports in `reports/fix1` to `reports/fix6`, grading in `reports/run/round-2.md` to `round-7.md`). The owner ruled each round from 3 on (W3-R2 to W3-R6, option A each). Code changes: a stale refresh records no restore (W3-6), a skill call's id read counts (W3-7), the swap hook's id read counts (W3-8). The rounds after that changed the README and comments only, naming which id reads count while a session swap is under way. Tests added: Z26 to Z31. Final suite before the gate: `422 pass` / `0 fail`, validate passes, node `681 / 0 fail`. Round 7 found no false claim; its one finding is ticketed as skills-g5g8 (a marker written during a session swap is never taken), a DEFAULT at the gate stop (W4-D1). Out-of-order id reads (a read that answers late with an old id) are accepted under the stated "last read" rule (W3-R3). Version 0.4.1, next after main's 0.4.0 (D7). New tickets from the run: skills-5yzm, skills-ho48, skills-g5g8.

## Merged (2026-12-09)

PR #26 (https://github.com/strandic/skills/pull/26), squash `cf91c5b`. Post-merge check_pr from the worktree with `--merged cf91c5b --base origin/main --tests-commit fe3ed78`: PASS (P6 NOT RUN: no Python tests). Follow-ups: skills-5yzm, skills-ho48, skills-g5g8, skills-sfdg.
