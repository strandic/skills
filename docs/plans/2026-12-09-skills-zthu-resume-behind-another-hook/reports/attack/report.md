## ATTACK LANE report: skills-zthu, sketch dcbd09b

Everything ran in `/private/tmp/claude-502/s/234468462757/scratchpad/lane-attack/`. Nothing was written to the repo or its worktrees. I kept the copies under these names:
- `mod/`: copy of the sketch.
- `atk/tests/targeted.test.tsx`: A1, A3–A7.
- `enum/tests/enum.test.tsx`: A2. Raw diffs are in `enum.out` and `enum.diffs.jsonl`.
- `a3b/`: the A3b test.
- `base/`: the base commit 1e80a84.

Every test command was `CLAUDE_CONFIG_DIR=$HOME/.claude-personal /Users/jonathan/.local/bin/claude plugin test <copy>`. The test files reuse lines 1–230 of `band.test.tsx` (the `world` fake), so the fake engine is the sketch's. The oracles are my own: a reference model written from the Design text, the d.ts and docs text, and the base commit run.

The sketch copy reads `397 pass / 0 fail`, as stated.

The base commit (1e80a84) shows the defect. Skill call wt-1 under Y, then the id changes to X with no event: `RAW B1.store {"ticket:X":"wt-1","ticket:Y":"wt-1"}`. X's stored ticket main-1 is overwritten.

### Sources
- d.ts 1878–1879 (classic chain order): verified. "The chain is [managed settings hooks, ...hooks modules, the other settings hooks as core]".
- d.ts 6808–6822 (`session.load`): verified. "next(e) resolves { id } once the new one is bound. e is pinned." It is raised for /resume, /clear, /branch, /btw, /rewind or a plan swap.
- d.ts 17518–17560: verified.
  - SessionLoadInput: "{ id } resumes, { messages: [] } clears, { messages } branches, and both rewind". `id` absent means "a new session".
  - SessionLoadResult: "{ id } is core's alone".
- d.ts 20594–20612 (tiers): verified.
- d.ts 3882 (`session.id`): verified at 3881–3882. "Returns the session's id (the transcript file's name)".
- reference.md line 328: verified. It also says a hook may ask the person first, and a dismissed ask rejects.
- Admin page, "Know which hooks of a user's mod don't run": verified.
  - The table lists `classic.<Event>`; `session.load` is not on it.
  - The guard is `sec-default@builtin`, debug name `cc-plugin-sec-default`. It loads with managed settings, **or a `managed-mcp.json`**, or a Team/Enterprise `/login`. A `CLAUDE_CODE_OAUTH_TOKEN` session does not count as that login.
  - Two remedies: install the mod as the organization's own, or leave the guard out of `prependPlugins`.

### Lines

**A1: a skill call lands while Q2's `onResume` awaits `$.session.id()`**
- Run: `targeted.test.tsx` A1, holding the 2nd `session.id` call after the change. Also A1b, with no hold.
- Raw:
  - `A1.held {"isHeld":true,"calls":2}`
  - `A1.afterTyped.rows ["main-1 · trivial"]`
  - `A1.store {"ticket:X":"main-1","ticket:Y":"wt-1"}`
  - A1b gives the same.
- Reference: rows `new-2`, store X=`new-2`.
- **Reading: FAIL.** The hold is not needed. A skill call that is the first event after an unannounced change gets wiped:
  1. `onSkill` sets the skill's ticket.
  2. Its refresh reaches `settle`, which sees the change only now.
  3. `onResume` resets `own` and the skill's ticket is gone.
- Nothing wrong is stored, but the skill call is lost.
- This contradicts the README sentence "A skill call made before the saved entry is read wins over it".

**A2: every sequence of length ≤3**
- Run: `enum.test.tsx`, 14 steps:
  - S (skill call), T (tool call), K (load answered skip), J (load rejected);
  - U, unannounced change, to X, Z or Y;
  - R, classic resume, to X, Z or Y;
  - C, classic clear, to Z or W;
  - F, classic fork, to Z or W.
