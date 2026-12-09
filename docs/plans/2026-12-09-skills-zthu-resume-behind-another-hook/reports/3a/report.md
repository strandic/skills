## Lane 3a (adversarial) report: skills-zthu, fix commit de43354 (base 1e80a84)

**Bottom line:** 7 findings. One is a new problem on an engine without `session.load` (F2). One race overwrites another session's saved ticket (F1); the base does the same. Two show that the D1 and D2 readings in the brief understate what happens (F4, F5). A1 now runs on v2's call order and holds. Its oracle reads the same on the base, so I added two probes that only the fix passes.

### Setup
- Everything ran in `/private/tmp/claude-502/s/234468462757/scratchpad/lane-3a/`. Nothing was written to the worktree.
- `fix/` and `base/` are `git archive` copies of de43354 and 1e80a84. The `fix/` copy's own suite reads `405 pass / 0 fail / Ran 405 tests across 1 file.`
- Each attack copy holds the mod plus one test file: lines 1–230 of `band.test.tsx` (the `world` fake), then `helpers.part`, then one `*.part` file of attacks. Build and run it like this:
  ```
  cd /private/tmp/claude-502/s/234468462757/scratchpad/lane-3a; source mk.sh; mk <copy> fix|base <part>
  CLAUDE_CONFIG_DIR=$HOME/.claude-personal /Users/jonathan/.local/bin/claude plugin test /private/tmp/claude-502/s/234468462757/scratchpad/lane-3a/<copy>
  ```
  Outputs are in `<copy>.out`.
