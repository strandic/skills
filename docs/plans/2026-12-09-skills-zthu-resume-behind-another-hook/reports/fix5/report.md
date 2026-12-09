## Lane fix5: review of the W3-R5 prose fix (`ddff29c`; pre-fix `22ad5df`; guard test `07bbeee`, Z31) for shawarma-companion

**Bottom line**
- No code changed this round. Once comments are stripped, `register.tsx` and `model.ts` are byte-identical between `22ad5df` and `ddff29c`.
- On `ddff29c` the shipped suite reads 422 pass / 0 fail, and validate passes.
- Z31 passes on `ddff29c`. It goes red under MK1 and nothing else in the suite does (421 pass / 1 fail). Its oracle does not depend on the code it grades.
- The new prose fixes fix4 N1 to N4. K1, K2 and K3 now all agree with the new sentences.
- I found **three cosmetic wording gaps** (F1 to F3). In each, a literal reading of the rule predicts a different ticket from the one the code gives. I found no false claim beyond those.
- Every reading on `22ad5df` equals the one on `ddff29c`, and the failing sets are the same.

**Setup.** Everything is in `/private/tmp/claude-502/s/234468462757/scratchpad/lane-fix5/`. I did not touch the worktree.
- `src-ddff29c/` and `src-22ad5df/` hold the `git archive` extracts of the two commits.
- `mkins.sh` defines two helpers:
  - `mkins <dest> <commit> <parts…>` copies the mod at that commit and inserts the parts before Z9.
  - `runt <dir>` runs `CLAUDE_CONFIG_DIR=$HOME/.claude-personal /Users/jonathan/.local/bin/claude plugin test <dir>` and writes `<dir>.out`.
- Probe files: my own are `p.part` and `p6c.part`. `k.part`, `h.part` and `h3b.part` are copied from lane-fix4.
- `mut.py <register.tsx> <MK1|MK2|MS|MP2>` builds a mutant and asserts that each pattern occurs exactly once:
  - **MK1:** a skill call's read does not count during a swap.
  - **MK2:** an update's read during a swap sets `seen`.
  - **MS:** the swap hook's own read never counts.
  - **MP2:** an update's read during a swap sets `seen` and follows.
- Outputs:
  - `t-fix4.out`: fix4 parts on `ddff29c`.
  - `t-pre4.out`: all parts on `22ad5df`.
  - `t-fix.out`: my parts on `ddff29c`.
  - `t-MK1.out`, `t-MK2.out`, `t-MS.out`, `t-MP2.out`: my parts under each mutant.
  - `t-plain.out` (the shipped suite) and `t-plainMK1.out` (the shipped suite under MK1).
- To re-run: `cd /private/tmp/claude-502/s/234468462757/scratchpad/lane-fix5; source mkins.sh; mkins $PWD/t-fix ddff29c p.part p6c.part; runt $PWD/t-fix`

## Findings

**F1. "or the swap's own, that answers while a session swap is under way does not count": the swap's own read always answers during its own swap, yet it counts. (Cosmetic.)**
- **Where:** `README.md:50`, and the `seen` comment at `hooks/register.tsx:200-203` ("the swap hook's read that answers while a swap is under way").
- **Why the literal reading is wrong:** the hook's read at `:869` runs inside the swap's own `session.load` hook, before `swapping += 1` (`:875`). The code tests only for *another* open swap (`swapping === 0`, `:870`). The comment on `swapping` (`:186`) defines a swap as under way "between their call and their answer", and on that definition the hook's own read is inside its swap. Read literally, the sentence says the swap's own read never counts.
- **Reproduction:** `p.part`, test P1. The only read that answers is the swap hook's own read (`readInHook: 1`, value Y). Then `skill run k1` runs with every id read failing, then a refresh in X (saved main-1).
- **What the literal rule predicts:** nothing has counted, so k1 is taken as X's.
- **Reading on fix (`t-fix.out`):** `P1 literal Expected: { readInHook: 1, rows: ["other tree: k1 · trivial"], store: { "ticket:X": "k1" } } Received: { readInHook: 1, rows: ["main-1 · trivial"], store: { "ticket:X": "main-1" } }`. "P1 code" passes. `22ad5df` reads the same.
- **Control:** P1c is the same steps with no swap, and it gives `k1` for X (pass). So P1's code reading differs from the control: the read does count.
- **Liveness:** under MS, "P1 literal" passes and "P1 code" fails with `Received: { readInHook: 1, rows: ["other tree: k1 · trivial"], store: { "ticket:X": "k1" } }` (`t-MS.out`). MS also turns the shipped Z29 red.
- **Suggested wording:** "while another session swap is under way".

