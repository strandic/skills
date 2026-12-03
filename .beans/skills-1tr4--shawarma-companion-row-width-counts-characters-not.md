---
# skills-1tr4
title: 'shawarma-companion: row width counts characters, not screen cells'
status: completed
type: bug
priority: normal
tags:
    - shawarma
created_at: 2026-10-29T16:45:44Z
updated_at: 2026-12-03T08:04:39Z
---

The row in mods/shawarma-companion is cut to bodyColumns by string length (rowText in hooks/model.ts). A CJK or emoji title takes two cells per character, so the row wraps past the window. Found by the adversarial lane in skills-pi0y review round 1 (F5). Worst case: a wrapped row; no false text.

## Also (skills-pi0y fix review, F8)

`clean` lets some invisible or direction-changing characters through, and they are drawn as they are: U+202E (right-to-left override), U+200B (zero-width space), U+FEFF (byte-order mark), U+FFF9. Cutting the title can also split an emoji in two, which draws U+FFFD (at 41 columns: `"😀�… · run W1 …"`). Both concern how the row is cut and drawn, so fix them with the width change.

## Design interview (2026-11-22)

Research: `docs/plans/2026-11-22-skills-1tr4-row-width-cells/reports/research/report.md`. The host measures with its internal Bun `stringWidth` (ambiguous narrow) plus extra cells; the mod runtime has no `Bun`, but has `Intl.Segmenter` and Unicode 17 regex data.

