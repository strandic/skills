# Lane 3b code review: skills-zthu (shawarma-companion 0.4.1), fix `de43354`

I found no defect that blocks the change. All 13 mutants in the brief match their predicted red sets. I killed V3 (the D6 survivor) with a new test. I found two false sentences in the prose, and both are reproduced. One transient wrong-output case is also reproduced; the base handles that case worse. The worktree was not touched. Everything ran in `/private/tmp/claude-502/s/234468462757/scratchpad/lane-3b/`.

**Control readings** (`git archive de43354`, copy at `/private/tmp/claude-502/s/234468462757/scratchpad/lane-3b/ctl/mods/shawarma-companion`):
- Suite: `405 pass` / `0 fail` / `Ran 405 tests across 1 file.`
- Validate: `✔ Validation passed`.
- Repo node tests: `ℹ tests 681` / `ℹ pass 679` / `ℹ fail 0`.
- Version grep (`"0\.4\.[01]"` in `*.json` and `*.mjs`) lists only `mods/shawarma-companion/.claude-plugin/plugin.json:3` and `.claude-plugin/marketplace.json:25`, both at `0.4.1`.

**Attack tests.** Their sources are `/private/tmp/claude-502/s/234468462757/scratchpad/lane-3b/atk/tests.txt` (B1–B4) and `/private/tmp/claude-502/s/234468462757/scratchpad/lane-3b/atk/tests2.txt` (K3, K5, K7). They are inserted before Z9 in `/private/tmp/claude-502/s/234468462757/scratchpad/lane-3b/atk/mod/tests/band.test.tsx`. Command: `CLAUDE_CONFIG_DIR=$HOME/.claude-personal /Users/jonathan/.local/bin/claude plugin test <dir>`. Readings are in `/private/tmp/claude-502/s/234468462757/scratchpad/lane-3b/atk/fix.txt`, `/private/tmp/claude-502/s/234468462757/scratchpad/lane-3b/atk/mod.k.out`, `/private/tmp/claude-502/s/234468462757/scratchpad/lane-3b/atkV3.out`, `/private/tmp/claude-502/s/234468462757/scratchpad/lane-3b/atkBase/mods/shawarma-companion.out`, and `/private/tmp/claude-502/s/234468462757/scratchpad/lane-3b/atk{O3,O5,O7}.k.out`.

## Findings

**F1 — false prose, and an overwritten saved ticket under D2.**
- **Where:** `README.md:50` and `CHANGELOG.md:11` both say: "The mod keeps, with the ticket, the id of the session it was set for, and saves the ticket only under that id." README also says: "Any other change of session id is read as a `/resume`: the mod shows the ticket saved for the new id, or none."
- **Code:** `register.tsx:765-768` (`onSkill` sets `for: null` when the id read fails) and `register.tsx:207-211` (`follow` adopts a `for: null` ticket).
- **Defect:** suppose `$.session.id()` fails at a skill call in session Y and again at the update after it. Then the id changes to X with no event. The ticket set in Y is taken as X's, and X's own saved ticket is overwritten. D2 accepts this rule but gives no executed reading, and neither the README nor the CHANGELOG states the exception.
- **Reproduction (test B3):**
  - Setup: store `ticket:X` = main-1, id Y, `fail` = {'id'}. Run `skill 'run wt-1'`, then bash. Clear the `id` failure, set id = 'X', run bash.
  - On `de43354`: `Expected: { rows: ["main-1 · trivial"], store: { "ticket:X": "main-1" } }` / `Received: { rows: ["other tree: wt-1 · trivial"], store: { "ticket:X": "wt-1" } }`.
  - Control B4 (the same steps, id read working) passes on the fix.
  - The base also fails both B3 and B4, so this is the old Z0 behaviour surviving on the failed-read path. It is not a regression.
