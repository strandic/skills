import sys, io, contextlib, tempfile
from pathlib import Path
sys.path.insert(0, sys.argv[1]); sys.dont_write_bytecode = True
import test_checks as T, check_pr as cp, freeze_check as fc
R3 = ("\n- **R3 the lid check is required.** `python3 tools/read_stove.py` reads `required=`. Dataset: the "
 "stove's settings. Settle: {}. Dry run with the fix in: `required=yes`. FAIL reading (base): `required=no`. "
 "Cannot run: no line, read FAIL.")
ROW = "\n| §5 R3 the stove requires the lid check | `python3 tools/read_stove.py` | {} |"
A4 = "| A4 | 2026-10-18 | {} | §5 R3 | read before the PR → `{}` | the setting exists only after the merge |\n"
H = 'the human ("read R3 after the merge")'
once, late = "once", "once, after the merge"
cases = [  # name, settle, cell, ruling cell+quote, merged
 ("1 ticket: settle clause only", late, "post-merge", None, None),
 ("2 report: ruling quotes the cell", once, "post-merge", (H, "post-merge"), None),
 ("3 both", late, "post-merge", (H, "post-merge"), None),
 ("4 neither", once, "post-merge", None, None),
 ("5 default row, not a ruling", once, "post-merge", ("default", "post-merge"), None),
 ("6 settle clause, but read FAIL", late, "required=no", None, None),
 ("7 empty cell, settle clause", late, "", None, None),
 ("8 settle: before AND after", "twice, before the PR and again after the merge", "post-merge", None, None),
 ("9 settle: 'never after the merge'", "once, never after the merge", "post-merge", None, None),
 ("10 merged, still unread", once, "post-merge", (H, "post-merge"), "abc123456"),
 ("11 merged, then read PASS", once, "PASS", (H, "post-merge"), "abc123456"),
 ("12 merged, then read FAIL", once, "required=no", (H, "post-merge"), "abc123456"),
]
for n, settle, cell, rul, merged in cases:
    plan = T.GOOD_BRIEF.replace(T.R1_RULE, T.R1_RULE + R3.format(settle)); assert plan != T.GOOD_BRIEF
    if rul: plan = plan.replace(T.D1_S9, A4.format(*rul) + T.D1_S9)
    body = T.GOOD_BODY.replace(T.R1_ROW, T.R1_ROW + ROW.format(cell))
    if rul and rul[0] != "default": body = body.replace(T.A3_ROW, T.A3_ROW)
    notes = []
    f = [x for x in cp.check(plan, body, notes=notes, merged=merged) if " P12 " in x]
    pend = [x for x in notes if x.startswith("P12 PENDING")]
    fr = [x for x in T.run_fc(plan) if "after the merge" in x and " F8 " in x]
    print(f"{n:36} P12 {'FAIL' if f else 'PENDING' if pend else 'silent pass':12} freeze {'FAIL F8' if fr else '-'}")
