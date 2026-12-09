## Lane fix2: review of the W3-R2 fix (`a5c9be2`) for shawarma-companion; control is `2de058a`

**Bottom line.** The fix holds. On `a5c9be2` the full test file reads `418 pass / 0 fail`, and validate reads `✔ Validation passed`. The control (`2de058a` code with the `a5c9be2` tests) reads `416 / 2`, with Z26 and Z28 red. Z27 (P9) passes on both, so it guards mutant M9, not this fix.

The new `seen = id` in `onSkill` also fixes a defect the round did not name: on `2de058a`, Y's saved ticket was overwritten with no id-read failure at all (F-S below). No test in the file pins that case, and moving the new line after `setOwn` passes the whole file.

I found one new defect on the changed lines: **G2/F-D3**, a lost ticket with low reach. Two items are pre-existing, and one is a gap in test coverage.

**Setup.** Everything is in `/private/tmp/claude-502/s/234468462757/scratchpad/lane-fix2/`. The worktree was not touched.
- `fix/` is the mod archived at `a5c9be2`.
- `ctl/` is the `2de058a` code with the `a5c9be2` test file.
- `mkins.sh` holds `mkins <dest> <src> <parts…>`, which inserts part files before Z9 inside the `skills-zthu` describe, and `runt <dir>`, which runs `CLAUDE_CONFIG_DIR=$HOME/.claude-personal /Users/jonathan/.local/bin/claude plugin test <dir>` and writes the output to `<dir>.out`.
- My probes:
  - `/private/tmp/claude-502/s/234468462757/scratchpad/lane-fix2/f.part` (attacks)
  - `/private/tmp/claude-502/s/234468462757/scratchpad/lane-fix2/sweep.part` (microtask sweep, k=0..150)
  - `/private/tmp/claude-502/s/234468462757/scratchpad/lane-fix2/g.part` (claims)
- Mutants are built by `/private/tmp/claude-502/s/234468462757/scratchpad/lane-fix2/mut.py`, which asserts each pattern occurs exactly once.

## Findings

