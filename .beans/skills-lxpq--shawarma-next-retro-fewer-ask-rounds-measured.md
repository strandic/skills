---
# skills-lxpq
title: 'shawarma next retro: fewer ask rounds, measured'
status: completed
type: task
priority: normal
tags:
    - shawarma
created_at: 2026-10-09T11:54:42Z
updated_at: 2026-12-16T21:57:37Z
parent: skills-mcfe
---

Owner wait is the largest bucket (46% of plan wall-clock; one plan 7 of 8 h). The owner sets their own answer time; the method's lever is how many rounds it asks and how early.

- [ ] the meter counts ask rounds per plan and minutes waiting per round
- [ ] the next retro reads it and decides on evidence whether to change the asking rules (batching, asking earlier, DEFAULT more)

## Round 7

R4 adds a re-ask when research widens a ruled question: it can add a round. Research refinement: match the number of questions to complexity, not fewer overall. Owner turns per plan this window: 0–20.

## Round 8 note (2026-10-19)

Asks are now headed `## Ask <date> · <kind>` on the ticket and counted by check_pr.py --asks (v0.8.0), which gives this meter its input from round 9 on. Reading this round, by hand: 12 of 12 newer asks were answered with the recommendation. Minutes waiting per round are not metered yet. Record: bigbrain docs/retros/2026-10-18-shawarma-round-8/ record.md.



**Round 9 (2026-11-02): carried to round 10** (disposition D4).


## Note of 2026-11-11

`scripts/runmeter.mjs` reads owner turns per session from the transcripts, with no heading the asker has to write. That is part of what this ticket waited for. It does not count ask rounds per plan or the minutes waited per round. Read it at round 11.



## Round 12 (2026-12-14, skill 0.12.0)

Closed by ruling R1. A study of past sessions measured the stops. 0.12.0 replaces the one-sentence rule on what waits with a list, `skills/shawarma/asks.md`: fourteen clauses that wait for the owner, a second list of decisions the session takes and reports at its next stop, and the rest, which is only logged. Blind judges sorted 95 past stops by the new text: 85 still wait and 10 are listed, about 11% fewer waits. The owner had changed something at 33 of the 95; 30 of those still wait. Five judges sorted the text before ruling R7 added eleven words to clause 8. Two more then sorted again the 19 stops those words could change: one stop, a skipped push hook, moved from listed to wait.

The round registered a measure for round 13: bug tickets filed within 7 days of a merge whose cause is a decision the run took as listed. Every bug ticket filed in that window is read for its cause.
