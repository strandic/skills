## Lane fix3: review of the W3-R3 fix (`26d68d7`) for shawarma-companion. Control is `a5c9be2`.

**Bottom line.** The fix does what it was meant to do.
- **Full test file on `26d68d7`:** `421 pass / 0 fail`, and validate reads `✔ Validation passed`.
- **Control** (`a5c9be2` code with the `26d68d7` test file): `420 / 1`. Only Z29 is red.
- **G1 is fixed.** My own sweep H1b (k=0..30) shows the same: 31 of 31 pass on the fix and 31 of 31 fail on control.
- **No change for the worse among the cases the brief cares about:**
  - no other session's saved ticket was overwritten;
  - no session failed to read its saved ticket in again;
  - no refresh in flight stopped wrongly.
- **Three findings:** two are false prose and one is the accepted out-of-order class, now also reached through the new line. Two mutants survive the full test file: M2 (no distinguishing reading found) and M3 (not equivalent).

**Setup.** Everything is in `/private/tmp/claude-502/s/234468462757/scratchpad/lane-fix3/`. I did not touch the worktree.
- `fix/` is `26d68d7`. `ctl/` is the `a5c9be2` code with the `26d68d7` test file.
- `mkins.sh` holds `mkins <dest> <src> <parts…>` (inserts part files before Z9) and `runt <dir>` (runs `CLAUDE_CONFIG_DIR=$HOME/.claude-personal /Users/jonathan/.local/bin/claude plugin test <dir>` and writes `<dir>.out`).
- Run any probe with `source mkins.sh; mkins X-fix fix <part>; runt X-fix` (and the same from `ctl`).
- My probes are `h.part`, `h3b.part` and `j.part`. `mut.py` builds the mutants and asserts the pattern occurs exactly once.

## Findings

**F1. A stale doc comment (false prose, cosmetic). New in this round: on `a5c9be2` the comment was true.**
- **Where:** `hooks/register.tsx:782-783` at `26d68d7`, in `onSkill`.
- **What it says:** if the skill call's id read fails, the ticket is set "for the id the latest refresh or skill call read (null when none has)".
- **What happens:** since this round, the swap hook's read counts too. The round did not touch this comment.
- **Reading:** Z29 / G1. Only one read answered (the swap's, `reads: 1`).
  - Fix: the ticket was set for Y, then dropped. X keeps `main-1`.
  - The comment predicts `null`, which would make the ticket X's. That is the control reading: `{ reads: 1, rows: [], store: { "ticket:X": "zz-9" } }` (`r-ctl.out`).
- **Suggested fix:** "the latest refresh, skill call or swap read".

**F2. A ticket the person set is lost, and the changed README clause is false for it. Low reach. `a5c9be2` gives the same reading.**
- **Where:** `README.md:50`: "a ticket is set for the id it last read, the reads counted in the order they answer". Also the `seen` doc comment at `register.tsx:200-201`: "the id the latest refresh, skill call or swap read".
- **The cause:** an id read that answers while another swap is open is not counted. Two lines skip it:
  - the new write, gated by `swapping === 0` (`:869-870`);
  - `settle`, which returns at `:250` before `seen = id` at `:251`.
- **Reproduction:** `h3b.part` test H3, two variants (`swap2`, `refresh`).
  - Swap 1 is held open: the test's `session.load` hook awaits a gate.
  - The id changes to X.
  - Either swap 2's hook or a refresh reads X. `readX: 1` confirms that read answered, and it is the last one to answer.
  - Swap 1 closes. Then `run k1` is called with every id read failing. Then a refresh in X.
- **Readings:**
  - Fix (`h3b-fix.out`), both variants: `Received: { readX: 1, rows: ["main-1 · trivial"], store: { "ticket:X": "main-1" } }`. The README predicts k1 for X: `rows ["other tree: k1 · trivial"], store {X: k1}`.
  - Control (`h3b-ctl.out`): identical on both variants.
  - Mutant M3 (`h3b-M3.out`): the `swap2` variant passes (k1 kept for X). The `refresh` variant stays red.
- **Severity:** a lost ticket the person set, plus false prose. It needs a swap held open while the id changes, and every later id read failing.
- **Two ways out:**
  - count the swap hook's read whatever `swapping` is (M3: no regression in any of my probes);
  - or say in the README that reads made while a swap is open do not count.

**F3. The accepted out-of-order class, now also reached through the swap hook's read. A lost ticket. New on this line: `a5c9be2` was right.**
- **Reproduction:** `h.part` test H2.
  - In X: a refresh, then `run new-2` (stored under X).
  - A skipped swap whose id read answers a stale Y. The hold returns `{ value: 'Y' }`.
  - `run k1` with failed id reads, then a refresh in X.
- **Readings:**
  - Fix (`h-fix.out`): `Received: { rows: ["other tree: new-2 · trivial"], store: { "ticket:X": "new-2" } }`. k1 is lost.
  - Control (`h-ctl.out`): passes; k1 is kept for X.
- **Against the docs:** this matches the stated rule ("the reads counted in the order they answer … drops the ticket and shows the new session's saved one"). It is the same trade as F-D3, which the owner already accepted. I report it for the record only, not as a new defect.

**Pre-existing, equal readings on both (not this round):**
- **H6.** A typed `run new-2` in Y, whose refresh is held in `restore(Y)`. The id changes to X with no announcement, then a swap reads X. Y never saves new-2: both give `inX ["main-1 · trivial"], inY [], store {X: main-1}`. This is the D1 class: an unannounced id change drops the ticket before it is stored.

## Call sites at `26d68d7` (`hooks/register.tsx`; no other file uses `seen` or `follow` as code)

| symbol | site | does the change alter what happens there? | executed reading |
|---|---|---|---|
| `seen` | :204 declared | comment only | F1 (the sibling comment at :783 is stale) |
| `seen` write | :251 `settle` | no. Its read during an open swap is still not counted | H3 `refresh` (same on fix and control) |
| `seen` write | :786 `onSkill` | no | Z28, Z30 pass on both |
| `seen` write | **:870 `session.load` (new)** | yes | Z29, G1, H1b ×31 (fix pass, control red); H2 (F3); H3 `swap2` (F2, unchanged) |
| `seen` read | :254 `.then` (records the restore) | yes: a stale refresh's restore is no longer recorded once the swap read moves `seen` | H1 k=0..30: `inX ["main-1 · trivial"], inY ["other tree: wt-1 · trivial"], store {X: main-1, Y: wt-1}`. Equal on fix and control, so it shows no regression and is not a kill. Y's saved ticket is read in again |
| `seen` read | :257 early return | yes: the stale refresh now stops after a swap read | H1, H1b, J; H5 skip/reject (same id: not stopped, Y shows wt-1 on both) |
| `seen` read | :275 taken guard and `for: id ?? seen` | yes, same mechanism | H1b (fix: new-2 for X; control: `rows ["main-1 · trivial"], store {Y: wt-1, X: main-1}`) |
| `seen` read | :318 in `restore` | yes | H1 sweep; H4 (the swap read fails, so `seen` does not move; Y shows wt-1 on both) |
| `seen` read | :788 `for: id ?? seen` (skill call with a failed read) | yes: gets the swap's id | Z29, H1b, H2, H3 |
| `follow` | :252 from `settle` | no | all of the above |
| `follow` | :871 from `session.load` | the call is unchanged. `seen` is now set just before it, so during its awaits a stale refresh stops | J sweep (42 cases) and H1 / H1b: no difference in outcome |

## Mutants (full `26d68d7` file; then with `lane-fix2/f.part` and `h.part`)

| mutant | full file | red set | with the probes | verdict |
|---|---|---|---|---|
| M1: the hook's `seen = asked` removed | 420 / 1 | Z29 | 492 / 37: Z29, H1b k=0..30, H3 ×2, H6, F-D3, F-D3b (the control's set exactly) | killed |
| M2: `seen = asked` moved after `await follow` | **421 / 0: survives** | none | 523 / 6, the same red set as the fix. J sweep (j=0..40, 2 setups): 42 / 42 pass on fix, control and M2 | Survives. I found no distinguishing reading, and J is not live (equal to control). Probably equivalent in reachable cases: in that window a stale refresh can only act on Y with Y's own data, and `follow(X)` has already read the held ticket. Not proven |
| M3: `seen = asked` whatever `swapping` is | **421 / 0: survives** | none | 523 / 6, the same set as the fix. But the H3 `swap2` reading changes: fix `rows ["main-1 · trivial"], store {X: main-1}`; M3 keeps the person's ticket for X (`h3b-M3.out` passes). | **Not equivalent.** It matches the README better (F2) |

