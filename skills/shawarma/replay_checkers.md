# replay_checkers.py

The retro replays the checkers over the records merged since the last two markers. This script
does it, in place of an agent that copies records by hand. It reads each record from scratch
copies only, so it never reads a part of a record or a commit the method did not write it to.

```mermaid
flowchart TD
  A[pull request numbers] --> B[pull request data: gh pr view, or --pr-data]
  B --> C{commits held by the repository?}
  C -- no --> D[fetch into a clone under the scratch folder]
  C -- yes --> E[find the ticket and the plan folder]
  D --> E
  E --> F[copy the files of the plan folder, or the ticket file]
  F --> G[check_pr.py at the merge commit: decides]
  F --> H[check_pr.py at the pull request head: shown beside it]
  F --> I[freeze_check.py at the freeze commit]
  G & H & I --> J{second pass on?}
  J -- yes --> K[check_pr.py with --repo in a clone at the merge commit]
  J -- no --> L[JSON file and table]
  K --> L
```

## Usage

```
replay_checkers.py <repo> <skill dir> <scratch dir> <out.json> <pr> [<pr> ...]
                   [--gh-repo OWNER/NAME] [--pr-data FILE] [--changelog FILE]
                   [--redact repo-<n>] [--no-second-pass]
```

- `<repo>` is the repository whose pull requests are read. It must be the top folder of its
  work tree. A folder inside a work tree is refused. A bare repository is refused too: it has no
  work tree, so give a work tree of it.
- `<skill dir>` is the skill folder whose `check_pr.py` and `freeze_check.py` run.
- `<scratch dir>` holds every copy and clone. A link is followed first: the scratch folder is
  the folder the link points to. It must lie outside the repository and the skill folder. The repository and the skill folder must not lie inside it, nor be it. The
  repository's git folder and its common git folder must not lie inside it either. These are
  the folders `git rev-parse --git-dir` and `git rev-parse --git-common-dir` name. So a work tree
  made by `git worktree add`, whose main repository sits in the scratch folder, is refused.
- The scratch folder must be empty or missing, or hold the file `.replay_checkers` that the
  script writes. That file is the script's marker. Its content is checked: it must be a regular
  file, not a link, and hold exactly the line the script writes. A `.replay_checkers` with other
  content is refused and left as it is. The script writes the marker first, before anything
  else, so a later run may use the same folder. A scratch folder that holds other files and no
  marker is refused.
- The script deletes and rewrites `work`, `fetched` and `rec<k>` in the scratch folder. It does so
  only in a folder that was empty or that holds its own marker. Each of `work`, `fetched` and
  `rec<k>` that already exists there must be a real folder. A link or a file of one of those
  names is refused, so the script never writes through a link. The caller deletes the scratch
  folder when done.
- `<out.json>` receives every reading. It must lie outside the repository, the skill folder and
  the scratch folder. An output inside the scratch folder could be deleted by a later run, or
  make the folder look foreign to it. An output that exists and is not a regular file (a
  folder, a pipe) is refused. A link is followed first, and every check applies to where it
  points. A folder above the output that does not exist yet is made at the end of the run.
- The scratch folder and the output must also lie outside the repository's git folder and its
  common git folder. For a work tree made by `git worktree add`, or a repository with a separate
  git folder, those folders are not under `<repo>`, and an output there would overwrite a file
  of the repository.
- No scratch folder and no output lies under a folder named `.git` (letter case ignored), whose
  ever it is. A submodule's git folder lies inside its parent's, so the rule above alone would
  not protect the parent.
- A scratch folder or an output that cannot be reached or written is refused: a path that runs
  through a file or through a loop of links, a folder that cannot be passed through, an output
  that is write-protected, or a write-protected folder where the path would be made (the
  nearest existing folder above it). The message names no path.
- The same holds later in the run. A scratch folder that cannot be made, or an output that
  cannot be written when the run ends, is refused then. When it is the output, the scratch
  folder is kept, so the run can be repeated with another output.
