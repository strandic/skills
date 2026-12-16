#!/usr/bin/env python3
"""freeze_check.py — plan step 5's mechanical freeze conditions (the rest stay in plan step 5).

    freeze_check.py <plan.md> [--listing FILE] [--lessons FILE] [--repo DIR] [--ticket FILE]
                    [--written-under X.Y]
    freeze_check.py <ticket.md> [--written-under X.Y]   (trivial: F10 on the latest `## Plan` note)

Prints one line per failure, `FAIL <check-id> <where>: <what>`, then `PASS` or `FAIL (<n>)`.
Exit 0 on PASS, 1 on FAIL, 2 on unusable input (unreadable file, not a brief, lanes.md missing),
3 when the checker itself crashes (a `CRASH` line and no verdict: a bug in this script, never a
reading of the record).
Stdlib only. lanes.md and check_pr.py (the id grammar) are read from this script's own folder.
Notes go to stderr.

Checks (each is a reading, never a judgement):
  F1 the nine `## N.` sections exist, in order.
  F2 every §7 attack line (a list item holding `→ oracle` or `enumerate:`, not `mutant:`) has
     its id in §2's **Attack readings** block, or the line itself reads NOT RUN.
  F3 every reading that is NOT RUN (by id, or by its label when it has none) is named in the 3a
     lane cell; a Partition or Sources row reading NOT RUN makes the 3a cell mention that table.
  F4 every §2 Sources row's last column starts with verified / paraphrased / not found / NOT RUN.
  F5 every §2 Partition row's last column is non-empty.
  F6 the 3a / 3b cells hold every fixed fragment of lanes.md's text for that lane (at least one
     cell must exist: run.md runs one review lane, adversarial or code review).
  F7 class words in §3, the lane cells, the comments and docstrings that the patches beside the
     brief add (with --repo: the docstrings and leading comment blocks of §3's Python files,
     located on the reconstructed file): each sentence or table row holding one names a §7 id
     or `enumerate`. In §3 and the lane cells a miss FAILs; in code comments it prints a WARN
     line the planner resolves (cite an id, or leave it as a maintenance note). Text inside `code spans` is not read for class words.
  F8 each §5 rule (a list item opening with a bold id such as **R1** / **G1**) holds a backticked
     command, a dataset, a settle clause, a dry-run reading, a FAIL reading and a cannot-run reading
     (`--fields` prints the full list).
  F9 with --listing: the header paragraph (title to `## 1.`) names each lesson tag at least as
     often as the listing holds lessons with that tag (`tag ×2` counts 2). The listing's lines read
     `<line>: - Lesson (<tag>): …` (a lessons file of `- Lesson (<tag>): …` lines, numbered by grep -n).
     The listing may be empty only when the header says `Lessons read: none`; an empty listing
     otherwise FAILs, naming it (a listing in another format reads empty, never PASS).
     From 0.12, an empty listing is also read against the lessons file: the one given with
     --lessons, else `lessons.md` in the folder that holds the brief's folder, when it exists.
     The marker is a line starting `## RETRO`. When that file holds a lesson line after its
     last marker (from the top when there is none), F9 FAILs, and `Lessons read: none` does
     not excuse it. The FAIL line names the file, the count of lesson lines, the line number
     of the first, and whether a marker was found. It gives two causes: the listing command
     does not match the file's line form, or the listing read another copy of the file (pass
     --lessons with the file the listing read). A lesson line is a list item at any depth
     (any run of spaces or tabs before the marker) whose text opens with the word Lesson (any
     case, bold or not) or with a date, YYYY-MM-DD. A heading is none, and neither is a
     marker's own summary line (`- Lessons: <n> …`, `- Adopted: …`). So a marker's summary
     lines must not open with a date or the word Lesson, or they count as lessons. A line
     inside a fenced code block is no list item and no marker: a fenced lesson is not counted,
     and a fenced `## RETRO` line is an example. Three or more backticks or tildes open a
     block, the same character in at least that number closes it, and a run of backticks with
     another backtick on its line is inline code. An opening line that nothing closes fences
     nothing, so a stray fence line never hides the marker or the lessons after it.
     A lesson in any other form is not seen here. Without --listing the file is not read.
  F10 every `unruled:` line reads `unruled: none` or `unruled: <id> <item> — default <x>`, one
     id per line in check_pr.py's grammar, with a `> **What this is about:**` blockquote above
     it in its `## ` section; its id is no RULING (`unruled:` holds DEFAULTs only): not labelled
     RULING on that line, by a question line `**<id>** … RULING` in an `## Ask` section of the
     same file, or by decisions.md beside the brief. In a record written before 0.12, an
     explicit go to a DEFAULT was written as a RULING line under the same id. So an id whose
     first line in decisions.md is a DEFAULT stays a default when the RULING line that follows
     took the recommendation, and is a RULING when it did not. The RULING line took it when it
     carries no reco field (a record older than 0.11), or when its decision letter equals its
     reco letter. A `-` equals a `-`: a go to a default with no lettered options wrote
     `- <the default>; reco -`. Any other pair did not take it: `B … reco A`, `B … reco -`,
     `- … reco A`. The reco field is the word reco (any case), spaces, an optional `:` or `(`,
     then one letter or `-` (`reco A`, `reco a`, `reco: A`, `reco (A)`). The decision letter
     opens the decision cell, after optional spaces and `*`, `_`, `(`, `[`: an upper-case letter
     or `-` followed by no letter and no digit (`A: wood`, `**A** wood`, `_A_ wood`, `(A) wood`,
     `- nothing`), or a lower-case letter followed by `:`, `)`, `.` or `]` (`a: wood`,
     `a) wood`, `a. wood`, `[a] wood`). A cell that opens with a plain word has no letter, so a line
     with a reco field and such a cell did not take it. Letters are compared without case. An id
     whose first or only line is a RULING fails in every format. On a ticket (no `## N.`
     section, a `## Plan` note) only F10 runs, on the latest `## Plan` note; F1–F9 and F11–F13
     print `not applicable (trivial)`. With --ticket (house rules may put the plan ending's
     `unruled:` lines on the ticket, not in the brief) F10 also reads that ticket's latest
     `## Plan` note, through the `## Ask … · plan-ending` sections right after it, its failures
     printed as `FAIL F10 ticket line <n>`; an id the ticket's `## Ask` sections label RULING is
     a RULING on the brief's lines too, and F11 knows the note's `unruled:` ids. A --ticket file
     with no `## Plan` note is unusable (exit 2); the flag goes with a brief, never with a
     ticket as the first file; a pre-v0.9 brief does not read it. When F10 found no `unruled:`
     line to read (none in the brief with no --ticket; none in the brief or the note with it) it
     prints `F10 not checked: …`: PASS then says nothing about F10.
  F11 with a decisions.md beside the brief: each line dated on or before the freeze (the latest
     `planned`/`refreshed` date of the header) has its id in a §9 row, an `unruled:` line or the
     authority clause (check_pr.py's M1 reading of both files; in that clause `DF1 to DF6` is a
     range, as `DF1–DF6` is).
  F12 a §5 rule whose backticked command runs a test runner (pytest, unittest, jest, `npm test`,
     `go test`, `node --test`, …) and compares a test count with `=`, `==` or `:` to a literal
     (`passed=42`, `ran: 42`, `Ran 42 tests`, `42 passed`) fails, each such comparison, whatever
     floor (`ran ≥ 42`, `>=`) the rule holds elsewhere; a count in its dry-run, FAIL or
     cannot-run reading is an observed value and passes when the rule holds a floor. `failed: 0`
     is no test count.
  F13 the words "before merge" (or "before merging", "before the merge") appear nowhere outside
     §5: a condition to meet before merge is a §5 rule. Quoted text is not read: the header's
     pasted `Lessons read:` listing, fenced blocks, a table's `verbatim quote` column.

Format versions (check_pr.py's docstring): a header naming `skill … 0.8.x`, or --written-under
0.8, prints `F10 not applicable (pre-v0.9 format)` and the same for F11; a format before 0.11
prints `F12 not applicable (pre-v0.11 format)` and the same for F13. Two readings start at
0.12 and print nothing on an older record, which reads as before: F9's reading of the lessons
file, and F10's RULING line after a DEFAULT of the same id (before 0.12, a default when it
took the recommendation or carries no reco). A record
with no version in its header and no --written-under reads under the current format.
"""
import ast
import re
import subprocess
import sys
import traceback
from collections import Counter
from pathlib import Path

