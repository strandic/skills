# skills-zthu — shawarma-companion: a `/resume` the classic SessionStart does not announce

Ticket `skills-zthu` (no siblings folded) · authority: the owner's rulings Q1 to Q4 in [decisions.md](decisions.md), 2026-12-09 ("Go with reco" each), after the design interview (Q1), the spike finding Z0 (Q2), the live-probe ask (Q3) and the attack lane on sketch v1 (Q4) · planned 2026-12-09 (claude-opus-5-5; skill 0.11.1) at base `1e80a84 beans: skills-zthu (companion's SessionStart hook skipped behind an org plugin), skills-e3d2 (check_pr P12 vs post-merge §5 rules), skills-0oya and skills-v22t (check_pr P14 stale-commit readings)` · proposed branch `fix/zthu-resume-unannounced` in `.worktrees/zthu`, cut from `origin/main` after a fetch, with this plan's last `plan(skills-zthu)` commit cherry-picked; PR + squash. Lessons read: none in the tagged `- Lesson (<tag>)` format (`grep -n '^- Lesson (' docs/plans/lessons.md` prints nothing, exit 1). The untagged lessons were read: skills-v2tm containment through links `no: no path check added`; skills-v2tm oracle from the contract's words `matches §4` (Z-tests expect hand-written values; Z9 from the d.ts text); skills-v2tm mutants per round `matches §7` (13 mutants on the sketch's own lines); skills-bnbu a stated wait `no: no wait stated`; skills-bnbu probe a docs word `matches §2` (A8 found "never" and "any" false on v1; v2's README states the residue); skills-cm2l enumerate every catch `matches §2` S3 (the swap hook's `.catch(() => null)` on the id read); skills-cm2l comments made false `matches §2` (README, CHANGELOG, doc comments of `follow`, `keep`, `swapping`, the removed `onResume`); skills-cm2l rule the version at the gate `matches §3` (0.4.1 = next after main at merge time, D7); skills-lhwh trivial note `no: briefed`; skills-lhwh `--base` to check_pr `matches §5`; skills-4eqz re-probe an old matcher `no: none reused`; skills-4eqz cut from the remote base `matches` the header; skills-cb5t check_pr's decisions check at the plan ending `matches §5`; skills-cb5t run note before the last readings `matches §5`; skills-cb5t P12 result cell `matches §5`; skills-cb5t loops under bash `matches §5` (the gate script is `#!/bin/bash`); skills-oz54 re-run the enumeration at W0 `matches §5`; skills-oz54 decide from the operation's own result `matches §2` (`follow` decides from `own.for`, not from `restoredFor`); skills-oz54 "pre-existing" quotes a reading `matches §2` S5; skills-oz54 decisions line per §9 default `matches §9`; skills-oz54 run the repo's check_pr `matches §5`; skills-ob78 time a number from the docs `no: none`; skills-ob78 last plans-folder commit before the gate `matches §5`; skills-ob78 NODE_TEST_CONTEXT `no: no nested node test`; skills-gdwc spike every cell `no: no row ruling`; skills-gdwc stop a mutant run when a patch does not apply `matches §7` (the runner stops when a pattern does not occur exactly once); skills-gdwc a version bump lists every pinning file `matches §3`; skills-zugg check the impact against the consumer `matches §1` (the live gate reads the band the person sees); skills-1tr4 timing ratio `no: no timing bound`; skills-1tr4 quadratic mutant `no`; skills-1tr4 a limit in the code's unit `no: no limit stated`; skills-15ej trivial note greps the version `matches §3`; skills-15ej post-merge check_pr from the worktree `matches §5`; skills-4zmj read every path that raises the event, live `matches §2` (L1–L9); skills-4zmj a new await between a check and its write `matches §2` (`follow` makes every change before its first await; A1b, Z11); skills-4zmj a kit event sent with the engine's fields `matches §4` (T31 and W3-2 now send the `session_id` the engine sends, L6); skills-4zmj check_pr at every round `matches §5`.

## 1. What (the defect or goal, measured)

Claude Code's built-in guard, `sec-default@builtin` (debug name `cc-plugin-sec-default`), never runs a user-installed mod's hooks on `classic.*` events. It loads on a machine with managed settings or a `managed-mcp.json` file, and in a session on a `/login` to a Team or Enterprise plan (admin page, §2 Sources). The installed shawarma-companion 0.4.0 learns of an in-process `/resume` only from `classic.SessionStart` (`mods/shawarma-companion/hooks/register.tsx:829-836` at the base). Without it, `settle` (`:224-272`) sees the new session id, `restore` (`:288-295`) keeps the ticket already set (`isOwnSet`), and the next store write puts that ticket under the resumed session's id. The resumed session's own saved ticket is lost.

