# skills-zthu run: fix-review lane 3 (on 26d68d7), graded

Report: `reports/fix3/report.md`. Readings checked in the lane's scratch (`lane-fix3/*.out`):
- `h3b-fix` `421 pass 2 fail` (H3 swap2, H3 refresh); `h3b-ctl` `420 pass 3 fail` (Z29, H3 ×2); `h3b-M3` `422 pass 1 fail` (H3 refresh).
- `h-fix` `486 pass 4 fail` (H2, H3 ×2, H6); `h-ctl` `455 pass 35 fail` (Z29, H1b k=0..30, H3 ×2, H6).

| finding | what | label | change |
|---|---|---|---|
| fix3-F1 | the `onSkill` comment names only refresh and skill-call reads; the swap read counts since W3-8 | APPLY (prose) | "the latest refresh, skill call or swap read" |
| fix3-F2 | an id read that answers while another swap is open is not counted (swap hook gated by `swapping === 0`, `settle` returns first); a ticket set with failed reads afterwards is dropped; README's "the reads counted in the order they answer" and the `seen` comment are false for it (a5c9be2 same) | RULING (§3 line) | README and `seen` comment: reads made while a session swap is under way do not count; M3 would fix the swap variant only, not the refresh variant |
| fix3-F3 | a swap read answering late with an old id, then failed reads: the next ticket is dropped (H2) | accepted under W3-R3 (the F-D3 class) | none |
| fix3-H6 | an unannounced id change drops a ticket not yet stored (D1 class, equal readings) | DECLINE pre-existing (W3-D1) | none |
| fix3-M2 | `seen = asked` after `await follow` survives; no distinguishing reading over 42 J cases | DEFAULT: accept as equivalent in reachable cases | none |
| fix3-C1 | CHANGELOG 0.4.1 "cases left" omits the dropped ticket the README states | APPLY (prose) | name it |
