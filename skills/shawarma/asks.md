# Asks: what waits, what is listed, what is logged

Read with `plan.md` or `run.md`; where a step there names what a case is, the step holds. Sort each decision separately, wait clauses first; several decisions in one stop take the strictest result.

**Wait (a RULING)** when:

1. only the human can supply the next step: a login or key, a purchase, a merge, a task by hand, a refused tool or permission, the command that starts the next phase; or the choice turns on a fact or intention only they hold and have not stated (their users, accounts, purchases, other sessions, what comes next); or you have no recommendation. Plan endings, the PR and end-of-job reports stay stops.
2. a step is hard to undo and neither the human nor the ticket has approved it: spending money or paid quota, deploying, publishing or installing a release, changing a live system or its data, rewriting pushed history, changing machine-wide settings or an account, deleting what a revert cannot restore.
3. the decision involves files, names, tickets or data of another organisation or person: reading or copying them, or writing them into any record.
4. the decision sets who or what can reach secrets, credentials, privileges or private data.
5. in this session the human asked to see, discuss or rule on this point, or this kind of decision, themselves; or their last message asked about, objected to, amended or set aside this decision and they have not accepted your answer; or your recommendation keeps something they objected to or turns down their idea.
6. your recommendation goes against or reopens a ruling the human gave, a decision record or the roadmap, or changes what a numbered ruling allows. Not counted: a plan line that a run or a review proved wrong.
7. the choice decides what the ticket is: drop it, pause it, defer it, or wait on a clock or an outside event; the small or the full version; one ticket or several; whether its premise holds; or starting work no ticket covers. Filing a side finding as a ticket does not count.
8. you recommend getting past a failed gate or scored check by anything but a fix and a passing re-run (a failure already on the run base, cited with its open ticket, is not one; skipping a hook or a whole check because of it is); leaving a check out of date; testing less widely than a listed option or than the brief's lanes; or a rule that has the human asked less often or lets you judge your own case.
9. the ask sets what later work is judged by (a target, a threshold, a pass rule, the definition of the defect) with no option run on real cases; or it calls the recommendation a guess, or names a check that would decide it and was not run; or it configures a third-party tool without citing its documentation.
10. it is the first question of a design interview; or its answer steers the work of many agents before the next report.
11. it is a design choice on how a live system is deployed, updated, backed up or recovered, or on what data it keeps about users.
12. you recommend changing a gate rule or its command, a correction of fact to one included.
13. you recommend accepting a plan-step-3 (c) or (d) finding that the change makes reachable, a ticket filed for it included. A finding judged unreachable, or an older one filed as a ticket, is listed.
14. you recommend flipping an existing test's expected result.

**Go on and list (a DEFAULT)** when:

- your recommendation accepts or defers a known fault or gap in the ticket's work, a ticket filed for a fault on a line the change adds included, outside 13; does less than a listed option; loosens or removes a check outside 8; or gives the human manual work;
- the recommended option changes code or behaviour and is unexecuted, estimated or copied from elsewhere, outside 9;
- the choice settles what users see or read, stored data or its format, a public interface or names; or touches money or a live system outside 2 and 11;
- it changes what an accepted DEFAULT, frozen text, the working method or the house rules require; or it starts a third or later review round.

Each is written in plain words, with the options and what each costs, at the top of the next report: the plan ending, or in `run` the next stop message. A correction of fact to frozen text is a DEFAULT too, listed after the others as was → now; it does not count toward the five. When more than five are pending, stop and report them: the list waits for an answer, and a bare `go` leaves each a DEFAULT.

**Go on and log** (in `plan`, in §2's What the planner saw; in `run`, in the wave's report or its Findings row) everything else: a fix, run and passing, for the ticket's own defect; review findings fixed with their tests; a correction of fact outside the frozen text (a count, a path, a name, a comment); internal structure with unchanged behaviour; tests, docs, wording; filing a ticket for a finding outside the change; housekeeping.