**F2. "the ticket is taken as the next session's it reads": the code takes the next session whose read *counts*, not the next it reads. (Cosmetic; it carries fix4 N4 one step further.)**
- **Where:** `README.md:50`, "If the mod has never counted an id read since the process started, the ticket is taken as the next session's it reads, and can replace that session's saved ticket."
- **Reproduction:** `p.part`, test P2.
  - `skill run k1` runs with every read failing, so nothing has counted yet.
  - Swap 1 is held open, the id becomes W, and a refresh reads W inside the swap (`readW: 1`).
  - The swap closes, the id becomes Z (saved wt-1), and a refresh runs.
- **What the literal rule predicts:** W is the next session read, so k1 is W's, it is dropped in Z, and Z shows wt-1.
- **Reading on fix:** `P2 literal Expected: { readW: 1, rows: ["other tree: wt-1 · trivial"], store: { "ticket:Z": "wt-1" } } Received: { readW: 1, rows: ["other tree: k1 · trivial"], store: { "ticket:Z": "k1" } }`. "P2 code" passes. `22ad5df` reads the same.
- **Liveness:** under MP2 (a refresh read inside a swap counts and follows), "P2 literal" passes and "P2 code" fails with `Received: { readW: 1, rows: ["other tree: wt-1 · trivial"], store: { "ticket:Z": "wt-1" } }` (`t-MP2.out`).
- **Suggested wording:** "the next session whose id read counts".

**F3. The 15-second check's id read is not named. It does not count during a swap, but neither the README nor the `seen` comment says so. (Cosmetic.)**
- **Where:**
  - `README.md:50`: "An update's id read …". The README never calls the 15-second check an update: `:91` lists when the rows update and leaves the check out; `:87` says only "runs a full update of the row" in one case.
  - `hooks/register.tsx:199-203`: "the latest refresh, skill call or swap read" and "A refresh's or the swap hook's read …".
- **The code:** the check calls `stale` (`:706`), and `stale` calls `settle` directly (`:725`), not through `refresh`. So the read at `:249`, together with the guard at `:251`, applies to it.
- **Reproduction:** `p.part` test P6, with controls in `p6c.part`.
  - `skill run new-2` runs in Y.
  - Swap 1 is held open and the id becomes X.
  - `clock.advance(15_000)` fires the check, which reads X inside the swap (`readX: 1`).
  - The swap closes, `skill run k1` runs with failed reads, then a refresh in X.
- **What a reader predicts:** if the check is not an "update", the default "reads count in the order they answer" applies, so k1 is X's.
- **Reading on fix:** `P6 counts Expected: { readX: 1, rows: ["other tree: k1 · trivial"], x: "k1" } Received: { readX: 1, rows: ["main-1 · trivial"], x: "main-1" }`. "P6 not" passes. `22ad5df` reads the same.
- **Controls:** with no swap, the check's read does count: P6c check gives `Received: { readX: 2, rows: ["other tree: k1 · trivial"], x: "k1" }`. With no check, P6c nocheck gives `{ readX: 0, rows: ["main-1 · trivial"], x: "main-1" }`. So the read in P6 is ignored only because a swap is open.
- **Liveness:** under MK2, "P6 counts" passes and "P6 not" fails (`t-MK2.out`).
- **Suggested fix:** say "an update's or the 15-second check's id read", and add "check" to the list in the `seen` comment.

## Code-identity check (item 2)
- **Command:** `esbuild src-<c>/mods/shawarma-companion/hooks/register.tsx --loader:.tsx=tsx --format=esm > strip-<c>.js` (and the same for `model.ts`), then `shasum -a 256` and `cmp`. esbuild drops comments.
- **Reading:**
  - `register.tsx`: both commits hash to `1e28ef4b7489d2b139434b833a500debf110f036a2ca056261919d33be3cdc3f`; `cmp` says REG IDENTICAL (761 lines).
  - `model.ts`: both commits hash to `b25cde74…0bb31`; MODEL IDENTICAL.
