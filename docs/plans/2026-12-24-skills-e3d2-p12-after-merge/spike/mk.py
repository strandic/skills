"""Make one copy of the skill per option: A ruling only, B ruling or settle clause, C = A plus a freeze check."""
import shutil, sys
from pathlib import Path
src, out = Path(sys.argv[1]), Path(sys.argv[2])
OLD = '''            if got == "PASS" or got in toks or meets_rule(rule, got) or ruled(rec, rid, got):
                continue
'''
NEW = '''            if got == "PASS" or got in toks or meets_rule(rule, got):
                continue
            why = ("a §9 RULING" if ruled(rec, rid, got) else
                   "its settle clause" if SETTLE and AFTER.fullmatch(got) and settles_after(rule)
                   else None)
            if why and AFTER.fullmatch(got):
                if merged:
                    fails.append(f"FAIL P12 line {k + 1}: §5 {rid} still reads {got[:40]!r} and the "
                                 f"PR is merged ({merged[:9]}): put the reading taken since in its row")
                else:
                    notes.append(f"P12 PENDING line {k + 1}: §5 {rid} is not read yet; {why} puts it "
                                 "after the merge")
                continue
            if why:
                continue
'''
DEFS = '''SETTLE = %s
AFTER = re.compile(r"(?:(?:pending|not (?:yet )?(?:read|run))\\W+)?(?:(?:read )?after (?:the )?merge|"
                   r"post-merge)\\W*", re.I)


def settles_after(rule):
    m = re.search(r"\\bsettles?\\b[^.·|]*", rule, re.I)
    return bool(m and re.search(r"\\bafter (?:the )?merge\\b|\\bpost-merge\\b", m.group(0), re.I))


def gate_reading_fails(rec, vrows, notes, merged):'''
def sub(t, a, b):
    assert t.count(a) == 1, (t.count(a), a)
    return t.replace(a, b)
for o in "ABC":
    d = out / o
    shutil.copytree(src, d, ignore=shutil.ignore_patterns("__pycache__"))
    p = d / "check_pr.py"; t = p.read_text()
    t = sub(t, OLD, NEW)
    t = sub(t, "def gate_reading_fails(rec, vrows):", DEFS % (o == "B"))
    t = sub(t, "gate_reading_fails(rec, vrows)\n", "gate_reading_fails(rec, vrows, notes, merged)\n")
    t = sub(t, '    print("PASS" if not fails else f"FAIL ({len(fails)})")',
      '    late = sum(n.startswith("P12 PENDING ") for n in notes)\n'
      '    more = f"; {late} gate rule(s) still to read after the merge" if late else ""\n'
      '    print(("PASS" if not fails else f"FAIL ({len(fails)})") + more)')
    p.write_text(t)
    if o == "C":
        p = d / "freeze_check.py"; t = p.read_text()
        t = sub(t, '        if missing:\n            f8 = True\n', '''        if check_pr.settles_after(t) and not check_pr.ruled(check_pr.brief_records(b.text), rid):
            fail("F8", f"line {ln + 1} ({rid})", "its settle clause puts the reading after the merge "
                 "and no §9 RULING row names it")
        if missing:
            f8 = True
''')
        p.write_text(t)
