## Lane fix6: review of the W3-R6 prose fix (`9064a82`; pre-fix `54693fc`) for shawarma-companion

**Bottom line**
- **No code changed.** With comments stripped, `register.tsx` and `model.ts` are byte-identical between `54693fc` and `9064a82`.
- **Suite and validate pass.** The shipped suite on `9064a82` reads 422 pass / 0 fail, and `claude plugin validate` reads `✔ Validation passed`.
- **All three fix5 findings are fixed.** F1, F2 and F3 now agree with the new prose: P1, P2 and P6 each give the ticket the new sentences predict. Every fix4 and fix5 reproduction gives the same reading on both commits.
- **One new finding, W1, and it is a stretch.** It is cosmetic, it predates this round, and it is not in the changed words. It is listed so the owner can rule on it. I found no false claim in the changed text.
- **One wording stretch (S1)** is noted below. It is not graded as a finding.

**Setup.** Everything is in `/private/tmp/claude-502/s/234468462757/scratchpad/lane-fix6/`. I did not touch the worktree.
- `src-9064a82/` and `src-54693fc/` are `git archive` extracts of the two commits.
- `mkins.sh` is fix5's helper, re-pointed at this folder. It provides `mkins <dest> <commit> <parts…>` (inserts the parts before Z9 in the `skills-zthu` describe) and `runt <dir>`.
- `mut.py` is fix5's, plus a new mutant **V1**, which removes `if (swapping > 0) return ownNow($)`.
- `rd.py` pulls each failing test's Received value out of the kit output.
- Probe files: `k.part`, `h.part` and `h3b.part` come from fix4. `p.part` and `p6c.part` come from fix5. `w.part` is new (W1).
- To re-run everything: `cd /private/tmp/claude-502/s/234468462757/scratchpad/lane-fix6; source mkins.sh; mkins $PWD/t-9064a82 9064a82 k.part h.part h3b.part p.part p6c.part; runt $PWD/t-9064a82; python3 rd.py t-9064a82.out`

## Findings

**W1. A marker written while a swap is open is never taken. (Cosmetic, a stretch, predates this round.)**
- **Where:** `README.md:50` at `9064a82` says "An id read by an update … that answers while another session swap is under way does not count". `README.md:38` says "the first marker the session's own calls write after the skill call … becomes its ticket".
- **What a literal reader predicts:** only the *id read* is left out. The session is still X, and X is the last id read that counted. So the update should go on and take the marker the call wrote.
- **What the code does:** at `register.tsx:251`, `if (swapping > 0) return ownNow($)` ends the whole update. The written paths (`wrote`) are handed only to that one refresh, so the write is lost for good, and the next marker written becomes the ticket instead.
- **Reproduction** (`w.part`, test W1, session X throughout):
  - `skill run 'plan https://tracker/x/42'`.
  - `session.load` is held open.
  - A Write to `${WT}/.shawarma/active-wt-2`.
  - The swap closes.
  - A Write to `${ROOT}/.shawarma/active-main-9`.
  - A Bash call.
- **Command:** `mkins $PWD/t-w 9064a82 w.part; runt $PWD/t-w`
- **Readings (`t-w.out`, 424 pass / 1 fail):**
  - `W1 literal  Expected: { rows: ["other tree: wt-2 · trivial"] } Received: { rows: ["main-9 · trivial"] }`
  - "W1 code" (expects main-9) passes.
  - "W1 control" (the same steps with no swap) passes with wt-2. So the code's reading differs from the control's.
- **Liveness:** under V1, "W1 code" fails with `Received: { rows: ["other tree: wt-2 · trivial"] }` (`t-V1.out`). The shipped test Z7 also goes red under V1.
- **Oracle:** the expected values are literals, and `rows` comes from the band render, not from the code being graded. There is no store oracle here, because nothing is stored in session X.
- **Why it is only a stretch:**
  - The changed sentence speaks only of the id read. The plan (§2 2d, A3) designed `settle` to stand down during a swap.
  - Live, a main-session Write would rarely finish inside a `/clear` or `/resume`.
  - It affects the "names no marker" path (`:38`), which this round did not touch.
- **If the owner wants it fixed:** either README text such as "an update that answers during another swap does nothing, and a marker its call wrote is not taken", or a code change. That is a ruling, not something this lane decides.

**S1 (a stretch, not graded): "another" when the read is made by an update.**
- An update makes no swap of its own. A reader could ask "another than which?" and conclude that one open swap is not enough to stop an update's read.
- The code ignores an update's read when even one swap is open:
  - P6 "not" passes: `{ readX: 1, rows: ["main-1 · trivial"], x: "main-1" }`.
  - H3 refresh: `main-1`.
  - K2: k1 is taken as Z's.