**G2 (F-D3): a lost ticket the person set. New: `2de058a` was right. Reach is very low.**
- **Where.** `register.tsx:786` together with `:788` at `a5c9be2`.
- **Cause.** A skill call's id read that answers late with an old id (Y, after a refresh already read X) now sets `seen = Y`. A later skill call whose id read fails sets its ticket for Y. The next refresh that can read the id reads X, treats the change as a resume, and drops the person's latest ticket.
- **Conditions.** An out-of-order id answer, then at least two failed id reads (the first skill call's own refresh, and the second skill call).
- **Reproduction.** `f.part` test `F-D3`, run with `source mkins.sh; mkins f-fix fix f.part; runt f-fix` (and the same into `f-ctl` from `ctl`).
  - Fix (`f-fix.out`): `Expected: { rows: ["other tree: new-2 · trivial"], store: { "ticket:X": "new-2" } }` / `Received: { rows: ["main-1 · trivial"], store: { "ticket:X": "main-1" } }`. Confirmed again in `f-fix2.out`.
  - Control (`f-ctl.out`): F-D3 passes.
- **Against the docs.** This matches the documented rule. The new `seen` doc comment says reads are "Ordered by when the read answered". The README says "a ticket is set for the id it last read: if the session changed since that read, the next update drops the ticket". So it is a trade like fix1's F2, not false prose.

**G1: false prose and an overwritten saved ticket. Pre-existing; `2de058a` has the same.**
- **The claim.** `README.md:50` says "if it has never read one since the process started, the ticket is taken as the next session's it reads, and can replace that session's saved ticket".
- **What happens.** The `session.load` hook's id read (`register.tsx:871`) still does not set `seen`. This round fixed only the `onSkill` half of fix1's F3. If that read answers Y and every other read fails, a skill call's ticket is set for `null`. It is then adopted by X and replaces X's saved ticket, although the mod did read Y.
- **Reproduction.** `g.part` test G1: one id read answers, inside a skipped `session.load`; then `run zz-9` with failed reads; then X.
  - Fix (`g-fix.out`): `Received: { reads: 1, rows: [], store: { "ticket:X": "zz-9" } }`, against `main-1` expected.
  - Control (`g-ctl.out`): identical.
- **Reach.** Low: every refresh's and skill call's id read must fail. `g-fix` also showed W10 (a timing test, best of 5) red once while four suites ran in parallel. It is green in every other `a5c9be2` run (`fix`, `f-fix`, `f-fix2`, `w-fix`); load noise, not this change.

**G3 (F-D3b): a lost ticket under an out-of-order id answer. Pre-existing on both.**
- **What happens.** A skill call's id read answers Y late after a refresh read X, so the ticket is set for Y. Its own refresh reads X, treats the change as a resume, and drops the ticket.
- **Reading.** Fix and control both give `Received: { rows: [], store: {} }`. This is the same class as fix1's F4/N3.

**G4: test coverage, not a code defect.**
- **What the fix repairs.** The fix repairs an overwrite on `2de058a` that needs no failure at all.
  - A refresh reads Y and is held in `restore(Y)`'s store read.
  - The id changes to X without an announcement.
  - The person calls the skill tool with `run new-2`.
  - On `2de058a`, the held refresh takes `new-2` for Y and stores it under Y.
- **Readings** (`f.part` F-S, k=0..24; `sweep.part` k=0..150):
  - Control: `Received: { rows: [], store: { "ticket:Y": "new-2" } }` for every k ≤ 84 (`w-ctl.sum`).
  - Fix: all 151 pass (`w-fix: 569 pass 0 fail`).
- **The gap.** Mutant Mc (the `seen` write moved after `setOwn`) passes the full file but loses the ticket at k=2, 16, 17 and 46–84. Its reading is `Received: { rows: [], store: { "ticket:Y": "wt-1" } }` (`mf-Mc.out`, `mf-Mc2.out`, `w-Mc.sum`).
- **Suggestion.** Add F-S at k=0 and k=2 (or the sweep) to the test file.

## Call sites at `a5c9be2` (`hooks/register.tsx`)

| symbol | site | does the change alter it? | executed reading |
|---|---|---|---|
| `seen` | declared :204 | doc only | – |
| `seen` write | :251 (`settle`) | no | – |
| `seen` write | **:786 (`onSkill`, new)** | yes | Z28; F-D1 and F-D1b (fix pass; ctl `store {"ticket:Y":"new-2"}` and `rows []`); F-S; G2 (regression) |
| `seen` read | :254 (`.then`) | yes (new condition) | Z26; F-D6 (`session.start` + refresh under X, back to Y: fix pass; ctl `rows []`) |
| `seen` read | :257 early return | yes: a skill call's read now trips it | F-S, F-D1 (Mb turns them red) |
| `seen` read | :275 taken guard and `id ?? seen` | yes | F-D1b (ctl took `new-2` for Y and then dropped it: `rows []`); F-D8 classic clear/fork/resume (fix pass; ctl `store {"ticket:Y":"new-2"}`) |
| `seen` read | :318 (`restore`) | yes | F-S (the held restore returns before `setOwn`) |
| `seen` read | :788 `for: id ?? seen` | yes | Z28 (C-b2); G2 regression |
| `restoredFor` | declared :46 | no | – |
| `restoredFor` | :230 (`follow` resume clears it) | no | Z21, Z23 green |
| `restoredFor` | :253 (condition) | indirectly: retried after a stale restore | N1, Z26, F-D5, F-D7 pass on fix |
| `restoredFor` | **:254 (`.then`, changed)** | yes | Z26; F-D6; Ma killed by Z26 and F-D6 |
| `restoredFor` | :282 (store gate) | indirectly | F-S (ctl wrote under Y; fix does not) |
| `restoredFor` | :800 (`session.start` clears it) | yes: a stale `.then` no longer re-records Y after it | F-D6 |
| `settle`'s restore `.then` | only caller of `restore` (:254) | yes | as above |
| `settle` | :613 (refresh) | yes | all of the above |
| `settle` | :724 (15 s check) | same function | by code only; no probe drove the check |
| `onSkill` | :822 (Skill tool) | yes | F-D1 Skill tool, F-S, Z28 |
| `onSkill` | :857 (typed) | yes | F-D1 typed |

Interleavings that pass on both fix and control:
- F-D4: restore held while a skill call is made in the same session.
- F-D5: restore of Y held, a skill call in X, then back to Y; Y's saved ticket is read in.
- F-D7: the store read fails once, X, back to Y.
- F-D9: `session.load` answered skip or rejected around a held restore, then a skill call.

Re-read twice: no case reads the saved entry in over a ticket the person set, because `restore` still requires `!isOwnSet && held.ticket === null`.

## Mutants (full `a5c9be2` file; then with `f.part`)

| mutant | full file | red set | with `f.part` |
|---|---|---|---|
| Ma: `seen === id` removed from `.then` | 417 / 1 | Z26 | also F-D6 |
| Mb: `onSkill`'s `seen = id` removed | 417 / 1 | Z28 | 33 red: F-D1 ×2, F-D1b, F-S k=0..24, F-D8 ×3 (and F-D3b, red on fix too) |
| Mc: `seen = id` moved after `setOwn` | **418 / 0: survives** | – | F-S k=2, 16, 17 (repeatable); sweep: k=2, 16, 17, 46–84. **Not equivalent.** |

## Reproductions re-run (fix `a5c9be2` against control `2de058a`)

Files: `r1-fix.out`, `r1-ctl.out`. Totals: fix `423 pass / 6 fail`, control `420 / 9`.

| test | fix | control |
|---|---|---|
| N1 (F1) / Z26 | pass | fail: `back: [], again: []` |
| N1c | pass | pass |
| C-b2 (F3) / Z28 | Z28 passes. Lane C-b2 fails only on its own call-count oracle: `n: 5` against 4, with `rows ["main-1 · trivial"]` and `store {X: main-1}` correct | fail: `rows [], store {"ticket:X":"zz-8"}` |
| P9 / Z27 | pass | pass |
| N2 ×2 (F2) | `rows ["main-1 · trivial"]`, ticket dropped. This is the behaviour the README now states | same |
| N3 (F4) | `after ["other tree: wt-1 · trivial"]`, heals to `new-2`. The CHANGELOG no longer says "shows" | same |
| N5 (F5) | `rows [], store {Y}`. The README now names `/clear` | same |
| C-d, C-e | pass | pass |
| P6 | lane oracle red; same reading on both (`after: [], later: []`) | same |

## Claims checked against executed behaviour

| claim (changed this round) | verdict | reading |
|---|---|---|
| README: "if the session changed since that read, the next update drops the ticket and shows the new session's saved one" | holds | N2: `main-1` shown, ticket dropped. G2 also fits it, since "last read" means the read that answered last |
| README: "if an update lands after a `/clear` or `/branch` event but before the id changes, the new session shows no ticket" | holds | N5 `rows []`; C-d passes |
| README: unchanged clause "if it has never read one since the process started …" | false for a read made by the `session.load` hook | G1 (pre-existing) |
| CHANGELOG 0.4.1: "no longer saves the old session's ticket under the new one" | holds | Z18, Z20, F-S, F-D8 |
| CHANGELOG: "or shows" removed | correct to remove | N3 still shows the old ticket |
| `keep` comment: "used up by the first change `follow` sees from a ticket set for a known session" | holds | matches `:220` (`if (was !== null) keep = null`); Z21 |
| `seen` comment: "a refresh or skill call … sets no ticket and records no restore … ordered by when the read answered" | holds | F-S, Z26, F-D6; G2 shows the ordering clause in action. `follow` at :252 runs before the :257 check; only a microtask-wide window, no reading |
| `settle` comment: "sets, records and stores nothing more" | holds | F-S, Z18. A write already past `mine = own` stores Y's own ticket under Y, which is correct data |
| `onSkill` comment: "the id the latest refresh or skill call read (null when none has)" | holds | Z28, F-D1b; G1 confirms a `session.load` read is not counted, as the comment says |

## Recommendations
1. Add F-S at k=0 and k=2 to the test file, so mutant Mc and the `2de058a` overwrite are pinned.
2. G1 needs a ruling: either `seen = asked` in the `session.load` hook, or README wording that excludes the swap hook's read.
3. G2 and G3 are the out-of-order class: accept or rule.
