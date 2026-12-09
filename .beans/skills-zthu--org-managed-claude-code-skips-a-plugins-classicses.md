---
# skills-zthu
title: 'shawarma-companion: classic.SessionStart hook skipped in the work session, another plugin stops the event first'
status: todo
type: bug
priority: normal
created_at: 2026-12-09T11:39:02Z
updated_at: 2026-12-09T11:43:36Z
---

In the work session (Claude Team subscription), Claude Code 2.1.340 shows:

```
∷ shawarma-companion: its classic.SessionStart hook was skipped. "cc-plugin-sec-default" runs first and sent the event on past it.
```

Claude Code 2.1.337 showed a different message for the same thing: "Its hooks on classic.SessionStart do not run here: where an organization manages Claude Code, these events pass over the plugins you install. Only a plugin that counts as your organization's own runs hooks on these events. An administrator sets that up in managed settings."

What happens: `cc-plugin-sec-default` (the organization's plugin) hooks `classic.SessionStart` ahead of ours and does not pass the event on to the next hook. So our hook never runs in that session.

What we lose: the installed mod (0.4.0, `hooks/register.tsx` line 830) uses `classic.SessionStart` with source `resume` to catch a `/resume` inside a running process (review round 1 of skills-4zmj, finding 3a-F1). Without it, after an in-process `/resume` the band keeps the previous session's ticket until something else refreshes it. Startup `--resume`, `/clear` and the other hooks (`session.start`, `tool.call`, `turn.complete`, `command.run`, `ui.render`) are not affected.

To do:
1. Confirm in the work session: run `/resume` to another session and see whether the band shows the old ticket.
2. Find a way to catch an in-process `/resume` without `classic.SessionStart`. For example, read the session id at each `ui.render` or refresh and treat a change as a resume. lessons.md warns that `$.session.id()` lags on some paths, so test each path.
3. Or accept the gap in organization-managed setups and note it in the mod README.