- Most readers will take "another" as "a swap other than the one making the read". I do not grade it.

## Code-identity check (item 2)
- **Command:** `esbuild src-<c>/mods/shawarma-companion/hooks/<f> --loader:.tsx=tsx --loader:.ts=ts --format=esm > strip-<c>-<f>.js`, then `shasum -a 256` and `cmp`.
- **Reading:**
  - `register.tsx`: both commits hash to `1e28ef4b7489d2b139434b833a500debf110f036a2ca056261919d33be3cdc3f`, and `cmp` reports REG IDENTICAL. This is the same hash fix5 recorded for `ddff29c`.
  - `model.ts`: both commits hash to `b25cde740668305732cae19f91d82bbba393d0c5a6deba44e50d90f4ddbb0b31`, and `cmp` reports MODEL IDENTICAL.
- **Other files:** `diff -rq src-54693fc src-9064a82` lists only `README.md` and `hooks/register.tsx`.
- **Changed lines in `hooks/`:** `git diff -U0 54693fc 9064a82 -- mods/shawarma-companion/hooks`, keeping only the code lines (not `*`, `//` or `/**`), prints nothing (exit 1).
- **The check can see a change:** the one-token MK1 mutant (`&& swapping === 0` added at `:787`) hashes to `fcd59004…a4`.
- **Mutants on the changed lines:** those lines are comments, so any mutant there is equivalent. I put the mutants on the code lines the prose describes instead, as fix5 did. All were run on `9064a82` with `p.part`, `p6c.part` and `w.part`:

| mutant | what it changes | reading |
|---|---|---|
| MS | the swap's own read never counts (`:870`) | P1 code fails with `k1` for X; Z29 also fails |
| MP2 | an update's read during a swap counts and follows (`:251`) | P2 code fails with `wt-1` for Z |
| MK2 | an update's read during a swap sets `seen` | P6 "not" fails with `k1` |
| MK1 | a skill call's read during a swap does not count (`:787`) | Z31 and P5 "counts" fail with `main-1` |
| V1 | the swap guard at `:251` is removed | W1 code fails with wt-2; Z7 fails |

## Every `$.session.id()` call site and every path into it (item 3), at `9064a82`
A grep of the mod outside `tests/` finds exactly three call sites. `model.ts` makes none. The `session_id` at `:894` is a field of the classic `SessionStart` event, not a read, and it never sets `seen`.