Measured on the base:
- Kit (the W3-1 test with the classic event left out, store `ticket:X` = main-1, session Y runs `run wt-1`, the id becomes X): `Z0 rows ["other tree: wt-1 · trivial"] ticket:X {"ticket":"wt-1",…} ticket:Y {"ticket":"wt-1",…}`.
- Live, work login (guard on), `gate/live-resume.sh $HOME/.claude-work` with the installed 0.4.0: `step 1-clear-keeps expected=demo-1 got=none FAIL` · `step 2-resume-restores expected=demo-1 got=demo-2 FAIL` · `step 3-fresh-resume-C expected=demo-1 got=demo-2 FAIL` · `step 4-fresh-resume-D expected=demo-2 got=demo-2 PASS` · `graded 1/4` (twice). Step 3 is a new process: C's saved ticket was overwritten.

## 2. The design

The whole change is a patch beside this brief: [sketch/sketch.patch](sketch/sketch.patch), against `origin/main` (`1e80a84`), paths from the repo root: `.claude-plugin/marketplace.json`, and in `mods/shawarma-companion/`: `.claude-plugin/plugin.json`, `CHANGELOG.md`, `README.md`, `hooks/model.ts`, `hooks/register.tsx`, `tests/band.test.tsx`, `types/index.d.ts` (8 files, `git diff --shortstat origin/main HEAD` on the sketch at `738cd37`: 343 insertions, 37 deletions). `EXECUTED (inputs: the Partition rows below; `claude plugin test mods/shawarma-companion` on the sketch → `405 pass` / `0 fail` / `Ran 405 tests across 1 file.`; validate `✔ Validation passed`; node `ℹ tests 681` / `ℹ pass 679` / `ℹ fail 0`; mutants V1–V13; the attack lane's harness re-run on v2: targeted 11 pass / 3 fail (A1 hold built for v1's call order, A7 and A7b name v1's helper), enumeration 2570 pass / 384 fail; live gate on `738cd37`: work `graded 4/4` ×2, personal `graded 4/4` ×3 and `3/4` ×1 before the step reads polled)`. Copy it as it is; §3 freezes its shapes. Sketch v1 ([sketch/sketch-v1.patch](sketch/sketch-v1.patch), `dcbd09b`) is the record the attack lane read; it is superseded by Q4.

The design in words:
- **2a** `Own` gains `for`: the session id the ticket was set for, `null` when unknown. A skill call sets it from `$.session.id()` read at the call; a taken write and a restore set it from the id `settle` read.
- **2b** `follow($, id)`, called by `settle` before any store read or write: when `own.for === id`, nothing. When a `/clear` or `/branch` from `own.for` made `id` (the mark `keep = { from, to }`), the ticket moves: `for = id`, the mark is taken. When `for` is null, the ticket is taken as `id`'s. Otherwise it is a resume: `own` is emptied, `restoredFor = null`, and `settle`'s `restore` reads `id`'s stored ticket. Every change to module state is made before `follow`'s first await.
- **2c** The store write in `settle` also requires `mine.for === id`.
- **2d** `session.load` hook: brings the held ticket up to the id answering before the swap (`follow`), notes `from = own.for`, holds `settle` off the store while `next(e)` runs (`swapping`), and once `next(e)` has bound an id (`boundOf`), marks `keep = { from, to }` for any swap that is not a resume (`isResumeSwap`), then refreshes.
- **2e** `classic.SessionStart` hook: source `clear` or `fork` with a `session_id` marks `keep = { from: own.for, to: session_id }`. Source `resume` needs no mark. `onResume` and `leaving` are removed.
- **2f** `model.ts`: `isResumeSwap(e)` is true when `e.id` is a non-empty string and `e.messages` is absent; `boundOf(out)` is `out.id` when it is a non-empty string, else null.

