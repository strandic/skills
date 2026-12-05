---
# skills-4paj
title: 'shawarma-companion: find when Claude Code reports a Bash call''s changed files to a mod'
status: todo
type: task
priority: low
created_at: 2026-12-05T08:54:10Z
updated_at: 2026-12-05T08:54:10Z
---

skills-4zmj (Q4) keeps a path that takes a marker a Bash call wrote, read from the Bash result's changed-files list. On Claude Code 2.1.337 no Bash result carried that list: 5 headless sessions (8 calls) and 1 interactive session, the session's own tracked change included. Claude Code 2.1.329 did send it (skills-s6qg P2). The types mark the field internal.

So today a marker written by Bash is not seen by a session whose skill call named no marker; the README says so and points to the Write tool.

Task: find out whether and when the engine sends the list to a mod (settings, a version, interactive only), and either pin the path with a live check or remove it.

Found 2026-12-04 in the skills-4zmj plan (Q4, S1).
