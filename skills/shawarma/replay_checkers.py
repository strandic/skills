#!/usr/bin/env python3
"""replay_checkers.py — replay check_pr.py and freeze_check.py over merged pull requests, from
scratch copies of their records (the retro's checker replay). Reference: replay_checkers.md.

    replay_checkers.py <repo> <skill dir> <scratch dir> <out.json> <pr> [<pr> ...]
                       [--gh-repo OWNER/NAME] [--pr-data FILE] [--changelog FILE]
                       [--redact repo-<n>] [--no-second-pass]
"""
import json
import os
import re
import shutil
import stat
import subprocess
import sys
import traceback
from pathlib import Path

sys.dont_write_bytecode = True  # the skill's folder stays clean

FIELDS = ["number", "title", "body", "headRefOid", "headRefName", "mergeCommit", "mergedAt"]
VALUED = ("--gh-repo", "--pr-data", "--changelog", "--redact")
FLAGS = ("--no-second-pass",)
READINGS = ("merge", "head", "freeze", "repo")  # merge decides; the rest are shown beside it
NOT_READ = "not read"
TIMEOUT = 600  # seconds a checker may run on one record
COMMIT_ID = re.compile(r"[0-9a-f]{7,40}")
PLAIN = ("100644", "100755")  # the tree modes of a regular file; a link or a submodule is none
LINKED = "it holds a link or a submodule"
MARKER = ".replay_checkers"  # written first in the scratch folder; a later run may reuse the folder
MARKER_TEXT = "made by replay_checkers.py, which may delete work, fetched and rec<k> here\n"
OWN = re.compile(r"work|fetched|rec\d+")  # the folders the script deletes and rewrites
NO_HEAD = "the pull request data names no head commit"
RULE_LINE = re.compile(r"FAIL ([A-Z]+\d+)\b")
# A release heading of a changelog: `## [0.11.1] - 2026-12-01`, `## v0.9.0 — 2026-10-02`.
RELEASE = re.compile(r"^#{1,3}\s+\[?v?(\d+)\.(\d+)(?:\.(\d+))?\]?\s*[-–—]\s*(\d{4}-\d{2}-\d{2})",
                     re.M)
SHA = re.compile(r"(?<![0-9a-zA-Z])(?=[0-9a-f]*\d)([0-9a-f]{7,40})(?![0-9a-zA-Z])")
TICKET_ID = re.compile(r"\b([a-z][a-z0-9]{0,30}-[a-z0-9]{4})\b")


class Unusable(Exception):
    pass


def usage():
    return __doc__.split("\n\n")[1]


def run(cmd, cwd=None, data=None, timeout=None):
    p = subprocess.run(cmd, cwd=cwd, input=data, capture_output=True, timeout=timeout)
    return p.returncode, p.stdout.decode("utf-8", "replace"), p.stderr.decode("utf-8", "replace")


def same(a, b):
    """True when a and b are the same file or folder. False when either does not exist."""
    try:
        return os.path.samefile(a, b)
    except OSError:
        return False


def inside(path, root):
    """True when path is root or lies inside it. Folders are compared by identity, not by
    spelling: path is inside root when path, or one of its existing ancestors, is the same
    folder as root. When root does not exist yet, its deepest existing ancestor is compared by
    identity, and the parts below it by name, letter case ignored."""
    path, root = Path(path).resolve(), Path(root).resolve()
    base, rest = root, []
    while not base.exists() and base != base.parent:
        rest.insert(0, base.name.casefold())
        base = base.parent
    for p in (path, *path.parents):
        if p.exists() and same(p, base):
            tail = [x.casefold() for x in path.relative_to(p).parts]
            return tail[:len(rest)] == rest
    return False


