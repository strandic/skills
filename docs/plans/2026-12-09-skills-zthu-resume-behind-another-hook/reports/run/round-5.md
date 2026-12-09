# skills-zthu run: fix-review lane 4 (on f1566ae, prose only), graded

Report: `reports/fix4/report.md`. Readings checked in the lane's scratch (`lane-fix4/*.out`):
- `t-fix` and `t-pre` `490 pass 9 fail`, the same red set (K1 readme, K2 comment, K3 started, H2, H3 ×2 per part, H6).
- `t-MK1` flips K1 (readme passes, code fails); `t-MK2` `491 pass 8 fail` (K2 comment passes); `t-MK3` flips K3 (started passes, answered fails).
- Code identity: the comment-free module is byte-identical between `9f696da` and `f1566ae` (lane's esbuild hash).

| finding | what | label | change |
|---|---|---|---|
| fix4-N1 | README and the `seen` comment say no read made during a swap counts; a skill call's does (K1) | RULING (§3 line) | say which reads: a refresh's or the swap hook's read that answers during a swap does not count; a skill call's does |
| fix4-N2 | the `onSkill` comment leaves out the swap exception (K2) | APPLY (prose) | point to `seen`'s rule |
| fix4-N3 | "made while" reads as "started"; the code decides by when the read answers (K3) | APPLY (prose) | "answers while" |
| fix4-N4 | "never read an id" means a read that counts | APPLY (prose) | "never counted an id read" |
| fix4-MK1 | no shipped test pins that a skill call's read during a swap counts | DEFAULT: add K1 code as a test | Z31 |