- Folders are compared by identity, not by how their paths are spelled. A path lies inside a
  folder when the path, or one of its existing ancestors, is the same folder on disk. So on a
  file system that ignores letter case, a path that names the repository in another case is
  still the repository. When a folder does not exist yet, its nearest existing ancestor is
  compared by identity, and the names below it are compared with letter case ignored.
- `<pr>` is a pull request number. Give one or more. The order sets the redacted names.

## What it reads

- The pull request data: number, title, body, head commit, branch name, merge commit and merge
  date. By default it comes from `gh pr view`. `--pr-data FILE` takes a JSON file with the same
  fields instead, a list of objects or one object, so that no network is needed.
- The ticket id: the `ticket` named on the body's first line. Without one, an id in the title or
  the branch name that a ticket file (`<id>--<name>.md`) or a plan folder names.
- The plan folder: the brief the body's first line names. Without one, a folder holding a
  `plan.md` whose name holds the ticket id; one under `docs/plans/` comes first. The folder is
  found anew at each commit read: the merge, the head and the freeze commit. A plan folder that
  moved between two of them is still found at each.
- File paths are listed with `git ls-tree -z`, so a name with a non-ASCII letter is found as it
  is written.
- A body whose first line says `trivial note` is a trivial note. It is read from the ticket file.
  A pull request with no plan folder and a ticket file is read as a trivial note too.
- The freeze commit: the first commit id on the body's first line.
- Each copy holds every file of the plan folder, or the ticket file, written from the commit's
  own contents. The plan folder holds `decisions.md` beside the brief, so the checkers read it.
- Only regular files are copied. When the plan folder or the ticket file holds a link or a
  submodule at a commit, nothing is copied and the reading is `not read`. A checker therefore
  never follows a link to a file outside the record.

The script writes nothing into the repository it reads. It does not fetch into it either. When
the repository lacks a commit, the script clones the repository under the scratch folder and
fetches into that clone. It fetches the pull request's head ref and the missing commits from
`--gh-repo` on GitHub, else from the repository's `origin`.

## The three readings

Each record is read three ways, from scratch copies.

1. `merge`: `check_pr.py` with the plan folder at the merge commit. This reading decides. It is
   the record's verdict. Run-time rulings can land on the main line after the pull request head,
   so the head can lack rows the merge holds.
2. `head`: `check_pr.py` with the plan folder at the head of the pull request. It is shown beside
   the merge reading and decides nothing.
3. `freeze`: `freeze_check.py` with the plan folder at the freeze commit. When it prints `F10 not
   checked`, it runs again with `--ticket` and the ticket file at that commit.

Each reading uses the plan folder found at its own commit. A commit with no plan folder gives
the reading `not read`.

When the pull request data names no head commit (`headRefOid` empty, null or missing), the
`head` reading is `not read` with the reason "the pull request data names no head commit". The
merge and freeze readings still run.

A trivial note is read the same three ways from the ticket file, with `--written-under X.Y`.

## The format version of a trivial note

A ticket names no format version. The script passes the skill version in force at the merge,
as X.Y. It takes the first of these that gives one.

1. The changelog given by `--changelog`.
2. `CHANGELOG.md` two folders above the skill folder, when it exists.
3. `.claude-plugin/plugin.json` at the merge commit.

A changelog gives the latest release dated on or before the merge date. A release heading holds
a version and a date: `## [0.11.1] - 2026-12-01`. When no source gives a version, the note is
read as current, with no `--written-under`. The output says which source was used.

A brief names its own format in its header. The script passes nothing for a brief.

## The second pass

