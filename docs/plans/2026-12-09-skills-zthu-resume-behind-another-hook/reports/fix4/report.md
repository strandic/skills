## Lane fix4: review of the W3-R4 prose fix (`f1566ae`) for shawarma-companion. The pre-fix commit is `9f696da`.

**Bottom line**
- The round changed no code. Once comments are stripped, the module is byte-identical between the two commits.
- On `f1566ae` the shipped suite reads `421 pass / 0 fail`, and validate reads `✔ Validation passed`.
- The new README sentence fixes F2/H3 for refresh reads and swap-hook reads.
- **The README sentence is false for a skill call's id read.** A skill call's read made while a swap is open does count (K1). The new `seen` comment makes the same claim and is wrong in the same case.
- The `onSkill` comment that F1 asked to fix now names the swap read. But it still leaves out the swap exception, so it is false in H3 and K2.
- "Made while" is ambiguous. The code decides by when a read answers, not when it starts (K3).
- Readings on `9f696da` match `f1566ae` everywhere, as they should for a change that touches prose only.

**Setup.** Everything is in `/private/tmp/claude-502/s/234468462757/scratchpad/lane-fix4/`. I did not touch the worktree.
- `src/` holds the `f1566ae` extract and `prec/` the `9f696da` extract.
- `mkins.sh` defines `mkins <dest> <src> <parts…>` (inserts the parts before Z9) and `runt <dir>` (runs `CLAUDE_CONFIG_DIR=$HOME/.claude-personal /Users/jonathan/.local/bin/claude plugin test <dir>` and writes `<dir>.out`).
- Probe copies: `t-fix` and `t-pre`, each holding `k.part`, `h.part` and `h3b.part`. The `h` and `h3b` parts are copied from lane-fix3.
- `mut.py` builds the mutants MK1, MK2 and MK3 and asserts each pattern occurs exactly once.
- Re-run with: `cd <dir>; source mkins.sh; mkins t-fix src/mods/shawarma-companion k.part h.part h3b.part; runt t-fix`

## Findings

**N1. A skill call's id read made while a swap is open does count. The README and the `seen` comment say no such read counts. (False prose.)**
- **Where:** `README.md:50`, "Reads count in the order they answer, and a read made while a session swap is under way does not count." Also `hooks/register.tsx:202`, "A read made while a swap is under way does not count."
- **Cause:** the only write in `onSkill` is `if (id !== null) seen = id` at `register.tsx:786`. Unlike `:250` and `:869`, it has no `swapping` check.
- **Reproduction:** `k.part`, test K1. In outline:
  - a refresh runs in Y;
  - swap 1 is held open (its `session.load` hook awaits a gate);
  - the id changes to X;
  - `skill run new-2` reads X inside the open swap (`readX: 2`);
  - the swap closes;
  - `skill run k1` runs with every id read failing;
  - a refresh runs in X.
- **What the README predicts:** the last read that counts is Y. So k1 is set for Y, then dropped in X, and X shows its saved main-1.
- **Reading on fix (`t-fix.out`):** `Expected: { readX: 2, rows: ["main-1 · trivial"], store: { "ticket:X": "main-1" } } Received: { readX: 2, rows: ["other tree: k1 · trivial"], store: { "ticket:X": "k1" } }`
  - `t-pre.out` reads the same.
  - The companion test "K1 code", which expects k1 for X, passes on both.
- **Control:** K1c is the same steps with no swap open, and it also gives k1 for X. K1 therefore reads like the no-swap case.
- **Liveness:** mutant MK1 makes the line read `if (id !== null && swapping === 0) seen = id`.
  - Under MK1, "K1 readme" passes with `Received: { readX: 2, rows: ["main-1 · trivial"], store: { "ticket:X": "main-1" } }` (`t-MK1.out`), and "K1 code" fails.
  - So the probe can tell the two rules apart.
  - MK1 also passes the whole shipped suite. No shipped test pins this behaviour.
- **Severity:** false prose only. The code's behaviour is arguably the better one: the person's ticket lands on the session they are in.
- **Suggested wording:** "a refresh's or a swap's read made while another swap is under way does not count; a skill call's does".