class Store:
    """The commits the replay reads: the repository itself, or once a commit is missing from it,
    a clone of it under the scratch folder that the missing commits are fetched into."""

    def __init__(self, repo, scratch, gh_repo):
        self.repo, self.dir, self.scratch, self.gh_repo = repo, repo, scratch, gh_repo
        self.clone = None

    def git(self, *args, data=None):
        return run(["git", "-C", str(self.dir), *args], data=data)

    def resolve(self, rev):
        if not rev:
            return None
        rc, out, _ = self.git("rev-parse", "--verify", "--quiet", f"{rev}^{{commit}}")
        return out.strip() if rc == 0 and out.strip() else None

    def url(self):
        if self.gh_repo:
            return f"https://github.com/{self.gh_repo}.git"
        rc, out, _ = run(["git", "-C", str(self.repo), "remote", "get-url", "origin"])
        return out.strip() if rc == 0 and out.strip() else None

    def need(self, number, shas):
        """Fetch the pull request's head ref and these commits when one is not held."""
        if all(self.resolve(s) for s in shas if s):
            return True
        url = self.url()
        if not url:
            return False
        if self.clone is None:
            self.clone = Path(self.scratch) / "fetched"
            shutil.rmtree(self.clone, ignore_errors=True)
            rc, _, _ = run(["git", "clone", "--quiet", "--shared", "--no-checkout",
                            str(self.repo), str(self.clone)])
            if rc:
                raise Unusable("cannot clone the repository into the scratch folder")
            self.dir = self.clone
        self.git("fetch", "--quiet", url, f"+refs/pull/{number}/head:refs/replay/pr{number}")
        for s in shas:
            if s and not self.resolve(s):
                self.git("fetch", "--quiet", url, f"+{s}:refs/replay/{s}")
        return all(self.resolve(s) for s in shas if s)

    def paths(self, ref):
        """Every file path at ref. Listed with -z, so git does not quote a non-ASCII name."""
        if not ref:
            return []
        rc, out, _ = self.git("ls-tree", "-r", "-z", "--name-only", ref)
        return [x for x in out.split("\0") if x] if rc == 0 else []

    def export(self, ref, path, dest):
        """The files of path at ref, written under dest from their blobs. Returns "" when done,
        else why not: "not there", or LINKED when an entry is no regular file. A link is never
        written, so a checker never reads through one to a file outside the record."""
        if not ref or self.git("cat-file", "-e", f"{ref}:{path}")[0]:
            return "not there"
        rc, out, _ = self.git("ls-tree", "-r", "-z", ref, "--", path)
        entries = [x.partition("\t") for x in out.split("\0") if x]
        if rc or not entries:
            return "not there"
        root = Path(dest).resolve()
        for meta, _, name in entries:
            mode, kind, _sha = meta.split()
            if kind != "blob" or mode not in PLAIN:
                return LINKED
            if not inside(root / name, root):
                return "a path leaves the folder"
        for meta, _, name in entries:
            p = subprocess.run(["git", "-C", str(self.dir), "cat-file", "blob", meta.split()[2]],
                               capture_output=True)
            if p.returncode:
                return "not there"
            target = root / name
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(p.stdout)
        return ""

    def show(self, ref, path):
        rc, out, _ = self.git("show", f"{ref}:{path}")
        return out if rc == 0 else None


def verdict(rc, out):
    """PASS, the refusing rule ids in order of first line, UNUSABLE, CRASH or `exit <n>`; and
    the number of FAIL lines."""
    lines = out.splitlines()
    fails = [m.group(1) for m in map(RULE_LINE.match, lines) if m]
    if rc == 0:
        return "PASS", 0
    if rc == 1:
        return (", ".join(dict.fromkeys(fails)) or "FAIL"), len(fails)
    if rc == 2:
        return "UNUSABLE", 0
    if rc == 3:
        return "CRASH", 0
    return f"exit {rc}", len(fails)


def checker(skill, name, args, cwd):
    cmd = [sys.executable, "-B", str(Path(skill) / name), *map(str, args)]
    try:
        rc, out, err = run(cmd, cwd=cwd, timeout=TIMEOUT)
    except subprocess.TimeoutExpired:
        return not_read(f"the checker did not end within {TIMEOUT} s")
    v, n = verdict(rc, out)
    return {"verdict": v, "fails": n, "exit": rc, "command": cmd[1:],
            "out": out.splitlines(), "err": err.splitlines()}


def not_read(why):
    return {"verdict": NOT_READ, "fails": 0, "why": why}


def copied(store, ref, path, dest, what):
    """None when path at ref is written under dest, else the reading that says why not."""
    why = store.export(ref, path, dest)
    if not why:
        return None
    return not_read(f"no {what}" if why == "not there" else f"the {what.split()[0]}: {why}")