# The fields of a §5 rule (brief-template §5 points here; this is their source).
RULE_FIELDS = (
    "rules, written now — for each: the rule · the command line it runs, on a tracked script, and "
    "the output fields it reads · the dataset and slice that binds, read in aggregate or case by "
    "case · its settle clause (when read, how many readings; none = once) · its dry-run reading "
    "with the fix patched in (or `DRY-RUN ON STAND-IN`) · its FAIL reading on the named data "
    "(spike q3) · the executed reading when its command cannot run (a tool or an input missing, or "
    "its guarded step skipped: the rule reads a trace that the step ran), which must differ from "
    "its PASS"
)
CLASS_WORDS = ("any", "every", "all", "always", "never", "none", "nothing", "beyond", "unchanged")
CLASS_RE = re.compile(r"\b(" + "|".join(CLASS_WORDS) + r")\b", re.I)
ONE_ID = r"[A-Z]{1,2}\d+[a-z]?"
ID_RE = re.compile(r"(?<![\w-])([A-Z]{1,2}\d+[a-z]?)(?![\w-])")
SOURCE_STATES = ("verified", "paraphrased", "not found", "not run")
LANES = Path(__file__).resolve().parent / "lanes.md"
# §7 attack ids (ID_RE above) are a subset of the grammar check_pr.py's docstring writes once;
# F10 reads `unruled:` ids with that grammar itself.
sys.dont_write_bytecode = True  # importing check_pr leaves no __pycache__ (round-10 D12)
sys.path.insert(0, str(Path(__file__).resolve().parent))
try:
    import check_pr  # noqa: E402
except Exception as e:  # the id grammar lives there: without it there is no verdict
    if __name__ != "__main__":
        raise
    traceback.print_exc()
    print(f"CRASH {type(e).__name__}: check_pr.py beside this script cannot be loaded; this is "
          "no verdict on the brief (exit 3)")
    sys.exit(3)


class Unusable(Exception):
    pass


def norm(s):
    return " ".join(s.split())


def strip_code(s):
    return re.sub(r"`[^`]*`", " ", s)


def split_row(line):
    """Cells of a markdown table row; `|` inside a balanced code span or escaped is kept."""
    body = line.strip()
    body = body[1:] if body.startswith("|") else body
    body = body[:-1] if body.endswith("|") and not body.endswith("\\|") else body
    cells, cur, code, i = [], "", False, 0
    while i < len(body):
        c = body[i]
        if c == "\\" and i + 1 < len(body) and body[i + 1] == "|":
            cur += "|"
            i += 2
            continue
        if c == "`":
            code = not code
        if c == "|" and not code:
            cells.append(cur)
            cur = ""
        else:
            cur += c
        i += 1
    cells.append(cur)
    if code:  # unbalanced backticks: fall back to the plain split
        cells = re.split(r"(?<!\\)\|", body)
    return [c.strip() for c in cells]


def is_sep(cells):
    return all(re.fullmatch(r":?-{2,}:?", c) for c in cells if c) and any(cells)


class Brief:
    def __init__(self, path):
        try:
            self.text = Path(path).read_text(encoding="utf-8")
        except (OSError, UnicodeDecodeError) as e:
            raise Unusable(f"cannot read {path}: {e}")
        self.path = Path(path)
        self.lines = self.text.splitlines()
        self.heads = [(i, m.group(1)) for i, l in enumerate(self.lines)
                      if (m := re.match(r"^## (\d+)\.", l))]
        if not self.heads:
            raise Unusable(f"{path}: no `## N.` section — not a brief")
        first = self.heads[0][0]
        self.header = "\n".join(self.lines[1:first])

    def section(self, n):
        """(start index, lines) of `## n.`, up to the next `## ` heading."""
        for i, num in self.heads:
            if num == str(n):
                j = i + 1
                while j < len(self.lines) and not self.lines[j].startswith("## "):
                    j += 1
                return i + 1, self.lines[i + 1:j]
        return 0, []  # a missing section is F1's failure; its readers get no lines, not a crash

    def block(self, n, label):
        """Lines of the bold-led block `**label…` inside section n, to the next bold-led line."""
        start, lines = self.section(n)
        out, on = [], False
        for k, l in enumerate(lines):
            if re.match(r"^\*\*" + re.escape(label), l):
                on = True
                out.append((start + k, l))
                continue
            if on and re.match(r"^\*\*", l):
                break
            if on:
                out.append((start + k, l))
        return out

    def table_in(self, numbered):
        """Data rows (lineno, cells) of the first table in a list of (lineno, line)."""
        rows, seen = [], False
        for ln, l in numbered:
            if l.lstrip().startswith("|"):
                cells = split_row(l)
                if not seen:
                    seen = True  # header row
                    continue
                if is_sep(cells):
                    continue
                rows.append((ln, cells))
            elif seen and l.strip():
                break
        return rows

    def lane_cells(self):
        start, lines = self.section(7)
        cells = {}
        for k, l in enumerate(lines):
            if l.lstrip().startswith("|"):
                c = split_row(l)
                m = re.match(r"(3[ab])\b", c[0]) if c else None
                if m and len(c) >= 3:
                    cells[m.group(1)] = (start + k, c[2])
        return cells