The second pass runs the `check_pr.py` rules that need the repository. It clones the repository
under the scratch folder and checks out each merge commit in turn. It then runs `check_pr.py` on
the record in that clone with `--repo`, `--head` (the pull request head), `--base` (the merge
commit's first parent) and `--merged` (the merge commit). Its reading is `repo`, reported beside
the first pass. `--no-second-pass` switches it off.

A plain clone holds only the branches. So after cloning, the script fetches every ref of the
repository into the clone under `refs/src/`, and every ref of the first pass's own clone under
`refs/fetched/`. `check_pr.py` reads `git log --all` there (P16), so it sees a commit that sits
only on a remote-tracking ref or on a ref the first pass fetched. These fetches write only into
the clone under the scratch folder.

A record with no head commit is not read by the second pass. Its `repo` reading is `not read`,
with the same reason as its head reading.

In that clone a link is checked out as a plain file that holds the name of its target. A record
whose merge reading was `not read` is not read here either. A pull request of kind `none` has no
record, and the second pass skips it.

## Limits

- A checker may run 600 seconds on one record. Past that the reading is `not read`.
- A commit id in the pull request data that is not 7 to 40 hexadecimal characters is refused, and
  so is a number that is not a number. A head or merge id that is not a string (a number, a list)
  is refused the same way. The pull request then has an `error` and no readings. An empty or
  missing head is no error: see the three readings.
- A title, a body, a merge date or a branch name that is not text gives the pull request an
  `error` and no readings.
- A file name that is not valid UTF-8 is not found. Such a plan folder or ticket file is not
  read.
- A trivial note's ticket file is chosen once, from the paths at the merge and at the head taken
  together. A ticket file renamed between those two commits may therefore give `not read` at one
  of them.

## Output

The JSON file holds one object per pull request, in the order given.

- `record`: `#<n>`. `pr`, `title`, `head`, `merge` (full commit ids), `merged` (the date).
- `kind`: `brief`, `trivial`, or `none` when no record was read.
- `ticket`, and `folder` for a brief or `ticket_file` for a trivial note. `folder` is the plan
  folder at the merge commit, or at the head when the merge commit has none.
- `freeze`: the freeze commit.
- `written_under` and `version_source`, for a trivial note.
- `verdict`: the merge reading's verdict. `decided_by`: `merge`.
- `readings`: `merge`, `head`, `freeze` and `repo`. Each holds `verdict`, `fails` (the number of
  `FAIL` lines), `exit`, `command`, `out` (every line the checker printed) and `err`. A freeze
  reading run with `--ticket` holds `ticket: true`. A reading that could not run holds the
  verdict `not read` and a `why`.
- `error`: why a pull request has no readings (not merged, no data, a commit id that is no
  commit id, a number that is no number, a title, body, merge date or branch name that is no
  text, a commit that cannot be fetched, no record found).

A verdict is `PASS`, the rule ids of the `FAIL` lines in order (`P4, M1`), `UNUSABLE` (exit 2),
`CRASH` (exit 3) or `not read`.

The table prints one row per record: the record, its kind, its ticket, its format version, then
each reading's verdict with its count of `FAIL` lines.

## The redacted form

`--redact repo-<n>` is for a repository whose records may not be named. Each record is then
named `repo-<n>#<k>`, where k is its position in the list given. The JSON file and the table
hold only that name, the kind, the verdict of each reading as rule ids, and the counts. They hold
no title, ticket, folder, commit, path or checker line. Nothing is printed to stderr but a fatal
error, and that names no record.

## Exit codes

- 0: the replay ran. The verdicts are in the output, whatever they are.
- 2: unusable input. A missing argument, an unknown option, an option without its value, a
  `--redact` value that is not `repo-<n>`, a pull request that is not a number, a folder that
  is not a repository or not the top folder of its work tree, a bare repository, a skill folder
  without the checkers, a scratch folder or output inside the repository, its git folder or
  common git folder, or the skill folder, an output inside the scratch folder, an output that
  exists and is not a regular file, a scratch folder that exists and is not a folder, a scratch
  folder or output under a folder named `.git`, a scratch folder or output that cannot be
  reached or written, a repository, its git folder or common git folder, or a skill folder
  inside the scratch folder, a scratch folder that holds other files and no `.replay_checkers`,
  a `.replay_checkers` that is not the script's own, a link or a file named `work`, `fetched`
  or `rec<k>` in the scratch folder, or pull request data that cannot be read. The script
  checks the folders before it writes or deletes anything. Five refusals can come later: the
  scratch folder cannot be made, the pull request data cannot be read (the scratch folder and
  its marker are written by then), the repository cannot be cloned into the scratch folder, its
  refs cannot be fetched into that clone, or the output cannot be written at the end.
- 3: the script itself crashed. A `CRASH` line says so. It is no reading of any record.
