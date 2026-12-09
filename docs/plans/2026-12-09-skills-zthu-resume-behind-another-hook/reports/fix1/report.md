## Lane fix1: review of the W3-R1 fix (`2de058a`) for shawarma-companion; control is `de43354`

**Bottom line.** The fix does what round 1 asked. All 7 regression tests that fail on `de43354` pass on `2de058a`, and the full file reads `415 pass / 0 fail`. Validate reads `✔ Validation passed`.

I found two new defects on changed lines; the pre-fix code got both cases right:
- **F1**, a lost ticket on the guard path, which 2.1.340 can reach. The fix is one line, and that line is tested here.
- **F2**, a lost ticket after a failed id read, under the rule the README states.

Three prose claims are false: F3, F4 and F5. One defect is cosmetic: F6.

**Setup.** Everything ran in `/private/tmp/claude-502/s/234468462757/scratchpad/lane-fix1/`. The worktree was not touched.
- `fix/` is the mod as archived at `2de058a`.
- `ctl/` is the `de43354` code with the `2de058a` test file. It reads `408 pass / 7 fail`: Z19, Z20 A-then-B, Z21, Z22 ×2, Z24, Z25. This matches e810f2c's message.
- `mkins.sh` builds a mod copy whose `band.test.tsx` (`2de058a`) has part files inserted, each in its own block, just before Z9 (inside the `skills-zthu` describe). `runt` runs `CLAUDE_CONFIG_DIR=$HOME/.claude-personal /Users/jonathan/.local/bin/claude plugin test <copy>` and writes `<copy>.out`.
- My probes are in:
  - `/private/tmp/claude-502/s/234468462757/scratchpad/lane-fix1/n.part`
  - `/private/tmp/claude-502/s/234468462757/scratchpad/lane-fix1/p.part`
  - `/private/tmp/claude-502/s/234468462757/scratchpad/lane-fix1/c.part`
- Each was run as `source mkins.sh; mkins <dest> <code dir> <parts>; runt <dest>`.

## Findings

**F1 — lost ticket (display; the saved entry is intact). New: the pre-fix code is right.** `register.tsx:249` together with `:313` at `2de058a`.
- **Cause.** `restore` now returns early when `seen !== id`. But `settle`'s `.then(() => { restoredFor = id })` still runs, so `restoredFor` records a read that was never applied.
- **What happens.** A refresh A reads Y and its `restore(Y)` is in flight. The id changes to X, where X has no ticket, and a refresh under X completes. A then finishes and sets `restoredFor = Y`. On `/resume` back to Y, `follow(Y)` sees `was === null` with no ticket and returns without clearing `restoredFor`. `restore(Y)` is then skipped for the rest of the process.
- **Reach.** This is the guard path on 2.1.340. A refresh that started before the swap finishes after the swap's own refresh. This is the class Z18–Z20 address.
- **Reproduction.** `n.part` test N1, using the `gated('ticket:Y')` hold.
  - Fix, `n-fix.out`: `Expected: { back: ["other tree: wt-1 · trivial"], again: [...same], store: { "ticket:Y": "wt-1" } }` / `Received: { back: [], again: [], store: { "ticket:Y": "wt-1" } }`.
  - Control `n-ctl.out`: N1 passes.
  - N1c, the same steps with no hold, passes on both.
- **Fix that works.** Variant M16, `.then(() => { if (seen === id) restoredFor = id })`. Full file `415 pass / 0 fail`; N1 passes (`v/M16.out`).

**F2 — lost ticket. New: the pre-fix code is right; the fix trades it for Z24.** `register.tsx:782` (`for: id ?? seen`) together with `:214-227`.
- **What happens.** The id changes Y→X with no refresh since. This is a classic-only `/resume`, or a `session.load` whose refresh's id read failed. Then the person calls the skill while the id read fails. The ticket is set `for: Y`. The next readable refresh reads X as a resume and drops the person's ticket.
- **Reproduction.** `n.part` N2, typed and Skill tool.
  - Fix: `Expected: { rows: ["other tree: new-2 · trivial"], store: { "ticket:X": "new-2", "ticket:Y": "wt-1" } }` / `Received: { rows: ["main-1 · trivial"], store: { "ticket:X": "main-1", "ticket:Y": "wt-1" } }`, for both typed and Skill tool.
  - Control: both pass.
- **Against the docs.** The README rule ("a ticket is set for the id it last read") predicts this. The consequence, that a skill set in the new session is dropped, is not stated. A failed id read is ambiguous, so this is a ruling, not a bug to patch blindly.

