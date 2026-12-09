---
# skills-e3d2
title: check_pr P12 fails a §5 rule whose settle clause reads it after the merge
status: todo
type: bug
priority: low
created_at: 2026-12-02T10:32:59Z
updated_at: 2026-12-02T10:32:59Z
---

A brief may hold §5 rules that can only be read after the PR merges: a read-back of a one-off production step that needs the merged metadata first, whose settle clause says so (for example: once, after the post-merge step). The frozen brief passes freeze_check with such rules. At the PR, P12 demands each §5 rule's Verification row read PASS or be quoted by a §9 RULING, so it FAILs on every post-merge rule, although the run is following the rule's own settle clause. Seen on one run: 2 of 3 §5 rules were post-merge by design.

Options: P12 accepts a reading cell of the form 'NOT RUN (settle: after merge)' when the rule's settle clause names a post-merge step; or brief-template/plan step 5 says post-merge read-backs belong in §5's orchestrator follow-ups, not as rules, and freeze_check flags a rule whose settle clause is post-merge.