- **Liveness of this check:** a one-token mutant (`&& swapping === 0` added to the `seen = id` writes) hashes to `4eb4b42e…`, so the check does see a code change.
- **Other files:** `diff -rq` over the mod folder lists only `README.md`, `hooks/register.tsx` and `tests/band.test.tsx`.
- **Changed lines in `hooks/`:** `git diff -U0 22ad5df ddff29c -- mods/shawarma-companion/hooks | grep -E '^[+-]' | grep -vE '^(\+\+\+|---)' | grep -vE '^[+-]\s*(\*|//)'` prints nothing (exit 1). Every changed line is a comment.
- **Mutants:** the round changed no symbols. Mutating the changed lines (comments) can only give equivalent mutants, so I put the mutants on the code lines the new prose describes: `:251`/`:252` (MK2, MP2), `:787` (MK1) and `:870` (MS).

## Z31 (item 3)
- **On `ddff29c`:** passes (`t-plain.out`: 422 pass / 0 fail). Validate: `✔ Validation passed`.
- **Under MK1** (`if (id !== null && swapping === 0) seen = id` at `:787` only): `t-plainMK1.out` reads 421 pass / 1 fail, and the one failure is Z31: `Expected: { readX: 2, rows: ["other tree: k1 · trivial"], store: { "ticket:X": "k1" } } Received: { readX: 2, rows: ["main-1 · trivial"], store: { "ticket:X": "main-1" } }`.
- **Oracle independence:** checked, not returned as a finding.
  - Every expected value is a literal.
  - `readX` is counted by the test's own `hold['session.id']` hook.
  - `tickets(store)` reads the kit's fake store `Map` with plain field access. It calls no module parser, and `parseOwn` is not imported.
  - The id comes from the test's `id` variable.
  - `rows` goes through the mod's band render. That code is shared, but it is not the code under grading (the `seen` write), and the store oracle pins the same ticket independently.
- **Liveness note:** Z31's reading (k1 for X) equals the no-swap control K1c's reading. That is intended: the claim is that a skill call's read counts the same inside a swap as outside one. Z31's discriminating power comes from MK1 turning it red, not from differing from the control.

## Where the mod reads the session id (item 4): `$.session.id()` call sites at `ddff29c`
A grep of the whole mod outside `tests/` finds exactly three.

| # | file:line | kind of read | callers | counts during an open swap? | does the README sentence cover it? |
|---|---|---|---|---|---|
| 1 | `hooks/register.tsx:249` (`settle`; guard `:251`, write `:252`) | an update's read | `snapshot` → `refresh` (`:614`), from session.start `:812`, tool.call `:823`/`:840`, turn.complete `:849`, command.run `:858`, swap `:885`; **and the 15-second check** `stale` → `settle` (`:725`) | no (`swapping > 0` at answer → `return`) | yes for refreshes ("an update's id read"); the check's read only if the check is an "update" (F3) |
| 2 | `hooks/register.tsx:785` (`onSkill`; write `:787`) | a skill call's read | tool.call Skill `:823` and a typed command, command.run `:858` | yes, unguarded | yes ("a skill call's does"); readings Z31/K1 (Skill tool) and P5 (typed command) |
| 3 | `hooks/register.tsx:869` (the `session.load` hook; guard `:870`, write `:871`) | the swap's own read | the `session.load` hook | only when no other swap is open (`swapping === 0` at answer) | yes ("or the swap's own"), with the "its own swap" ambiguity in F1 |

`model.ts` makes no id read. The `session_id` at `:894` is a field of the classic `SessionStart` event, not a read; it never sets `seen`.

## The fix4 reproductions re-run (item 1)
On `ddff29c` (`t-fix4.out`) the run reads 491 pass / 9 fail. On `22ad5df` (`t-pre4.out`) the same parts read 495 pass / 15 fail. The 6 extra failures on `22ad5df` are my P variants, which fail the same way on `ddff29c`. The fix4 red set is identical on both commits.