- Every attack ran on the fix and on the base as the control.
- `m-v3/` is the fix with mutant V3 patched in (the store write's `|| mine.for !== id` removed).

**Oracle independence:**
- The binding reading is always the test's own store `Map`, read directly. It does not go through the mod's parser.
- Expected values are written by hand from §2 and §6 and from the test names Z14 and D5.
- The `world` fake stands in for the engine. It is shared with the suite, not with the code under test.
- Row readings go through the mod's own rendering. I use them only as a second reading.

**Hold technique for v2:** a test hook `on('state.set', (_$, e, next) => …)` sits above the kit's bottom for `$.state`. It can await a gate and then call `next(e)`. Holding the `own` write whose value is `{ticket:null, …, for:null}` pauses `follow`'s resume branch exactly at its `update` await. A test `state.get` hook answering `{ value: { value, version } }` replaces the `$.state` copy of `own` that the module reads in.

### Findings

**F1 (own): overwritten saved ticket. Two refreshes overlap an id change, and the first stamps its old id on the other session's ticket.**
- Sequence:
  - The store holds X=main-1 and Y=wt-1, and the id is Y. Refresh A (`bash`) reaches `restore(Y)` and stalls in `store.get ticket:Y`.
  - The id changes to X. Refresh B restores X: `own = {main-1, armed, for X}`. B stalls in `prune` (`store.keys`).
  - A is released first. Its armed watch takes main-1 and calls `setOwn({ticket: taken, isArmed:false, for: id})` with id = Y, which is a changed line. The write check then passes and A writes Y=main-1.
- Oracle (§6): Y's saved ticket is unchanged.
- Expected `{ "ticket:X": "main-1", "ticket:Y": "wt-1" }`; fix received `{ "ticket:X": "main-1", "ticket:Y": "main-1" }`.
- Trace (`t-fix`): `get ticket:Y` [A held] · `get ticket:X` · `own {"ticket":"main-1","isArmed":true,"for":"X"}` · `keys` [B held] · … · `own {"ticket":"main-1","isArmed":false,"for":"Y"}` · `set ticket:Y="main-1"`.
- Base control reads the same (`Y: main-1`), so this is not new, but the fix does not remove it.
- The same harness with B released first is B2 `B-then-A`. The fix passes it and the base fails it (`Y: main-1`).
- Reach: A must be the first settle for Y (a restore in flight), for example the 15 s check or a subagent call. It must be overlapping a swap whose refresh is midway through `prune`. Because `swapping` is checked once, before these awaits, this can also happen on the guard-on path.
- Possible fix: in the watch, take only when `now0.for === id`, or skip the watch when `(await ownNow($)).for !== id` after `restore`.
- Reproduction: `main.part` B2 (`m-fix`, `m-base`) and `trace.part` (`t-fix`).

**F2 (own): wrong output, worse than the base. A `/clear` loses its ticket when a refresh lands between the id change and the classic `clear` event.**
- Sequence: skill `run wt-1` in Y, then `bash`; the id becomes K; `bash`; classic SessionStart `{source:'clear', session_id:'K'}`; `bash`.
- Oracle: D5, a `/clear` keeps the ticket.
- Expected `["other tree: wt-1 · trivial"]`.
  - Fix: received `[]`, store `{"ticket:Y":"wt-1"}`.
  - Base: passes, store `{"ticket:Y":"wt-1","ticket:K":"wt-1"}`.
- The cause: `follow` reads K as a resume and drops the ticket. The late event then sets no mark because `own.for` is null.
- This is outside D1, since there is only one id change. It can only happen when the classic event arrives without `session.load`. On 2.1.340 the event fires inside `session.load` (L6), where `swapping` blocks `settle`, so I judge it unreachable there.
- Reproduction: `more.part` C5 (`c-fix`, `c-base`).

**F3 (own): cosmetic and latent. The `$.state` copy of `own` stops matching the module's value after A1's race.**
- Cause: `follow`'s resume branch writes `update($, ownAtom, () => NO_OWN)`, a constant. When that write is held and a skill call's write lands first, the kit refuses the held write on its version, and `update` applies the constant again.
- Raw reading:
  - `{"v":{"ticket":null,"isArmed":true,"for":null},"out":{"value":{"isSet":false,"version":14}}}`
  - then `{… "isSet":true,"version":15}`
  - `B1.landedEnd {"ticket":null,"isArmed":true,"for":null}`
  - while the band shows new-2 and the store holds X=new-2.
- Expected `{ticket:"new-2", isArmed:false, for:"X"}`. The base stays consistent (`landedEnd {"ticket":"new-2","isArmed":false}`).
- Follow-through: `$.state` is read only at module load. After a reload, `restore` would read X=new-2 back from the store. That step is by code reading only and was NOT RUN, because the kit has no reload verb.
- Fix: `() => own`, as the move branch already does.
- Reproduction: `main.part` B1 (`m-fix`, `m-base`).

**F4 (listed, residue D2): overwritten saved ticket. D2's reading does not say this.**
- Sequence: the id read fails for the skill call and for its refresh; then the id becomes X, where X saved main-1; `bash`.
- Expected (§6) `{ "ticket:X": "main-1" }`; received `{ "ticket:X": "wt-1" }` on both fix and base.
- D2 says the ticket is "taken as the session's that the next update reads". That means another session's saved ticket gets overwritten, which is §6's worst impact. D2 was read "by code reading only", so this run supplies the reading the brief lacked.
- Reproduction: `main.part` B3.

**F5 (listed, residue D1): overwritten saved ticket, and a wrong ticket on the band. This contradicts D1's "none overwrites another session's saved ticket".**
- Sequence (classic-only path): the store holds K=k1; classic `clear` Y to K marks `keep={Y,K}`; the id goes to K and back to Y with no settle at K; `bash` at Y; then the id becomes K; `bash`.
- Cause: `follow` returns early on `was === id` without dropping the mark, so the stale mark survives the return to Y and later moves Y's ticket onto K.
- Expected (Z14's words) K=`k1`:
  - received `wt-1`;
  - with a new skill `run new-2` made in Y after the return, K received `new-2`. That is a ticket set after the clear, which is not what D1 describes.
- The base reads the same.
- Reproduction: `main.part` B4.

**F6 (own, hostile, already in the base): if the `$.state` copy of `own` is `{}`, X's saved entry is rewritten with no `ticket` field.**
- Store reads `{}` from my `tickets()` helper (the entry is left with `at` only), on both fix and base.
- This needs corrupted state. Severity: low.
- Reproduction: `hostile.part` H3 "empty object".

### A1, on v2's call order (`a1.part`; copies `a1fix`, `a1base`)
- The hold is on `follow`'s NO_OWN state write. The fix engaged it: `isHeld true`.
- A typed skill call (A1-typed) and a Skill tool call (A1-skill) both land while it is held. Fix:
  - `rows ["other tree: new-2 · trivial"]`
  - `store {"ticket:X":"new-2","ticket:Y":"wt-1"}`
  - This equals the oracle (the skill's ticket, stored under the new id only): `3 pass / 0 fail`.
- Liveness: the base gives the same rows and store, without the hold engaging (`isHeld false`, since the base has no `follow`). So A1's oracle cannot tell the fix from the base.
- Probes that only the fix passes:
  - A1-tool, with the hold engaged and a plain tool call landing. Fix reads rows `["main-1 · trivial"]`, X=main-1, Y=wt-1; base reads X=`wt-1`.
  - L0, the Z0 shape. Fix reads X=main-1; base reads X=`wt-1`.
- Planner re-run of A1b: passes on fix and base, `{"ticket:X":"new-2","ticket:Y":"wt-1"}`.

### Hostile corpus (`hostile.part`; copies `h-fix`, `h-base`; fix 22 pass / 1 fail, which is F6)
- **H1:** classic SessionStart with these source / `session_id` values, then the id becomes Z (Z saved z-1):
  - clear Z and fork Z: the ticket moves (Z=wt-1).
  - resume Z, compact Z, startup Z, `Clear` (wrong case), id `7`, id `''`, id equal to the current one (`Y`), clear W then Z, and `__proto__`: all read as a resume (rows z-1, Z=z-1, Y=wt-1).
  - The base fails 8 of these 11 (it carries wt-1 into Z), so the probe is live.
- **H2:** `$.session.id` answers `''`, `7` or `null`. These are read as unknown: nothing is stored and Y and X are unchanged on both versions.
  - It answers `"__proto__"`, `"null"` or `"ticket:Y"`. The fix reads each as a resume and writes no `ticket:<id>`. The base writes `ticket:__proto__`, `ticket:null` and `ticket:ticket:Y` = wt-1.
- **H3:** the `$.state` copy of `own` is read in under id X (X saved main-1):
  - The 0.4.0 shape (no `for`) is taken as X's: X=wt-1, as D2 says, on both fix and base.
  - `for` = `''`, `7` or `W`: the fix reads a resume (X=main-1); the base writes X=wt-1.
  - `{ticket:null}`: X=main-1 on both.
  - `{}`: F6.
- The `session.load` `e` and `out` shapes are already pinned by Z9. The A7 grid was not required, because the diff equals the sketch.

### What held (fix readings)
- **A1-tool:** see above.
- **B2 B-then-A:** store X=main-1, Y=wt-1.
- **B5:** a skill call for X lands while a settle that read Y waits in `restore`. Final store `{"ticket:X":"new-2","ticket:Y":"wt-1"}`. The base gives Y=`new-2`.
- **D6 (V3 is not an equivalent mutant):** with V3 patched in (`m-v3`), B5 reads Y=`new-2` and B2 B-then-A reads Y=`main-1`. Both are overwrites, so the `mine.for !== id` check carries weight; keep it.
- **B6:** the swap hook's own id read hangs. The swap waits until the engine clock advances 2 000 ms, then resolves (`pending` → `resolved`). This is bounded by RUN_MS and no error reaches the person, consistent with §3.
- **C1:** an unannounced change, then a swap answered `{skip}`, then a tool call: X=main-1, Y=wt-1, rows main-1. The base gives X=wt-1.
- **C2:** a swap changes the id, a refresh runs inside it, and the swap rejects. The rejection reaches the caller and the store ends X=main-1, Y=wt-1. The base gives X=wt-1.
- **C6:** a rewind shape (`{id: running, messages: []}`) answered `{skip}`: nothing changes.
- **C7:** a subagent tool call is the first call after the change: X=main-1. The base gives X=wt-1.
- **C8:** Y to X to Y with refreshes, and a skill call in X. The store ends `{"ticket:X":"new-2","ticket:Y":"wt-1"}` and the rows show wt-1, so it is stable on a second pass. The base gives Y=new-2.

### Not run
- The code that runs after a bound swap (the mark and refresh after `next` resolves `{id}`). The kit only lets a test answer `{skip}` (S1). The test's `$` is also refused `state.get` for this mod (`$.state.get refused: its hooks module does not call it`), so a second, fresh instance of the module cannot stand in for it.
- A real module reload, which F3's follow-through depends on. The kit has no reload verb.

### Severity summary
- Overwritten saved ticket: F1 (base has it too, not removed by the fix), F4 (D2), F5 (D1).
- Wrong output: F2 (worse than the base; engine without `session.load` only).
- Cosmetic or latent: F3, F6.