def items(numbered):
    """List items joined with their continuation lines: (lineno, indent, text)."""
    out = []
    for ln, l in numbered:
        m = re.match(r"^(\s*)[-*] (.*)$", l)
        if m:
            out.append([ln, len(m.group(1)), m.group(2)])
        elif out and out[-1][2] is not None and l.strip() \
                and (len(l) - len(l.lstrip())) > out[-1][1] and not l.lstrip().startswith("|"):
            out[-1][2] += " " + l.strip()
        elif not l.strip():
            continue
        elif out and not l.startswith(" "):
            out.append([ln, -1, None])  # a paragraph ends the list
    return [(a, b, c) for a, b, c in out if c is not None]


def attack_lines(b):
    start, lines = b.section(7)
    numbered = list(enumerate(lines, start))
    out = []
    for ln, ind, t in items(numbered):
        bare = t.replace("`", "")
        if bare.lstrip().startswith("mutant:"):
            continue
        if "→ oracle" in bare or "enumerate:" in bare:
            out.append((ln, t))
    return out


def line_ids(t):
    """The ids an attack line defines: leading ids (lane prefixes like `0a` skipped, `A4 / B1`
    lists kept), else an id right after `enumerate:`, else a parenthesised id."""
    bare = t.replace("`", "").replace("*", "")
    head = bare.split("→")[0]
    toks = re.split(r"\s+", head.strip())
    ids, k = [], 0
    while k < len(toks):
        tok = toks[k].strip(",;:")
        if re.fullmatch(r"\d[a-z]", tok) or tok == "/":
            k += 1
            continue
        if ID_RE.fullmatch(tok):
            ids.append(tok)
            k += 1
            continue
        break
    if ids:
        return ids
    m = re.search(r"enumerate:\s+([A-Z]{1,2}\d+[a-z]?)\b", head)
    if m:
        return [m.group(1)]
    m = re.search(r"\((%s(?:,\s*%s)*)\)" % (ONE_ID, ONE_ID), head)
    return re.split(r",\s*", m.group(1)) if m else []


def readings(b):
    """(lineno, ids, head label, reading text) per item of the Attack readings block."""
    out = []
    for ln, ind, t in items(b.block(2, "Attack readings")):
        bare = t.replace("`", "")
        if "→" in bare:
            head, rest = bare.split("→", 1)
        elif ":" in bare:
            head, rest = bare.split(":", 1)
        else:
            head, rest = bare[:60], bare
        ids = ID_RE.findall(head)
        # an item packing several readings: each sentence `<id> … → <reading>` is keyed too
        ids += re.findall(r"(?:^|[.;]\s+)(%s)\b[^.;→]*→" % ONE_ID, bare)
        out.append((ln, ids, norm(head.replace("*", "")), rest))
    return out


def fragments(lane):
    try:
        text = LANES.read_text(encoding="utf-8")
    except OSError as e:
        raise Unusable(f"lanes.md not found beside the script ({LANES}): {e}")
    for l in text.splitlines():
        if l.lstrip().startswith("|"):
            c = split_row(l)
            if c and c[0].startswith(lane) and len(c) >= 3:
                body = c[2].replace("*(template text)*", "")
                # clauses between placeholders and separators: a cell may add words between
                # clauses, never drop or reorder one
                frs = [norm(f).strip(" ,;:·—") for f in re.split(r"<[^>]+>|·|;|, ", body)]
                return [f for f in frs if f]
    raise Unusable(f"lanes.md has no `{lane}` row")


def sentences(text):
    return [s for s in re.split(r"(?<=[.!?])\s+(?=[A-Z`*(\[])", norm(text)) if s.strip()]


def class_word(unit, code_file=False):
    for m in CLASS_RE.finditer(strip_code(unit)):
        if code_file and m.group(1) == "None":  # Python's None, not the class word
            continue
        return m.group(1)
    return None


def class_unit_fails(unit, ids, code_file=False):
    if not class_word(unit, code_file):
        return False
    if re.search(r"\benumerate\b", unit):
        return False
    return not any(i in ids for i in ID_RE.findall(unit.replace("`", " ")))


# ---- patch reading (F7 a/b) ----------------------------------------------------------------

def parse_patch(text):
    """{path: [hunk]}; a hunk is (old_start, [(tag, text)]) with tag in ' +-'."""
    files, cur, hunk = {}, None, None
    for l in text.splitlines():
        if l.startswith("+++ "):
            p = l[4:].split("\t")[0]
            cur = None if p == "/dev/null" else re.sub(r"^b/", "", p)
            if cur:
                files.setdefault(cur, [])
            hunk = None
        elif l.startswith("--- ") and hunk is None:
            continue
        elif (m := re.match(r"^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@", l)) and cur:
            hunk = (int(m.group(1)), int(m.group(2)), [])
            files[cur].append(hunk)
        elif hunk is not None and l[:1] in (" ", "+", "-"):
            hunk[2].append((l[0], l[1:]))
        elif hunk is not None and l.startswith("\\"):
            continue
        elif l.startswith("diff "):
            hunk = None
    return files


HASH_COMMENT = {".py", ".sh", ".bash", ".yml", ".yaml", ".toml", ".cfg", ".ini", ".conf", ".txt",
                ""}
SLASH_COMMENT = {".js", ".ts", ".mjs", ".go", ".rs", ".java", ".c", ".h", ".css"}


def comment_part(line, marker):
    q = None
    for i, c in enumerate(line):
        if q:
            if c == q:
                q = None
        elif c in "'\"":
            q = c
        elif line.startswith(marker, i):
            return line[i + len(marker):]
    return None


def added_comment_blocks(path, hunks):
    """Heuristic (a): [(new lineno, text)] blocks of added comment / docstring text."""
    ext = Path(path).suffix.lower()
    name = Path(path).name
    if ext == ".md" or (ext not in HASH_COMMENT | SLASH_COMMENT and name not in
                        ("Dockerfile", "Caddyfile", "Makefile")):
        return []
    marker = "//" if ext in SLASH_COMMENT else "#"
    blocks = []
    for _old, new, lines in hunks:
        n, in_doc, cur = new, None, None
        for tag, t in lines:
            if tag == "-":
                continue
            text, whole = None, True
            if ext == ".py":
                s = t.strip()
                if in_doc:
                    text = s.replace(in_doc, " ")
                    if in_doc in s:
                        in_doc = None
                elif re.match(r"^[rbuRBU]{0,2}('''|\"\"\")", s):
                    q = '"""' if '"""' in s else "'''"
                    text = s.replace(q, " ")
                    if s.count(q) == 1:
                        in_doc = q
            if text is None:
                text = comment_part(t, marker)
                whole = text is not None and t.strip().startswith(marker)
            if tag == "+" and text is not None and text.strip() and not whole:
                blocks.append([n, text.strip(), 1])  # a trailing comment stands alone
                cur = None
            elif tag == "+" and text is not None and text.strip():
                if cur and cur[0] + cur[2] == n:
                    cur[1] += " " + text.strip()
                    cur[2] += 1
                else:
                    cur = [n, text.strip(), 1]
                    blocks.append(cur)
            else:
                cur = None
            n += 1
    return [(a, b) for a, b, _ in blocks]


