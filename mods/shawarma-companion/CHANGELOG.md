# Changelog

All notable changes to the `shawarma-companion` mod. The version is the one in
`.claude-plugin/plugin.json`. Marketplace users only get changes when it goes up.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [0.4.1] - unreleased

### Fixed
- Where Claude Code's built-in guard runs (managed settings, a `managed-mcp.json` file, or a `/login` to a Team or Enterprise plan), a `/resume` inside a running session saved the old session's ticket under the resumed session's id, so the resumed session lost its own. The guard does not run a user-installed mod's hooks on classic events, and the mod learned of a `/resume` only from the classic `SessionStart`. The mod now keeps, with the ticket, the id of the session it was set for, and saves the ticket only under that id. It hears the session swap itself (`session.load`). A `/clear` or `/branch` moves the ticket to the new session, as before; any other change of session id is read as a `/resume`. An update that started before the session changed no longer saves the old session's ticket under the new one. The README lists the cases left: the session id never read since the process started; a ticket set while the id cannot be read, for a session that has since changed, which is dropped; and engines that do not send the session swap (skills-zthu).

## [0.4.0] - 2026-12-05

### Changed
- A session shows the run of its own ticket, not every run in the worktrees it worked in. On a machine with many sessions, a session's band could fill with other sessions' runs: every session started in the main checkout showed every marker written there, and a marker another session wrote while one of this session's calls ran was shown too. The ticket is the one named by the session's last `plan <ticket>` or `run <ticket>` call to the shawarma skill, typed or through the Skill tool. When the argument names no marker, or the session never called the skill, the first marker the session's own calls write, and that the mod lists, becomes its ticket. A skill call that fails or is refused changes nothing. The ticket survives `/clear`; `--resume` and `/resume` bring back the resumed session's own (skills-4zmj).
- Other sessions' runs are hidden by default. The new `others` setting counts them in one dimmed row (`count`, `<n> other runs`) or shows a full row for each (`full`). The count row no longer says "in other worktrees", since other runs can be in the session's own tree; the pane's list is now headed `Other runs:` (skills-4zmj).

### Removed
- Worktree claims: the claimed worktrees, the time windows of writing calls, and the claims saved in the store. Claims saved by 0.3.x are deleted after 30 days (skills-4zmj).

## [0.3.8] - unreleased

### Fixed
- Opening the pane, from a row's button or from `/shawarma-companion`, could fail with nothing handling the failure: if Claude Code's pane call threw before it returned, the press left an unhandled rejection and the command's hook failed instead of answering. Both now get "could not open": the press does nothing, and the command answers "Shawarma pane could not open: …" (skills-15ej).

## [0.3.7] - unreleased

### Fixed
- The band row above the prompt was cut by counting characters, not the cells the terminal draws. A title with Chinese, Japanese or Korean characters or emoji could make the row wider than the window, so it wrapped onto a second line, and a cut could split an emoji into a broken character. Characters that draw nothing, such as a zero-width space, were kept; where Claude Code shows hidden characters, each takes 8 or 9 cells. The mod now counts the row in screen cells and cuts it between whole characters, with `…` after the cut. It leaves out characters that draw nothing, except the joiners that shape the letters or emoji around them, those inside a standard emoji, and a variation selector after the character it changes. It reads only about the first 1,000 letters of each field (fewer for emoji), so a very long title costs bounded work. If a row still turns out too wide, Claude Code cuts its end instead of wrapping it (skills-1tr4).
  - Limit: where the mod cannot tell how wide the terminal draws a character, it counts more cells, so a title may be cut a little early. An accent joined to a letter counts no cell even where a terminal gives it one, and a few rare sequences count one cell short; then Claude Code cuts the row's end.

## [0.3.6] - unreleased

### Fixed
- Tests only; the mod's behaviour does not change. A test that started a call and did not wait for it left the call's failure unhandled: once the test kit let a held call go, about five seconds later, the test file, if still running, ended on "a rejection nothing handled". Such calls now go through a test helper, `drop`, that handles the failure, and a check in `scripts/test/` fails on a mod test line that starts with `void` (skills-ob78).

## [0.3.5] - unreleased

### Fixed
- A long writing call could lose its time span before the 15-second check listed a marker it wrote: a background subagent's call outlived a main turn end and 64 newer writing calls, so the session's own run read "1 run in another worktree". A call's span now counts until the call ends or Claude Code abandons it, however long it runs (skills-5w5c).
  - Limit: while such a long call runs, a new marker another session writes in a scanned worktree is claimed too, and a call that never ends keeps claiming them. A claimed tree stays claimed for the session and comes back on `--resume` (30 days); its rows, being newer, can push the session's own row for another worktree below the band's fold.
  - Unchanged: a call Claude Code abandons, or one whose end time the mod fails to read, still counts until a main turn end and 64 newer writing calls; a main turn end that did not place against a fresh git list does not count (skills-blde).

