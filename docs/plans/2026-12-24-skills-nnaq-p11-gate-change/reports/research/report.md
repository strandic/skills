Facts for the P11 redesign. "Run" = I ran it in a scratch repository under `/private/tmp/claude-502/s/827533121007/scratchpad/research`. `CP` = `skills/shawarma/check_pr.py` @d465ba9. The project repository is unchanged (`git status` clean). Web pages were read 2026-12-24.

## 1. Versions

`git --version` → `git version 2.48.1`; `python3 --version` → `Python 3.10.4` (pyenv). Also installed: `/usr/bin/python3` 3.9.6, `/opt/homebrew/bin/python3` 3.14.4, `/usr/bin/git` 2.54.0 (Apple).

**Stated minimum: none found** (grep of .md/.py/.toml/.yml/.json, excluding `.beans` and `docs`). Nearest: "Stdlib only; git is read-only" (CP:11-12), and a comment "before Python 3.13" (`replay_checkers.py:505`).

### What P11 does today (run against the real functions)

| Input | Result |
|---|---|
| `pytest kitchen` | names no file (skills-ehhw) |
| `python3 tools/a.py; ls x/y` | names `tools/a.py;`, semicolon kept |
| `cat a/b\|wc` | names `a/b\|wc` |
| `--o=x/y.json` | kept whole, with the option name |
| `tools/*.py`, `src/<panels>/`, `a/t.py::test_x` | kept literally |
| §3 `lid.py`, gate `tools/gate/lid.py` | `in_s3` = True, exempt |
| §3 `tools/kitchen/src/pot.py`, gate `pot.py` | `in_s3` = True, exempt |

- Reading: a token that is not a literal path in the freeze tree fails `cat-file -e` and drops out with no note (CP:936-939), a silent miss. A named script that did not exist at the freeze drops out too.
- `in_s3` already matches suffixes both ways, with no uniqueness test (CP:925).
- `gate_change_fails` receives no base argument (CP:928).

## 2. git 2.48.1 (installed man pages, plus runs)

| Topic | Finding |
|---|---|
| Rename output | Run: `0 0 d/{pot.py => lid.py}`. git-diff(1): "3 1 arch/{i386 => x86}/Makefile". On by default: `diff.renames` "Defaults to true" (git-config) |
| `--no-renames` | "Turn off rename detection, even when the configuration file gives the default". Run: two rows, `30 0 d/lid.py` and `0 30 d/pot.py`. The old side shows deletions, so the "tests added" skip (`dele == "0"`, CP:943) no longer covers a renamed test's old path |
| Rename with a pathspec | Run: diff limited to `d/pot.py` prints `0 30 d/pot.py`, no rename |
| Quoting | `core.quotePath`: "bytes with values larger than 0x80" are escaped; "Double-quotes, backslash and control characters are always escaped regardless". Run: `"d/\303\251.py"`; with `quotePath=false`, `é` is plain but a tab stays quoted |
| `-z` | "do not munge pathnames and use NULs". Run: a rename becomes an empty path field, then old NUL new NUL |
| Pathspec `*`, `[` | gitglossary: "* and ? can match directory separators". Run: `d/*.py` also matched `d/sub/deep.py`; `d/[x]` matched both `d/[x]/f` and `d/x` |
| `:(` magic | Run: the file named `:(top)z` was not matched by its own name; `--literal-pathspecs` matched it |
| `--literal-pathspecs` | "no globbing, no pathspec magic". Global option, before `diff`. Run: a folder still matches everything below it. `:(glob)d/*.py` does not cross `/` |

`git cat-file -t HEAD:<path>` (run):

| Path | Result |
|---|---|
| `d`, `d/`, `./d`, empty | `tree` |
| `d/lid.py/` (file with slash) | fatal |
| submodule `mod` | fatal "could not get object info"; `-e` exits 1; `ls-tree` shows `160000 commit` |
| `mod/`, `mod/a` | fatal |
| symlink to file or folder | `blob` (mode 120000) |
| path through a symlinked folder | fatal |
| wrong letter case | fatal, though it "exists on disk" |

Ranges (run):

