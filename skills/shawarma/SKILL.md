---
name: shawarma
description: "Plan one settled ticket as a brief whose claims ran before it froze, then run it to a PR: executed tests, then code, then a review wave. The orchestrator owns git and every human gate; `retro` reviews the method."
disable-model-invocation: true
---

One ticket → one **brief** → one **run** → one PR. The brief is the whole contract: an agent reading only it and its named files can do its part. **Invoking `run` is the go.** The human's checkpoints are the design interview, rulings and `run` — never the PR: a decision "left for the PR" is one you made alone. A number, SHA, count, command or claim of what a user sees, written anywhere (ticket, comment, brief, PR) is pasted beside its command or marked `unexecuted`.

## House rules

Before any branch, read the repo's `docs/plans/README.md` if it exists: every mechanic this skill leaves to "house rules". It says *how*, this skill *what*: cite its commands, never restate them. With none, defaults on the base branch: brief `docs/plans/<date>-<ticket>-<name>/plan.md`, lessons `docs/plans/lessons.md`, retros `docs/retros/<date>-<topic>/`.

## Asking the human

A message that asks opens with its asks; the account of the work follows. Each RULING, DEFAULT and list of DEFAULTs opens with `> **What this is about:**`: the issue and options in plain words, no ids, ending on the recommendation and what it gives up. One format, in prose, free-text answers welcome: the reading · the mechanism · which is wrong — rule, ticket or code · the options, lettered A, B…, one-line consequence and executed reading each (`unexecuted` only with why no check that runs in minutes can read it), run at the values offered, recommendation first · where the residue goes. Before asking, run every check you can run in minutes at no cost — measure the options, try them on real cases, read the vendor's documentation and every source the recommendation rests on — and offer the obvious options: do less, do all, fix the cause, remove the thing. In `plan` and `run`, [asks.md](asks.md) sorts each decision: a **RULING** waits, and its ask quotes what it touches; a **DEFAULT** goes on as recommended and is listed at the next report; the rest is logged, never asked. On a trivial ticket, its questions are RULINGs and the rest of what it decides DEFAULTs. For a **DEFAULT**: silence, a bare `go` or any answer that takes the recommendation leaves it a DEFAULT; one that changes it is a RULING under a new id that `reverses` it: a §9 row in `run`; before it, a ruling on the ticket that the brief's `authority:` clause names. A DEFAULT may add a test, never flip one. An option or change added by an agent relaying the human's answer, to an accepted DEFAULT too, is a new DEFAULT listed at the next stop, recorded `relayed by <session>`. For a pre-registered threshold, recommend a reading; never draft the replacement number before the ruling.

## State files

At plan step 1, run Wave 0 and a trivial go, write `.shawarma/active-<ticket>` at the root of the step's tree, beside `.shawarma/.gitignore` holding `*`: the plan dir (a trivial go: the ticket), then `plan <step>`, `run W<n>` or `trivial`; rewrite it each step or wave; at a stop, its step names the wait (`plan interview`, `run W<n> ruling`); delete it when the plan ends, the PR opens or the ticket is dropped. Each RULING and DEFAULT appends `<date> | <id> RULING|DEFAULT | <decision> | <why>` to the plan dir's `decisions.md`, one id per line, no ranges, mirroring §9 and the `unruled:` ids once `run` starts; a DEFAULT line carries `risk low|medium|high`, your estimate that the human changes it, never shown in the ask; a RULING line's decision opens with the letter chosen (`-` for none) and carries `reco <letter>` (the one recommended, `-` for none), `clause <n>` for each clause of asks.md that applies (`-` when only a step names the ruling) and, when it undoes an earlier ruling or DEFAULT, `reverses <id>`.

## Triage

- **Trivial** — judged by reading (a check that changes nothing tracked may narrow the fix; its command and reading go in the note): the ticket names the change; it fits one small diff with one test or command red on the base (its reading names the test and reads it failing); its worst case, following the changed error paths, is an inconvenience — never a plan-step-3 (c)/(d) class, its own checks' readings included. An ADR or decision record is never trivial. Anything beyond the ticket's words is a one-line question, never folded in. The ticket note, per house rules: the sites · the red check · the worst case · a source per outside behaviour touched (plan step 1), or `no outside behaviour` with the command that listed what the diff touches; stop. On the go, do it per house rules, claiming on the ticket, as in run step 6, run step 3's full suite and lint readings standing in for the review wave.
- **Settled?** (i) The design is decided — measured evidence with weighed options, an ADR, or the human's rulings — AND (ii) the gate is evaluable today: it names its metric and dataset unambiguously and the data exists (no dataset? a unit test plus one executed stand-in probe). An ADR waives (i)'s evidence, never (ii); a gate observed to read two ways on executed data is not settled. Not settled ⇒ the design interview ([interview.md](interview.md)), then plan.
- **Two paths only.** Every change that reaches a PR is trivial or briefed; a fix an investigation finds is a new ticket, triaged before any code. Scrapping or superseding a ticket greps for its id; each DEFAULT, residue or TICKET row resting on it reopens on its own ticket.
- **Siblings** fold into one brief and one PR only when they share a file or are not shippable apart, and never when the sibling's fix errs the corrupting way.

## Dispatch

- `plan <ticket>` → read [plan.md](plan.md), and [asks.md](asks.md) once Triage reads not Trivial; [interview.md](interview.md) when Settled? fails; [brief-template.md](brief-template.md) at plan step 1, whose slots steps 1–5 fill; [spike.md](spike.md) and [lanes.md](lanes.md) at plan step 2; [run.md](run.md) on a trivial go.
- `run <ticket>` → read [run.md](run.md), [brief-template.md](brief-template.md), [plan.md](plan.md) (step 3's classes) and [asks.md](asks.md).
- `retro` → read [retro.md](retro.md).
- At every lane launch (0a, 3a, 3b, fix-review) read [lanes.md](lanes.md) and paste the lane's cell, when it has one, into its prompt. A file read earlier and no longer in context is re-read at the step that uses it.
