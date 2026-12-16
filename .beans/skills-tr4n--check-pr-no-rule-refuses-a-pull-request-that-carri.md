---
# skills-tr4n
title: 'check_pr: no rule refuses a pull request that carries another run''s commits'
status: todo
type: task
tags:
    - shawarma
created_at: 2026-12-15T08:07:16Z
updated_at: 2026-12-15T08:07:16Z
---

Round 12 (D3) pins the run base by text: the run base is a fetched remote commit, named in the ticket's run note, and every branch cut, every diff against the base and `check_pr.py --base` takes it. The class it answers: a run reads state that another session moved through a shared local branch. Two pull requests of this repository carried another run's commits.

The text and the house rules remove the cause. No checker rule catches the effect.

## Idea, to weigh

Given `--base`, `check_pr.py` fails, or lists for the owner, each commit between the base and the head that belongs to another ticket's run.

Related: friction point 1 of the ticket on M1 and the id of an ask made during a run (skills-czn6). P9's default base prefers the local `main`.

A script matter. It can land between retros, with a failing test first, a patch version, a changelog line and the replay's output over the merged records.