**N2. The `onSkill` comment leaves out the swap exception. (Cosmetic.)**
- **Where:** `hooks/register.tsx:782-783`, "for the id the latest refresh, skill call or swap read (null when none has)".
- **Reading against H3, both variants:** the latest read is X (swap 2's hook, or a refresh, inside swap 1). The ticket is set for Y and dropped, so X shows main-1, not k1.
- **Reproduction:** `k.part`, test K2.
  - Swap 1's own hook read fails.
  - Inside the open swap, a refresh reads X (`readX: 1`).
  - `skill run k1` runs with failed reads.
  - The id becomes Z, whose saved ticket is wt-1.
- **What the comment predicts:** k1 is set for X, dropped in Z, and Z shows wt-1.
- **Reading on fix:** `Expected: { readX: 1, rows: ["other tree: wt-1 · trivial"], store: { "ticket:Z": "wt-1" } } Received: { readX: 1, rows: ["other tree: k1 · trivial"], store: { "ticket:Z": "k1" } }`. `seen` stayed null, and the null ticket was taken as Z's. `t-pre` reads the same.
- **Liveness:** mutant MK2 counts the refresh's read during a swap. Under it, "K2 comment" passes with `{ readX: 1, rows: ["other tree: wt-1 · trivial"], store: { "ticket:Z": "wt-1" } }` (`t-MK2.out`).
- **The README holds for K2:** "K2 readme" passes on fix.
- **Suggested fix:** add "(reads made while a swap is under way aside)", or simply point to `seen`'s definition.

**N3. "Made while a session swap is under way" is ambiguous. The code decides by when the read answers. (Cosmetic.)**
- **Where:** `README.md:50` and `register.tsx:202`. The `swapping` check runs after the await, at `:250` and `:869`.
- **Reproduction:** `k.part`, test K3.
  - A refresh's id read starts while swap 1 is open and is held there.
  - The swap closes, the id becomes X, and the read is released and answers X.
  - `skill k1` runs with failed reads, then a refresh in X.
- **If "made" means "started":** Y is the last read that counts, so X would show main-1.
- **Reading on fix:** `Expected: { rows: ["main-1 · trivial"], store: { "ticket:X": "main-1" } } Received: { rows: ["other tree: k1 · trivial"], store: { "ticket:X": "k1" } }`. "K3 answered" passes. `t-pre` reads the same.
- **Liveness:** mutant MK3 checks `swapping` both at the start and at the answer. Under it, "K3 started" passes with `{ rows: ["main-1 · trivial"], store: { "ticket:X": "main-1" } }` (`t-MK3.out`).
- **Why this is only cosmetic:** the sentence before it ("count in the order they answer") hints at answer time. The reverse also holds: a read that starts with no swap open but answers inside one is not counted.
- **Suggested wording:** "a read that answers while a session swap is under way does not count".

**N4. A note, not a defect: "If the mod has never read an id since the process started …" holds only if "read" means a read that counts.**
- In K2 the mod did read X, inside the swap, yet it behaves as if it had never read an id: k1 is taken as Z's and replaces wt-1.
- Once N1 or N3 is reworded, consider "has never counted a read".
- No other false case: `seen` is never reset (it is written only at `:251`, `:786` and `:870`), so "since the process started" is accurate.

## Code-identity check
- Command: `esbuild <commit>/hooks/register.tsx --loader:.tsx=tsx --format=esm` for each commit, then `shasum -a 256` and `cmp`. esbuild drops comments.
- Reading: both hashes are `1e28ef4b7489d2b139434b833a500debf110f036a2ca056261919d33be3cdc3f`, and `cmp` says IDENTICAL (761 lines).
- Liveness of this check: changing one token (`swapping === 0` to `>= 0`) gives the different hash `1557b24c…`.
- Other files: `diff -rq` across the whole mod folder lists only CHANGELOG.md, README.md and register.tsx.
- Every changed line in register.tsx begins with `*` or `//`. `git diff -U0 … | grep -vE '^[+-]\s*(\*|//)'` leaves only the README line.
- Changed symbols: none. Mutating the changed lines themselves gives equivalent mutants by construction, so I put the mutants MK1 to MK3 on the code lines the new prose describes (`:250`, `:786`, and the start of `settle`).

## Fix3 reproductions re-run (`t-fix.out` 490/9, `t-pre.out` 490/9; same red set)

| repro | `f1566ae` reading (equal on `9f696da`) | graded against the new prose |
|---|---|---|
| H3 `swap2` | `{ readX: 1, rows: ["main-1 · trivial"], store: { "ticket:X": "main-1" } }` | **holds.** Swap 2's read is inside swap 1 and does not count, so k1 is set for Y and dropped in X. The test's expectation still follows the old prose |
| H3 `refresh` | the same reading | **holds**, by the same rule |
| H2 (stale swap-hook read) | `{ rows: ["other tree: new-2 · trivial"], store: { "ticket:X": "new-2" } }` | **holds.** The stale Y answer counts ("in the order they answer"), so k1 is set for Y, dropped, and X shows its saved new-2. This is the accepted F-D3 class |
| H1 k=0..30, H1b k=0..30 | 31/31 and 31/31 pass | no change |
| H6 | fails, the same as fix3 reports | pre-existing D1 class; not this round |
| F1 (`onSkill` comment) | the swap read is now named | fixed for Z29, but see N2 |

## Claims that held, each with its reading
- **README:** "a ticket is set for the id it last read" and "Reads count in the order they answer". Readings: Z29 (shipped, passes), H2, K1c, and "K3 answered".
- **README:** "a read made while a session swap is under way does not count", for a refresh read or a swap-hook read. Readings: H3 refresh and H3 swap2 give main-1; it is false for skill calls (N1).
- **README:** "If the session changed since that read, the next update drops the ticket and shows the new session's saved one". Readings: Z29, H3 ×2, H2.
- **README:** "If the mod has never read an id … taken as the next session's it reads, and can replace that session's saved ticket". Reading: "K2 readme" passes, and Z's wt-1 is replaced by k1 (with the caveat in N4).
- **CHANGELOG 0.4.1 "cases left"** (`CHANGELOG.md:11`):
  - "never read": K2 holds.
  - "a ticket set while the id cannot be read, for a session that has since changed, which is dropped": Z29 and H3 hold.
  - "engines that do not send the session swap": a pointer to the README; not re-run this round.
  - The sentence agrees with the README.
- **`seen` comment (`register.tsx:199-203`):**
  - "the latest refresh, skill call or swap read" and "Ordered by when the read answered" hold (H2, Z29, K3).
  - "A refresh that read another one sets no ticket and records no restore" holds (H1 and H1b, 62/62 pass).
  - The last sentence is false for skill calls (N1).
- **`onSkill` comment:** "the ticket is set for the session answering now" holds (K1: new-2 and k1 follow the read). "(null when none has)" holds: K2 shows `seen` is null and the ticket is taken as Z's, but only when reads inside a swap are left out of "has read" (N2).
- **Shipped suite on `f1566ae`:** 421 / 0, and validate passes.