- **Q1 RULING A** (owner: "Go with reco"): the mod measures cells per grapheme cluster (Unicode 17 wide table, rounded up where the host adds cells) and cuts on cluster boundaries; the row's `<Text>` gets `wrap="truncate-end"` as a backstop. Executed: never below public Bun 1.3.11 `stringWidth` plus the host's +1 list on all 1,112,064 code points and the 5,225 Emoji 17 test sequences; above it on 984 and 30.
- **Q2 RULING A** (owner: "Go with reco"): `clean` drops characters that draw nothing (Default_Ignorable_Code_Point plus U+FFF9–FFFB, U+1107F, U+13430–1343F, U+16FE4), kept inside an RGI emoji and for a variation selector after its cluster's start.
- Error directions: measuring short wraps the row (Q1's backstop cuts its end instead); measuring long cuts the title early. Neither draws false text.
- U+202E is already blanked on main (`clean`, the skills-pi0y F5 fix); the "Also" list's other three are covered by Q2.
- Real inputs: 3,980 plan.md titles on this machine, 0 holding a wide or invisible character (aggregate count).

## Plan (2026-11-22): paused, 2 questions

Spike and attack lane done (`docs/plans/2026-11-22-skills-1tr4-row-width-cells/reports/attack/report.md`); sketch `sketch/sketch.patch` beside the brief. Readings on the sketch: suite `317 pass` / `0 fail` / `Ran 317 tests`; the final tests on the base modules read `306 pass` / `11 fail` / `Ran 317 tests` (red: W1–W5, W7–W9, W11–W13; guards W6, W10, W14 green); 11 mutants each killed. Fixed from the lane: VS16 with a spacing mark, visible prepended marks, a regional indicator inside a cluster, the 1024-unit cut on a cluster boundary, lone surrogates as U+FFFD.

### Q3 (RULING): combining marks the host's Bun may count as a cell

> **What this is about:** Public Bun 1.3.11 counts `a` + an Arabic, Hebrew, Cyrillic, Tibetan or Myanmar combining mark (1,388 marks) as 2 cells; the mod counts 1, as wcwidth 0.2.13 and terminals do (`a` + U+064B: wcwidth 1, Bun 2). The host runs Bun 1.4.4, which could not be run (`unsourced`). If the host counts 2, a title with such marks lays out wider than the mod measured, and Q1's backstop cuts the row's end. Q1's executed reading ("never below Bun") holds for single code points, not for these pairs. This touches Q1's reading, so it is a ruling. The rule, not the code, is in question: which oracle the measure follows.
>
> - **B (recommended): keep 0 for these marks.** The mod follows the terminal; Arabic and Hebrew rows with marks may lose their end to `…` where the host counts more. Reading: lane A3 extension, an Arabic title at 60 columns measures 69 on the Bun stand-in; no wrap, the backstop cuts.
> - **A: count each of those 1,388 marks 1 cell.** Matches Bun 1.3.11; such titles are cut about one cell per mark earlier than the terminal needs. `unexecuted` (the list comes from the lane's probe of Bun 1.3.11).
> - **C: count every non-spacing mark 1 cell.** Simple; Latin accents (`e` + U+0301) count 2, so accented titles cut early. `unexecuted`.
>
> Residue: under B, a note in §2 What the planner saw; under A or C, none.

### Q4 (RULING): the joiners U+200C and U+200D

> **What this is about:** Q2 drops characters that draw nothing, keeping them only inside an RGI emoji. The lane found that ZWJ (U+200D) and ZWNJ (U+200C) also shape text: Sinhala `ශ` U+0DCA U+200D `ර` U+0DD3, Malayalam chillu, Devanagari half forms, Persian word joins, and 1,053 of the 5,225 Emoji 17 test lines (non-RGI spellings such as U+2764 U+200D U+1F525, heart on fire without U+FE0F) lose their joiner and change form. This touches Q2's ruled design.
>
> - **A (recommended): keep U+200C and U+200D everywhere; drop the rest of the list.** Shaping and emoji sequences stay; each joiner counts 0 cells; in the host's show-hidden-characters mode a joiner may draw as a marker. Reading: emoji-test lines changed 0 of 5,225 (now 1,053); 5 of 5 shaping cases kept (now 0); clean twice equals once on 10^4 inputs; suite `318 pass` / `0 fail`.
> - **B: keep a ZWJ only between two pictographs.** Emoji sequences of any spelling stay; Indic and Persian shaping still changes. `unexecuted`.
> - **C: as now (Q2 as ruled).** Readings above (1,053; 0 of 5).
>
> Residue: the README's "except inside an emoji" sentence follows the answer.

### Defaults (silence accepts the recommendation)

> **What this is about:** six points the spike settled by recommendation; each changes no ruling.
>
> - **D1** the part cap `PART_UNITS` = 1024 UTF-16 units, cut on a cluster boundary, `…` after. Reading: `rowText` at most 1.6 ms at 2 048 000 units (base 0.005 ms); without it 4.6 s.
> - **D2** `clean` stays linear but slower on the pane: 2.2–2.6 µs per unit on the worst input found (U+115F U+1161 pairs), so a 1–2 MB hostile plan.md stalls a pane draw 2.6–4.6 s (base 0.12 µs per unit). Recommend: accept; no cap on the pane in this ticket.
> - **D3** no `maxLines={1}` on the row: the backstop is the terminal's (Q1); a phone wraps a cut row (d.ts 16831). Recommend: leave out (`unexecuted` on a phone surface).
> - **D4** where a dropped character would let two clusters join, `clean` puts a space there (`🇯`U+200B`🇯🇵` → `🇯 🇯🇵`, not the flag JJ). Recommend: keep.
> - **D5** dropping U+200B can change the pane's Markdown (`**a**`U+200B`**b**` shows asterisks; U+200B`# x` becomes a heading). Healthy population: 19 of 6,945 plan.md and decisions.md files change, by U+FEFF (9) and U+200B (10) only. Recommend: accept.
> - **D6** pre-existing, seen during the spike: store tests Q6-3 and Q6-4 failed once each under heavy concurrent load (green on two plain runs); one band file run hung 600 s once (re-run 318 pass in 15.6 s); `claude plugin test` loses its last output read through a pipe (a file keeps it). Recommend: record in §2 What the planner saw and propose a bean for the store-test flakiness; file none from this plan.

unruled: D1 part cap 1024 units — default keep
unruled: D2 pane clean cost — default accept
unruled: D3 maxLines on the row — default leave out
unruled: D4 glue space — default keep
unruled: D5 pane Markdown after a drop — default accept
unruled: D6 flaky store tests — default record and propose

## Plan (2026-11-22): brief

Rulings Q3 B, Q4 A and D1–D6 A (owner: "Go with reco"; `decisions.md`). Re-spiked on the ruled design. Brief frozen: `docs/plans/2026-11-22-skills-1tr4-row-width-cells/plan.md`.

- `python3 freeze_check.py docs/plans/2026-11-22-skills-1tr4-row-width-cells/plan.md --repo .worktrees/1tr4-spike --listing <grep -n '^- Lesson (' docs/plans/lessons.md>` → `PASS`
- Suite on the sketch: `318 pass` / `0 fail` / `Ran 318 tests across 1 file.`; the final tests on the base modules: `307 pass` / `11 fail` (W1–W5, W7–W9, W11–W13).
- R2 `R2 titles 6 rows 30/30 differ 0`; R3 `R3 rows 968000/968000 bad 0` (base `bad 173637`, mutant m1 `bad 9489`); 16 mutants each killed; `mayJoin` misses 0 of 2,565 joins.

unruled: none

## PR

PR 22 open: https://github.com/strandic/skills/pull/22 (companion 0.3.7, marketplace entry with it). Gate on head c1f7331: suite `344 pass` / `0 fail` (base 7e3550b `327 pass` / `0 fail`); `R2 titles 12 rows 60/60 differ 0`; `R3 rows 968000/968000 bad 0`; validate and tsc clean; check_pr `PASS`. Live draw NOT RUN (DRY-RUN ON STAND-IN).
Tickets filed from defaults: skills-e41h (glue after a prepended mark, W3-D1), skills-nf10 (clusters counted short, W3-D2).
unruled: W3-D1, W3-D2, W3-D3, W3-D4, W3-D5, W4-D1, W4-D2

Merged as c1a3630 (PR 22, companion 0.3.7). Post-merge `check_pr.py … --merged c1a3630` → `PASS`. Lessons in docs/plans/lessons.md. After merge, the owner reinstalls the mod.