def reconstruct(base_text, hunks):
    """New-side text and its added line numbers, or None if a hunk does not apply."""
    old = base_text.splitlines()
    new, added, pos = [], set(), 0
    for old_start, _new, lines in hunks:
        at = max(old_start - 1, 0) if any(t != "+" for t, _ in lines) else old_start
        if at < pos:
            return None
        new.extend(old[pos:at])
        pos = at
        for tag, t in lines:
            if tag in " -":
                if pos >= len(old) or old[pos] != t:
                    return None
                pos += 1
            if tag in " +":
                new.append(t)
                if tag == "+":
                    added.add(len(new))
    new.extend(old[pos:])
    return "\n".join(new) + "\n", added


def py_doc_blocks(src, added):
    """Precise (b): docstrings and leading comment blocks touching added lines."""
    try:
        tree = ast.parse(src)
    except SyntaxError:
        return None
    lines = src.splitlines()
    spans = []
    for node in [tree] + [n for n in ast.walk(tree)
                          if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef))]:
        body = getattr(node, "body", [])
        if body and isinstance(body[0], ast.Expr) and isinstance(getattr(body[0], "value", None),
                                                                 ast.Constant) \
                and isinstance(body[0].value.value, str):
            spans.append((body[0].lineno, body[0].end_lineno))
        if node is not tree:
            first = min([node.lineno] + [d.lineno for d in getattr(node, "decorator_list", [])])
            k = first - 1
            while k >= 1 and lines[k - 1].strip().startswith("#"):
                k -= 1
            if k + 1 < first:
                spans.append((k + 1, first - 1))
    k = 1  # module-top comment block
    while k <= len(lines) and lines[k - 1].strip().startswith("#"):
        k += 1
    if k > 1:
        spans.append((1, k - 1))
    out = []
    for a, z in sorted(set(spans)):
        hit = [n for n in range(a, z + 1) if n in added]
        if hit:
            text = " ".join(lines[n - 1].strip().lstrip("#").replace('"""', " ").replace("'''", " ")
                            for n in hit)
            out.append((hit[0], text))
    return out


def base_commit(b):
    m = re.search(r"at base\s+`([0-9a-f]{7,40})\b", b.header)
    return m.group(1) if m else None


def section3_paths(b):
    start, lines = b.section(3)
    paths = set()
    for _ln, cells in b.table_in(list(enumerate(lines, start))):
        paths.update(re.findall(r"`([^`\s]+)`", cells[0]))
    return paths


def patch_units(b, repo):
    """[(where, text)] for F7 from the patches beside the brief."""
    units = []
    base = base_commit(b) if repo else None
    s3 = section3_paths(b) if repo else set()
    if repo and not base:
        print("note: --repo given but no `at base <sha>` in the header; (b) skipped",
              file=sys.stderr)
    for p in sorted(b.path.parent.glob("*.patch")) + sorted(b.path.parent.glob("*.diff")):
        try:
            files = parse_patch(p.read_text(encoding="utf-8"))
        except (OSError, UnicodeDecodeError) as e:
            print(f"note: cannot read {p.name}: {e}", file=sys.stderr)
            continue
        for path, hunks in files.items():
            blocks = None
            if base and path in s3 and path.endswith(".py"):
                r = subprocess.run(["git", "-C", str(repo), "show", f"{base}:{path}"],
                                   capture_output=True, text=True)
                rec = reconstruct(r.stdout if r.returncode == 0 else "", hunks)
                if rec:
                    blocks = py_doc_blocks(*rec)
                if blocks is None:
                    print(f"note: {p.name} {path}: does not apply at {base}; heuristic used",
                          file=sys.stderr)
            # (a) every added comment / docstring line, by the heuristic; (b), when it ran,
            # adds the docstrings and leading comment blocks read on the reconstructed file
            # a sentence both passes find is read once per occurrence, not twice
            got = {}
            for src in (blocks or [], added_comment_blocks(path, hunks)):
                mine = {}
                for n, text in src:
                    for s in sentences(text):
                        mine.setdefault(s, []).append(n)
                for s, ns in mine.items():
                    if len(ns) > len(got.get(s, [])):
                        got[s] = ns
            for s, ns in got.items():
                for n in ns:
                    units.append((f"{p.name}:{path}:+{n}", s))
    return units


# ---- the checks ----------------------------------------------------------------------------

def ask_rulings(lines):
    """Ids a question line labels RULING in an `## Ask` section: `**<id>** … RULING …`."""
    out, on = set(), False
    for line in lines:
        if line.startswith("## "):
            on = bool(re.match(r"^##\s+Ask\b", line))
        m = re.match(r"^\s*(?:[-*]\s+)?\*\*([^*]+)\*\*(.*)$", line) if on else None
        if m and check_pr.slot_id(m.group(1)) and re.search(r"\bRULING\b", m.group(2)):
            out.add(check_pr.slot_id(m.group(1)))
    return out


def unruled_fails(lines, rulings=frozenset()):
    """F10 over a list of lines (a brief, or one plan note with its heading); rulings: ids
    decisions.md labels RULING."""
    fails = []
    rulings = set(rulings) | ask_rulings(lines)
    for k, line, i in check_pr.unruled_ids("\n".join(lines))[1]:
        word = (re.split(r"unruled:(?:\*\*)?", line, maxsplit=1)[1].split() or [""])[0]
        if word.lower().strip(".") == "none":
            continue
        if not i:
            fails.append(f"FAIL F10 line {k + 1}: `unruled:` line carries no id (`unruled: <id> "
                         f"<item> — default <x>`): {norm(line)[:70]!r}")
            continue
        if word.rstrip("*`").endswith(","):
            fails.append(f"FAIL F10 line {k + 1}: one id per `unruled:` line: {norm(line)[:70]!r}")
        if i in rulings or re.search(r"[—–-]\s*RULING\b", line.split(word, 1)[-1]):
            fails.append(f"FAIL F10 line {k + 1}: {i} is a RULING; `unruled:` holds DEFAULTs "
                         "only (the go never answers a RULING)")
        a, _z = check_pr.section_of(lines, k)
        if not any(check_pr.WHAT_ABOUT.match(x) for x in lines[a:k]):
            fails.append(f"FAIL F10 line {k + 1}: unruled {i} has no `> **What this is about:**` "
                         "blockquote above it in its section")
    return fails


