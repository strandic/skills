---
# skills-uh4l
title: 'replay_checkers: a trivial note takes its version from the host''s own plugin.json, whatever plugin that is'
status: todo
type: bug
tags:
    - shawarma
created_at: 2026-12-24T11:36:57Z
updated_at: 2026-12-24T11:36:57Z
---

Found while planning skills-y3v0 (the replay script's five limits). Older than that change.

When no changelog gives a version, `replay_checkers.py` reads `.claude-plugin/plugin.json` at the merge commit of the repository it replays and passes that version as `--written-under` for a trivial note. That file is the host's own plugin. When the host is another plugin at version 0.4, the note is read under 0.4 and every younger rule is skipped without a word.

Seen in the existing test `test_a_trivial_note_is_read_under_the_version_in_force_at_the_merge`: a host file holding only `{"version": "0.9.4"}` gives `0.9 (plugin.json at the merge)`.

It happens only when the skill folder has no `CHANGELOG.md` two folders above it and no `--changelog` is given. An installed plugin has that file.

Possible fix: read the file only when it names this plugin. That changes the fixture of the test above. The sketch of skills-y3v0 does not use this source for briefs.