def release_version(text, day):
    """X.Y of the latest release dated on or before day, or None."""
    best = None
    for m in RELEASE.finditer(text):
        key = (m.group(4), int(m.group(1)), int(m.group(2)), int(m.group(3) or 0))
        if m.group(4) <= day and (best is None or key > best):
            best = key
    return f"{best[1]}.{best[2]}" if best else None


def format_version(opts, skill, store, merge, day):
    """(X.Y or None, where it was read): the skill version in force at the merge."""
    found = [(Path(opts["--changelog"]), "changelog given")] if "--changelog" in opts else []
    default = Path(skill).resolve().parent.parent / "CHANGELOG.md"
    if default.is_file():
        found.append((default, "CHANGELOG.md two folders above the skill"))
    for path, where in found:
        ver = release_version(path.read_text(encoding="utf-8"), day)
        if ver:
            return ver, where
    text = store.show(merge, ".claude-plugin/plugin.json")
    if text:
        try:
            ver = ".".join(str(json.loads(text)["version"]).split(".")[:2])
            if re.fullmatch(r"\d+\.\d+", ver):
                return ver, "plugin.json at the merge"
        except (ValueError, KeyError, TypeError):
            pass
    return None, "none"


def find_ticket(pr, first, files):
    """The run's ticket id: the body's first line (`ticket <id>`), else an id in the title or
    branch that a ticket file (`<id>--…`) or a plan folder names."""
    m = re.search(r"\bticket\s+`([^`\s]+)`", first)
    if m:
        return m.group(1)
    text = f"{pr.get('title') or ''} {pr.get('headRefName') or ''}"
    names = [p.rsplit("/", 1)[-1] for p in files]
    ids = TICKET_ID.findall(text)
    for i in ids:
        if any(n.startswith(f"{i}--") for n in names):
            return i
    for tok in re.findall(r"\b([a-z0-9]{4})\b", text):
        hit = [n for n in names if re.match(rf"[a-z][a-z0-9]*-{tok}--", n)]
        if hit:
            return hit[0].split("--")[0]
    folders = [p.rsplit("/", 2)[-2] for p in files if p.endswith("/plan.md") and "/" in p]
    return next((i for i in ids if any(re.search(rf"(^|-){re.escape(i)}(-|$)", f)
                                        for f in folders)), None)


def find_folder(first, ticket, files):
    """The plan folder: the brief the first line names, else the folder holding a plan.md whose
    name holds the ticket id (one under docs/plans first)."""
    m = re.search(r"\bbrief\s+`([^`]+/)plan\.md`", first)
    if m and f"{m.group(1)}plan.md" in files:
        return m.group(1).rstrip("/")
    if not ticket:
        return None
    hits = sorted({p[:-len("/plan.md")] for p in files if p.endswith("/plan.md")
                   and re.search(rf"(^|-){re.escape(ticket)}(-|$)", p[:-8].rsplit("/", 1)[-1])},
                  key=lambda f: (not f.startswith("docs/plans/"), f))
    return hits[0] if hits else None


def ticket_file(ticket, files):
    if not ticket:
        return None
    hits = sorted(p for p in files if p.rsplit("/", 1)[-1].startswith(f"{ticket}--")
                  or p.rsplit("/", 1)[-1] == f"{ticket}.md")
    return hits[0] if hits else None