def ticket_note(text, rulings=frozenset()):
    """The latest `## Plan` note of a ticket: its F10 failures, the ids and the count of its
    `unruled:` lines, the ids its `## Ask` sections label RULING, and its first and last line
    numbers. rulings: ids a decisions.md beside the brief labels RULING."""
    lines = text.splitlines()
    plans = [k for k, line in enumerate(lines) if re.match(r"^##\s+Plan\b", line)]
    if not plans:
        raise Unusable("no `## N.` section and no `## Plan` note — neither a brief nor a ticket")
    a, z = check_pr.plan_note_span(lines, plans[-1])
    fails = [f for f in unruled_fails(lines[:z], rulings)
             if int(re.search(r"line (\d+)", f).group(1)) > a]
    inside = [i for k, _line, i in check_pr.unruled_ids(text)[1] if a <= k < z]
    return {"fails": fails, "ids": {i for i in inside if i}, "lines": len(inside),
            "asked": ask_rulings(lines[:z]), "span": (a + 1, z)}


def check_ticket(text, written_under=None):
    """Trivial mode: F10 on the latest `## Plan` note of a ticket."""
    young = check_pr.too_young("M1", written_under)
    if young:
        return [young.replace("M1", "F10")]
    return ticket_note(text)["fails"]


def decisions_of(b):
    """The text of decisions.md beside the brief, or None."""
    p = b.path.parent / "decisions.md"
    try:
        return p.read_text(encoding="utf-8") if p.is_file() else None
    except (OSError, UnicodeDecodeError) as e:
        raise Unusable(f"cannot read {p}: {e}") from e


# The format each younger check or reading came with (docstring). "F9 lessons" and "F10 go":
# readings of F9 and F10 that start at 0.12; an older record reads as it did.
SINCE = {"F12": (0, 11), "F13": (0, 11), "F9 lessons": (0, 12), "F10 go": (0, 12)}


def too_young(cid, ver):
    """`<id> not applicable (pre-vX.Y format)` when the brief's format is older than the check."""
    since = SINCE[cid]
    if ver and ver < since:
        return f"{cid} not applicable (pre-v{since[0]}.{since[1]} format)"
    return None


def older(cid, ver):
    """True when the record's format (ver) predates the check or reading cid; an unknown
    format reads under the current one."""
    return bool(ver and ver < SINCE[cid])


LESSON_LINE = re.compile(
    r"^[ \t]*(?:[-*+]|\d+[.)])\s+(?:\*\*|__)?\s*"
    r"(?:lesson|\d{4}-\d{2}-\d{2})(?:\b|(?=__(?!\w)))(.*)$", re.I)


FENCE = re.compile(r"[ \t]*(`{3,}|~{3,})(.*)$")


def unfenced(lines):
    """[(index from 0, line)] of the lines outside fenced code blocks. A fenced block is an
    opening line, the next line that closes it, and the lines between them. A line opens one
    with three or more backticks or tildes (spaces or tabs before them allowed); a run of
    backticks with another backtick later on its line is inline code and opens nothing. A line
    closes it with the same character, at least as many of them, and nothing after but spaces.
    An opening line that no later line closes fences nothing and is read as plain text. Markdown
    would read the rest of the file as code; here a stray fence line never hides what follows
    it, a marker included."""
    marks = [FENCE.match(line) for line in lines]

    def closes(m, char, size):
        return m and m.group(1)[0] == char and len(m.group(1)) >= size and not m.group(2).strip()

    # ahead[char][k]: the longest closing line of that character at index k or after it
    ahead = {char: [0] * (len(lines) + 1) for char in "`~"}
    for k in range(len(lines) - 1, -1, -1):
        for char, row in ahead.items():
            row[k] = max(len(marks[k].group(1)) if closes(marks[k], char, 3) else 0, row[k + 1])
    out, k = [], 0
    while k < len(lines):
        m = marks[k]
        char, size = (m.group(1)[0], len(m.group(1))) if m else ("", 0)
        if m and not (char == "`" and "`" in m.group(2)) and ahead[char][k + 1] >= size:
            k += 1
            while not closes(marks[k], char, size):  # ahead says one comes
                k += 1
        else:
            out.append((k, lines[k]))
        k += 1
    return out


def has_marker(text):
    """True when a line outside fenced blocks starts `## RETRO`."""
    return any(line.startswith("## RETRO") for _k, line in unfenced(text.splitlines()))


def lesson_lines(text):
    """(line number from 1, line) of each lesson of a lessons file. Only the lines after its
    last line starting `## RETRO` are read; all of them when there is none. A lesson is a list
    item, at any depth (spaces or tabs before the marker), whose text opens with the word
    Lesson (any case, bold or not) or with a date, and holds more than that. A heading is no
    lesson, and neither is a marker's own summary line such as `- Lessons: <n> …`. A line
    inside a fenced code block (unfenced) is no list item and no marker: a fenced lesson is
    not counted, and a fenced `## RETRO` line is an example, not the marker."""
    plain = unfenced(text.splitlines())
    marks = [k for k, line in plain if line.startswith("## RETRO")]
    start = marks[-1] + 1 if marks else 0
    return [(k + 1, line) for k, line in plain if k >= start
            and (m := LESSON_LINE.match(line)) and m.group(1).strip(" \t*_:.")]


# The reco field and the decision letter of a decisions.md RULING line (took_reco).
RECO = re.compile(r"(?<![\w-])(?i:reco)(?:\s+|\s*[:(]\s*)([A-Za-z]|-)(?![\w-])")
CHOSEN = re.compile(r"[\s*_(\[]*(?:([A-Z]|-)(?![^\W_])|([a-z])(?=[:).\]]))")


def took_reco(line):
    """True when a decisions.md RULING line took the recommendation. It took it when it
    carries no reco field (a record older than 0.11), or when its decision letter equals its
    reco letter. A `-` equals a `-`: a go to a default with no lettered options. Any other
    line did not take it, and neither did a line with a reco field and no decision letter.
    The reco field is the word reco (any case), spaces, an optional `:` or `(`, then one
    letter or `-`: `reco A`, `reco a`, `reco: A`, `reco (A)`. The decision letter opens the
    decision cell, after optional spaces and `*`, `_`, `(`, `[`. It is an upper-case letter
    or `-` followed by no letter and no digit (`A: wood`, `**A** wood`, `_A_ wood`,
    `(A) wood`, `- nothing`), or a lower-case letter followed by `:`, `)`, `.` or `]`
    (`a: wood`, `a) wood`, `a. wood`, `[a] wood`). A cell that opens with a plain word has no
    letter.
    Letters are compared without case. check_pr.py keeps its own helper for this reading."""
    rest = line.split(" | ", 2)[2]
    reco = RECO.search(rest)
    if not reco:
        return True
    chosen = CHOSEN.match(rest.split(" | ")[0])
    letter = chosen and (chosen.group(1) or chosen.group(2))
    return bool(letter) and letter.upper() == reco.group(1).upper()