- **Severity:** false prose, and an overwritten saved ticket (within D2's accepted rule). Suggested fix: state the exception in the README and CHANGELOG, or do not adopt a `for: null` ticket after an id change.

**F2 — false prose in the D1 sentence.**
- **Where:** `README.md:50`: "If the mod misses the update that follows a swap and a second swap comes before the next update, a session made by a `/clear` or `/branch` can show the ticket of the session before the first swap; no session's saved ticket is overwritten by another's."
- **Code:** `register.tsx:207-208`. A `/clear` mark stays set while `follow` meets `for: null`, so the stale mark later moves Y's ticket into K.
- **Reproduction (test K3, classic-only path):**
  - Setup: store `ticket:K` = k1, id Y. Run `skill 'run wt-1'`, then bash.
  - Classic `clear` naming K arrives; no update follows under K (the missed update).
  - id = 'Z' (the second swap), then bash twice. id = 'Y', bash. id = 'K', bash.
  - On `de43354`: `Expected: { rows: ["other tree: k1 · trivial"], store: { "ticket:K": "k1", "ticket:Y": "wt-1" } }` / `Received: { rows: ["other tree: wt-1 · trivial"], store: { "ticket:K": "wt-1", "ticket:Y": "wt-1" } }`.
  - My mutant O3 (`keep = null` whatever `was` is) passes K3.
- **Reachability:** K has a saved ticket only if another process resumed K, so this is very unlikely. It is still a counterexample to the absolute "no session's saved ticket is overwritten".
- **Severity:** false prose (overwrite, low reachability). Suggested fix: scope or drop the "no … overwritten" clause, or adopt O3.

**F3 — wrong output, transient.**
- **Where:** `register.tsx:298-302` (`restore` from a refresh that read the old id) together with `follow`.
- **Defect:** a refresh reads Y and is held in its store read. Meanwhile the id changes to X, and a refresh under X finishes. When the held refresh then completes, it sets Y's ticket (marked `for: Y`), and the band under X draws Y's ticket. The next update heals it, and nothing wrong is stored. On the engine this happens when a refresh that started before a swap ends after the refresh that `session.load` runs.
- **Reproduction (test B2):** the hold is on `store.get` of `ticket:Y`, via `git.hold`.
  - On `de43354`: `Expected: { between: [], after: [], healed: [] … }` / `Received: { between: [], after: ["other tree: wt-1 · trivial"], healed: [] … }`.
  - On the base: `after` and `healed` are both `["other tree: wt-1 · trivial"]`, so the base never heals.
- **Severity:** wrong output, until the next tool call, turn end or 15-second check.

**F4 — cosmetic.**
- `register.tsx:229` (the `settle` doc comment) still says "The store is written when the ticket or the id changed". A write now also needs `mine.for === id`, and B1 is a case where the ticket and id changed but nothing is written.
- `register.tsx:31` (the `skillSeq` doc comment) says it counts "the `/resume`s". A resume of a session with no ticket (`for: null`) no longer bumps it, because `follow` returns early. I read this from the code only; it is not executed.

## Mutant table

Every mutant ran on a copy of the `de43354` mod, with the full §4 test file. Runner: `/private/tmp/claude-502/s/234468462757/scratchpad/lane-3b/run.py`; outputs in `/private/tmp/claude-502/s/234468462757/scratchpad/lane-3b/mut/<name>.txt`; log in `/private/tmp/claude-502/s/234468462757/scratchpad/lane-3b/mut.log`. The control reads 405 / 0, so every red below differs from it.

| mutant | patched line | pass / fail | red set | matches brief |
|---|---|---|---|---|
| V1 `if (swapping > 0) return ownNow($)` removed | settle | 404 / 1 | Z7 | yes |
| V2 `if (id !== null) await follow($, id)` removed | settle | 393 / 12 | T31, W3-1, W3-15, W3-2, W3-21, Z10, Z15, Z16, Z2, Z3, Z4, Z5 | yes |
| V3 the write's `\|\| mine.for !== id` removed | `:265` | 405 / 0 on §4; **killed by B1**: 406 / 3 (B1 fails, `Received: { "ticket:X": "main-1", "ticket:Y": "main-1" }`); B1 passes on the control (407 / 2) | none on §4; B1 | yes on §4. Not equivalent: B1 is a refresh that read Y, held across a refresh under X; without the check it writes X's ticket over Y's saved one. Recommend adding B1 to §4 (it is also red on the base). |
| V4 `keep.from ===` dropped | `:207` | 404 / 1 | Z14 | yes |
| V5 `keep = null` removed | `:208` | 404 / 1 | Z16 | yes |
| V6 classic clear/fork marks nothing | classic hook | 400 / 5 | T31, W3-2, Z10, Z16, Z5 | yes |
| V7 skill call `for: null` | `:768` | 404 / 1 | T48 | yes |
| V8 restore `for: null` | `:302` | 404 / 1 | Z17 | yes |
| V9 resume keeps `isOwnSet` | follow | 397 / 8 | W3-1, W3-15, W3-21, Z10, Z15, Z16, Z2, Z3 | yes |
| V10 `swapping` released outside `finally` | session.load | 404 / 1 | Z8 | yes |
| V11 `isResumeSwap = e.messages === undefined` | model | 404 / 1 | Z9 | yes |
| V12 `boundOf` accepts `''` | model | 404 / 1 | Z9 | yes |
| V13 taken write sets no `for` | `:258` | 396 / 9 | T27, T35, T47, T48, W3-15, W3-21, W3-9, Z10, Z14 | yes |

My own mutants, on changed lines:

| mutant | pass / fail | red set | reading |
|---|---|---|---|
| O1 the pre-swap `follow` in `session.load` removed | 405 / 0 | none | kit-equivalent: the kit binds no swap (S1); read live only (D5) |
| O2 the pre-swap `follow` runs even while `swapping > 0` | 405 / 0 | none | nested swaps not driven by the kit; untested |
| O3 `keep = null` even when `was === null` | 405 / 0 | none | passes K3, which the fix fails (F2) |
| O4 a null ticket with `for: null` adopted | 405 / 0 | none | survives; read from the code: it changes only marks and `skillSeq` for a session with no ticket |
| O5 the resume leaves `restoredFor` | 405 / 0 | **killed by K5**: `back: []` instead of `["main-1 · trivial"]`; K5 passes on the control | add K5 |
| O6 the resume leaves `stored` | 405 / 0 | none | survives; read from the code: it can only write a null ticket under an id whose entry another process removed |
| O7 the resume does not bump `skillSeq` | 405 / 0 | **killed by K7** (synthetic: the id flips inside a Bash call): `Received: { rows: ["other tree: new-2 · trivial"], store: { "ticket:X": "new-2", … } }`; K7 passes on the control | K7 is synthetic, since a real swap cannot land inside a tool call |
| O8 classic marks even when `from === to` | 405 / 0 | none | equivalent: `follow` returns at `was === id` before it reads `keep` |
| O9 classic `fork` dropped | 404 / 1 | Z5 | killed |
| O10 classic `resume` marks too | 399 / 6 | W3-1, W3-15, W3-21, Z10, Z14, Z2 | killed |
| O11 the move does not update `$.state` | 405 / 0 | none | read from the code: after a reload, a mismatched `for` is read as a resume, so the same ticket comes back from the store. Near-equivalent; the kit has no module reload |
| O12 the resume does not update `$.state` | 405 / 0 | none | same as O11 |
| O13 `isResumeSwap` accepts `id: ''` | 404 / 1 | Z9 | killed |
| O14 `NO_OWN` without `for` | 405 / 0 | none | equivalent: `undefined` and `null` are read the same way (`?? null`, `!== id`) |
| O15 skill call `for: restoredFor` | 404 / 1 | Z11 | killed |
| O16 the move re-arms the ticket | 405 / 0 | none | survives; read from the code: a listed ticket is taken again with the same value |

## Claims and invariants that held, with readings

**Invariants**
- **A ticket is stored only under the session it was set for:** Z3, Z11, Z12, Z13, Z17 and B1 pass on the fix. The exceptions are F1 (a failed id read) and F2 (the D1 path).
- **`/clear` and `/branch` keep the ticket:** T31, W3-2, Z5 and Z10 pass. O9 and V6 are killed.
- **A resume reads the resumed session's own ticket:** Z2, Z3, Z15 and K5 pass.

**Error surface (§3)**
- A rejected `session.load` passes its rejection on and releases `swapping` (Z8; V10 is killed).
- A store failure during the resume blocks writes and the read is retried later (Z15 and K5 pass on the fix).
- A failed `$.session.id()` read gives `for: null`, as §3 says; its consequence is F1.
- No error reaches the person: no new error in any attack run.

**Prose and sources**
- CHANGELOG 0.4.1, "a `/resume` inside a running session saved the old session's ticket under the resumed session's id": B4 on the base reads `ticket:X` overwritten (16 fail on the base). Holds.
- CHANGELOG "A `/clear` or `/branch` moves the ticket to the new session": Z5, T31. Holds.
- The 0.4.0 heading's date, 2026-12-05, matches `2b153c9 2026-12-05 beans: close skills-4zmj — fixed in shawarma-companion 0.4.0 (PR 24)`.
- `model.ts` `isResumeSwap` and `boundOf` doc comments: Z9 passes. The d.ts text at `claude-code.d.ts:6808-6822` and `:17520-17541` and at `reference.md:328` (2.1.340) matches the quotes in the brief, including "`next(e)` resolves `{ id }` once the new one is bound" and "Absent, a new session".
- `$.session.id()` text at d.ts `:3881` matches.
- The admin page was not re-fetched (no network); the README's guard conditions match the quotes in the brief's Sources.
- The `keep` doc comment says "Taken once; a later swap replaces it". A later resume swap does not replace the mark (it stays until it is taken). That is harmless where Z14 applies, and is the mechanism behind F2.

**Call sites of the changed symbols** (`Own`, `NO_OWN`, `setOwn`, `settle`, `restore`, `follow`, `keep`, `swapping`): `setOwn` is called with `for` at `:258`, `:302` and `:768`. `follow` is called at `settle:236` and in the `session.load` hook only. `NO_OWN` is used in `follow` and as the initial value of `own`. No remaining reference to `leaving` or `onResume` (grep).