def first_pass(k, pr, opts, skill, store, scratch):
    """The record of one pull request: its three readings from scratch copies. The plan folder
    is found at each commit read: the merge, the head and the freeze commit. A head or merge id
    that is not a string is a malformed id. With no head id, the head reading is not read and
    the merge and freeze readings still run. A title, body, merge date or branch name that is
    no text gives the record an error and no readings."""
    wrong = next((f for f in ("title", "body", "mergedAt", "headRefName")
                  if not isinstance(pr.get(f), (str, type(None)))), None)
    if wrong:
        return {"pr": pr.get("number"), "title": None, "head": "", "merge": "", "merged": "",
                "kind": "none", "error": f"the pull request data holds a {wrong} that is no text"}
    head = pr.get("headRefOid")
    head = "" if head is None else head
    mc = pr.get("mergeCommit")
    merge = mc.get("oid") if isinstance(mc, dict) else mc
    merge = "" if merge is None else merge
    rec = {"pr": pr.get("number"), "title": pr.get("title"), "head": head, "merge": merge,
           "merged": (pr.get("mergedAt") or "")[:10], "kind": "none"}
    if not all(isinstance(s, str) for s in (head, merge)):
        rec["error"] = "a commit id of the pull request is no commit id"
        return rec
    if not merge:
        rec["error"] = "not merged"
        return rec
    body = pr.get("body") or ""
    first = body.splitlines()[0] if body else ""
    fz = SHA.search(first)
    if not all(COMMIT_ID.fullmatch(s) for s in (head, merge) if s):
        rec["error"] = "a commit id of the pull request is no commit id"
        return rec
    if not re.fullmatch(r"\d+", str(pr.get("number"))):
        rec["error"] = "the pull request's number is no number"
        return rec
    if not store.need(pr.get("number"), [head, merge]):
        rec["error"] = "a commit of the pull request is neither held nor fetchable"
        return rec
    head, merge = (store.resolve(head) or ""), store.resolve(merge)
    rec.update(head=head, merge=merge)
    freeze = store.resolve(fz.group(1)) if fz else None
    rec["freeze"] = freeze or (fz.group(1) if fz else None)
    files = list(dict.fromkeys(store.paths(merge) + store.paths(head)))
    ticket = find_ticket(pr, first, files)
    rec["ticket"] = ticket
    trivial = re.search(r"\btrivial note\b", first)
    at = {} if trivial else {tag: find_folder(first, ticket, store.paths(ref))
                             for tag, ref in (("merge", merge), ("head", head))}
    folder = at.get("merge") or at.get("head")
    tfile = ticket_file(ticket, files)
    d = Path(scratch) / f"rec{k}"
    shutil.rmtree(d, ignore_errors=True)
    d.mkdir(parents=True)
    (d / "body.md").write_text(body, encoding="utf-8")
    rd = rec["readings"] = {}
    if folder:
        rec.update(kind="brief", folder=folder)
        for tag, ref in (("merge", merge), ("head", head)):
            dest, f = d / tag, at[tag]
            if not ref:
                rd[tag] = not_read(NO_HEAD)
                continue
            rd[tag] = (not_read("no brief at this commit") if not f else copied(
                store, ref, f, dest, "brief at this commit")) or checker(
                skill, "check_pr.py", [dest / f / "plan.md", d / "body.md"], d)
        ff = find_folder(first, ticket, store.paths(freeze)) if freeze else None
        if not freeze:
            rd["freeze"] = not_read("the first line names no commit held")
        elif not ff:
            rd["freeze"] = not_read("no brief at the freeze commit")
        elif miss := copied(store, freeze, ff, d / "freeze", "brief at the freeze commit"):
            rd["freeze"] = miss
        else:
            args = [d / "freeze" / ff / "plan.md"]
            rd["freeze"] = checker(skill, "freeze_check.py", args, d)
            if any("F10 not checked" in x for x in rd["freeze"].get("out", [])
                   + rd["freeze"].get("err", [])):
                tf = ticket_file(ticket, store.paths(freeze))
                if tf and not store.export(freeze, tf, d / "freeze"):
                    rd["freeze"] = checker(skill, "freeze_check.py",
                                           args + ["--ticket", d / "freeze" / tf], d)
                    rd["freeze"]["ticket"] = True
    elif tfile:
        rec.update(kind="trivial", ticket_file=tfile)
        ver, where = format_version(opts, skill, store, merge, rec["merged"])
        rec.update(written_under=ver, version_source=where)
        wu = ["--written-under", ver] if ver else []
        for tag, ref in (("merge", merge), ("head", head)):
            dest = d / tag
            if not ref:
                rd[tag] = not_read(NO_HEAD)
                continue
            rd[tag] = copied(store, ref, tfile, dest, "ticket at this commit") or checker(
                skill, "check_pr.py", [dest / tfile, d / "body.md", *wu], d)
        tf = ticket_file(ticket, store.paths(freeze)) if freeze else None
        if not freeze:
            rd["freeze"] = not_read("the first line names no commit held")
        elif not tf:
            rd["freeze"] = not_read("no ticket at the freeze commit")
        elif miss := copied(store, freeze, tf, d / "freeze", "ticket at the freeze commit"):
            rd["freeze"] = miss
        else:
            rd["freeze"] = checker(skill, "freeze_check.py", [d / "freeze" / tf, *wu], d)
    else:
        rec["error"] = "no brief and no ticket file found"
    rec["dir"] = str(d)
    return rec


