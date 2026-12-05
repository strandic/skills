---
# skills-dju1
title: 'shawarma-companion: name a worktree and a marker path by a short stable hash in the band and the pane'
status: todo
type: feature
priority: normal
created_at: 2026-12-05T09:15:37Z
updated_at: 2026-12-05T09:15:37Z
---

Owner's idea (2026-12-05, after skills-4zmj). Paths are often long. Show a short, deterministic hash of a path that can be referred to and searched.

Two places:
1. The band: a row from another worktree reads `other tree: <ticket> …` and does not say which tree. Show the tree's hash, e.g. `other tree a3f9: <ticket> …`.
2. The pane: a row with a problem (malformed marker, could not be read, plan dir outside its tree) adds the marker's full absolute path. Show the hash in its place, with the full path given once where the hash can be looked up.

Open design questions (for the plan's interview):
- what is hashed: the tree's path as git lists it, or its real path (links followed), so the hash stays the same across `/tmp` and `/private/tmp`;
- the hash and its length (e.g. the first 4–6 hex characters of SHA-256), and what happens on a collision between two trees;
- where the full path is shown so a hash can be searched: the pane's header, a `/shawarma-companion` command, or a line any shell command can produce (so `grep <hash>` finds it);
- whether the marker file or the shawarma skill should carry the hash too.

No behaviour is decided yet.