def lessons_of(b, lessons=None):
    """(path, text) of the lessons file F9 reads beside an empty listing: the --lessons file,
    else lessons.md in the folder that holds the brief's folder; None when neither is there."""
    p = Path(lessons) if lessons is not None else b.path.resolve().parent.parent / "lessons.md"
    if lessons is None and not p.is_file():
        return None
    try:
        return p, p.read_text(encoding="utf-8")
    except (OSError, UnicodeDecodeError) as e:
        raise Unusable(f"cannot read lessons file {p}: {e}") from e


def gate_rules(b):
    """(lineno, id, text) of each §5 rule: a list item opening with a bold id, its deeper
    sub-items joined to it."""
    start, s5 = b.section(5)
    its = items(list(enumerate(s5, start)))
    out = []
    for k, (ln, ind, t) in enumerate(its):
        m = re.match(r"^\*\*([A-Z]\d+)\b", t)
        if not m:
            continue
        for _ln2, ind2, t2 in its[k + 1:]:  # the rule's sub-items belong to it
            if ind2 <= ind:
                break
            t += " " + t2
        out.append((ln, m.group(1), t))
    return out


# A test runner in a backticked command; a count of tests compared exactly; a floor on a count.
RUNNER = re.compile(
    r"\b(?:pytest|unittest|nose2|tox|jest|vitest|mocha|rspec|phpunit|ctest)\b"
    r"|\b(?:npm|yarn|pnpm|bun|deno|go|cargo|dotnet|mix|gradle|mvn|make)\s+(?:run\s+)?test\b"
    r"|\bnode\s+--test\b|\bmanage\.py\s+test\b|\bbin/rails\s+test\b|\btest_\w+\.py\b", re.I)
COUNT_WORDS = r"(?:ran|passed|passes|tests?|collected|total)"
EXACT_COUNT = re.compile(rf"\b{COUNT_WORDS}\s*(?:==?|:)\s*\d+|\b\d+\s+(?:passed|tests?)\b", re.I)
FLOOR = re.compile(rf"\b{COUNT_WORDS}\s*(?:≥|>=)\s*(?:\d+|<)|\bat least\s+\d+\s+tests?\b", re.I)
# The fields of a rule that hold an observed reading, not a comparison: a count there is exempt.
OBSERVED = re.compile(r"(?i:dry[- ]run|cannot[- ]run|can't run|not run)|\bFAIL\b")
COMPARED = re.compile(r"(?i:\breads?\b|\bdataset\b|\bsettle\b|\bexpected\b|\bthreshold\b)|\bPASS\b")


def exact_count_fails(b):
    """F12: a §5 rule over a test suite reads a floor (`ran ≥ <n>`), never an exact count. Each
    exact count fails, whatever floor the rule holds elsewhere. One in the dry-run, FAIL or
    cannot-run reading is an observed value and passes when the rule holds a floor; without one,
    the dry-run value is the PASS the rule compares to, so it fails too."""
    fails = []
    for ln, rid, t in gate_rules(b):
        if not any(RUNNER.search(c) for c in re.findall(r"`([^`]+)`", t)):
            continue
        floor = FLOOR.search(t)
        for m in EXACT_COUNT.finditer(t):
            before = t[:m.start()]
            last = max(((x.start(), kind) for kind, pat in (("observed", OBSERVED),
                                                             ("compared", COMPARED))
                        for x in pat.finditer(before)), default=(-1, "compared"))
            if floor and last[1] == "observed":
                continue
            fails.append(f"FAIL F12 line {ln + 1} ({rid}): a test-suite rule compares a count "
                         f"with = ({m.group(0)!r}); read `failed: 0` and `ran ≥ N`, N the ran count "
                         "on the sketch tree, with ran printed (adding tests then needs no §9 row)")
    return fails


BEFORE_MERGE = re.compile(r"\bbefore\s+(?:the\s+)?merg(?:e|ing)\b", re.I)


def quoted_text(b):
    """{lineno: text} of each brief line with the text it quotes blanked: the header's pasted
    `Lessons read:` listing, fenced blocks, and the `verbatim quote` column of a table."""
    first = b.heads[0][0]
    out, fenced, quote_col, lessons = {}, False, None, False
    for k, line in enumerate(b.lines):
        if k < first:
            if "Lessons read:" in line:
                lessons = True
                line = line.split("Lessons read:", 1)[0]
            elif lessons:
                continue
        if line.strip().startswith("```"):
            fenced = not fenced
            continue
        if fenced:
            continue
        if line.lstrip().startswith("|"):
            c = split_row(line)
            low = [norm(x.lower()) for x in c]
            if "verbatim quote" in low:
                quote_col = low.index("verbatim quote")
            elif quote_col is not None and quote_col < len(c):
                line = " | ".join(x for j, x in enumerate(c) if j != quote_col)
        else:
            quote_col = None
        out[k] = line
    return out


def before_merge_fails(b):
    """F13: "before merge" outside §5: such a condition is a §5 rule. Quoted text is not read."""
    a, s5 = b.section(5)
    inside = range(a, a + len(s5)) if s5 else range(0)
    return [f"FAIL F13 line {k + 1}: \"{m.group(0)}\" outside §5; a condition to meet before "
            f"merge is a §5 rule: {norm(line)[:70]!r}"
            for k, line in quoted_text(b).items()
            if k not in inside and (m := BEFORE_MERGE.search(line))]


