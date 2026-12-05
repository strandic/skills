---
# skills-djez
title: 'shawarma-companion: a session''s own marker in a tree past the 50-tree scan cap is not found'
status: todo
type: bug
priority: low
created_at: 2026-12-05T08:54:10Z
updated_at: 2026-12-05T08:54:10Z
---

Since 0.4.0 (skills-4zmj) a session shows its own ticket. The scan reads at most 50 worktrees: the session's own tree first, the rest in git's order. A marker for the session's ticket in a tree past the cap is not found, and the band shows only '<k> worktrees not scanned'; the pane does not name the ticket. 0.3.8 scanned claimed trees first, so a claimed tree past the cap was still read.

Reproduction (lane A8 of skills-4zmj): 51 worktrees, the session runs 'run far-1' whose marker is in the 51st; rows read ["1 worktree not scanned"].

Proposed: look up active-<ticket> by stat in the trees past the cap (one stat per tree, bounded), and show its row.

Found 2026-12-04 in the skills-4zmj plan (S2).
