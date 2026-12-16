# Lanes — read at every lane launch; paste the lane's cell into its prompt

Written into a brief's §7 at plan step 2.

A lane's report is its final message; before grading, the orchestrator saves it verbatim as `reports/<lane>/report.md`, and a lane without one is NOT RUN. Every variant reading follows the unpatched control and one probe only that variant can pass; a reading equal to the control's or another variant's is a liveness failure, never a kill or a pass.

| lane | files | done when |
|---|---|---|
| 3a adversarial | read-only, scratch dir | *(template text)* §6's worst impact and §3's error surface, by attacks of the lane's own design · the `NOT RUN` lines <ids>, a planner re-run included · the hostile corpus · the `enumerate:` rows not pinned as §4 tests <ids>, only where the implementation differs from §2's executed sketch (the orchestrator pastes the diff); executed, each finding with a reproduction and marked `listed` or `own` |
| 3b code review | read-only, scratch dir | *(template text)* the `mutant:` rows below · invariants and this brief · claims check on prose · §3's error surface, by attacks of its own |
| fix-review (pasted at launch, not written into §7) | read-only, scratch dir | *(template text)* the pre-fix and fix commits, the finding's reproduction, the findings still open · every earlier reproduction of this run, re-run on the fix commit, outputs pasted · every call site and entry path that reaches a changed line (start, resume, reload, retry, a concurrent caller), listed by command, one executed attack each or `NOT RUN (why)` · each environment the brief's live-data run names (each login, each set of plugins), or `NOT RUN (why)` · when the fix reorders reads, awaits or writes on shared state, each interleaving its reproduction exercises, run |

Attack lines, one per row, each one input or one verb sequence with the oracle that grades it — the expected reading stays in the planner's notes; a class word (spike.md q3) is an `enumerate:` row with its source; one line per repeat over input the diff adds or changes, its worst-case input named. The plan-time attack lane (plan step 2) also flags each spike.md rule the diff triggers that §2 does not apply, each §4 expected value not independent of the sketch (copied from its output or computed by the same code), and each ticket checklist item with no §3 row, §4 test, §5 follow-up or §8 reason. Every lane, before running a line, checks its named oracle: one sharing a parser, a ref or an environment with what it grades is returned as a finding, not run, and the line is changed before it runs:

- `<id> <attack> → oracle <name>`
- `<id> enumerate: <finite list, source> → oracle <name>`

Mutants for 3b, one per row:

- `mutant: <the one-line patch, as executed> → <tests red on the final §4 files> (<output path>)`