def check(b, listing=None, repo=None, written_under=None, ticket=None, lessons=None):
    """ticket: the text of the ticket that holds the plan ending (--ticket), or None;
    lessons: the path given with --lessons, or None."""
    fails = []
    young = check_pr.too_young("M1", written_under or check_pr.header_version(b.header))
    young = young and young.replace("M1", "F10")
    decisions = decisions_of(b)
    good = check_pr.decisions_lines(decisions)[0] if decisions is not None else []

    def fail(cid, where, what):
        fails.append(f"FAIL {cid} {where}: {what}")

    # F1
    nums = [int(n) for _, n in b.heads]
    for n in range(1, 10):
        if n not in nums:
            fail("F1", f"§{n}", "section `## %d.` missing" % n)
    present = [n for n in nums if 1 <= n <= 9]
    if present != sorted(present) or len(present) != len(set(present)):
        fail("F1", "headings", f"sections out of order or repeated: {present}")

    lines = attack_lines(b)
    reads = readings(b)
    read_ids = {i for _, ids, _, _ in reads for i in ids}
    cells = b.lane_cells()
    a3 = cells.get("3a", (None, ""))[1]
    a3_bare = a3.replace("`", "").lower()

    # F2
    for ln, t in lines:
        ids = line_ids(t)
        if "NOT RUN" in t:
            continue
        if not ids:
            fail("F2", f"line {ln + 1}", f"attack line has no id: {norm(t)[:70]}")
        for i in ids:
            if i not in read_ids:
                fail("F2", f"line {ln + 1}", f"attack {i} has no reading in §2 Attack readings")

    # F3
    not_run = [(ln, ids, head) for ln, ids, head, rest in reads if "NOT RUN" in rest]
    not_run += [(ln, line_ids(t), "") for ln, t in lines if "NOT RUN" in t]
    for ln, ids, head in not_run:
        if "3a" not in cells:
            fail("F3", f"line {ln + 1}", f"NOT RUN {' '.join(ids) or head!r} but §7 has no 3a cell")
            continue
        if ids:
            for i in ids:
                if not re.search(r"(?<![\w-])" + re.escape(i) + r"(?![\w-])", a3):
                    fail("F3", f"line {ln + 1}", f"NOT RUN {i} not named in the 3a cell")
        else:
            words = [w for w in re.findall(r"[a-z0-9]{3,}", head.lower())
                     if w not in ("the", "and", "for", "with")]
            if not words or not all(w in a3_bare for w in words):
                fail("F3", f"line {ln + 1}", f"NOT RUN {head!r} not named in the 3a cell")
    for table in ("Partition", "Sources"):  # plan step 5: a NOT RUN row is in the lane's cell
        for ln, row in b.table_in(b.block(2, table)):
            if any("NOT RUN" in c for c in row) and table.lower() not in a3.lower():
                fail("F3", f"line {ln + 1}", f"{table} row reads NOT RUN; the 3a cell does not "
                     f"mention the {table}")

    # F4, F5
    for ln, row in b.table_in(b.block(2, "Sources")):
        last = row[-1].replace("*", "").replace("`", "").strip().lower()
        if not last.startswith(SOURCE_STATES):
            fail("F4", f"line {ln + 1}", f"Sources re-read reads {row[-1][:50]!r}")
    for ln, row in b.table_in(b.block(2, "Partition")):
        if len(row) < 2 or not row[-1].strip():
            fail("F5", f"line {ln + 1}", "Partition row has no reading")
    if not b.block(2, "Sources"):
        fail("F4", "§2", "no **Sources** block")
    if not b.block(2, "Partition"):
        fail("F5", "§2", "no **Partition** block")

    # F6
    if not cells:
        fail("F6", "§7", "no 3a or 3b lane cell")
    for lane, (ln, cell) in sorted(cells.items()):
        have = norm(cell)
        at = 0
        for f in fragments(lane):
            k = have.find(f, at)
            if k < 0:
                why = "out of order" if f in have else "missing"
                fail("F6", f"line {ln + 1} ({lane})", f"lanes.md text {why}: {f[:70]!r}")
            else:
                at = k + len(f)

    # F7
    # a §7 line's id, or an id the Attack readings block keys (the lane's own attacks)
    ids = {i for _, t in lines for i in line_ids(t)} | read_ids
    units = []
    start, s3 = b.section(3)
    para, in_table = [], False
    for k, l in enumerate(s3 + [""], start):
        if l.lstrip().startswith("|"):
            c = split_row(l)
            if in_table and not is_sep(c):  # the first row is the table's header
                units.append((f"line {k + 1}", " | ".join(c)))
            in_table = True
            continue
        in_table = False
        if l.strip() and not re.match(r"^\s*[-*] ", l):
            para.append((k, l))
            continue
        if para:
            for s in sentences(" ".join(x for _, x in para)):
                units.append((f"line {para[0][0] + 1}", s))
            para = []
        if re.match(r"^\s*[-*] ", l):
            para.append((k, l))
    for lane, (ln, cell) in sorted(cells.items()):
        units.append((f"line {ln + 1} ({lane})", cell))
    units = [(w, u, False) for w, u in units] + [(w, u, True) for w, u in patch_units(b, repo)]
    for where, u, code in units:
        if class_unit_fails(u, ids, code):
            w = class_word(u, code)
            what = f"class word {w!r} with no §7 id: {u[:80]!r}"
            if code:  # ponytail: added code comments are advisory (round-8 ruling); cite an id or leave a note
                fails.append(f"WARN F7 {where}: {what}")
            else:
                fail("F7", where, what)

    # F8
    f8 = False
    for ln, rid, t in gate_rules(b):
        missing = [name for name, ok in (
            ("command", re.search(r"`[^`]+`", t)),
            ("settle clause", re.search(r"settle|\b(?:read|reads|run|runs)\b[:*\s]*(?:once|twice)\b",
                                        t, re.I)),
            ("FAIL reading", "FAIL" in t),
            ("dry-run reading", re.search(r"dry[ -]run", t, re.I)),
            ("dataset", re.search(r"data ?set|stand-in|slice", t, re.I)),
            ("cannot-run reading", re.search(r"cannot run|can't run|not run|skip|trace", t, re.I))) if not ok]
        if missing:
            f8 = True
            fail("F8", f"line {ln + 1} ({rid})", "missing " + ", ".join(missing))
    if f8:
        fails.append("     F8 fields (`--fields`): " + RULE_FIELDS)

    # F12, F13 (v0.11)
    ver = written_under or check_pr.header_version(b.header)
    for cid, reading in (("F12", exact_count_fails), ("F13", before_merge_fails)):
        old = too_young(cid, ver)
        if old:
            fails.append(old)
        else:
            fails += reading(b)

    # F9
    if listing is not None:
        tags = Counter(m.group(1) for l in listing.splitlines()
                       if (m := re.match(r"^\s*\d+:\s*- Lesson \(([^)]+)\)", l)))
        if not tags and listing.strip():
            raise Unusable("--listing holds no `N: - Lesson (tag): …` line")
        found = None
        if not listing.strip() and not older("F9 lessons", ver):
            kept = lessons_of(b, lessons)
            found = kept and (kept[0], lesson_lines(kept[1]))
        if found and found[1]:
            mark = (", after its last line starting `## RETRO`"
                    if has_marker(kept[1]) else
                    "; no line starting `## RETRO` was found, so the lessons were read from the "
                    "top (the marker F9 reads is a line starting `## RETRO`)")
            fail("F9", "--listing", f"empty input (0 lines) while {found[0]} holds "
                 f"{len(found[1])} lesson line(s), the first at line {found[1][0][0]}{mark}. "
                 "Either the listing command does not match the file's line form, or the "
                 "listing read another copy of the file (pass --lessons with the file the "
                 "listing read). `Lessons read: none` does not excuse it")
        elif not listing.strip() and not re.search(r"Lessons read:\s*none\b", b.header, re.I):
            fail("F9", "--listing", "empty input (0 lines): the lessons listing may be empty only "
                 "when the header says `Lessons read: none`")
        for tag, want in sorted(tags.items()):
            forms = [tag] + ([tag.split()[-1]] if " " in tag else [])
            got = 0
            for f in forms:
                for m in re.finditer(r"(?<![\w-])" + re.escape(f) + r"(?![\w-])(\s*[×x](\d+))?",
                                     b.header):
                    got += int(m.group(2)) if m.group(2) else 1
                if got:
                    break
            if got < want:
                fail("F9", "header", f"lesson tag {tag!r}: {want} in the listing, "
                     f"{got} in Lessons read")

    # F10, F11
    if young:
        fails += [young, young.replace("F10", "F11")]
        return fails
    rulings = {i for _k, i, kind in good if kind == "RULING"}
    if older("F10 go", ver):
        # before 0.12 an explicit go to a DEFAULT was written as a RULING line under the same
        # id: an id whose first line is a DEFAULT stays a default when its RULING line took
        # the recommendation (took_reco: its letter equals its reco, `-` equals `-`, or it
        # carries no reco: a record older than 0.11)
        first, dlines = {}, (decisions or "").splitlines()
        for _k, i, kind in good:
            first.setdefault(i, kind)
        rulings = {i for k, i, kind in good if kind == "RULING"
                   and (first[i] == "RULING" or not took_reco(dlines[k]))}
    note = None
    if ticket is not None:
        try:
            note = ticket_note(ticket, rulings)
        except Unusable:
            raise Unusable("--ticket: the file holds no `## Plan` note to read (write the plan "
                           "ending on the ticket, then freeze)") from None
        rulings |= note["asked"]  # the asks are on the ticket: they label the brief's ids too
    fails += unruled_fails(b.lines, rulings)
    in_brief = len(check_pr.unruled_ids(b.text)[1])
    if note is not None:
        fails += [f.replace("FAIL F10 line", "FAIL F10 ticket line", 1) for f in note["fails"]]
        if not in_brief and not note["lines"]:
            first, last = note["span"]
            fails.append("F10 not checked: no `unruled:` line in the brief or in the ticket's "
                         f"latest `## Plan` note (ticket lines {first}-{last})")
    elif not in_brief:
        fails.append("F10 not checked: this brief holds no `unruled:` line; when the plan "
                     "ending's lines are on the ticket, pass --ticket <ticket.md>")
    rec = check_pr.brief_records(b.text)
    dates = re.findall(r"\b(?:planned|refreshed)\s+(\d{4}-\d{2}-\d{2})", b.header)
    frozen = max(dates) if dates else "9999-12-31"
    known = {i for _k, ids, _kind in rec.s9_rows for i in ids} | rec.unruled | rec.authority
    known |= note["ids"] if note is not None else set()
    for k, i, _kind in good:
        if decisions.splitlines()[k][:10] <= frozen and i not in known:
            fail("F11", f"decisions.md:{k + 1}", f"{i} is dated on or before the freeze "
                 f"({frozen}) and is in no §9 row, `unruled:` line or authority clause")
    return fails