Rejected options: Q4 B (patch v1's paths) and C (ship v1) — decisions.md Q4; Q2 B and C — decisions.md Q2.

**Sources** (plan step 1):

| sentence (§ · label) | source (URL or `path:line@version`) | verbatim quote | attack-lane re-read (verified · paraphrased · not found) |
|---|---|---|---|
| §1 the guard and its conditions | https://code.claude.com/docs/en/plugins/mods/admin, "Know which hooks of a user's mod don't run" | "Claude Code loads a built-in mod named `sec-default@builtin` ahead of every mod a user installs. Users can't turn it off." · "The machine has managed settings or a `managed-mcp.json` file" · "The session runs on `/login` credentials for a Team or Enterprise plan" | verified |
| §1 the guard skips `classic.*`, not `session.load` | same page, its table | "a hook that a user's mod registers on one of these events never runs": `classic.<Event>`, `prompt.compose`, … `session.compact`, … (no `session.load`) | verified |
| §2 2d `session.load` fires on every swap of this process | `plugin-authoring/types/claude-code.d.ts:6808-6822@2.1.340` | "Fires when the conversation is about to be swapped: a resume, a clear, a branch or a rewind, the person's or a plugin's `$.session.load`. … `next(e)` resolves `{ id }` once the new one is bound." | verified |
| §2 2f the shapes of `e` | `claude-code.d.ts:17525-17541@2.1.340`; `plugin-authoring/reference.md:328@2.1.340` | "`{ id }` resumes a saved session, `{ messages: [] }` clears, `{ messages }` branches and both together rewind the running one" | verified |
| §2 2d nothing bounds a hook while `next` is open | `claude-code.d.ts` HookBudget (~7843)@2.1.340 | "the clock stops while a `next(e)` call or any `$` call of the hook's is in flight" | verified (lane A3) |
| §2 the tiers | `claude-code.d.ts:20594-20612@2.1.340` | "`prepend` and `append` are the plugins an administrator manages … `user` is every other plugin a person installs" | verified |
| §2 2a `$.session.id()` | `claude-code.d.ts:3881-3882@2.1.340` | "Returns the session's id (the transcript file's name)." | verified; live L8: a subagent's hook reads the main session's id |
| README the administrator remedy | admin page | "install the mod so that it counts as yours. Its hooks on these events then run" | verified |

**Live readings** (Claude Code 2.1.340, a logging probe mod loaded with `--plugin-dir`; the planner's scratch `zthu-probe/log-*.jsonl`):
- L1 work login: `session.start` reaches the mod; no `classic.SessionStart` at startup, `/clear`, `/resume` or `/branch`. The CLI printed `zthu-probe: its classic.SessionStart hook was skipped. "cc-plugin-sec-default" runs first and sent the event on past it.`
- L2 `/clear`: `session.load:before keys ["messages"] messages 0`, then `session.end reason clear`, then `session.load:after out {"id":"<new>"}` with `$.session.id()` = new.
- L3 `/resume <id>`: `keys ["id"]`, `session.end reason resume`, `out {"id":"<id>"}`, `$.session.id()` = `<id>` at after.
- L4 `/branch`: `keys ["messages"] messages 3`, `session.end reason resume`, `out {"id":"<new>"}`.
- L5 rewind: `keys ["id","messages"]`, id = running, `messages 0`, `out` = running id; no `session.end`.
- L6 personal login: `classic.SessionStart` fires inside `session.load` (between its before and after): source `clear` with `session_id` = the new id; source `resume` with `session_id` = the target while the old id still answers; source `fork` with `session_id` = the new id while the old id still answers.
- L7 work login, startup `--continue`: `session.start` with `$.session.id()` already the continued id; no swap event.
- L8 work login, `-p` with one subagent: its `tool.call` hooks (`agentId` set) read the main session's id.
- L9 `gate/live-resume.sh` on the sketch (`738cd37`): work `graded 4/4` (twice), personal `graded 4/4` (three times; once `3/4` at step 1 before the script's reads polled for up to 10 s).

**Partition** (spike q2) — per changed line:

| kind | who writes it / how it reaches the line | executed case | reading |
|---|---|---|---|
| in-process `/resume`, guard on | `session.load {id}`; no classic event | L3; gate step 2 work | `demo-1` restored, `4/4` |
| in-process `/resume`, no guard | classic `resume` inside `session.load`, old id answering | L6; Z2; gate personal | Z2 pass; `4/4` |
| `/clear` | `session.load {messages: []}`; classic `clear` naming the new id where it runs | L2, L6; T31, W3-2; gate step 1 | ticket kept on both logins |
| `/branch` | `session.load {messages}`; classic `fork` | L4, L6; Z5 | ticket moves to the new id |
| rewind | `session.load {id: running, messages}` | L5; Z9 (`isResumeSwap` false) | no mark (from = to) |
| a swap answered `{ skip }` or rejected | a guard hook, a dismissed ask | Z7, Z8 | store held during, writes resume after |
| a swap whose `next` never settles | an open ask | lane A3 (v1) | no store write while open; band still drawn |
| an id change no event explains | the guard plus a missed refresh; an engine without `session.load` | Z3, Z4, Z11, Z17 | read as a resume |
| two id changes with no `settle` between | classic-only path, refresh missed | lane A2 re-run on v2: 384 of 2954 sequences differ, every one with two or more changes and no S or T between | no other session's saved ticket overwritten (script check: the 16 touching `ticket:Y` are Y's own skill call); D1 |
| `session.start` again (reload, worker respawn) | the engine | Z12, Z13 | `for` survives in `$.state` |
| first store read fails | the store | Z15; lane A6a, A6c on v2 | nothing stored under the new id |
| a stale mark | a `/clear` never followed by a `settle`, then other changes | Z14, Z16 | the mark counts once and only from its own `from` |
| a skill call first after an unannounced change | the person | Z11 | the skill's ticket kept, stored under the new id |
| `for` unknown (id read failed at the skill call; `$.state` 0.4.0 wrote) | the engine; an upgrade reload | Z17 (restore sets `for`); adopt path by reading | D2 |
| subagent calls | `tool.call` with `agentId` | L8 | main session id: no false resume |
| `e` shapes not read live: `/btw`, a plan swap, `{}` | the engine | Z9 over the d.ts shapes | D8 |

**Attack readings** (one per §7 line; plan-time attack lane on v1, `reports/attack/report.md`; re-run on v2 by the planner with the lane's own harness):
- A1 → v1 FAIL (the skill call wiped); v2: A1b pass (`rows ["other tree: new-2 · trivial"]`, `ticket:X new-2`), A1's hold targets v1's call order and times out (`NOT RUN` on v2: harness). Changed the sketch: 2a, 2b (Q4). Holds: Z11.
- A2 → v1 439 of 2954 differ, with 4 overwrite classes; v2 384 differ, all two-unsettled-change sequences, none overwriting another session's saved ticket. Changed: 2b, 2d. Residue: D1.
- A3 → `swapping` stays above 0 while `next` is open; no store write meanwhile. Holds: Z7.
- A4 → v1 A4b, A4c FAIL (X overwritten); v2 pass. Changed: 2a (`for` in `$.state`). Holds: Z12, Z13.
- A5 → v1 A5b, A5c FAIL; v2 pass. Changed: 2b (mark from `own.for`, taken once). Holds: Z14, Z16.
- A6 → v1 A6b FAIL; v2 A6a, A6b, A6c pass. Changed: 2b, 2c. Holds: Z15.
- A7 → v1 misread `{}` as a resume; v2 `isResumeSwap({})` false, from the d.ts text. Changed: 2f. Holds: Z9.
- A8 → v1's README "never" and CHANGELOG "any" false; the guard's conditions incomplete. Changed: README and CHANGELOG rewritten in v2 with the residue stated.

**What the planner saw**:
- S1 The test kit (2.1.340) answers no successful `session.load`: a test hook may answer only `{ skip }` (`test's session.load hook was skipped: test: returned neither { skip } nor the { id } next() answered`), and the test file's import of `hooks/register` is a separate instance from the loaded plugin. The code after a bound swap (2d's mark and refresh) is read live only (R3). Not a gate ambiguity: R3 reads it.
- S2 On the base, personal login, the band is empty right after `/clear` and after `/resume` plus one turn (`graded 2/4`); stored tickets are intact (steps 3, 4 pass). The sketch reads `4/4` there. Not filed: the change removes it.
- S3 The swap hook's id read (`.catch(() => null)`) turns a failed read into "no follow before the swap"; `from` is then the held `for`, and `settle` follows at the next refresh. No wrong store write: 2c holds.
- S4 v1's `kept` and `restoredFor` reset on `session.start` and went stale on a rewind; v2 decides from `own.for` alone (Q4).
- S5 Z0 reproduced on the base at `1e80a84` (the ticket note first said `2b153c9`; the mod code is the same in both).

## 3. Contract (frozen)

| file | owner | change |
|---|---|---|
| `mods/shawarma-companion/hooks/model.ts` | implementer | `Own` gains `for?: string \| null`; `NO_OWN` has `for: null`; adds `isResumeSwap`, `boundOf` (2f), doc comments as in the sketch |
| `mods/shawarma-companion/types/index.d.ts` | implementer | `own: { ticket; isArmed; for?: string \| null }` |
| `mods/shawarma-companion/hooks/register.tsx` | implementer | 2b–2e as in the sketch: `swapping`, `keep`, `follow`; `settle` calls `follow` after the `swapping` check; the write requires `mine.for === id`; `restore`, taken writes and `onSkill` set `for`; the `session.load` and `classic.SessionStart` hooks; `onResume` and `leaving` removed |
| `mods/shawarma-companion/tests/band.test.tsx` | implementer | §4 |
| `mods/shawarma-companion/README.md`, `CHANGELOG.md` | implementer | the sketch's text: the guard's conditions as the admin page states them; the residue (D1) stated |
| `mods/shawarma-companion/.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json` | implementer | version 0.4.1, read again at Wave 4 as next after main (D7); `grep -rn '"0\.4\.0"' --include='*.json' --include='*.mjs' .` lists only these two |

Error surface: no new error reaches the person. A failed `$.session.id()` read gives `for: null` (adopted at the next `settle`, D2); a `session.load` that rejects passes the rejection on after `swapping` is released (Z8).

## 4. Tests

All in `mods/shawarma-companion/tests/band.test.tsx`, block `skills-4zmj: the session shows its own ticket` › `skills-zthu: a swap the classic SessionStart does not announce`. Synthetic engine answers only. Run: `CLAUDE_CONFIG_DIR=$HOME/.claude-personal /Users/jonathan/.local/bin/claude plugin test mods/shawarma-companion`.

- Z2 *guard* — a `/resume` where the classic event comes first, the old id still answering: X's ticket read in.
- Z3 *red* — an unannounced change is a resume. Base: `Expected: ["main-1 · trivial"]` `Received: ["other tree: wt-1 · trivial"]`.
- Z4 *red* — a `/clear` no event announces: no ticket, nothing stored under the new id (Q2). Base: `Expected: []` `Received: ["other tree: wt-1 · trivial"]`.
- Z5 *guard* — a `/branch` the classic event names (`fork`): the ticket moves.
- Z7 *red* — a store write during a swap waits; after `{ skip }`, writes resume. Base: `Expected: "wt-1"` `Received: "wt-2"`.
- Z8 *guard* — a swap that rejects: the rejection reaches the caller; later writes resume.
- Z9 *red* — `isResumeSwap`, `boundOf` over the d.ts shapes. Base: `TypeError: model.isResumeSwap is not a function.`
- Z10 *red* — a `/clear` mark counts once (K, then A, then back to K). Base: `Expected: ["other tree: wt-1 · trivial"]` `Received: ["main-1 · trivial"]`.
- Z11 *guard* (red on v1) — a skill call first after an unannounced change is kept.
- Z12 *red* — `session.start` after an unannounced change. Base: `Expected: { "ticket:X": "main-1", "ticket:Y": "wt-1" }` `Received: { "ticket:X": "wt-1", "ticket:Y": "wt-1" }`.
- Z13 *red* — `session.start` inside a swap that changes the id. Base: same text as Z12.
- Z14 *red* — a stale `/clear` mark. Base: `Expected: { "ticket:A": "main-1", "ticket:K": "k1", "ticket:Y": "wt-1" }` `Received: { "ticket:A": "main-1", "ticket:K": "main-1", "ticket:Y": "wt-1" }`.
- Z15 *red* — the first store read fails, then an unannounced change. Base: `Expected: "main-1"` `Received: "wt-1"`.
- Z16 *red* — a mark counts once: back to Y, a new ticket, then K. Base: `Expected: { "ticket:K": "wt-1", "ticket:Y": "new-2" }` `Received: { "ticket:Y": "new-2", "ticket:K": "new-2" }`.
- Z17 *red* — a restored ticket is set for its session. Base: `Expected: { "ticket:X": "gone-1" }` `Received: { "ticket:X": "gone-1", "ticket:W": "gone-1" }`.

**Existing tests that change** (plan step 2):

| test | why it breaks | new expectation | reading on the tests-commit tree (executed) |
|---|---|---|---|
| W3-1 | Q4: the classic `resume` marks nothing; until the id changes the session is Y | the middle assertion: `["other tree: wt-1 · trivial"]` (was `[]`) | base: `Expected: ["other tree: wt-1 · trivial"]` `Received: []` (red) |
| T31 | Q2: a `/clear` with no event is a resume (now Z4) | input: the classic `clear` naming the new id, as the engine sends it (L6); expectation unchanged | base: pass |
| W3-2 | the classic `clear` carried no `session_id`; the kit stamps the test session's id | input: `session_id: 'after'` (L6); expectation unchanged | base: pass |

Predicted red set on the tests commit (the sketch's tests on the base modules, `393 pass` / `12 fail`): **W3-1, Z3, Z4, Z7, Z9, Z10, Z12, Z13, Z14, Z15, Z16, Z17**; guards Z2, Z5, Z8, Z11 green.

## 5. Accept gate

- suite, lint and review per run steps 3–4. Lint: `CLAUDE_CONFIG_DIR=$HOME/.claude-personal /Users/jonathan/.local/bin/claude plugin validate mods/shawarma-companion` (sketch: `✔ Validation passed`; its output lists TypeScript errors as `error TS…` lines, none on the sketch). Pass `--base origin/main` to check_pr, and run the repo's `skills/shawarma/check_pr.py` beside the installed one, on the records at every review round. The last plans-folder commit, the ticket's run note included, comes before the gate readings.
- live-data run: R3 is the live run. Observations: the personal login, `gate/live-resume.sh $HOME/.claude-personal <worktree mod>` (sketch `graded 4/4` ×3), recorded in the PR's Verification.
- **R1** mod suite: `CLAUDE_CONFIG_DIR=$HOME/.claude-personal /Users/jonathan/.local/bin/claude plugin test mods/shawarma-companion`, reading the `N pass`, `M fail` and `Ran N tests` lines, `<graded>/<expected>` = ran / 405. Dataset: the synthetic tests of `tests/band.test.tsx`, read in aggregate; the block `skills-zthu` binds. Settle: read once on the final commit; a failure outside the block is read twice more, and PASS needs two of three with `failed: 0`. PASS: `failed: 0` (the `0 fail` line) and ran ≥ 405. Dry-run reading with the fix patched in (`.worktrees/skills-zthu-spike` at `738cd37`): `405 pass` / `0 fail` / `Ran 405 tests across 1 file.` (twice). FAIL reading on the nearest wrong fix (mutant V4: the mark taken from any session): `404 pass` / `1 fail` (Z14); on the base modules: `393 pass` / `12 fail`. Cannot run: a missing folder reads `claude plugin test: /nonexistent-dir: no such plugin folder`, no `pass` line — which differs from PASS.
- **R2** repo node suite: `node --test scripts/test/*.test.mjs`, reading `ℹ tests`, `ℹ pass`, `ℹ fail`, `<graded>/<expected>` = tests / 681. Dataset: the repo's script tests, read in aggregate; `marketplace.test.mjs` binds (the version pins). Settle: read once. PASS: `ℹ fail 0` and tests ≥ 681. Dry-run reading on the sketch: `ℹ tests 681` / `ℹ pass 679` / `ℹ fail 0`. FAIL reading on the nearest wrong fix (the marketplace entry left at 0.4.0): `ℹ tests 681` / `ℹ pass 678` / `ℹ fail 1`. Cannot run: a missing file reads `Could not find 'scripts/test/nope.test.mjs'`, no `ℹ pass` line.
- **R3** live resume on the guarded login: `docs/plans/2026-12-09-skills-zthu-resume-behind-another-hook/gate/live-resume.sh $HOME/.claude-work <run worktree>/mods/shawarma-companion`, from inside herdr, reading the four `step` lines and `graded <n>/4`, `<graded>/<expected>` = n / 4. Dataset: the scripted scenario in a scratch repository, on the work login (Team plan, the guard loaded), read case by case; step 3 binds (a new process reads C's saved ticket). Settle: read once; a FAIL is read twice more, and PASS needs two of three at `graded 4/4`. PASS: `graded 4/4`. Dry-run reading with the fix patched in (`738cd37`): `graded 4/4` (twice). FAIL reading on the base (the installed 0.4.0, no plugin folder): `step 1 … got=none FAIL` · `step 2 … got=demo-2 FAIL` · `step 3 … got=demo-2 FAIL` · `step 4 … PASS` · `graded 1/4` (twice). Cannot run: outside herdr it prints `cannot run: HERDR_WORKSPACE_ID is not set (run inside herdr)` and `graded 0/4`, exit 2 — which differs from PASS.
- orchestrator follow-ups: none beyond the PR (the ticket's to-do items are §1, §2 L1–L9 and the README).

## 6. Worst impact

A wrong or missing ticket on the band, or one session's saved ticket overwritten by another's, after a swap the mod is not told about; no file outside the mod's store is written. ⇒ adversarial lane.

## 7. Lanes

| lane | files | done when |
|---|---|---|
| 3a adversarial | read-only, scratch dir | §6's worst impact and §3's error surface, by attacks of the lane's own design · the `NOT RUN` lines A1 (its hold, on v2's call order), a planner re-run included · the hostile corpus · the `enumerate:` rows not pinned as §4 tests A2, A7, only where the implementation differs from §2's executed sketch (the orchestrator pastes the diff); executed, each finding with a reproduction and marked `listed` or `own` |
| 3b code review | read-only, scratch dir | the `mutant:` rows below · invariants and this brief · claims check on prose · §3's error surface, by attacks of its own |

Attack lines (the plan-time lane ran them on v1; the planner re-ran its harness on v2; readings in §2):

- `A1 a skill call landing while settle's follow awaits, after an unannounced change → oracle a reference table written from §2's words: the skill's ticket, stored under the new id only`
- `A2 enumerate: every sequence of length ≤3 over {skill call, tool call, unannounced change to X/Z/Y, classic resume naming X/Z/Y, classic clear naming Z/W, classic fork naming Z/W, session.load answered skip, session.load rejecting} from a session with a ticket and a store holding another session's ticket (2954 sequences, the lane's harness) → oracle the lane's reference model of §2's rules, per store key and drawn row`
- `A3 a session.load whose next never settles, then tool calls → oracle the d.ts HookBudget text and the store after each call`
- `A4 two overlapping session.loads; session.start during and after a change → oracle the store diff against the reference model`
- `A5 /clear to K, a resume to A, an unannounced change back to K, with and without a settle under K; a rewind mark → oracle K's saved ticket unchanged by A's`
- `A6 the store read of the new id, or the first read, fails then succeeds; session.id fails once → oracle nothing stored under the new id until its read succeeds`
- `A7 enumerate: isResumeSwap and boundOf over e ∈ {{id:'X'}, {messages:[]}, {messages:[r,r]}, {id:'Y',messages:[]}, {}, {id:''}, {id:7}, {messages:null}} and out ∈ {{id:'X'}, {id:''}, {id:7}, {skip:'x'}, null, undefined, {}} → oracle the d.ts SessionLoadInput/Result text and reference.md:328`
- `A8 the README paragraph and the CHANGELOG 0.4.1 entry, sentence by sentence → oracle executed behaviour; each class word names the line that searched for its counterexample`

Mutants for 3b (each patched into the sketch by the planner's scratch `zthu-mut/run.py`, which stops when a pattern does not occur exactly once and prints the patched line; `claude plugin test` on the final §4 file; outputs in `zthu-mut/<name>.txt`):

- `mutant: if (swapping > 0) return ownNow($) removed → Z7 (zthu-mut/V1-no-swap-hold.txt)`
- `mutant: if (id !== null) await follow($, id) removed → T31, W3-1, W3-15, W3-2, W3-21, Z10, Z15, Z16, Z2, Z3, Z4, Z5 (zthu-mut/V2-no-follow.txt)`
- `mutant: the write's || mine.for !== id removed → none: survives (zthu-mut/V3-store-any-owner.txt); follow leaves for === id or empties own before every write, so only a skill call reading a lagging id inside settle's awaits reaches it (D6)`
- `mutant: the mark taken from any session (keep.from === was dropped) → Z14 (zthu-mut/V4-keep-any-from.txt)`
- `mutant: the mark never taken (keep = null removed) → Z16 (zthu-mut/V5-keep-not-taken.txt)`
- `mutant: the classic clear/fork marks nothing → T31, W3-2, Z10, Z16, Z5 (zthu-mut/V6-classic-no-keep.txt)`
- `mutant: a skill call sets for: null → T48 (zthu-mut/V7-skill-no-id.txt)`
- `mutant: a restore sets for: null → Z17 (zthu-mut/V8-restore-no-id.txt)`
- `mutant: a resume leaves isOwnSet → W3-1, W3-15, W3-21, Z10, Z15, Z16, Z2, Z3 (zthu-mut/V9-resume-keeps-set.txt)`
- `mutant: swapping released outside finally → Z8 (zthu-mut/V10-no-finally.txt)`
- `mutant: isResumeSwap = e.messages === undefined → Z9 (zthu-mut/V11-resume-by-no-msgs.txt)`
- `mutant: boundOf accepts '' → Z9 (zthu-mut/V12-bound-empty-ok.txt)`
- `mutant: a taken write sets no for → T27, T35, T47, T48, W3-15, W3-21, W3-9, Z10, Z14 (zthu-mut/V13-taken-no-id.txt)`

## 8. Out of scope

Skill text; the marker format; the store format (`{ ticket, at }` under `ticket:<id>`, unchanged); the 0.3.x prune; row text and width; the pane. A finding that the kit cannot drive a successful `session.load` is the kit's (S1), not a ticket here. Out-of-diff review findings: ticket, unless the finding is in a line this diff changes.

## 9. Amendments (append-only after `run`)

| id | date | whose ruling (`<the human>` · `default`) | section | was → now | why (reads without the conversation: no id this brief does not define) |
|---|---|---|---|---|---|
| W3-R1 | 2026-12-09 | the owner ("Go with reco", option A) | §2 2b, 2c, 2a; §3 register.tsx, README, CHANGELOG; §4 | `settle` acts on whatever id it read → a refresh stops setting and taking once a later refresh has read another id (`seen`); the `/clear` mark is used up by the first id change `follow` sees, and by a refresh reading its own `from` again; the resume writes the module's value to `$.state`, not a constant; a skill call or taken write whose id read fails is set for the last id a refresh read; README and CHANGELOG state the two cases left; tests Z18–Z25 added | review round 1: overlapping refreshes, a stale `/clear` mark and a failed id read each let one session's saved ticket replace another's; README's "no session's saved ticket is overwritten" was false |
| W3-D1 | 2026-12-09 | default | §2 D1, D2 | D1 and D2 narrowed to: no id read since the process started; on an engine without `session.load`, a refresh between a `/clear`'s id change and its classic event, or between a `/branch` event and its id change, shows no ticket, and two unsettled swaps can show and save the earlier ticket | what W3-R1 leaves, read on the scratch prototype |
| W3-R2 | 2026-12-09 | the owner ("Go with reco", option A) | §2 2b, 2c; §3 register.tsx, README, CHANGELOG; §4 | a refresh whose `restore` was skipped as stale still recorded the restore → it records it only when no later read has moved on; a skill call's successful id read counts as the latest read; README states that a ticket set after an unseen change with a failed id read is dropped, and names `/clear` with `/branch` on engines without `session.load`; CHANGELOG no longer says an old update cannot show the old ticket; tests Z26–Z28 added | fix-review lane 1: after a stale refresh, a session resumed back never read its saved ticket in again; a skill call's own read did not count, so a later failed read could still let its ticket replace another session's |
| W3-R3 | 2026-12-09 | the owner ("Go with reco", option A) | §2 2c; §3 register.tsx, README; §4 | the swap hook's (`session.load`) successful id read counts as the latest read; an id read that answers late with an old id is accepted under the "last read" rule, and README says reads count in the order they answer; tests Z29 and Z30 (k=0, k=2) added | fix-review lane 2: with every other id read failing, a skill call's ticket could replace another session's saved one, and README's "never read one" was false for that case; the skill call's overwrite fix was pinned by no test |
| W3-R4 | 2026-12-09 | the owner ("Go with reco", option A) | §3 register.tsx (comments), README, CHANGELOG | no code change; README and the `seen` comment say a read made while a session swap is under way does not count; the skill-call comment names the swap read; CHANGELOG names the dropped ticket | fix-review lane 3: README's "reads counted in the order they answer" was false for a read made during a swap; a comment and the CHANGELOG lagged W3-R3 |
| W3-D2 | 2026-12-09 | default | §7 | mutant M2 (the swap hook's `seen` write after `follow`) survives; accepted as equivalent in reachable cases | lane fix3: no distinguishing reading over 42 cases |
| W3-R5 | 2026-12-09 | the owner ("Go with reco", option A) | §3 register.tsx (comments), README; §4 | no code change; README and the `seen` comment name which reads answering during a swap do not count (a refresh's, the swap hook's) and that a skill call's does; the skill-call comment points to `seen`; README says "never counted an id read"; test Z31 added | fix-review lane 4: W3-R4's sentence was false for a skill call's read and read as "started" where the code decides by the answer |
| W3-R6 | 2026-12-09 | the owner ("Go with reco", option A) | §3 register.tsx (comment), README | no code change; the swap rule says "another" swap, names the 15-second check, and a never-counted ticket goes to the next session whose id read counts | fix-review lane 5: three literal readings of W3-R5's sentence predicted a different ticket from the code |
| W4-D1 | 2026-12-09 | default | §2 2d | a marker written while a session swap is open is never taken (the update stands down for the swap); ticket skills-g5g8 | fix-review lane 6, W1 |
| W4-R1 | 2026-12-09 | the owner ("Go with reco", option A) | §5 R2 settle | R2's settle reads like R1's: a FAIL is read twice more, and PASS needs two of three at `ℹ fail 0` | R2 read `ℹ tests 681 / pass 678 / fail 1` once on `a8fda8b`: the timing-ratio test `plantime.test.mjs:394` under load (about 8), in a file the branch does not touch; ticket skills-sfdg |

## Plan ending

> **What this is about:** the eight choices the plan made on its own, each with its reading. Silence accepts each recommendation; an answer or a strike makes it a ruling.

- D1 DEFAULT — two or more session-id changes with no update between them, on the path where only the classic event arrives (an engine without `session.load`, or its refresh missed): a session made by a `/clear` or `/branch` can show the ticket of the session before the first change. Reading: the lane's 2954-sequence enumeration on v2, 384 differ, every one with two or more changes and no skill or tool call between; none overwrites another session's saved ticket (the 16 touching `ticket:Y` are Y's own skill call). Judged unreachable on 2.1.340, where `session.load`'s own refresh follows every swap (L2–L5). The README states it. Recommendation: accept.
- D2 DEFAULT — a ticket whose session is unknown (the id read failed at the skill call, or `$.state` written by 0.4.0 before an upgrade reload) is taken as the session's that the next update reads. Reading: by code reading only; Z17 pins that a restore always sets the session. Recommendation: accept.
- D3 DEFAULT — W3-1's middle assertion flips from `[]` to the old ticket (Q4: the classic `resume` marks nothing; until the id changes the session is still Y). Reading: base `Received: []`, sketch pass. Recommendation: accept.
- D4 DEFAULT — T31 and W3-2 send the classic `clear` with the `session_id` the engine sends (L6), expectations unchanged; T31's former no-event case is Z4 under Q2. Reading: both pass on the base and the sketch. Recommendation: accept.
- D5 DEFAULT — the code after a bound `session.load` has no kit test (S1); R3 reads it live on the guarded login. Recommendation: accept.
- D6 DEFAULT — mutant V3 survives: the store write's `mine.for === id` check is kept as a second line behind `follow`. Recommendation: keep it; the review lane may kill it or confirm it is equivalent.
- D7 DEFAULT — version 0.4.1, read again at Wave 4 as the next after main at merge time. Recommendation: accept.
- D8 DEFAULT — the `session.load` shapes of `/btw`, a plan swap and `{}` were not read live; `isResumeSwap` reads them from the d.ts text (a swap with `messages`, or with no `id`, is not a resume). Reading: Z9. Recommendation: accept.

unruled: D1 two unsettled id changes on the classic-only path — default accept
unruled: D2 a ticket with an unknown session is adopted — default accept
unruled: D3 W3-1 middle assertion flipped — default accept
unruled: D4 T31 and W3-2 send the engine's session_id — default accept
unruled: D5 bound session.load path read live only — default accept
unruled: D6 surviving mutant V3, check kept — default keep
unruled: D7 version 0.4.1 at merge time — default accept
unruled: D8 session.load shapes not read live — default accept
