---
# skills-zthu
title: 'shawarma-companion: classic.SessionStart hook skipped in the work session, another plugin stops the event first'
status: todo
type: bug
priority: normal
created_at: 2026-12-09T11:39:02Z
updated_at: 2026-12-09T12:06:23Z
---

In the work session (Claude Team subscription), Claude Code 2.1.340 shows:

```
∷ shawarma-companion: its classic.SessionStart hook was skipped. "cc-plugin-sec-default" runs first and sent the event on past it.
```

Claude Code 2.1.337 showed a different message for the same thing: "Its hooks on classic.SessionStart do not run here: where an organization manages Claude Code, these events pass over the plugins you install. Only a plugin that counts as your organization's own runs hooks on these events. An administrator sets that up in managed settings."

What happens: `cc-plugin-sec-default` is Claude Code's built-in guard (`sec-default@builtin`), not an organization's own plugin. It loads on a machine with managed settings or in a session on a Team or Enterprise `/login`, and it never runs a user-installed mod's hooks on `classic.*` events (and some others, such as `session.compact`). So our hook never runs in that session. Source: https://code.claude.com/docs/en/plugins/mods/admin, "Know which hooks of a user's mod don't run".

What we lose: the installed mod (0.4.0, `hooks/register.tsx` line 830) uses `classic.SessionStart` with source `resume` to catch a `/resume` inside a running process (review round 1 of skills-4zmj, finding 3a-F1). Without it, after an in-process `/resume` the band keeps the previous session's ticket until something else refreshes it. Startup `--resume`, `/clear` and the other hooks (`session.start`, `tool.call`, `turn.complete`, `command.run`, `ui.render`) are not affected.

To do:
1. Confirm in the work session: run `/resume` to another session and see whether the band shows the old ticket.
2. Find a way to catch an in-process `/resume` without `classic.SessionStart`. For example, read the session id at each `ui.render` or refresh and treat a change as a resume. lessons.md warns that `$.session.id()` lags on some paths, so test each path.
3. Or accept the gap in organization-managed setups and note it in the mod README.


## Design interview (2026-12-09)

Research (Claude Code 2.1.340, plugin-authoring `types/claude-code.d.ts`; the admin page above):
- The hook chain runs in five tiers: prepend, user, append, builtin, core. The guard sits in prepend; a user's mod in user.
- `session.load` fires when `/resume`, `/clear`, `/branch`, `/rewind` or a plan swaps this process's conversation; `next(e)` resolves to `{ id }`, the id now bound (d.ts:6808-6822). It is not on the admin page's list of skipped events. The page says the guard also skips a user's hooks "in some other cases" it does not list, so this needs a live reading in a Team-login session.
- Of the mod's hooks, only `classic.SessionStart` is on the skipped list; `session.start`, `tool.call`, `turn.complete`, `command.run`, `ui.render` are not.
- Not found: which Claude Code version first has `session.load` (no older type file on disk).

Error directions: a resume missed leaves the band on the previous session's ticket; a resume seen where none happened shows a ticket the session does not own. Both are wrong output; the frozen rule errs neither way.

Q1 RULING (owner: "Go with reco"): A. Catch an in-process resume on `session.load`, with the new id from `next(e)`; keep `classic.SessionStart` as a fallback; both go through the one resume handler. The README says an administrator can install the mod as the organization's own to let its classic hooks run.


## Plan paused: 2 questions (2026-12-09)

Spike finding Z0 (plan step 3 (d): silently wrong results the ticket did not weigh). When the classic event never reaches the mod, an in-process `/resume` does more than leave the band stale: the next refresh stores the old session's ticket under the resumed session's id, overwriting what that session had stored. Probe on `origin/main` (`2b153c9`), worktree `.worktrees/skills-zthu-spike`: the W3-1 test with the `classic.SessionStart` line removed (store `ticket:X` = main-1; session Y runs `run wt-1`; one call; the id becomes X; one call). Command: `CLAUDE_CONFIG_DIR=$HOME/.claude-personal /Users/jonathan/.local/bin/claude plugin test mods/shawarma-companion`. Output: `Z0 rows ["other tree: wt-1 · trivial"] ticket:X {"ticket":"wt-1","at":1792152120000} ticket:Y {"ticket":"wt-1","at":1792152120000}`; suite `391 pass` / `0 fail`. X's stored main-1 is lost. Cause: `settle` (register.tsx:224-272) sees the new id, `restore` keeps the ticket already set (`isOwnSet`), and the write goes under the new id.

A startup `--continue` without the classic event is not hit: no ticket is set before the id changes (read from W3-16's steps, `unexecuted` without the event).

Q1's fix covers this only where `session.load` reaches the mod. Wherever it does not (the guard skipping it, a Claude Code without it), the loss remains. Hence Q2.

Q3: the live readings Q1 needs (does `session.load` reach a user's mod in a Team-login session; what `e` and `next(e)` carry on `/resume`, `/clear`, `/branch`, `/rewind`; whether `$.session.id()` has switched when `next(e)` resolves) can only be taken in a session on the work login.