def main(argv):
    for stream in (sys.stdout, sys.stderr):  # a console that is not UTF-8 escapes, never fails
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(errors="backslashreplace")
    try:
        return run(argv)
    except OSError as e:  # a tool (git) or a file that cannot be opened: unusable, not a bug
        print(f"UNUSABLE: {type(e).__name__}: {e}")
        return 2
    except Exception as e:  # a bug in this script, never a reading of the record
        traceback.print_exc()
        print(f"CRASH {type(e).__name__}: {e} - freeze_check.py itself failed; this is no "
              "verdict on the brief (exit 3)".encode("ascii", "backslashreplace").decode())
        return 3


def run(argv):
    args = list(argv)
    if args == ["--fields"]:  # what brief-template §5 and spike q3 point at
        print("§5 " + RULE_FIELDS)
        print("class words: " + ", ".join(CLASS_WORDS))
        return 0
    opts = {}
    for flag in ("--listing", "--lessons", "--repo", "--ticket", "--written-under"):
        if flag in args:
            k = args.index(flag)
            if k + 1 >= len(args):
                print(f"{flag} needs a value", file=sys.stderr)
                return 2
            opts[flag] = args[k + 1]
            del args[k:k + 2]
    if len(args) != 1 or args[0].startswith("-"):
        print(__doc__.split("\n\n")[1], file=sys.stderr)
        return 2
    ver = check_pr.version(opts.get("--written-under")) if "--written-under" in opts else None
    if "--written-under" in opts and not ver:
        print("--written-under needs a version (`0.8`, `v0.9.0`)", file=sys.stderr)
        return 2
    try:
        try:
            b = Brief(args[0])
        except Unusable as e:
            if str(e).startswith("cannot read"):
                raise
            text = Path(args[0]).read_text(encoding="utf-8")
            if "--ticket" in opts and re.search(r"(?m)^##\s+Plan\b", text):
                # the flag hands a brief its ticket; this first file is itself a ticket
                print(__doc__.split("\n\n")[1], file=sys.stderr)
                return 2
            fails = check_ticket(text, ver)
            print("F1–F9 and F11–F13 not applicable (trivial)")
            for f in fails:
                print(f)
            n = sum(1 for f in fails if f.startswith("FAIL"))
            print("PASS" if not n else f"FAIL ({n})")
            return 1 if n else 0
        listing = None
        if "--listing" in opts:
            try:
                listing = Path(opts["--listing"]).read_text(encoding="utf-8")
            except (OSError, UnicodeDecodeError) as e:
                raise Unusable(f"cannot read listing: {e}")
        ticket = None
        if "--ticket" in opts:
            try:
                ticket = Path(opts["--ticket"]).read_text(encoding="utf-8")
            except (OSError, UnicodeDecodeError) as e:
                raise Unusable(f"cannot read ticket: {e}") from e
        fails = check(b, listing, opts.get("--repo"), ver, ticket, opts.get("--lessons"))
    except Unusable as e:
        print(f"UNUSABLE: {e}")
        return 2
    for f in fails:
        print(f)
    n = sum(1 for f in fails if f.startswith("FAIL"))
    print("PASS" if not n else f"FAIL ({n})")
    return 1 if n else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