**F3 — false prose, and an overwritten saved ticket. The pre-fix code has the same overwrite.**
- **Where.** `README.md:50` says "if it has never read one since the process started, the ticket is taken as the next session's it reads". But `seen` is set only by `settle` (`:246`). The successful id reads in `onSkill` (`:778`) and in the `session.load` hook (`:862`) do not count.
- **Reproduction.** `c.part` C-b2. The skill call reads Y; every later id read fails, including its refresh's; a second skill call is made; then the id becomes X.
  - Fix: `Received: { n: 5, rows: [], store: { "ticket:X": "zz-8" } }` (X's `main-1` is overwritten).
  - Control: the same.
  - Variant `vs/` (adds `if (id !== null) seen = id` in `onSkill`): `rows: ["main-1 · trivial"], store: { "ticket:X": "main-1" }`. The `n` field mismatch there is my own oracle's call count, not the code.
- Low reach: every refresh's id read must fail.

**F4 — false prose, and wrong output that heals. The pre-fix code has the same.**
- **Where.** CHANGELOG 0.4.1 says "An update that started before the session changed no longer saves or shows the old session's ticket under the new one." `seen` orders refreshes by when their id read answers, not by when they started.
- **Reproduction.** `n.part` N3. Refresh A's `session.id` is held and answers `Y` late, after a `/clear` Y→K, a refresh under K, and `run new-2` in K.
  - Fix: `Received: { before: ["other tree: new-2 · trivial"], after: ["other tree: wt-1 · trivial"], healed: ["other tree: new-2 · trivial"], store: { "ticket:Y": "wt-1", "ticket:K": "new-2" } }`.
  - Control: identical.
  - Nothing is overwritten.
- Reach needs an id answer that arrives out of order.

**F5 — wrong output (no ticket after a `/clear`), and false prose by omission. New.**
- **Where.** `register.tsx:211`. The `/clear` mark is used up by a refresh that reads the mark's own `from` id. The README states this cost for `/branch` only ("if an update lands after a /branch event but before the id changes").
- **What happens.** On a classic-only engine, a `/clear` event arrives while the old id still answers, and a refresh lands before the id changes. The ticket is lost the same way.
- **Reproduction.** `n.part` N5.
  - Fix: `Expected: { rows: ["other tree: wt-1 · trivial"], store: { "ticket:K": "wt-1", "ticket:Y": "wt-1" } }` / `Received: { rows: [], store: { "ticket:Y": "wt-1" } }`.
  - Control: passes.
- Reachable only if a classic-only engine sends `clear` before the id switches. L6 says this for `fork` and `resume`, not for `clear`.

**F6 — cosmetic (doc comments).**
- `keep` (`:193-194`) says it is "used up by the first change `follow` sees". It is not used up when `was === null` (`:215`). Mutant M15 survives everything, so no executed reading tells the two apart.
- `seen` (`:198`) and `settle` (`:238-239`) say a refresh that read a left id "sets nothing more". It still sets `restoredFor`; that is F1.

**Observation (pre-existing, not graded as new).** `p.part` P6: a marker written through a link alias while its stat is held across a classic `/clear` and a refresh under K is never taken. Both fix and control end with `later: []`. The fix also shows `after: []`, where the control shows `["new-1 · trivial"]`.

## Call sites at `2de058a` (`register.tsx`)

| symbol | site | altered? | reading |
|---|---|---|---|
| `seen` (new) | decl :199; write :246; reads :252, :270 (×2), :313, :782 | new | Z18–Z20, Z24, N1, N2, P9, C-b2 |
| `keep` | :211 (new use), :214–215 (now used up on any change from a known id) | yes | Z21, Z22, N5, C-d |
| `keep` | set at :887 (classic) | effect changed: the mark can be used up by an old-id refresh before the switch | C-d: fix `rows []` (README states it); control moves the ticket. N5 for `/clear` |
| `keep` | set at :874 (`session.load`) | after `:863`'s `follow` used up a stale mark from the same id | by code only: the kit cannot bind a swap (S1) |
| `follow` | :247 (settle) | yes | Z21, Z22, Z25 |
| `follow` | :863 (`session.load`, before `next`) | same body changes | by code; it adds no new early return |
| `settle` | :608 (refresh) | yes: early return :252 | Z18–Z20 |
| `settle` | :719 (15 s check) | same function | by code only (no probe drove the check across a swap) |
| `restore` | :249 | yes: the early return still sets `restoredFor` | F1 / N1 |
| `onSkill` | :816 (Skill tool), :851 (typed) | `for: id ?? seen` | N2 (both), P9, Z24 |
| `setOwn` | :270 (taken: seen guard, `id ?? seen`) | yes | Z24 (M8), P6 (M6) |
| `setOwn` | :315 (restore, now behind :313) | yes | Z19 (M4) |
| `setOwn` | :782 | yes | P9 (M9) |
| `own` writes | :171, :180, :218 unchanged; :222 unchanged | no | — |
| `ownAtom` writes | :182, :219 unchanged; :227 `() => NO_OWN` → `() => own` | yes | Z25 (M10) |
| `isOwnSet` | :181, :223, read :315 | no (:315 is now skipped on a stale restore) | Z19 |
| `skillSeq` | :224, :256, :269, :783, :822 | no: the resume branch's condition is unchanged; only the comment changed | — |
| `restoredFor` | :225, :248–249, :277, :794 | yes at :249 | F1 |

## Mutants

Each mutant is patched into `fix/` by `/private/tmp/claude-502/s/234468462757/scratchpad/lane-fix1/mut/run.py`, which stops unless its pattern occurs exactly once. The full `2de058a` test file is used. Outputs are `mut/<name>.txt`; the log is `mut/mut.log`.

| mutant | pass / fail | red set |
|---|---|---|
| M1 `seen = id` removed | 310 / 68 (output cut before the totals) | many, including Z18–Z25 |
| M2 `:252` return removed | 415 / 0 | **survives** |
| M3 `:252` inverted | 360 / 52 (output cut) | many |
| M4 restore `seen` check removed | 414 / 1 | Z19 |
| M5 restore check inverted | 385 / 28 (output cut) | many |
| M6 `:270` seen guard removed | 415 / 0 | **survives** the file; killed by P6 (`after: ["new-1 · trivial"]` against the fix's `[]`) |
| M7 `:270` guard inverted | 392 / 23 | many |
| M8 taken `id ?? seen` → `id` | 414 / 1 | Z24 |
| M9 `onSkill` `id ?? seen` → `id` | 415 / 0 | **survives** the file; killed by P9: fix passes, M9 and control give `ticket:X` overwritten. Add P9 |
| M10 resume `() => own` → `() => NO_OWN` | 414 / 1 | Z25 |
| M11 same-id `keep = null` removed | 413 / 2 | Z22 ×2 |
| M12 same-id `keep.from` inverted | 413 / 2 | Z22 ×2 |
| M13 `:215` `keep = null` removed | 414 / 1 | Z21 |
| M14 `:215` used up only on a move | 414 / 1 | Z21 |
| M15 `:215` used up always (`was === null` too) | 415 / 0 | **survives**, and passes all lane and own probes too |
| M16 (variant) `restoredFor` set only if `seen === id` | 415 / 0 | passes N1 (the proposed fix for F1) |

What the survivors mean:
- **M2 is behaviourally equivalent on every executed probe** (`v/M2.out` has the same red set as the fix). By code, `:270`, `:313` and `:277`'s `mine.for !== id` already block every set and write that `:252` blocks.
- **M15 is near-equivalent.** It differs only for a held ticket with no ticket and no known id after a mark, which needs a too-long skill name and a failed id read. There is no executed reading.

## Reproductions re-run (fix `2de058a` against control `de43354`)

Lane 3a, from the `*.part` files (`r3a/*.out`):

| test | fix | control | finding |
|---|---|---|---|
| main.part | 9 pass / 1 fail | 5 pass / 5 fail | |
| B1 (3a-F3) | pass | fail | |
| B2 A-then-B (3a-F1) | pass | fail: Y=`main-1` | |
| B4 ×2 (3a-F5) | pass | fail | |
| B3 (3a-F4) | fail: `{"ticket:X":"wt-1"}` | fail | the README residue "never read" |
| C5 (3a-F2) | fail: `[]` | fail | the README residue |
| H3 `{}` (3a-F6) | fail | fail | already ticketed as skills-5yzm |
| A1 | 3 / 3 | 3 / 3 | |
| trace | 1 / 1 | 1 / 1 | |

Lane 3b (tests.txt and tests2.txt): fix `421 pass / 1 fail`; control `412 / 10` (`r3b-*.out`).

| test | fix | control | finding |
|---|---|---|---|
| B2 (3b-F3) | pass | fail | |
| K3 (3b-F2) | pass | fail | |
| B3 (3b-F1) | fail | fail | residue |
| B1, B4, K5, K7 | pass | pass | |

## Claims that held (executed)

- README "a ticket is set for the id it last read": Z24 and P9 pass.
- README classic-only `/clear` id-before-event: C5 gives `[]`.
- README `/branch` event-before-id: C-d gives `rows [], store {Y}`, and the control moves the ticket, so the sentence is live.
- README two unsettled swaps "can show, and save, the ticket of the session before the first swap": C-e passes on both, with K=`wt-1` and X=`main-1` kept.
- The README no longer claims "no session's saved ticket is overwritten".
- CHANGELOG "A `/clear` or `/branch` moves the ticket … as before": Z5 and T31 pass. The exceptions on classic-only engines are C-d and N5 (F5).
- CHANGELOG "no longer saves … the old session's ticket under the new one": Z18 and Z20 hold. The "shows" half fails under F4.
- The doc comments on `onSkill` and `skillSeq` hold by code (P9).
