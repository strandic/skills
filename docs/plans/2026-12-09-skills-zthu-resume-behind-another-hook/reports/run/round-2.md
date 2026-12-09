# skills-zthu run: fix-review lane 1 (on 2de058a), graded

Report: `reports/fix1/report.md`. Prototype in the orchestrator's scratch (`r2/proto`: `2de058a` plus W3-6 and W3-7), never in the worktree.
Command: `CLAUDE_CONFIG_DIR=$HOME/.claude-personal /Users/jonathan/.local/bin/claude plugin test <copy>`, the lane's probes (n.part, p.part, c.part) inserted.

| finding | what | label | change |
|---|---|---|---|
| fix1-F1 | a stale refresh still records that the session's saved ticket was read; after a resume back, it is never read in (N1) | RULING (§3 line) | W3-6: `restoredFor` set only when `seen === id` |
| fix1-F3 | a skill call's successful id read does not count as "read"; a later failed read can let its ticket replace another session's (C-b2) | RULING (§3 line) | W3-7: a skill call's successful read sets `seen` |
| fix1-F2 | after an unannounced change and a failed id read, a skill call's ticket is set for the old session and dropped at the next update (N2) | RULING (trade-off with Z24) | none; README states it |
| fix1-F4 | CHANGELOG "no longer … shows" is false when id answers arrive out of order (N3, heals; base same) | APPLY (prose) | CHANGELOG |
| fix1-F5 | classic-only `/clear` event before the id switch loses the ticket (N5), README names only `/branch` | APPLY (prose) | README |
| fix1-F6 | doc comments on `keep`, `seen`, `settle` | APPLY (prose) | comments |
| fix1 M9, P9 | the skill call's `id ?? seen` has no test | APPLY (test) | add P9 |
| fix1 M2 | the `seen !== id` return in `settle` survives every probe | DECLINE `style` (kept as a second guard: the reproductions show no behaviour difference) | none |
| fix1 P6 | alias marker never taken across a classic `/clear`; transient band differs from the base | TICKET `mods/shawarma-companion/hooks/register.tsx:-` skills-ho48 | none |

Readings with the lane's probes:
- `2de058a`: `419 pass 7 fail`: N1, N2 ×2, N3, N5, P6, C-b2.
- prototype (W3-6, W3-7): `420 pass 6 fail`: N2 ×2, N3, N5, P6, C-b2 (C-b2 differs only in the probe's own call count `n: 5` vs `n: 4`; rows `["main-1 · trivial"]` and store `{ "ticket:X": "main-1" }` as expected).