- 2954 sequences, compared per store key and per drawn row.
- Raw: `2515 pass / 439 fail`, 31 minimal failing sequences.
- No sequence overwrote the pre-existing X or Y entry with another session's ticket. A script check for that case returned `[]`.
- Failure classes:
  - **C1 (real, ~40 sequences):** `U:X S`, `U:Z S` and their extensions. Same as A1: the skill ticket is lost and not stored under the new id.
  - **C2 (24 minimal):** an unannounced change, then a classic clear or fork with no settle between (`U:X C:Z`, `U:Z F:W`, …).
    - The clear carries Y's old ticket to the new id, not the in-between session's.
    - Example `U:X C:Z`: reference Z=main-1, got Z=wt-1.
    - The classic clear handler could see the id change but does not check it.
  - **C3 (stuck `leaving`):**
    - `R:X U:Y`: rows empty, Y never restored.
    - `R:X U:Y S`: the band shows k3 but store Y stays wt-1.
    - Cause: `leaving` = Y never clears while Y answers.
    - Also `R:X C:Z`: X's ticket is never read, so Z gets nothing.
    - Live, this needs a `session.load` refresh that never reaches `settle`, for example `isCwdLost`, where `refresh` throws before `snapshot`.
  - **C4:** `C:Z R:Z` (a resume naming the id just cleared to) resets the ticket. The rule "a resume of the running session changes nothing" does not hold here: `onResume` compares the target with `restoredFor`, not with the id answering.
  - **C5 (rows only, the mod cannot see these):** `U:X R:Z U:X` and the like. These are intermediate states the mod cannot observe; they are model artifacts, not defects.

**A3: a `session.load` whose `next` never settles**
- Oracle text (HookBudget, d.ts ~7843): "Each bounds the hook's OWN time: the clock stops while a `next(e)` call or any `$` call of the hook's is in flight". So no budget bounds `swapping`.
- Raw:
  - `A3.loadState "pending"`
  - `A3.rows ["other tree: new-2 · trivial"]`
  - `A3.store {"ticket:Y":"wt-1"}`
- **Reading:** `swapping` stays >0 for as long as `next` is open. While it is, no store write happens and nothing is restored or taken by an armed watch. The band shows new-2 but the store keeps wt-1. Writes come back only when the hook settles.
- **A3b (extra):** a write that started before the swap lands during it.
  - Raw: `A3b.beforeRelease {"isHeld":true,"inSwap":true,"store":{"ticket:Y":"wt-1"}}`, then `A3b.afterWriteDuringSwap {"inSwap":true,"store":{"ticket:Y":"new-2"}}`.
  - It is keyed under the id read before the swap, so it does no harm.
  - But "stores no ticket while a swap runs" is false as a timing claim: `swapping` is checked once, before several awaits that come ahead of the write.

**A4: overlapping loads and reload**
- A4a, a skip nested inside a skip:
  - Raw: `inner {"skip":"depth 2"}`, `duringOuter {"ticket:Y":"wt-1"}`, `store {"ticket:Y":"new-2"}`.
  - PASS.
- A4b, `session.start` raised during a swap that changes the id:
  - Raw: `A4b.store {"ticket:X":"wt-1","ticket:Y":"wt-1"}`.
  - **FAIL: X's main-1 is overwritten.**
- A4c, `session.start` after an unannounced change with no refresh between:
  - Raw: `{"ticket:X":"wt-1","ticket:Y":"wt-1"}`.
  - **FAIL, same cause.**
  - `session.start` sets `restoredFor = null`, which turns off the Q2 check. `restore` then keeps the held ticket and writes it under the new id.
  - Per d.ts ~6733–6737, a later `session.start` fires at an enable, a worker respawn or a reload.
- A true module re-run: **NOT RUN.** The kit has no reload verb. By code reading, a re-run zeroes `swapping`, `kept`, `restoredFor` and `leaving`, while `own` comes back from `$.state`, so the A4c outcome follows. A re-run during a swap also lets writes happen during it, because the new instance has `swapping = 0`.