def second_pass(recs, skill, store, scratch):
    """check_pr.py with --repo, --head, --base and --merged, in a clone at each merge commit.
    The clone also gets every ref of the repository under refs/src/, and every ref the first
    pass fetched under refs/fetched/, so that check_pr.py's `git log --all` sees them. A record
    of kind none is skipped. A record with no head id is not read here."""
    work = Path(scratch) / "work"
    shutil.rmtree(work, ignore_errors=True)
    rc, _, _ = run(["git", "clone", "--quiet", "--shared", "--no-checkout", str(store.dir),
                    str(work)])
    if rc:
        raise Unusable("cannot clone the repository into the scratch folder")
    sources = [(store.repo, "src")] + ([(store.clone, "fetched")] if store.clone else [])
    for src, space in sources:
        if run(["git", "-C", str(work), "fetch", "--quiet", "--no-tags", str(src),
                f"+refs/*:refs/{space}/*"])[0]:
            raise Unusable("cannot fetch the repository's refs into the scratch clone")
    # a link in the tree is checked out as a plain file that holds its target's name
    run(["git", "-C", str(work), "config", "core.symlinks", "false"])
    for rec in recs:
        rd = rec.get("readings")
        if not rd or rec.get("kind") not in ("brief", "trivial"):
            continue
        if rd.get("merge", {}).get("verdict") == NOT_READ:
            rd["repo"] = not_read("the record at the merge commit was not read")
            continue
        if not rec.get("head"):
            rd["repo"] = not_read(NO_HEAD)
            continue
        g = ["git", "-C", str(work)]
        if run([*g, "checkout", "--quiet", "--force", "--detach", rec["merge"]])[0]:
            rd["repo"] = not_read("the merge commit cannot be checked out")
            continue
        run([*g, "clean", "--quiet", "-fdx"])
        base = run([*g, "rev-parse", "--verify", "--quiet", f"{rec['merge']}^1"])[1].strip()
        path = work / (f"{rec['folder']}/plan.md" if rec["kind"] == "brief"
                       else rec["ticket_file"])
        if not path.is_file():
            rd["repo"] = not_read("no record at the merge commit")
            continue
        args = [path, Path(rec["dir"]) / "body.md", "--repo", work, "--head", rec["head"],
                "--merged", rec["merge"]] + (["--base", base] if base else [])
        if rec.get("written_under"):
            args += ["--written-under", rec["written_under"]]
        rd["repo"] = checker(skill, "check_pr.py", args, rec["dir"])


def redacted(rec, label, k):
    """Only the name, the kind, and each reading's verdict and count."""
    rd = rec.get("readings") or {}
    out = {"record": f"{label}#{k}", "kind": rec["kind"],
           "verdict": rd["merge"]["verdict"] if "merge" in rd else NOT_READ, "readings": {}}
    for tag in READINGS:
        if tag in rd:
            out["readings"][tag] = {"verdict": rd[tag]["verdict"], "fails": rd[tag]["fails"]}
        elif tag != "repo":
            out["readings"][tag] = {"verdict": NOT_READ, "fails": 0}
    return out


def cell(rd, tag):
    r = rd.get(tag)
    if not r:
        return "-"
    return r["verdict"] + (f" ({r['fails']})" if r["fails"] else "")


def table(recs, redact):
    cols = ["record", "kind", "merge (decides)", "head", "freeze", "repo"]
    if not redact:
        cols[2:2] = ["ticket", "format"]
    rows = []
    for r in recs:
        rd = r.get("readings") or {}
        row = [r["record"] if redact else f"#{r['pr']}", r["kind"]]
        if not redact:
            fmt = f"{r['written_under'] or 'current'} ({r['version_source']})" \
                if r["kind"] == "trivial" else "-"
            row += [str(r.get("ticket") or "-"), fmt]
        row += [cell(rd, t) for t in READINGS]
        if not redact and r.get("error"):
            row[-1] += f"  [{r['error']}]"
        rows.append(row)
    w = [max(len(x[i]) for x in [cols] + rows) for i in range(len(cols))]
    return ["  ".join(x[i].ljust(w[i]) for i in range(len(cols))).rstrip() for x in [cols] + rows]