## [0.3.4] - unreleased

### Fixed
- A call to the session that never answered held the update with no end: a `/cd` folder, project root or context figure that never came held the Write, Edit, NotebookEdit or Bash call, the turn end, or a band drawing with `context` on. Each such call now gives up after 2 seconds, as the README said, and counts as failed. When the working directory cannot be read after a tool call, at a turn end or in the 15-second check, the mod forgets it and draws nothing until it has the folder again: it reads it at the main session's next tool call or turn end or at the next 15-second check, or takes it from a session start; it then finds the worktrees from that folder (skills-oz54).

## [0.3.3] - unreleased

### Fixed
- The pane drew every line of `decisions.md` as a bullet, so its `# <ticket> decisions` heading and blank lines showed as `- # …` and an empty `-`. It now lists only the dated rows the band counts, and reads `_None recorded._` when there are none (skills-lhwh).

## [0.3.2] - unreleased

The 15-second check keeps running after a failed read (skills-cm2l, skills-0wsk).

### Fixed
- One failed read during the 15-second check no longer empties the row until the next tool call. A row whose files fail to read reads `shawarma: <ticket>: could not be read`, and the check reads it again every 15 seconds until it works (skills-cm2l).
- One failed listing of a plan folder during the 15-second check no longer leaves `plan dir not readable` until the next tool call: each check updates such a row in full, asking the folder's real path before listing it (skills-cm2l).
- A check that fails as a whole now clears the more-row's counts too, and the check keeps running, so the rows come back once the error clears (skills-0wsk).

### Removed
- The pane's `<n> markers could not be read.` line and its `<ticket>: could not be read` reason: such a marker now has its own row.

## [0.3.1] - unreleased

### Fixed
- The clean-up of saved entries older than 30 days held the first update of a session for up to about 400 seconds when the store answered slowly; it now stops 2 seconds after it starts, so the first update waits at most about 6 seconds for the store: 2 for the session's own entry, 2 for the clean-up, 2 to save its claims (skills-bnbu).
- One saved entry that could not be read stopped every session's clean-up, so the store grew without bound; that entry is now skipped, and sessions usually start the clean-up at different entries (skills-6y0d). An entry that reads as unset (no value) is skipped too, not deleted.

## [0.3.0] - unreleased

Each session shows full rows only for the worktrees it works in (skills-s6qg).

### Added
- A session *claims* a worktree when its working directory or project root is in it, when it writes a file there, or when a marker there changes during one of its own calls. Claims only grow, survive `/clear`, and are saved in the mod's store under the session id so `--resume` restores them; entries untouched for 30 days are deleted.
- The more-row counts the runs of unclaimed worktrees: `1 run in another worktree`, `<n> runs in other worktrees`. The pane lists their tickets under `In other worktrees:`.
- The `other tree:` label on rows from a claimed worktree that is not the current one.

### Changed
- The rows of the current worktree (the working directory's, else the project root's) come first; the other claimed worktrees' rows follow.
- The mod now writes to its own store (one entry per session).

## [0.2.0] - 2026-11-02

Reads the per-ticket markers of shawarma 0.9 (skills-v2tm, PR #5).

### Added
- One row per `.shawarma/active-<ticket>` marker, in the session's own tree and in every worktree `git worktree list --porcelain -z` names (a file-API fallback when git cannot run): the own tree first, then newest first.
- The `stale:` label: a marker not rewritten for 12 hours, or dated more than a minute ahead.
- Caps: at most 50 worktrees scanned and 20 rows drawn, with a dimmed more-row for the rest.
- A pane per row: pressing a row opens it on that ticket; the pane says why a chosen marker is not drawn.
- A `trivial` marker draws `<ticket> · trivial · since HH:MM`.

### Changed
- A marker's plan folder must lie inside its own tree, checked first as written and then by its real path with links followed. Each query waits at most 2 seconds. The band, the 15-second check and the pane read nothing outside the tree.
- The pane reads only plan files that are regular files, not links.
- Git and file-system calls have a 2-second limit.

### Removed
- The `unconfirmed:` label, and the old single `.shawarma/active` marker.

## [0.1.0] - 2026-11-01

First release: one row above the prompt for the active shawarma plan or run, and a detail pane.