**A5: /clear to K, resume to A, unannounced change back to K**
- A5a, with a refresh under K:
  - Raw: `A5a.store {"ticket:A":"main-1","ticket:Y":"wt-1","ticket:K":"wt-1"}`.
  - PASS.
- A5b, no refresh under K, and K already stored k1:
  - Raw: `A5b.store {"ticket:A":"main-1","ticket:K":"main-1",...}`.
  - **FAIL: K's stored ticket is overwritten with A's.**
  - `kept` = K is stale. It is cleared only at K's own restore, which never ran. So the change back to K skips Q2, and `restore` keeps the held ticket because `isOwnSet` is true.
- A5c, a stand-in for rewind (`kept` set to the running id Y), then resume to A, then back to Y:
  - Raw: `A5c.store {"ticket:A":"main-1","ticket:Y":"main-1"}`.
  - **FAIL: Y's wt-1 is overwritten.**
  - Code reading: a real rewind sets `kept = bound` = the running id. `settle` never restores that id (`id === restoredFor`), so `kept` is never cleared. A rewind makes `kept` stale until the next /clear or /branch.

**A6: store read failures**
- A6a, `store.get` of the new id rejects once, then succeeds:
  - Raw: after the failure, store unchanged and rows `[]`. Final `{"ticket:X":"main-1","ticket:Y":"wt-1"}`, rows main-1.
  - PASS.
- A6b, the first read of Y fails, so `restoredFor` is never set; then a skill call, an unannounced change to X, and the store recovers:
  - Raw: `A6b.store {"ticket:X":"wt-1"}`.
  - **FAIL: X's main-1 is overwritten by the old ticket.** The Q2 guard `restoredFor !== null` leaves out exactly this state.
  - Code reading: the same happens after `onResume` followed by a failed `restore`, then a second unannounced change.
- A6c, `session.id` fails during the change:
  - Raw: final X=main-1, Y=wt-1.
  - PASS.

**A7: `isKeptSwap` and `boundOf` grid**

Raw output:

| Input | Result |
| :- | :- |
| `isKeptSwap {id:'X'}` | false |
| `isKeptSwap {messages:[]}` | true |
| `isKeptSwap {messages:[r,r]}` | true |
| `isKeptSwap {id:'Y',messages:[]}` | true |
| `isKeptSwap {}` | false |
| `isKeptSwap {id:''}` | false |
| `isKeptSwap {id:7}` | false |
| `isKeptSwap {messages:null}` | true |
| `boundOf {id:'X'}` | "X" |
| `boundOf` of `{id:''}`, `{id:7}`, `{skip}`, null, undefined, `{}` | null |

Against the docs:
- **`{}` is misread.** The docs allow it ("absent, a new session"; `messages` absent means what the session named holds). That reads as a /clear-like new session, but the code treats it as a resume and drops the ticket. No live reading covers `{}`.
- `{id:''}`: the docs allow any string. Read as not kept; `boundOf` reads it as no id. Degenerate.
- `{messages:null}` and `{id:7}`: outside the type; no issue.
- **No live reading of `e` for `/btw` or a plan swap**, though the d.ts says both raise `session.load`.
- **A7b:** a test hook that answers `{ id }` gives `{"err":"HooksError: no implementation for session.load"}`. This confirms the kit limit.

**A8: claims**

README:
- "Claude Code's built-in guard does not run a user-installed mod's hooks on classic events such as `SessionStart`": verified against the admin doc.
  - The condition is incomplete: it leaves out `managed-mcp.json`.
  - "signed in with a Team or Enterprise plan" is wrong for a `CLAUDE_CODE_OAUTH_TOKEN` session.