def pr_data(numbers, opts, repo):
    """{number: data}, from the --pr-data file or `gh pr view`."""
    if "--pr-data" in opts:
        data = json.loads(Path(opts["--pr-data"]).read_text(encoding="utf-8"))
        data = data if isinstance(data, list) else [data]
        return {int(x["number"]): x for x in data if isinstance(x, dict) and "number" in x}
    got = {}
    for n in numbers:
        cmd = ["gh", "pr", "view", str(n), "--json", ",".join(FIELDS)]
        rc, out, _ = run(cmd + (["--repo", opts["--gh-repo"]] if "--gh-repo" in opts else []),
                         cwd=repo)
        if rc == 0:
            got[n] = json.loads(out)
    return got


def parse(argv):
    """The arguments, checked. Every folder check runs here, before anything is written."""
    args, opts = list(argv), {}
    for flag in VALUED:
        if flag in args:
            k = args.index(flag)
            if k + 1 >= len(args):
                raise Unusable(f"{flag} needs a value")
            opts[flag] = args[k + 1]
            del args[k:k + 2]
    for flag in FLAGS:
        if flag in args:
            opts[flag] = True
            args.remove(flag)
    if len(args) < 5 or any(a.startswith("-") for a in args):
        raise Unusable("usage")
    if "--redact" in opts and not re.fullmatch(r"repo-\d+", opts["--redact"]):
        raise Unusable("--redact takes repo-<n>")
    try:
        repo, skill, scratch, outp = (Path(a).resolve() for a in args[:4])
    except (OSError, RuntimeError):  # RuntimeError: a loop of links, before Python 3.13
        raise Unusable("a path cannot be resolved: it runs through a loop of links") from None
    if not all(re.fullmatch(r"#?\d+", a) for a in args[4:]):
        raise Unusable("a pull request is a number")
    prs = [int(a.lstrip("#")) for a in args[4:]]
    rc, gitdirs, _ = run(["git", "-C", str(repo), "rev-parse", "--git-dir",
                          "--git-common-dir"])
    if rc:
        raise Unusable("the repository is not a git repository")
    if run(["git", "-C", str(repo), "rev-parse", "--is-bare-repository"])[1].strip() == "true":
        raise Unusable("a bare repository is not read: give a work tree")
    rc, top, _ = run(["git", "-C", str(repo), "rev-parse", "--show-toplevel"])
    if rc or not top.strip() or not same(top.strip(), repo):
        raise Unusable("the repository is the top folder of its work tree, not a folder in it")
    try:
        check_paths(repo, skill, scratch, outp, gitdirs)
    except OSError as e:  # a folder that cannot be read, a path that runs through a file
        raise Unusable("a folder or the output cannot be read or written "
                       f"({e.strerror or type(e).__name__})") from None
    return repo, skill, scratch, outp, prs, opts


def check_paths(repo, skill, scratch, outp, gitdirs):
    """The checks of the four paths, resolved, against one another and against the repository's
    git folders (gitdirs: what git printed for them). Nothing is written here."""
    if not (skill / "check_pr.py").is_file() or not (skill / "freeze_check.py").is_file():
        raise Unusable("the skill folder holds no check_pr.py and freeze_check.py")
    for path in (scratch, outp):
        if inside(path, repo) or inside(path, skill):
            raise Unusable("the scratch folder and the output are outside the repository "
                           "and the skill folder")
    if inside(outp, scratch):
        raise Unusable("the output is outside the scratch folder")
    if kind(outp) not in (None, stat.S_IFREG):
        raise Unusable("the output is a file: the path given is a folder or no regular file")
    if inside(repo, scratch) or inside(skill, scratch):
        raise Unusable("the repository and the skill folder are outside the scratch folder")
    for gitdir in ((repo / x.strip()).resolve() for x in gitdirs.splitlines() if x.strip()):
        if inside(gitdir, scratch):
            raise Unusable("the repository's git folder and common git folder are outside the "
                           "scratch folder")
        if inside(scratch, gitdir) or inside(outp, gitdir):  # a work tree's .git may be elsewhere
            raise Unusable("the scratch folder and the output are outside the repository's git "
                           "folder and common git folder")
    for path in (scratch, outp):  # a submodule's git folder lies in its parent's
        if any(part.casefold() == ".git" for part in path.parts):
            raise Unusable("the scratch folder and the output are outside every git folder: "
                           "one of them lies under a folder named `.git`")
    if not (writable(scratch) and writable(outp)):
        raise Unusable("the scratch folder or the output cannot be written where it is")
    check_scratch(scratch)