## Reproductions re-run (`r-fix.out`, `r-ctl.out`; totals fix `459 / 2`, control `457 / 4`)

| test | fix `26d68d7` | control `a5c9be2` |
|---|---|---|
| G1 (`g.part`) and Z29 | pass | fail: `{ reads: 1, rows: [], store: { "ticket:X": "zz-9" } }` |
| F-S k=0..24, Z30 k=0 and k=2 | 27 / 27 pass | 27 / 27 pass. Z30 pins the round-2 fix, not this round |
| F-D3 | fail: `rows ["main-1 · trivial"], store {X: main-1}` (accepted) | same |
| F-D3b | fail: `rows [], store {}` (accepted) | same |
| F-D1 ×2, F-D1b, F-D4, F-D5, F-D6, F-D7, F-D8 ×3, F-D9 ×2 | pass | pass |

## Claims checked against executed behaviour

| claim changed this round | verdict | reading |
|---|---|---|
| README: "a ticket is set for the id it last read, the reads counted in the order they answer" | holds for reads made with no swap open | Z29, H1b, H2 (the stale answer counts, as stated) |
| the same clause, for reads made while a swap is open | **false** | F2 / H3 |
| README: "if it has never read one since the process started … can replace that session's saved ticket" | now true when the swap's read is the only one | Z29: X keeps main-1 |
| `seen` comment: "the latest refresh, skill call or swap read" | holds, except a read made while a swap is open | F2 |
| `seen` comment: "A refresh that read another one sets no ticket and records no restore" | holds | H1, H1b, H4, H5 |
| `onSkill` comment at :782-783 (left unchanged) | **stale** | F1 |

Other prose: the CHANGELOG was not changed this round. Its "cases left" sentence (line 11) still names only "never read" and engines without `session.load`. It does not mention dropping a ticket set after an unseen change, which the README states. This was not checked further, as it is outside this round.