- "The mod then learns of a `/resume`, `/clear` or `/branch` from the session swap itself (`session.load`)": live readings only. No kit test reaches the bound path (A7b).
- "it shows the ticket saved for the new id, or none, and **never** saves the old ticket under the new id": **false.**
  - Searched by A4b, A4c, A5b, A5c, A6b and A2.
  - Counterexamples: A6b and A4b/A4c save the old ticket under the new id. A5b and A5c save another session's ticket.
- "An administrator can let the classic hooks run by installing the mod as one of the organization's own": verified. The doc also gives a second remedy (leave the guard out of `prependPlugins`).
- The unchanged sentence "A skill call made before the saved entry is read wins over it" is now **false on the Q2 path** (A1, A1b, A2 class C1).

CHANGELOG 0.4.1:
- The defect sentence ("saved the old session's ticket under the resumed session's id"): reproduced on base (B1).
- "stores no ticket while a swap runs": true for writes started during a swap (A3). False for a write started before the swap (A3b), and for a module re-run (code reading).
- "treats **any** session id change no event explains as a `/resume`": **false.**
  - Searched by A2, A4c, A5b, A5c and A6b.
  - The change is not treated as a resume when `restoredFor` is null (A6b, A4c) or when the new id equals a stale `kept` (A5b, A5c).
- "A `/clear` or `/branch` keeps the ticket as before": held in A2 for C and F alone. It does not hold for `C:Z R:Z` (class C4). Through `session.load`: NOT RUN (kit limit).

### Spike-rule flags
- **New await between a check and its write.**
  - In `settle`, the Q2 check, then `await onResume` (`session.id`, `$.state` update), then `await restore`, then the write. A skill call landing inside those awaits is wiped (A1).
  - The `swapping` check runs once at the top. The awaits that follow (restore, prune up to 2 s, stat, versioned get) let a write land during a swap (A3b).
- **A catch turning an error into an empty value on the path.** `restore`'s rejection only logs, leaving `restoredFor = null`. That turns off Q2 for the next change (A6b).
- **Doc comments made false.**
  - `kept`: "`session.load` with no `id`" is false: a rewind has an id and sets `kept`. "cleared at its own restore" is also false for a rewind, because that id is never restored (A5c).
  - `swapping`: "no stored ticket is read or written meanwhile" (A3b).
  - The README and CHANGELOG sentences above.

### Test expected values not independent of the sketch
- **Z9** asserts the code's choices, not the docs: `isKeptSwap({})` false, `boundOf({id:''})` null. The docs read `{}` as a new session.
- **T31 "D5 /clear: a new session id keeps the ticket…" and W3-2:** the sketch edited their inputs, adding a classic clear and `session_id: 'after'`, so the tests pass under the new rule. Without them, T31's original scenario now loses the ticket (Z4). The expected values are unchanged, but the inputs were bent to fit the sketch.
- No live reading is cited that a classic `clear`/`fork` `session_id` names the new id. Only resume's was relied on before. The kit otherwise stamps the test session's id.
- **No automated test covers the fix path itself**: `session.load` bound, then `kept` or refresh, then Q2 (kit limit). It rests on live readings alone.

### Ticket to-do items
1. "Confirm in the work session": live readings are stated in the brief. No test, which is acceptable for a live item.
2. "Find a way to catch an in-process /resume without classic": done by `session.load` and Q2.
   - The ticket says "lessons.md warns that `$.session.id()` lags on some paths, so test each path".
   - Live readings cover /clear, /resume, /branch, rewind, `--continue` and subagent calls.
   - **No reading, test or doc covers `/btw`, a plan swap, or a `session.load` refresh that skips `settle` (cwd lost).**
3. "Or accept the gap and document": the README is changed, but its "never" claim is false (A8).

### Suggested priority
- **Damaging (a stored ticket of another session overwritten):**
  - A6b (first restore failed, then an unannounced change);
  - A4b/A4c (`session.start` or reload resets `restoredFor`);
  - A5b/A5c (stale `kept`; rewind makes it stale every time).
- **Lossy:** A1 / C1 (a skill call after an unannounced change is wiped).
- **Low:** C2–C4, A3b, `{}` misread.