def writable(path):
    """True when path can be written: the path itself when it exists, else the nearest
    existing folder above it, where it would be made."""
    while kind(path) is None and path != path.parent:
        path = path.parent
    return os.access(path, os.W_OK | (os.X_OK if kind(path) == stat.S_IFDIR else 0))


def kind(path):
    """The lstat file type of path, or None when it does not exist. A link is not followed."""
    try:
        return stat.S_IFMT(os.lstat(path).st_mode)
    except FileNotFoundError:
        return None


def check_scratch(scratch):
    """The scratch folder is missing, empty, or holds the marker this script writes. In it,
    work, fetched and each rec<k> that exists is a real folder, not a link nor a file."""
    if not scratch.exists():
        return
    if not scratch.is_dir():
        raise Unusable("the scratch folder is not a folder")
    names = [x.name for x in scratch.iterdir()]
    if not names:
        return
    marker = scratch / MARKER
    if kind(marker) is None:
        raise Unusable(f"the scratch folder is empty, or holds the {MARKER} file of an earlier "
                       "run; this one holds other files")
    text = MARKER_TEXT.encode()
    if kind(marker) != stat.S_IFREG or marker.stat().st_size != len(text) \
            or marker.read_bytes() != text:
        raise Unusable(f"the scratch folder's {MARKER} is not a file this script wrote: it is a "
                       "link, a folder, or a file with other content")
    for name in names:
        if OWN.fullmatch(name) and kind(scratch / name) != stat.S_IFDIR:
            raise Unusable(f"{name} in the scratch folder is a link or a file, not a folder")


def replay(argv):
    try:
        repo, skill, scratch, outp, prs, opts = parse(argv)
    except Unusable as e:
        print(usage() if str(e) == "usage" else f"UNUSABLE: {e}", file=sys.stderr)
        return 2
    redact = opts.get("--redact")
    try:
        scratch.mkdir(parents=True, exist_ok=True)
        (scratch / MARKER).write_text(MARKER_TEXT, encoding="utf-8")
    except OSError as e:
        raise Unusable("the scratch folder cannot be made "
                       f"({e.strerror or type(e).__name__})") from None
    store = Store(repo, scratch, opts.get("--gh-repo"))
    try:
        data = pr_data(prs, opts, repo)
    except (OSError, ValueError, KeyError, TypeError) as e:
        print(f"UNUSABLE: the pull request data cannot be read ({type(e).__name__})",
              file=sys.stderr)
        return 2
    recs = []
    for k, n in enumerate(prs, 1):
        rec = (first_pass(k, data[n], opts, skill, store, scratch) if n in data
               else {"pr": n, "kind": "none", "error": "no pull request data"})
        rec["record"] = f"{redact}#{k}" if redact else f"#{n}"
        recs.append(rec)
    if "--no-second-pass" not in opts:
        second_pass(recs, skill, store, scratch)
    for rec in recs:
        if rec.get("readings"):
            rec["decided_by"] = "merge"
            rec["verdict"] = rec["readings"]["merge"]["verdict"]
        rec.pop("dir", None)
    out = [redacted(r, redact, k) for k, r in enumerate(recs, 1)] if redact else recs
    try:
        outp.parent.mkdir(parents=True, exist_ok=True)
        outp.write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    except OSError as e:  # it could be written when the folders were checked
        raise Unusable("the output cannot be written "
                       f"({e.strerror or type(e).__name__}); the scratch folder is kept") from None
    for line in table(out if redact else recs, redact):
        print(line)
    return 0


def main(argv):
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(errors="backslashreplace")
    try:
        return replay(argv)
    except Unusable as e:
        print(f"UNUSABLE: {e}", file=sys.stderr)
        return 2
    except Exception as e:  # a bug in this script, never a reading of a record
        if "--redact" not in argv:
            traceback.print_exc()
        print(f"CRASH {type(e).__name__} - replay_checkers.py itself failed (exit 3)",
              file=sys.stderr)
        return 3


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
