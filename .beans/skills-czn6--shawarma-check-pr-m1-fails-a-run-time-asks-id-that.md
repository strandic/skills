---
# skills-czn6
title: 'shawarma check_pr: M1 fails a run-time ask''s id that P4 accepts from §9''s whose-ruling column (plus 5 friction points)'
status: todo
type: bug
priority: normal
tags:
    - shawarma
created_at: 2026-12-14T18:29:23Z
updated_at: 2026-12-16T21:57:37Z
---

Reported by a company project after one full run (plan, 5 review rounds, wave 4) under strandic shawarma 0.11.1. At PR time `check_pr.py` read `FAIL (111)`: 91 were the run's own errors, the other 20 were all M1 and came from following the skill's text. The owner ruled to open the PR with them disclosed and the records unchanged (run.md step 6); this is the ticket against the checker.

Reproduced on 2026-12-14 at 87b2bc5 (0.11.1). Line numbers are from that commit.

## Main issue: M1 rejects a run-time ask's own id, P4 accepts it

During `run`, asks were numbered by their own ids (R1…R10, D11…D15), and the §9 rows named them in the "whose ruling" column (`| A3 | … | the human (R1) | …`).

- P4 accepts a Decisions row with such an id: `Records.known()` includes `whose_ids` (`check_pr.py:424`, filled at `:473`).
- M1 does not read `whose_ids`: it allows only §9 first-cell ids, `unruled:` ids and authority ids (`check_pr.py:1278`). The line fails even when a §9-keyed mirror line is also there.
- SKILL.md "State files" says decisions.md lines are "mirroring §9 and the `unruled:` ids once `run` starts". It does not say that asks must be numbered by §9 ids, nor that an ask-id line is forbidden.

The 20 M1 failures also include the second-line case (a DEFAULT line, then a RULING line for the same id). That is already skills-q44n; this is a second sighting. The two need one decision.

### Reproduction

plan.md:

```
# T-1 — example

Ticket `T-1` · authority: rulings D1 (ruled A by the owner) · planned 2026-01-01 (skill strandic shawarma 0.11.1)

## 1. What
x
## 5. Accept gate
- **G1** a rule. Command: `true`; PASS is `ok`.
## 9. Amendments (append-only after `run`)

| id | date | whose ruling (`<the human>` · `default`) | section | was → now | why |
|---|---|---|---|---|---|
| A1 | 2026-01-02 | the human (R1, "Go with reco") | §5 G1 | a → b | c |

## Plan ending · defaults

No open defaults.
```

decisions.md, beside it:

```
# decisions
2026-01-01 | D1 DEFAULT | A: something | plan-time default
2026-01-01 | D1 RULING | A: something; reco A | owner: "go"
2026-01-02 | R1 RULING | A: the run-time ask the owner answered; reco A | owner: "Go with reco"
2026-01-02 | A1 RULING | A: mirror of R1; reco A | owner: "Go with reco"
```

body.md: the `--skeleton` with one Verification row `| §5 G1 head \`abc1234\` | \`true\` | PASS |`, an `empty` Unreviewed section, one Decisions row `| A1 = R1 ([decisions.md](decisions.md)) | RULING | b | c |`, and no Findings section.

`check_pr.py plan.md body.md`:

```
FAIL M1 decisions.md:3: D1 has a second line
FAIL M1 decisions.md: R1 is in no §9 row, `unruled:` line or authority clause
FAIL (2)
```

P4 raises nothing for R1. Control: without the `D1 DEFAULT` and `R1 RULING` lines, PASS.

### To decide (a ruling for the owner)

- Change the skill text: a DEFAULT's answer replaces its line, and run-time asks take §9 ids from the start (SKILL.md, run.md, the ask format).
- Or change M1: accept a DEFAULT then RULING pair for one id, and read `whose_ids` as P4 does.

## Friction points from the same run

Separate from the main issue; split out any that gets worked on.

1. **P9's default base prefers the local `main`** (`default_base`, `check_pr.py:596`: `main`, `master`, then `origin/HEAD`). In the run, a stale local `main` made 47 of main's own commits fail with "no `plan(…)` commit among its ancestors". Reproduced in a scratch clone with one such commit; `--base origin/main` cleared it. Idea: prefer the remote branch, or warn when local `main` is behind it.
2. **§9 ends silently at the next `## ` heading.** A §9 row appended at the end of the file, after `## Plan ending · defaults`, is not read. Reproduced: the only messages are P4 and M1 "in no §9 row". Idea: say "table row after §9's end".
3. **P14 and committed readings.** Committing the readings under the plans folder moves the head, so they read stale, although run.md step 6 says a plans-only commit does not void the run. Already skills-0oya; second sighting. The run's workaround was to re-take the readings at the final head and paste them uncommitted. (Not re-run here.)
4. **P12 reads ids in prose.** A reading cell "decisions.md has 15 lines (R1–R10, D11–D15)" counts as a row for each §5 rule in that range. Reproduced with §5 rules R1 and R2: `FAIL P12 … §5 R1 reads '15', not PASS`, and the same for R2. The run had 5 of these. Ask ids and §5 rule ids collide easily when both are R-numbered.
5. **P12 has no form for an expected FAIL reading.** For a §5 rule settled "off, then on" (FAIL expected first, PASS after), a row naming the rule with the FAIL reading fails P12 unless a §9 RULING quotes it. Reproduced. The run put the FAIL in prose inside the PASS row. Related: skills-e3d2 (P12 and post-merge settle clauses).

The report adds that P13 and P3 also fired, correctly: those were the run's own errors, and the messages pointed straight at them.



## Round 12 (2026-12-14, skill 0.12.0)

The main issue is fixed in 0.12.0: M1 accepts the id of an ask made during a run, which a §9 row names in its "whose ruling" cell. The line must be of the row's kind: a RULING line for a ruling row, a DEFAULT line for a row marked `default`. The second-line case in its reproduction, a default that the owner later ruled, is fixed with the ticket on M1 and a default the owner later ruled (skills-q44n, ruling R2).

The friction points:

1. Not fixed in the checker. From 0.12 the run base is a fetched remote commit, and the house rules give it to `check_pr.py --base`.
2. Open.
3. Fixed in 0.12.0 with the ticket on P14 and a lane reading (skills-0oya), when the readings are committed as Markdown files: a later commit that touches only tickets and Markdown files under the plans folder no longer makes a reading stale, unless a gate command names the file. A reading committed as any other kind of file under the plans folder still makes the earlier readings stale.
4. Open.
5. Open.

This ticket stays open for points 1, 2, 4 and 5. They are script matters and can be fixed between retros.