| repro | reading on `ddff29c` (equal on `22ad5df`) | graded against the new prose |
|---|---|---|
| K1 (readme/code) | `{ readX: 2, rows: ["other tree: k1 · trivial"], store: { "ticket:X": "k1" } }`; "K1 code" passes, "K1 readme" fails | **holds.** "a skill call's does" predicts k1 for X. N1 is fixed; the "readme" variant encodes the old prose |
| K1c | passes, `k1` for X | **holds** ("Reads count in the order they answer") |
| K2 (readme/comment) | `{ readX: 1, rows: ["other tree: k1 · trivial"], store: { "ticket:Z": "k1" } }`; "K2 readme" passes, "K2 comment" fails | **holds.** The new onSkill comment ("`seen`, the latest id read that counted (null when none has)") predicts null, so k1 is taken as Z's. N2 is fixed; "K2 comment" encodes the old comment |
| K3 (started/answered) | `{ rows: ["other tree: k1 · trivial"], store: { "ticket:X": "k1" } }`; "K3 answered" passes | **holds.** "that answers while" matches the code. N3 is fixed |
| H2 | `{ rows: ["other tree: new-2 · trivial"], store: { "ticket:X": "new-2" } }` | **holds.** The stale Y answer from the swap's own read counts (no other swap is open, and reads are ordered by answer), so k1 is set for Y and dropped. This is the accepted F-D3 class |
| H3 swap2 and H3 refresh (both zz-9 and k1 variants) | `{ readX: 1, rows: ["main-1 · trivial"], store: { "ticket:X": "main-1" } }` | **holds.** Swap 2's read and the refresh's read answer inside swap 1 and do not count, so the ticket is set for Y and dropped in X. The tests' expectations still follow the pre-W3-R4 prose |
| H1 and H1b, k=0..30 | 62/62 pass | no change |
| H6 | fails exactly as in fix3 and fix4 | pre-existing D1 class; not this round |

## Claims that held, each with its reading
- **README, "Reads count in the order they answer":** H2 (`new-2`), K3 answered (`k1`), and the shipped Z30.
- **README, "An update's id read … that answers while a session swap is under way does not count":**
  - H3 refresh: `main-1`.
  - The 15-second check: P6, `main-1`, against the P6c check control, `k1`.
  - MK2 flips P6; MP2 flips P2.
- **README, "or the swap's own [does not count during a swap]":** H3 swap2, `main-1`. This holds for a swap nested inside another; it is ambiguous for the swap's own read in its own swap (F1).
- **README, "a skill call's does":**
  - Z31 and K1: `k1` for X.
  - P5, a typed `/shawarma` command inside a swap: "P5 counts" passes with `{ readX: 2, rows: ["other tree: k1 · trivial"], store: { "ticket:X": "k1" } }`; under MK1, "P5 counts" fails with `main-1`.
- **README, "If the session changed since that read, the next update drops the ticket and shows the new session's saved one":** Z29, H2, H3 ×4, P1.
- **README, "If the mod has never counted an id read since the process started, … can replace that session's saved ticket":**
  - K2 readme: Z's `wt-1` is replaced by `k1`.
  - P2 code: Z's `wt-1` is replaced by `k1`.
  - P1c: X's `main-1` is replaced by `k1`.
  - "since the process started" holds because `seen` is written only at `:252`, `:787` and `:871` and is never reset.
  - "next session's it reads" is ambiguous (F2).
- **`seen` comment (`register.tsx:199-203`):**
  - "Ordered by when the read answered, not by when the refresh started": K3 answered.
  - "A refresh that read another one sets no ticket and records no restore": H1 and H1b, 62/62.
  - "a skill call's does": Z31, K1, P5.
  - "A refresh's or the swap hook's read that answers while a swap is under way does not count": H3 ×4. Caveats: F1 (the hook's own swap) and F3 (the check is not named).
- **`onSkill` comment (`register.tsx:783-784`):**
  - "the ticket is set for the session answering now": K1, where `new-2` follows the X read.
  - "if that read fails, for `seen`, the latest id read that counted": H3, where the last read X did not count, the ticket goes to Y, and X shows `main-1`. Also Z29, where the swap's own counted read Y gives `main-1`.
  - "(null when none has)": K2 and P1c, where the ticket is set for null and taken by the next counted session.
- **Shipped suite on `ddff29c`:** 422 pass / 0 fail; `claude plugin validate` reads `✔ Validation passed`.