| State | freeze..head | base...head |
|---|---|---|
| Base had another run's commit after the freeze | mine + other | mine |
| Branch rebased on newer base | mine + other + later | mine; merge base moves to the new base tip |
| Base merged into branch | not run | mine; merge base = base tip |
| Fast-forward merged | not run | **empty**; merge base = head |
| Squash merged | not run | still lists mine; two-dot is empty |
| Two merge bases | not run | warns "multiple merge bases, using …" and shows one side; `git diff --merge-base` exits 128 |
| No common history | not run | merge-base exits 1; diff exits 128 |

- git-diff(1): "git diff A...B is equivalent to git diff $(git merge-base A B) B".
- git-merge-base(1): "When the --all option is not given, it is unspecified which best one is output."
- After a rebase, a pre-rebase commit is not an ancestor of the new head. A freeze commit made on the branch and then rebased would behave the same (inference).

## 3. Python 3.10.4

| Item | Finding |
|---|---|
| `fnmatch` | "the filename separator ('/' on Unix) is not special" ([docs](https://docs.python.org/3.10/library/fnmatch.html)). Run: `a/*.py` matches `a/b/y.py`; `a/**/*.py` does **not** match `a/x.py` |
| `PurePath.match` | Relative pattern: "matching is done from the right" ([docs](https://docs.python.org/3.10/library/pathlib.html)). Run: `*.py` and `b/*.py` match `a/b/y.py`; `a/*.py` does not. `**` "acts like non-recursive “*”" ([3.13 docs](https://docs.python.org/3.13/library/pathlib.html)) |
| `PurePath.full_match`, `glob.translate` | absent in 3.10.4 (run) |
| `glob` | `*` stays in one segment; `**` with `recursive=True` matches "zero or more directories" ([docs](https://docs.python.org/3.10/library/glob.html)). It reads the disk, not a commit |
| Braces | `fnmatch`, `match` and `glob` do not expand `{x,y}` (run). No stdlib brace expander found: `unsourced` |
| `shlex.split` | Run: `<file>` stays one token; `b;`, `a&&b`, `a\|b` stay joined; spaced `&&` is its own token; `a\ b` → `a b`; `c\*d` → `c*d`; an unclosed quote raises ValueError |
| `shlex.shlex(punctuation_chars=True)` | "any run of these characters" from `();<>\|&` is split off ([docs](https://docs.python.org/3.10/library/shlex.html)). Run: separates `;`, `&&`, `\|`, but breaks `a/<panels>/` into five tokens and drops text after `#` |
| `ast` | Run: `get_source_segment` on a decorated function starts at `def`: decorator, leading comment and trailing comment are left out. Module constants are `Assign` nodes. A `def` inside a top-level `if` is not in `tree.body`. It does not follow calls or imports |

## 4. Prior art

| Tool | Declared or inferred | Folder semantics | Known failure |
|---|---|---|---|
| [CODEOWNERS](https://github.com/github/docs/blob/main/content/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-code-owners.md) | Declared | "`docs/*` … but not further nested files"; `/docs/` covers subfolders; `apps/` matches anywhere | Silent miss: "invalid syntax, that line will be skipped"; "the last matching pattern takes the most precedence" |
| GitHub Actions [`paths`](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax) | Declared | `*` "does not match the `/`"; "must match the whole path" | Silent miss: match beyond the first 3,000 files → "will not run". Pull requests use three-dot diffs, pushes two-dot |
| [Required checks](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/collaborating-on-repositories-with-code-quality-features/troubleshooting-required-status-checks) | Declared | n/a | False block: a path-skipped workflow stays "in a "Pending" state and block[s] merging". Silent pass: a job skipped by a conditional "reports "Success"" |
| [Bazel](https://bazel.build/concepts/dependencies) | Declared | Folder label: "won't be able to detect edits to individual files"; docs recommend `glob(["testdata/**"])` | Silent miss: an undeclared dependency "may build ok … but masks a problem" |
| [Turborepo](https://turborepo.com/docs/reference/configuration) | Inferred default, declared override | Default: "all files in the package that are checked into source control" | `README.md` counts unless excluded (`!README.md` is the docs' own example). `package.json`, `turbo.json` and lockfiles always count. Unknown inputs: "[caching may not work as expected](https://turborepo.com/docs/crafting-your-repository/caching)" |
| [Nx](https://nx.dev/docs/reference/inputs) | Declared named inputs; its Ultracache mode hashes "the files it read" | `{projectRoot}/**/*`, with `!` exclusions | A `projects` pattern matching nothing (with `always`) is an error "so a misspelled name can't drop a project unnoticed". Stale hit from a missing input: `unsourced` |
| [pre-commit](https://pre-commit.com/) | Declared regex | None: patterns "are matched with re.search", so unanchored | Runs on "currently staged files"; `always_run` covers "no matching files". Over-match is an inference |
| pytest [rootdir](https://docs.pytest.org/en/stable/reference/customize.html) / [conftest](https://docs.pytest.org/en/stable/how-to/writing_plugins.html) | Inferred from arguments | rootdir from the "common ancestor directory"; before a conftest loads, pytest loads "`conftest.py` files in its parent directories" | A folder named in a command is also governed by files **above** it, such as a parent conftest or config. Missing them is an inference |

Pre-registration practice:

- **Springer Discover** ([PDF](https://media.springer.com/full/springer-instructions-for-authors-assets/pdf/Registered-report-guidelines-Discover.pdf)): on a change after acceptance, authors "must consult the Managing Editor immediately"; minor changes "may be permitted according to editorial discretion", acceptance is kept and the deviation reported.
- **[Cambridge](https://www.cambridge.org/core/open-research/transparency-and-openness/registered-reports)**: "All deviations, no matter how minor, should be explained"; substantial ones may mean the study no longer qualifies.
- **[COS](https://www.cos.io/initiatives/prereg)**: "transparently disclose any changes from the proposed plan". Before data collection, "[start a new preregistration](https://www.cos.io/blog/preregistration-plan-not-prison)".
- Reading: two tiers. Everything is disclosed; the editor judges what is minor. I found no objective test for "minor".

## 5. Hazards

- **Wide glob.** With `fnmatch` or a default git pathspec, §3 `tools/*.py` also covers `tools/gate/check.py`. With `PurePath.match`, `*.py` covers every Python file.
- **Suffix match.** A bare §3 `lid.py` exempts any gate file of that name today (section 1).
- **Uniqueness depends on the tree.** A short name unique at the freeze can become ambiguous at the head, or the reverse. skills-e3vp asks for matches in both trees.
- **Folder exemption.** If §3 and a gate name the same folder, `folder/` exempts every gate file in it.
- **Range choice.** freeze..head blames other runs' commits. base...head reads empty once merged by fast-forward, and drops a gate change that reached the branch through its base. With `--base` equal to the run's own earlier commit (skills-fvpi, cause 2), it sees only the later commits.
- **Brace size.** `{a,b}` repeated 20 times is 100 characters and 2^20 = 1,048,576 results. Shipped precedent, [GHSA-7h2j-956f-4vf2](https://osv.dev/vulnerability/GHSA-7h2j-956f-4vf2): "without any upper bound"; five `{0..99}` give 10^10. Bash calls expansion "[strictly textual](https://www.gnu.org/software/bash/manual/html_node/Brace-Expansion.html)": it yields names that may not exist.
- **Brace ambiguity.** Rename output `{a => b}` also uses braces.
- **Letter case.** This disk is APFS and case-insensitive: `A/POT.py` "exists" for `a/Pot.py`, and `glob.glob('A/pot.py')` returns the wrong-case name. A git tree lookup is case-sensitive, as are `fnmatch` and `PurePosixPath` here. `core.ignorecase` was `true` in the new repository. Tags `X` and `x` also collided on this disk. CODEOWNERS states "paths are case sensitive", even for macOS users.

## 6. Found nothing or failed

- Repository grep for a minimum Python or git version: none.
- Search for registered-report rules at Royal Society and Cortex: no such pages returned. BMC Biology and Sage pages loaded, but the clause was not in their text, so they are not cited.
- OSF help article on updating a registration: "Not Found" at the URL I guessed.
- Nx guide and caching pages: no sentence on stale hits from missing inputs.
- Bazel `functions` page: no sentence found on silent glob misses.
- I did not search for a tool that ties a check to only part of a shared script (skills-hs05).
