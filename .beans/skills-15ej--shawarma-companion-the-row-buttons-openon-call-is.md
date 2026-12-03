---
# skills-15ej
title: 'shawarma-companion: the row button''s openOn call is not handled if $.ui.open throws before returning'
status: completed
type: bug
priority: normal
tags:
    - shawarma
created_at: 2026-11-23T15:45:27Z
updated_at: 2026-12-03T15:24:50Z
---

Found by the skills-ob78 plan (attack line A4, finding S5; default D2: a new ticket, not folded into that tests-only change).

`mods/shawarma-companion/hooks/register.tsx:863` starts `void openOn($, row.marker)` and does not handle its result. `openOn` (`:745-747`) catches its `update` and turns a rejection of `$.ui.open` into a value, so every failure the test kit can make is handled. If `$.ui.open` threw synchronously, before returning a promise, `openOn` would reject and nothing would handle it, at runtime too.

Unexecuted: the test kit cannot make `$.ui.open` throw synchronously. Same line on origin/main 324197d.

Likely fix: `.catch(() => undefined)` at `:863`, or a try around the `$.ui.open` call inside `openOn`.

## Plan (2026-12-03): trivial

Base: origin/main `c1a3630` (shawarma-companion 0.3.7).

**Sites.** `mods/shawarma-companion/hooks/register.tsx:745-748`, `openOn`. It is an `async` function, so a synchronous throw inside it (`$.ui.open`, or `update` before its `.catch` attaches) becomes a rejection of `openOn`'s promise. Its doc says "never throws". Callers: `:863` the row button (`void openOn(…)`: the rejection goes unhandled) and `:831` the `/shawarma-companion` command (`await openOn(…)`: the command hook rejects instead of answering its "could not open" text).

**Change.** Each call inside `openOn` gets a `try`, in place of the attached handlers:
```ts
export async function openOn($: EngineInterface, marker: string | null): Promise<{ isOpen: boolean; err?: unknown }> {
  // try, not .catch: a call that throws before it returns a promise must not reject openOn (skills-15ej).
  try { await update($, chosen, () => marker) } catch { /* the pane opens on the earlier choice */ }
  try {
    await $.ui.open({ id: PANE, title: 'Shawarma' })
    return { isOpen: true }
  } catch (err) {
    return { isOpen: false, err }
  }
}
```
`export` is added so a test can call `openOn` with a `$` whose `ui.open` throws. The test kit cannot make the engine's own `$.ui.open` throw synchronously, so this is the only way to get a red. A test cannot import a module-private function, and `register.tsx` already exports constants for its tests. Version: the next after main at merge time (0.3.8 today), with a changelog entry.

**Red check** (executed on a scratch copy of `c1a3630` with `openOn` exported, kit command `CLAUDE_CONFIG_DIR=$HOME/.claude-personal claude plugin test .`). The test is added to the `pane` block of `tests/band.test.tsx`:
```ts
test('openOn: a $.ui.open that throws before it returns answers isOpen false, never rejects (skills-15ej)', { options: { pane: true } }, async ($) => {
  const thrower: any = { ...$, ui: { ...($ as any).ui, open: () => { throw new Error('sync throw') } } }
  let got: unknown
  try { got = await openOn(thrower, null) } catch (err) { got = { rejected: String(err) } }
  expect(got).toEqual({ isOpen: false, err: expect.anything() })
})
```
- Base: `(fail) … Received: { rejected: "Error: sync throw" }`, `345 pass` / `1 fail`.
- With the change: `346 pass` / `0 fail` / `Ran 346 tests across 2 files.`
- `claude plugin validate`: `✔ Validation passed` on the base checkout. The scratch copy's warnings came from the probe's `console` and the copy having no repository LICENSE.

**Worst case.** A press or `/shawarma-companion` whose open throws now resolves `{ isOpen: false }`. The press does nothing; the command answers "Shawarma pane could not open: Error: …". Before, the press left an unhandled rejection, and the command's hook rejected. An inconvenience either way; no other path changes. The existing guard "pane on: the command is registered and a press on the row opens the pane" stays green (base `345 pass` on the full suite).

**Sources.**
- `$.ui.open`: `plugin-authoring/types/claude-code.d.ts:2951@2.1.330`, `open: (pane: PaneOpenArgs) => Promise<UiOpenResult>;`. Its remarks say "A pane another plugin holds is refused: the open rejects, naming it." A synchronous throw is not documented; the fix covers it without relying on one.
- `update`: `claude-code.d.ts:20743@2.1.330`, `export const update: UpdateFunction`.
- Runtime handling of an unhandled rejection from a button closure: not found in `reference.md` or the types (searched "unhandled", "onPress", "handler … throw"). The ticket's "at runtime too" stays unexecuted.

Question (one line): is exporting `openOn` from `register.tsx` for the test acceptable? Default: yes.

unruled: Q1 export `openOn` for the red test — default yes

## Run (2026-12-03): PR 23 open

PR: https://github.com/strandic/skills/pull/23 (squash), branch `skills-15ej-openon-try`, head `a4d700f`, mod 0.3.8. Kit suite base `344 pass` / `0 fail`, head `345 pass` / `0 fail`; red at the tests commit `30c6f63`: `Received: { rejected: "Error: sync throw" }`; node suite `fail 0` on both; validate passes; `check_pr.py … --base origin/main` → PASS.

Default standing (strike it to rule): Q1 `openOn` exported for the red test.

Merged as b2ac905 (PR 23, companion 0.3.8). Post-merge `check_pr.py … --merged b2ac905 --base c1a3630 --tests-commit 30c6f63` → `PASS`. Lessons in docs/plans/lessons.md. After merge, the owner reinstalls the mod.
