# skills-zthu run: fix-review lane 2 (on a5c9be2), graded

Report: `reports/fix2/report.md`. Prototype in the orchestrator's scratch (`r3/proto`: `a5c9be2` plus W3-8), never in the worktree.
Command: `CLAUDE_CONFIG_DIR=$HOME/.claude-personal /Users/jonathan/.local/bin/claude plugin test <copy>`, the lane's probes (f.part, g.part) inserted.

| finding | what | label | change |
|---|---|---|---|
| fix2-G1 | the swap hook's id read does not count as read; with every other read failing, a skill call's ticket can replace another session's saved one; README says "never read one" (base and 2de058a same) | RULING (§3 line) | W3-8: the swap hook's successful read sets `seen` |
| fix2-G2 | a skill call's id read that answers late with an old id, then failed reads: the next ticket is dropped (2de058a kept it) | RULING (accept: the documented "last read" rule) | none |
| fix2-G3 | a skill call's id read that answers late with an old id: its ticket is dropped (pre-existing) | RULING (accept with G2) | none |
| fix2-G4 | the overwrite fixed by the skill call's `seen` write, and mutant Mc, are pinned by no test | APPLY (test) | add F-S at k=0 and k=2 |

Readings with the lane's probes:
- `a5c9be2`: f.part `455 pass 2 fail` (F-D3, F-D3b); g.part `417 pass 2 fail` (G1, and W10 once under load).
- prototype (W3-8): f.part + g.part `456 pass 2 fail`: F-D3, F-D3b (G1 passes).