| site | named kind | how it reaches the read (file:line) | counts during a swap? |
|---|---|---|---|
| `register.tsx:249` in `settle` (guard `:251`, write `:252`) | **an update** | `refresh` `:656` → `snapshot` `:662` → `settle` `:614`. `refresh` is called from: session.start `:812`; tool.call after a Skill call `:823` (the update after the skill call, not the skill call's own read); tool.call after a write tool `:840`; turn.complete `:849`; command.run after a typed command `:858`; session.load after its swap closes `:885` (the update after the swap, made once `swapping` is back down) | no, while any swap is open |
| `register.tsx:249`, same site | **the 15-second check** | `watch` `:691` → `stale` `:706`, which reads either directly through `settle` `:725` or through `refresh` at `:715`, `:723` and `:745` | no, while any swap is open (P6 reads `main-1`; the no-swap control P6c reads `k1`) |
| `register.tsx:785` in `onSkill` (write `:787`) | **a skill call** | tool.call Skill `:823`; command.run `:858` (a typed `/shawarma`) | yes: Z31 and P5 read `k1` |
| `register.tsx:869` in the `session.load` hook (guard `:870`, write `:871`) | **a session swap** | the `session.load` hook, before `swapping += 1` at `:875` | yes when no other swap is open (P1 code reads `main-1`); no when another is open (H3 swap2 reads `main-1`) |

**No read is left unnamed.**
- The check's refreshes at `:715`, `:723` and `:745` could be called "an update" or "the 15-second check". The rule is the same for both, so either name predicts the right ticket.
- The refresh after a swap (`:885`) is "an update". A reader who calls it "a session swap" read still predicts correctly: it answers after its own swap has closed, so only another open swap stops it.
- The new `seen` comment ("refresh, 15-second check, skill call or swap") maps one-to-one onto these paths.

## The reproductions re-run (item 1)
- **Command:** `mkins t-<c> <c> k.part h.part h3b.part p.part p6c.part; runt t-<c>`
- **Result:** both commits read 496 pass / 15 fail. `cmp r-fix.txt r-pre.txt` reports READINGS-EQUAL, so every Received value is the same on `9064a82` and `54693fc`.
- **"holds" means:** the code's reading is the ticket the new prose predicts. A failing "literal", "readme", "comment" or "started" variant encodes old or literal-misreading prose. It is the expected red.

| repro | reading on `9064a82` | graded against the new prose |
|---|---|---|
| P1 (code / literal) | `{ readInHook: 1, rows: ["main-1 · trivial"], store: { "ticket:X": "main-1" } }`; P1 code passes, P1 literal fails | **holds.** The swap's own read is not inside "another" swap, so it counts; k1 is set for Y and dropped in X. F1 is fixed |
| P1c | passes, `k1` for X | holds (the control; it differs from P1's `main-1`) |
| P2 (code / literal) | `{ readW: 1, rows: ["other tree: k1 · trivial"], store: { "ticket:Z": "k1" } }`; P2 code passes | **holds.** W's read did not count; Z's is "the next session whose id read counts", and Z's saved `wt-1` is replaced. F2 is fixed |
| P5 counts | passes: `{ readX: 2, … "ticket:X": "k1" }` | **holds** ("a skill call's does" also covers a typed command) |
| P6 (not / counts) | `{ readX: 1, rows: ["main-1 · trivial"], x: "main-1" }`; P6 "not" passes | **holds.** "by the 15-second check … does not count". F3 is fixed |
| P6c check / nocheck | `{ readX: 2, …, x: "k1" }` / `{ readX: 0, …, x: "main-1" }` (probe tests that print their readings) | controls: the check's read counts when no swap is open |
| K1 | `{ readX: 2, rows: ["other tree: k1 · trivial"], store: { "ticket:X": "k1" } }`; K1 code passes, K1 readme fails | **holds** ("a skill call's does") |
| K1c | passes, `k1` | holds |
| K2 | `{ readX: 1, rows: ["other tree: k1 · trivial"], store: { "ticket:Z": "k1" } }`; K2 readme passes | **holds.** The update's read inside the swap did not count, so Z is the next session whose read counts |
| K3 | `{ rows: ["other tree: k1 · trivial"], store: { "ticket:X": "k1" } }`; K3 answered passes | **holds** ("that answers while") |
| H2 | `{ rows: ["other tree: new-2 · trivial"], store: { "ticket:X": "new-2" } }` | **holds.** The swap's own stale Y read answers with no other swap open, so it counts and reads are ordered by answer (the accepted F-D3 class) |
| H3 swap2 and refresh (zz-9 and k1 variants) | `{ readX: 1, rows: ["main-1 · trivial"], store: { "ticket:X": "main-1" } }` | **holds.** Swap 2's read answers inside swap 1 ("another"), and the refresh's read is "an update", so neither counts; the ticket is set for Y and dropped. The tests still expect the pre-W3-R4 prose |
| H1 and H1b, k=0..30 | all pass | no change |
| H4, H5 | pass | no change |
| H6 | `{ inX: ["main-1 · trivial"], inY: [], store: { "ticket:X": "main-1" } }` | the pre-existing D1 class, the same as fix3 to fix5; not this round |

## Claims that held, each with its reading
- **"An id read by an update … that answers while another session swap is under way does not count":** H3 refresh (`main-1`) and K2 (`k1` for Z). MK2 and MP2 each flip a probe.
- **"… by the 15-second check …":** P6 reads `main-1` against the no-swap control P6c check (`k1`). MK2 flips P6.
- **"… or by a session swap, that answers while another session swap is under way does not count":**
  - With another swap open: H3 swap2, `main-1`.
  - Its own swap does not count against it: P1 code and H2. MS flips P1.
- **"a skill call's does":** Z31 and K1 (`k1`), and P5 (a typed command, `k1`). MK1 flips them.
- **"the ticket is taken as the next session whose id read counts, and can replace that session's saved ticket":**
  - P2 code: Z's `wt-1` is replaced by `k1`.
  - K2: the same for Z.
  - P1c: X's `main-1` is replaced by `k1`.
  - A skill call's read counts but does not call `follow`. It always sets its own ticket anyway (`onSkill` returns before the read when the argument names no ticket), so no case tells the two readings apart. That is an argument, not an executed reading.
  - "can" correctly hedges the swap-hook path, where X is taken but X's saved ticket is never written if the swap resumes away.
- **`seen` comment (`register.tsx:199-204`):**
  - "the id the latest refresh, 15-second check, skill call or swap read": matches the four call paths above.
  - "Ordered by when the read answered": K3 answered.
  - "A refresh's, the check's or the swap hook's read that answers while another swap is under way does not count; a skill call's does": H3 ×4, P6, P1 code and Z31 as above.
  - "A refresh that read another one sets no ticket and records no restore" (unchanged): H1 and H1b, all pass. The check follows the same path at `:258`.
- **Shipped suite on `9064a82`:** 422 pass / 0 fail (`t-plain.out`). `claude plugin validate`: `✔ Validation passed`.
