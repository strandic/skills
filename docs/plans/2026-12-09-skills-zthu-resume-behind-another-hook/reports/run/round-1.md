# skills-zthu run: review round 1, graded

Lanes 3a and 3b on `de43354` (tests `fe3ed78`). Reports: `reports/3a/report.md`, `reports/3b/report.md`.
Candidate fix prototyped in the orchestrator's scratch (`r1/p2-proto`: the fix commit plus W3-1 to W3-5 below), never in the worktree.
Command for every reading: `CLAUDE_CONFIG_DIR=$HOME/.claude-personal /Users/jonathan/.local/bin/claude plugin test <copy>`.

| finding | what | label | change |
|---|---|---|---|
| 3a-F1, 3b-F3, 3b B1 | a refresh that read the old id finishes after the id changed: stores the new session's ticket under the old id (3a B2 A-then-B), or draws the old session's ticket until the next update (3b B2) | RULING (§3 line) | W3-1 |
| 3b-F2 | a `/clear` mark outlives a resume, later moves a ticket onto a session with its own saved one (K3) | RULING (§3 line) | W3-2 |
| 3a-F3 | the resume writes a constant to `$.state`; a skill call landing first is overwritten there (3a B1) | RULING (§3 line) | W3-3 |
| 3a-F5 | a `/clear` mark survives a return to its own session; later moves a ticket onto a session with its own saved one (3a B4) | RULING (§3 line, residue D1) | W3-4 |
| 3a-F4, 3b-F1 | a skill call whose id read fails: its ticket is taken as the next session's, overwriting that session's saved one (B3, B3b) | RULING (residue D2) | W3-5 |
| 3a-F2 | classic-only path: a refresh between a `/clear`'s id change and its classic event loses the ticket (C5); base keeps it | RULING (wrong output, judged unreachable on 2.1.340) | none (README states it) |
| 3b-F4 | doc comments made false: `settle` ("written when the ticket or the id changed"), `skillSeq` ("the /resumes"), `keep` ("a later swap replaces it") | APPLY (prose) | comments |
| 3b F1/F2 prose | README and CHANGELOG sentences on D1 and D2 false as written | RULING (README is a §3 row) | prose |
| 3a-F6 | `own` read back as `{}` rewrites a saved entry with no ticket field; base same | TICKET `mods/shawarma-companion/hooks/register.tsx:-` skills-5yzm | none |
| 3b K5 | O5 survives the §4 tests | APPLY (test) | add K5 |
| 3b K7 | O7 survives; K7 flips the id inside a Bash call | DECLINE `unreachable` (a swap cannot land inside a tool call) | none |

Readings (passes / fails, failing tests):
- fix `de43354` + lane tests: `410 pass 4 fail`: B2, B3, K3, B3b; 3a file `10 pass 6 fail`: B1, B2 A-then-B, B3, B4 ×2, C5.
- W3-1..W3-3 (`r1/proto`): `411 pass 1 fail`: B3; 3a file `12 pass 4 fail`: B3, B4 ×2, C5.
- W3-1..W3-5 (`r1/p2-proto`): `412 pass 2 fail`: B3 (no id read ever succeeded), P1; 3a file `14 pass 2 fail`: B3, C5.
- P1 (cost of W3-4, classic-only `/branch` with a refresh between the fork event and the id switch): fix passes; W3-4 `Received: { rows: [], store: { "ticket:Y": "wt-1" } }` (ticket lost from the band, nothing overwritten).
