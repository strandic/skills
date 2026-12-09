# live-resume.sh

The skills-zthu live gate. It runs the resume scenario in a real interactive Claude Code session and grades what the shawarma-companion band shows.

## What it needs

- `herdr`, run from inside a herdr session (`HERDR_WORKSPACE_ID` set). The script opens a new tab and closes it at the end.
- A Claude Code config folder to run under (`CLAUDE_CONFIG_DIR`). The built-in guard loads under a Team or Enterprise login, so the binding reading is taken with a config folder signed in that way.
- The `strandic` plugin installed in that config, so `/strandic:shawarma plan <ticket>` is a known command.
- Optionally, a plugin folder passed as `--plugin-dir`. Omitted, the installed shawarma-companion runs.

## What it does

1. Makes a scratch git repository under `/private/tmp` with two markers, `.shawarma/active-demo-1` and `.shawarma/active-demo-2`.
2. Starts a session (C). Types `/strandic:shawarma plan demo-1` and interrupts it at once with Esc, so the command sets the ticket and the skill does no work.
3. `/clear`, which starts session D in the same process. **Step 1:** the band still shows `demo-1`.
4. In D, sets `demo-2` the same way, then `/resume C` and one short turn. **Step 2:** the band shows `demo-1`.
5. Quits, and starts a new process with `--resume C`. **Step 3:** the band shows `demo-1` (C's stored ticket was not overwritten).
6. Quits, and starts a new process with `--resume D`. **Step 4:** the band shows `demo-2`.

## Output

Outside herdr (`HERDR_WORKSPACE_ID` unset), or when herdr makes no tab, it prints `cannot run: …` and `graded 0/4` and exits 2.


Each step reads the band for up to 10 seconds, until it shows the expected ticket: the band can redraw a moment after `/clear`. One line per step: `step <n>-<name> expected=<ticket> got=<ticket or none> PASS|FAIL`, then the two session ids and the scratch folder, then `graded <passes>/4`.

## Cost

Four interrupted skill commands and one one-word turn, on Haiku.
