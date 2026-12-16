"""Red/green cases for freeze_check.py and check_pr.py — synthetic, food-themed fixtures.

    python3 -m unittest test_checks        (from this folder)

Every check has a good fixture it passes and a bad one it fails on; the lane cells are built
from the lanes.md beside the scripts, so the fixtures follow that file.
"""
import contextlib
import importlib.util
import io
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent


def load(name):
    spec = importlib.util.spec_from_file_location(name, HERE / f"{name}.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


fc = load("freeze_check")
cp = load("check_pr")

GIT_ENV = dict(os.environ, GIT_AUTHOR_NAME="cook", GIT_AUTHOR_EMAIL="cook@example.org",
               GIT_COMMITTER_NAME="cook", GIT_COMMITTER_EMAIL="cook@example.org",
               GIT_CONFIG_GLOBAL=os.devnull, GIT_CONFIG_NOSYSTEM="1")


def git(repo, *args):
    return subprocess.run(["git", "-C", str(repo), *args], check=True, capture_output=True,
                          text=True, env=GIT_ENV).stdout.strip()


def lane_cell(lane, ids):
    """lanes.md's cell for a lane, `*(template text)*` dropped, each `<…>` filled in turn."""
    for l in (HERE / "lanes.md").read_text(encoding="utf-8").splitlines():
        c = fc.split_row(l) if l.lstrip().startswith("|") else []
        if c and c[0].startswith(lane):
            text = c[2].replace("*(template text)*", "").strip()
            for i in ids:
                text = re.sub(r"<[^>]+>", i, text, count=1)
            return text
    raise AssertionError(f"lanes.md has no {lane} row")


A3_CELL = lane_cell("3a", ["A2", "A1"])
B3_CELL = lane_cell("3b", [])

GOOD_BRIEF = f"""# soup-1 — the soup pot stays on the stove

Ticket `soup-1` · authority: the ticket's ruling Q1 (lid first) · planned 2026-10-18 at base \
`BASESHA chore: base` · proposed branch `soup-1` in `.worktrees/soup-1`, PR + rebase-merge. \
Lessons read:

- 3 (bread) a crust test read the oven twice → matches §4.
- 4 (bread) a timer test ran once → no: no timer here.
- 5 (retro r2) one kitchen, two cooks → matches the run.

## 1. What

The pot boils over (`pot.py:3`).

## 2. The design

The lid closes when the water boils (2a).

**Sources**

| sentence (§ · label) | source | verbatim quote | re-read |
|---|---|---|---|
| 2a · water boils at 100 C | https://example.org/water | "boils at 100 C" | verified |
| 2a · steel holds heat | https://example.org/steel | "holds heat" | paraphrased (the page rounds) |

**Partition**

| kind | who writes it / how it reaches the line | executed case | reading |
|---|---|---|---|
| cold water | the cook | test 1 | stays in the pot |
| salted water | the cook | test 2 | stays in the pot |

**Attack readings** (§7 lines):

- A1 a full pot on high heat → the floor stays dry. Holds: test 1.
- A2 every stove kind → NOT RUN (no induction stove in the kitchen).

**What the planner saw:**

- the lid rattles at full boil; harmless.

## 3. Contract (frozen)

| file | owner | change |
|---|---|---|
| `pot.py` | orchestrator | 2a: the lid closes on every boil (A1) |

The lid is glass; it closes on any boil (enumerate: A2's stove kinds).

## 4. Tests

1. `test_the_lid_closes` — *red*: `assert lid.closed`.

## 5. Accept gate

- suite and lint per run steps 3–4
- **R1 the lid holds.** `python3 tools/gate_lid.py` reads `spill=`. Dataset: the stand-in pot. Settle: once. Dry run \
with the fix in: `spill=0`. FAIL reading (base): `spill=3`. Cannot run: `spill=` absent, read FAIL.

## 6. Worst impact

Soup on the floor. ⇒ adversarial lane (3a).

## 7. Lanes

| lane | files | done when |
|---|---|---|
| 3a adversarial | read-only, scratch dir | {A3_CELL} |
| 3b code review | read-only, scratch dir | {B3_CELL} |

Attack lines:

- A1 a full pot on high heat → oracle the floor's dryness
- A2 `enumerate: {{gas, induction, wood}}, source the shop list` → oracle a thermometer

Mutants for 3b:

- `mutant: the lid never closes → test 1 red`

## 8. Out of scope

- The oven: `soup-2`.

## 9. Amendments (append-only after `run`)

| id | date | whose ruling (`<the human>` · `default`) | section | was → now | why |
|---|---|---|---|---|---|
| A3 | 2026-10-18 | the human (R1 "go with reco") | §4 | — → `test_the_lid_survives_a_drop` dropped as a duplicate of `test_the_lid_closes_twice` | one reason to go red |
| D1 | 2026-10-18 | default | §2 2a | steel lid → glass lid | you can see the soup |

## Ending

- **E1 the lid is glass**: recommended, stood.

unruled: none
"""

LISTING = """3: - Lesson (bread): a crust test read the oven twice
4: - Lesson (bread): a timer test ran once
5: - Lesson (retro r2): one kitchen, two cooks
"""


def run_fc(text, listing=None, repo=None, patches=None, decisions=None):
    with tempfile.TemporaryDirectory() as d:
        p = Path(d) / "plan.md"
        p.write_text(text, encoding="utf-8")
        if decisions is not None:
            (Path(d) / "decisions.md").write_text(decisions, encoding="utf-8")
        for name, body in (patches or {}).items():
            (Path(d) / name).write_text(body, encoding="utf-8")
        with contextlib.redirect_stderr(io.StringIO()):
            return fc.check(fc.Brief(p), listing, repo)


def ids(fails, cid, kind="FAIL"):
    return [f for f in fails if f.startswith(f"{kind} {cid} ")]


class FreezeCheck(unittest.TestCase):
    def test_fields_prints_the_rule_fields_and_class_words(self):
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            self.assertEqual(fc.main(["--fields"]), 0)
        self.assertIn("a trace that the step ran", out.getvalue())
        self.assertIn("unchanged", out.getvalue())

    def assertRedGreen(self, cid, bad, good=GOOD_BRIEF, **kw):
        self.assertEqual(ids(run_fc(good, **kw), cid), [], f"{cid} not green on the good brief")
        self.assertTrue(ids(run_fc(bad, **kw), cid), f"{cid} not red on its bad brief")

    def test_good_brief_passes_everything(self):
        self.assertEqual(run_fc(GOOD_BRIEF, LISTING), [])

    def test_f1_a_missing_section(self):
        self.assertRedGreen("F1", GOOD_BRIEF.replace("## 8. Out of scope", "## Out of scope"))

    def test_f2_an_attack_line_with_no_reading(self):
        bad = GOOD_BRIEF.replace("Mutants for 3b:", "- A4 a dropped ladle → oracle the cook's ears"
                                 "\n\nMutants for 3b:")
        self.assertRedGreen("F2", bad)

    def test_f2_an_attack_line_with_no_id(self):
        bad = GOOD_BRIEF.replace("- A1 a full pot", "- a full pot")
        self.assertRedGreen("F2", bad)

    def test_f2_ids_in_parentheses_and_packed_readings(self):
        good = GOOD_BRIEF.replace("- A1 a full pot on high heat → oracle",
                                  "- `enumerate: pot sizes {small, large}` (A1) → oracle")
        good = good.replace("- A1 a full pot on high heat → the floor stays dry. Holds: test 1.",
                            "- 0a round one: A1 pot sizes → dry floor; A5 the spoon → fine.")
        self.assertEqual(ids(run_fc(good), "F2"), [])

    def test_f3_not_run_missing_from_the_3a_cell(self):
        self.assertRedGreen("F3", GOOD_BRIEF.replace(A3_CELL, lane_cell("3a", ["none", "A1"])))

    def test_f3_partition_not_run_needs_the_3a_cell_to_say_partition(self):
        bad = GOOD_BRIEF.replace("| salted water | the cook | test 2 | stays in the pot |",
                                 "| salted water | the cook | — | NOT RUN (no salt) |")
        good = bad.replace(A3_CELL, lane_cell("3a", ["A2 and the salted-water Partition row",
                                                     "A1"]))
        self.assertRedGreen("F3", bad, good)

    def test_f3_sources_not_run_needs_the_3a_cell_to_say_sources(self):
        bad = GOOD_BRIEF.replace("| paraphrased (the page rounds) |", "| NOT RUN (offline) |")
        good = bad.replace(A3_CELL, lane_cell("3a", ["A2 and the Sources row marked NOT RUN",
                                                     "A1"]))
        self.assertRedGreen("F3", bad, good)

    def test_f3_no_3a_cell(self):
        bad = GOOD_BRIEF.replace(f"| 3a adversarial | read-only, scratch dir | {A3_CELL} |\n", "")
        self.assertRedGreen("F3", bad)

    def test_f4_a_sources_row_outside_the_states(self):
        self.assertRedGreen("F4", GOOD_BRIEF.replace("| paraphrased (the page rounds) |",
                                                     "| research lane |"))

    def test_f5_a_partition_row_with_no_reading(self):
        self.assertRedGreen("F5", GOOD_BRIEF.replace("| test 2 | stays in the pot |",
                                                     "| test 2 |  |"))

    def test_f6_a_clause_dropped_from_a_lane_cell(self):
        clause = "the hostile corpus"
        self.assertIn(clause, A3_CELL)
        self.assertRedGreen("F6", GOOD_BRIEF.replace(A3_CELL, A3_CELL.replace(clause, "")))

    def test_f6_added_words_between_clauses_pass(self):
        good = GOOD_BRIEF.replace(B3_CELL, B3_CELL + "; output under `reports/3b/`")
        self.assertEqual(ids(run_fc(good), "F6"), [])

    def test_f7_a_contract_class_word_with_no_id(self):
        self.assertRedGreen("F7", GOOD_BRIEF.replace("2a: the lid closes on every boil (A1)",
                                                     "2a: the lid closes on every boil"))

    def test_f7_python_none_and_code_spans_are_not_class_words(self):
        patch = PATCH_HEAD + '+def lid():\n+    """The lid, or None. Calls `any(x)`."""\n'
        self.assertEqual(ids(run_fc(GOOD_BRIEF, patches={"sketch.patch": patch}), "F7"), [])

    def test_f7a_an_added_comment_in_a_patch(self):
        good = PATCH_HEAD + "+x = 1\n+# the lid never leaks (A1)\n"
        bad = PATCH_HEAD + "+x = 1\n+# the lid never leaks\n"
        self.assertEqual(ids(run_fc(GOOD_BRIEF, patches={"sketch.patch": good}), "F7", "WARN"), [])
        out = run_fc(GOOD_BRIEF, patches={"sketch.patch": bad})
        self.assertTrue(ids(out, "F7", "WARN"))
        self.assertEqual(ids(out, "F7"), [], "an added code comment warns, never fails")

    def test_f7b_a_docstring_line_only_the_repo_read_sees(self):
        with tempfile.TemporaryDirectory() as d:
            repo = Path(d) / "repo"
            repo.mkdir()
            git(repo, "init", "-q")
            (repo / "pot.py").write_text(BASE_POT, encoding="utf-8")
            git(repo, "add", "pot.py")
            git(repo, "commit", "-q", "-m", "base")
            sha = git(repo, "rev-parse", "--short", "HEAD")
            brief = GOOD_BRIEF.replace("BASESHA", sha)
            patches = {"sketch.patch": MID_DOC_PATCH}
            heuristic = ids(run_fc(brief, patches=patches), "F7", "WARN")
            precise = ids(run_fc(brief, patches=patches, repo=repo), "F7", "WARN")
        self.assertEqual(heuristic, [], "the hunk-local heuristic cannot see the docstring")
        self.assertTrue(precise and "never rattles" in precise[0])

    def test_f8_a_rule_missing_its_settle_clause(self):
        bad = GOOD_BRIEF.replace("Settle: once. ", "")
        fails = run_fc(bad)
        self.assertTrue(ids(fails, "F8"))
        self.assertTrue(any(fc.RULE_FIELDS in f for f in fails), "field list not printed")
        self.assertEqual(ids(run_fc(GOOD_BRIEF), "F8"), [])

    def test_f8_a_rule_missing_its_cannot_run_reading(self):
        self.assertRedGreen("F8", GOOD_BRIEF.replace(" Cannot run: `spill=` absent, read FAIL.", ""))

    def test_f8_a_rule_read_on_sub_items(self):
        one_line = ("- **R1 the lid holds.** `python3 tools/gate_lid.py` reads `spill=`. Dataset: "
                    "the stand-in pot. Settle: once. Dry run with the fix in: `spill=0`. FAIL "
                    "reading (base): `spill=3`. Cannot run: `spill=` absent, read FAIL.")
        head = "- **R1 the lid holds.** `python3 tools/gate_lid.py` reads `spill=`.\n"
        subs = ("  - **Runs:** once.\n  - Dry run: `spill=0`.\n  - FAIL reading: `spill=3`.\n"
                "  - Dataset: the stand-in pot.\n  - Cannot run: `spill=` absent, read FAIL.")
        good = GOOD_BRIEF.replace(one_line, head + subs)
        self.assertNotEqual(good, GOOD_BRIEF, "the fixture must differ from the good brief")
        self.assertEqual(ids(run_fc(good), "F8"), [])
        # the sub-items are what carry the fields: without them the rule fails
        self.assertTrue(ids(run_fc(GOOD_BRIEF.replace(one_line, head.rstrip("\n"))), "F8"))

    def test_f9_a_lesson_tag_listed_fewer_times(self):
        bad = GOOD_BRIEF.replace("- 4 (bread) a timer test ran once → no: no timer here.\n", "")
        self.assertRedGreen("F9", bad, listing=LISTING)

    def test_f9_counts_times_marks_and_the_last_word_of_a_tag(self):
        good = GOOD_BRIEF.replace(
            "- 3 (bread) a crust test read the oven twice → matches §4.\n"
            "- 4 (bread) a timer test ran once → no: no timer here.\n"
            "- 5 (retro r2) one kitchen, two cooks → matches the run.\n",
            "- bread ×2: both match §4.\n- r2 (one kitchen) matches the run.\n")
        self.assertEqual(ids(run_fc(good, LISTING), "F9"), [])

    def test_f9_an_empty_listing_fails_unless_the_header_reads_none(self):
        # round 10, D6 (skills-q6f1): a 0-line listing reads FAIL naming the input, not PASS; a
        # fresh retro marker's empty listing passes when the header says `Lessons read: none`
        fails = ids(run_fc(GOOD_BRIEF, ""), "F9")
        self.assertTrue(fails and "--listing" in fails[0] and "empty" in fails[0], fails)
        lessons = GOOD_BRIEF.split("Lessons read:")[1].split("## 1.")[0]
        none = GOOD_BRIEF.replace("Lessons read:" + lessons, "Lessons read: none.\n\n")
        self.assertNotEqual(none, GOOD_BRIEF)
        self.assertEqual(ids(run_fc(none, ""), "F9"), [])

    def test_exit_codes(self):
        with tempfile.TemporaryDirectory() as d:
            good, bad = Path(d) / "good.md", Path(d) / "bad.md"
            good.write_text(GOOD_BRIEF, encoding="utf-8")
            bad.write_text(GOOD_BRIEF.replace("## 8. Out of scope", "## Out"), encoding="utf-8")
            with contextlib.redirect_stdout(io.StringIO()) as out:
                self.assertEqual(fc.main([str(good)]), 0)
                self.assertEqual(fc.main([str(bad)]), 1)
                self.assertEqual(fc.main([str(Path(d) / "missing.md")]), 2)
            self.assertIn("PASS", out.getvalue())


PATCH_HEAD = "diff --git a/pot.py b/pot.py\n--- a/pot.py\n+++ b/pot.py\n@@ -0,0 +1,2 @@\n"
BASE_POT = 'def boil():\n    """Boil the soup.\n\n    The pot is steel.\n    """\n    return 1\n'
MID_DOC_PATCH = ("diff --git a/pot.py b/pot.py\n--- a/pot.py\n+++ b/pot.py\n"
                 "@@ -4,2 +4,3 @@\n     The pot is steel.\n+    The lid never rattles.\n"
                 '     """\n')

GOOD_BODY = f"""Plan ending: [brief commit abc1234](https://example.org/c/abc1234) · ticket `soup-1`

## What

The lid closes when the soup boils.

## Verification

| reading | command | result |
|---|---|---|
| suite | `python3 -m pytest` | 12 passed |
| §5 R1 the lid holds | `python3 tools/gate_lid.py` | PASS |

Readings taken on head 5d6e7f8.

## Unreviewed since the last lane

```
$ git log REVIEWED..HEAD -- src
```
empty

## Decisions

{cp.DECISIONS_KEY}

| decision | label | what was done | why |
|---|---|---|---|
| Plan Q1: the lid first | RULING | lid before the timer | a timer cannot stop a spill |
| A3: one duplicate test dropped | RULING | dropped | one reason to go red |
| D1: a glass lid | DEFAULT | shipped (§9 D1) | the cook sees the soup |
| E1: the lid is glass | DEFAULT | accepted | as recommended |

## Findings

{cp.FINDINGS_KEY}

| finding | label | what was done | why |
|---|---|---|---|
| (review) the lid rattles | DECLINE | — | `style`: a sound; before `2 dB` · after `2 dB` |
| (plan) `handle.py:-` the handle burns | TICKET | `soup-3` | outside the pot |

## Follow-up

- `soup-3` — the handle
"""


def run_cp(body, plan=GOOD_BRIEF, **kw):
    return cp.check(plan, body, **kw)


class CheckPr(unittest.TestCase):
    def assertRedGreen(self, cid, bad, good=GOOD_BODY, **kw):
        self.assertEqual(ids(run_cp(good, **kw), cid), [], f"{cid} not green on the good body")
        self.assertTrue(ids(run_cp(bad, **kw), cid), f"{cid} not red on its bad body")

    def test_good_body_passes(self):
        self.assertEqual(run_cp(GOOD_BODY), [])

    def test_skeleton_holds_the_keys_and_the_order(self):
        with contextlib.redirect_stdout(io.StringIO()) as out:
            self.assertEqual(cp.main(["--skeleton"]), 0)
        sk = out.getvalue()
        self.assertIn(cp.DECISIONS_KEY, sk)
        self.assertIn(cp.FINDINGS_KEY, sk)
        heads = re.findall(r"^## (.+)$", sk, re.M)
        self.assertEqual(heads, cp.SECTIONS)
        self.assertIn("**RULING:** the ticket owner decided before the work went on. **DEFAULT:** "
                      "recommended and shown to the ticket owner, and it stood because they "
                      "didn't strike it.", sk)
        self.assertIn("**APPLY:** fixed in this PR. **DECLINE:** looked at and deliberately not "
                      "acted on, with the reason. **TICKET:** real, but tracked in its own ticket. "
                      "Every finding has a row, ruled ones too, tagged (plan) or (review).", sk)

    def test_p1_missing_and_reordered_sections(self):
        self.assertRedGreen("P1", GOOD_BODY.replace("## Unreviewed since the last lane", "## Notes"))
        a, b = GOOD_BODY.split("## Verification")
        swapped = a.replace("## What", "## Verification") + "## What" + b
        self.assertTrue(ids(run_cp(swapped), "P1"))

    def test_p1_first_line_must_link_the_plan(self):
        self.assertRedGreen("P1", "Soup!\n" + GOOD_BODY.split("\n", 1)[1])

    def test_p2_header_key_and_bullets(self):
        self.assertRedGreen("P2", GOOD_BODY.replace("| decision | label | what was done | why |",
                                                    "| decision | label | why |"))
        self.assertRedGreen("P2", GOOD_BODY.replace("they didn't strike it.", "nobody minded."))
        bullets = GOOD_BODY.replace(
            "| finding | label | what was done | why |\n|---|---|---|---|\n"
            "| (review) the lid rattles | DECLINE | — | `style`: a sound; "
            "before `2 dB` · after `2 dB` |\n"
            "| (plan) `handle.py:-` the handle burns | TICKET | `soup-3` | outside the pot |\n",
            "- Corrected (plan): the handle burns.\n")
        self.assertRedGreen("P2", bullets)
        self.assertTrue(ids(run_cp(bullets), "P3"), "a bullet opening with no label")

    def test_p3_labels_and_decline_reasons(self):
        self.assertRedGreen("P3", GOOD_BODY.replace("| DEFAULT | accepted |", "| AGREED | accepted |"))
        self.assertRedGreen("P3", GOOD_BODY.replace("`style`: a sound;", "a sound;"))
        self.assertRedGreen("P3", GOOD_BODY.replace("`style`: a sound;",
                                                    "`style`, and `unreachable` too"))

    def test_p4_a_decision_the_brief_does_not_record(self):
        self.assertRedGreen("P4", GOOD_BODY.replace("| D1: a glass lid | DEFAULT | shipped (§9 D1)",
                                                    "| D7: a glass lid | DEFAULT | shipped"))
        self.assertRedGreen("P4", GOOD_BODY.replace("| D1: a glass lid | DEFAULT | shipped (§9 D1)",
                                                    "| A glass lid | DEFAULT | shipped"))

    def test_p4_a_run_ruling_named_by_its_ruling_id(self):
        body = GOOD_BODY.replace("| E1: the lid is glass | DEFAULT | accepted | as recommended |",
                                 "| Review R1: drop the duplicate | RULING | dropped | one reason |")
        self.assertEqual(ids(run_cp(body), "P4"), [])

    def test_ids_in_reads_wave_prefixed_ids(self):
        self.assertEqual(cp.ids_in("W0-R1 the base, W3-D12 a test, W3-n1 a note"), {"W0-R1", "W3-D12", "W3-n1"})
        self.assertEqual(cp.ids_in("R5, D1, W0 and Q2a"), {"R5", "D1", "W0", "Q2a"})
        self.assertEqual(cp.ids_in("D1–D3"), {"D1", "D2", "D3"})

    def test_p4_a_decision_named_by_a_wave_prefixed_id(self):
        plan = GOOD_BRIEF.replace("| D1 | 2026-10-18 | default |", "| W3-D1 | 2026-10-18 | default |")
        body = GOOD_BODY.replace("| D1: a glass lid | DEFAULT | shipped (§9 D1)", "| W3-D1: a glass lid | DEFAULT | shipped (§9 W3-D1)")
        self.assertNotEqual(plan, GOOD_BRIEF)
        self.assertNotEqual(body, GOOD_BODY)
        self.assertEqual(ids(run_cp(body, plan), "P4"), [])
        self.assertTrue(ids(run_cp(body.replace("W3-D1", "W3-D7"), plan), "P4"), "an unrecorded wave id is still red")

    def test_p5_missing_output_and_a_rerun_that_differs(self):
        self.assertRedGreen("P5", GOOD_BODY.replace("```\nempty\n", "```\n"))
        with tempfile.TemporaryDirectory() as d:
            repo = Path(d)
            git(repo, "init", "-q")
            (repo / "src").mkdir()
            (repo / "src" / "pot.py").write_text("x = 1\n")
            git(repo, "add", "-A")
            git(repo, "commit", "-q", "-m", "reviewed")
            reviewed = git(repo, "rev-parse", "--short", "HEAD")
            body = GOOD_BODY.replace("REVIEWED", reviewed)
            self.assertEqual(ids(run_cp(body, repo=repo), "P5"), [])
            (repo / "src" / "pot.py").write_text("x = 2\n")
            git(repo, "commit", "-qam", "unreviewed salt")
            self.assertTrue(ids(run_cp(body, repo=repo), "P5"), "a re-run listing a commit")
            new = git(repo, "log", "--oneline", f"{reviewed}..HEAD", "--", "src")
            pasted = body.replace("```\nempty\n", f"{new}\n```\n").replace(
                "$ git log", "$ git log --oneline")
            self.assertEqual(ids(run_cp(pasted, repo=repo), "P5"), [])
            short = body.replace("```\nempty\n", f"{new}\n```\n")  # short listing, full command
            self.assertEqual(ids(run_cp(short, repo=repo), "P5"), [])
            target = repo / "written-by-git.txt"
            unsafe = body.replace("$ git log", f"$ git log --output={target}")
            refused = ids(run_cp(unsafe, repo=repo), "P5")
            self.assertTrue(refused and "refused to re-run" in refused[0], refused)
            self.assertFalse(target.exists(), "an unsafe option was run")

    def test_p6_a_test_gone_after_the_tests_commit(self):
        with tempfile.TemporaryDirectory() as d:
            repo = Path(d)
            git(repo, "init", "-q")
            (repo / "tests").mkdir()
            f = repo / "tests" / "test_pot.py"
            f.write_text("def test_the_lid_closes():\n    pass\n\n"
                         "def test_the_lid_closes_twice():\n    pass\n")
            git(repo, "add", "-A")
            git(repo, "commit", "-q", "-m", "tests")
            tests = git(repo, "rev-parse", "HEAD")
            f.write_text("def test_the_lid_closes():\n    pass\n")
            git(repo, "commit", "-qam", "drop one")
            body = GOOD_BODY.replace("REVIEWED", tests)
            named = run_cp(body, repo=repo, tests_commit=tests)
            unnamed = run_cp(body, plan=GOOD_BRIEF.replace(
                "`test_the_lid_closes_twice`", "the other one"), repo=repo, tests_commit=tests)
        self.assertEqual(ids(named, "P6"), [])
        self.assertTrue(ids(unnamed, "P6"))

    def test_exit_codes(self):
        with tempfile.TemporaryDirectory() as d:
            plan, body = Path(d) / "plan.md", Path(d) / "body.md"
            plan.write_text(GOOD_BRIEF)
            body.write_text(GOOD_BODY)
            with contextlib.redirect_stdout(io.StringIO()):
                self.assertEqual(cp.main([str(plan), str(body)]), 0)
                body.write_text(GOOD_BODY.replace("| DEFAULT | accepted |", "| OK | accepted |"))
                self.assertEqual(cp.main([str(plan), str(body)]), 1)
                self.assertEqual(cp.main([str(plan), str(Path(d) / "none.md")]), 2)


# ---- round 9: the id grammar (R4), trivial mode (R2), unruled ids (R3), the decisions mirror
# (R12), base SHAs (R14), asks (R9), the plain blockquote (R15), the skeleton (R10) ----------

MINTED = ["Q1", "D5", "RB1", "RV1a", "A-B3", "RR1-a", "W1-b", "W0-R1", "W3-D12", "W3-n1", "R1-Q1",
          "R-1", "R-A", "D-3", "W3r2-D1", "W1-1", "PD1"]


class IdGrammar(unittest.TestCase):
    def test_the_docstring_writes_every_minted_form(self):
        doc = cp.__doc__.split("Id grammar")[1]
        for form in MINTED + ["RB"]:
            with self.subTest(form=form):
                self.assertRegex(doc, r"(?<![\w-])" + re.escape(form) + r"(?![\w-])")

    def test_each_minted_form_reads_as_one_id(self):
        for form in MINTED:
            with self.subTest(form=form):
                self.assertEqual(cp.ids_in(f"the row {form}, then a word"), {form})
                self.assertEqual(cp.slot_id(f"**{form}**"), form)

    def test_a_bare_letters_id_reads_in_a_slot_only(self):
        self.assertEqual(cp.slot_id("RB"), "RB")
        self.assertEqual(cp.ids_in("RB said so"), set())
        plan = GOOD_BRIEF.replace("| D1 | 2026-10-18 | default |", "| RB | 2026-10-18 | default |")
        body = GOOD_BODY.replace("| D1: a glass lid | DEFAULT | shipped (§9 D1)",
                                 "| **RB** a glass lid | DEFAULT | shipped")
        self.assertEqual(ids(run_cp(body, plan), "P4"), [])

    def test_words_and_tracker_keys_are_not_ids(self):
        for text in ("ABC-1234", "XYZ-12", "AB-12", "the PR is OK", "plain words", "UTF-8"):
            with self.subTest(text=text):
                self.assertEqual(cp.ids_in(text), set())
                self.assertIsNone(cp.slot_id("ABC-1234"))

    def test_a_two_letter_lowercase_tail_is_no_id(self):
        self.assertEqual(cp.ids_in("RR1-ab"), set())
        self.assertIsNone(cp.slot_id("RR1-ab"))

    def test_ranges_expand_fully_and_never_yield_the_bare_tail(self):
        cases = {"Q1-Q4": ["Q1", "Q2", "Q3", "Q4"],
                 "D1–D7": [f"D{k}" for k in range(1, 8)],
                 "D1–7": [f"D{k}" for k in range(1, 8)],
                 "W3-D1..D3": ["W3-D1", "W3-D2", "W3-D3"],
                 "W9-R1–R6": [f"W9-R{k}" for k in range(1, 7)],
                 "W9-R1–W9-R3": ["W9-R1", "W9-R2", "W9-R3"],
                 "A1-A5": ["A1", "A2", "A3", "A4", "A5"]}
        for text, want in cases.items():
            with self.subTest(text=text):
                self.assertEqual(cp.ids_in(f"rows {text} ruled"), set(want))

    def test_a_digit_tail_after_a_hyphen_is_one_id(self):
        self.assertEqual(cp.ids_in("W1-1 and D1-7"), {"W1-1", "D1-7"})


class Uniqueness(unittest.TestCase):
    def test_p8_a_gate_id_that_is_also_a_ruling_id(self):
        plan = GOOD_BRIEF.replace("| A3 | 2026-10-18 |", "| R1 | 2026-10-18 |")
        self.assertNotEqual(plan, GOOD_BRIEF)
        self.assertEqual(ids(run_cp(GOOD_BODY), "P8"), [])
        self.assertTrue(ids(run_cp(GOOD_BODY, plan), "P8"))

    def test_p8_a_ruling_id_with_two_rows(self):
        plan = GOOD_BRIEF.replace("| A3 | 2026-10-18 |", "| D1 | 2026-10-18 |")
        self.assertTrue(ids(run_cp(GOOD_BODY, plan), "P8"))


# Trivial path fixtures: neutral content, one per PR-body shape on record.
TICKET = """---
# t-0001
title: the parser drops the last field
status: in-progress
---

The parser drops the last field of a line.

## Rulings (interview, 2026-01-02)

Owner, verbatim: "Go with (a)" — **Q1** (a): the parser keeps an empty last field.

## Plan (2026-01-01)

Trivial: an older note. Awaiting go.

unruled: U9 an older item — default no

## Plan (2026-01-03)

Trivial: `parser.py` `split_line` · the red check: `test_the_last_field_is_kept`, 1 failed on \
base `1a2b3c4` · worst case: a line keeps an empty field. Awaiting go.

> **What this is about:** the parser could also trim spaces; the note leaves that alone.

unruled: U1 trimming spaces — default not folded
"""

TRIVIAL_HEAD = ("Plan ending: [trivial note 1a2b3c4](https://example.org/c/1a2b3c4) · ticket "
                "`t-0001` · brief: none (triaged trivial)\n\n## What\n\nThe parser keeps the last "
                "field.\n\n## Verification\n\n| reading | command | result |\n|---|---|---|\n"
                "| red on the base | `python3 -m unittest` at base 1a2b3c4 | 1 failed |\n"
                "| suite against the base | `python3 -m unittest` at base 1a2b3c4 and head 5d6e7f8 "
                "| 40 passed, both |\n\n## Unreviewed since the last lane\n\n```\n"
                "$ git log --oneline 5d6e7f8..HEAD -- src\n```\nempty. On a trivial run the "
                "readings above stand in for the review wave.\n\n")
DECISIONS_DEFAULT = (f"## Decisions\n\n{cp.DECISIONS_KEY}\n\n| decision | label | what was done "
                     "| why |\n|---|---|---|---|\n| U1: trim spaces | DEFAULT | not folded | "
                     "beyond the ticket |\n\n")
FINDINGS = (f"## Findings\n\n{cp.FINDINGS_KEY}\n\n| finding | label | what was done | why |\n"
            "|---|---|---|---|\n| (plan) a tab also splits | APPLY | tested | same path |\n"
            "| (plan) `parser.py:-` a slow read | TICKET | `t-0002` | another file |\n\n")
FOLLOW = "## Follow-up\n\n- `t-0002` — the slow read\n"
TRIVIAL_SHAPES = {
    "default, findings, follow-up": TRIVIAL_HEAD + DECISIONS_DEFAULT + FINDINGS + FOLLOW,
    "default, one ticket finding, follow-up": TRIVIAL_HEAD + DECISIONS_DEFAULT + FINDINGS.replace(
        "| (plan) a tab also splits | APPLY | tested | same path |\n", "") + FOLLOW,
    "default only, follow-up": TRIVIAL_HEAD + DECISIONS_DEFAULT + FOLLOW,
    "ruling on the ticket, pasted commits": TRIVIAL_HEAD.replace(
        "```\nempty.", "5d6e7f8 fix: keep the last field\n1a2b3c4 test: the last field — red\n"
        "```\nempty —").replace("5d6e7f8..HEAD", "9f9f9f9..HEAD") + DECISIONS_DEFAULT.replace(
        "| U1: trim spaces | DEFAULT | not folded | beyond the ticket |",
        "| Q1 | RULING | an empty last field is kept | the owner's answer |") + FOLLOW,
}


class Trivial(unittest.TestCase):
    def test_each_trivial_body_shape_passes_against_its_ticket(self):
        for shape, body in TRIVIAL_SHAPES.items():
            with self.subTest(shape=shape):
                self.assertEqual(run_cp(body, TICKET), [])

    def test_a_body_without_follow_up_fails_p1_only(self):
        body = TRIVIAL_SHAPES["default only, follow-up"].replace(FOLLOW, "")
        fails = run_cp(body, TICKET)
        self.assertTrue(fails)
        self.assertEqual([f for f in fails if not f.startswith("FAIL P1 ")], [])

    def test_p4_reads_the_latest_plan_note_only(self):
        body = TRIVIAL_SHAPES["default only, follow-up"].replace("| U1: trim spaces |",
                                                                 "| U9: an older item |")
        self.assertTrue(ids(run_cp(body, TICKET), "P4"))

    def test_p4_an_unruled_line_with_no_id(self):
        ticket = TICKET.replace("unruled: U1 trimming spaces", "unruled: trimming spaces")
        body = TRIVIAL_SHAPES["default only, follow-up"]
        self.assertTrue(ids(run_cp(body, ticket), "P4"))

    def test_p4_a_default_needs_an_unruled_id_not_a_bold_one(self):
        body = TRIVIAL_SHAPES["default only, follow-up"].replace("| U1: trim spaces | DEFAULT",
                                                                 "| Q1: trim spaces | DEFAULT")
        self.assertTrue(ids(run_cp(body, TICKET), "P4"))

    def test_main_reads_a_ticket_and_prints_not_applicable(self):
        with tempfile.TemporaryDirectory() as d:
            t, b = Path(d) / "t-0001.md", Path(d) / "body.md"
            t.write_text(TICKET, encoding="utf-8")
            b.write_text(TRIVIAL_SHAPES["default, findings, follow-up"], encoding="utf-8")
            with contextlib.redirect_stdout(io.StringIO()) as out:
                self.assertEqual(cp.main([str(t), str(b)]), 0)
            self.assertIn("P6 not applicable (trivial)", out.getvalue())
            self.assertNotIn("UNUSABLE", out.getvalue())
            t.write_text(TICKET.split("## Plan")[0], encoding="utf-8")
            with contextlib.redirect_stdout(io.StringIO()) as out:
                self.assertEqual(cp.main([str(t), str(b)]), 2)


class UnruledOnTheBrief(unittest.TestCase):
    def test_p4_reads_an_unruled_id_of_the_brief(self):
        plan = GOOD_BRIEF.replace("unruled: none", "> **What this is about:** the spoon.\n\n"
                                                   "unruled: E2 the spoon — default wood")
        body = GOOD_BODY.replace("| E1: the lid is glass | DEFAULT | accepted | as recommended |",
                                 "| E2: a wooden spoon | DEFAULT | accepted | as recommended |")
        self.assertTrue(ids(run_cp(body), "P4"), "E2 is recorded nowhere in the good brief")
        self.assertEqual(ids(run_cp(body, plan), "P4"), [])


GOOD_DECISIONS = """\
2026-10-17 | Q1 RULING | A · lid first · reco A | the human: "lid first" · clause 10
2026-10-18 | A3 RULING | A · the duplicate test dropped · reco A | one reason to go red · clause 14
2026-10-18 | D1 DEFAULT | a glass lid | you can see the soup · risk low
"""


class DecisionsMirror(unittest.TestCase):
    def test_m1_a_mirror_that_matches(self):
        self.assertEqual(ids(run_cp(GOOD_BODY, decisions=GOOD_DECISIONS), "M1"), [])

    def test_m1_a_missing_line_a_kind_mismatch_an_extra_id_a_second_line(self):
        bad = {"missing": GOOD_DECISIONS.replace("2026-10-18 | D1 DEFAULT | a glass lid | you can "
                                                 "see the soup · risk low\n", ""),
               "kind": GOOD_DECISIONS.replace("D1 DEFAULT", "D1 RULING"),
               "extra": GOOD_DECISIONS + "2026-10-19 | X9 DEFAULT | a ladle | spare\n",
               "twice": GOOD_DECISIONS + "2026-10-19 | D1 DEFAULT | glass, again | twice\n",
               "two ids": GOOD_DECISIONS + "2026-10-19 | D1, D2 DEFAULT | both | as one\n",
               "old label": GOOD_DECISIONS.replace("D1 DEFAULT", "D1 (DEFAULT accepted)")}
        for case, text in bad.items():
            with self.subTest(case=case):
                self.assertTrue(ids(run_cp(GOOD_BODY, decisions=text), "M1"))

    def test_m1_an_unruled_id_is_a_default_line(self):
        plan = GOOD_BRIEF.replace("unruled: none", "> **What this is about:** the spoon.\n\n"
                                                   "unruled: E2 the spoon — default wood")
        self.assertTrue(ids(run_cp(GOOD_BODY, plan, decisions=GOOD_DECISIONS), "M1"))
        dec = GOOD_DECISIONS + ("2026-10-18 | E2 DEFAULT | a wooden spoon | as recommended · "
                                "risk low\n")
        body = GOOD_BODY.replace("| E1: the lid is glass |", "| E2: a wooden spoon | DEFAULT | "
                                 "accepted | as recommended |\n| E1: the lid is glass |")
        self.assertEqual(ids(run_cp(body, plan, decisions=dec), "M1"), [])

    def test_main_reads_the_decisions_file_beside_the_brief(self):
        with tempfile.TemporaryDirectory() as d:
            plan, body = Path(d) / "plan.md", Path(d) / "body.md"
            plan.write_text(GOOD_BRIEF, encoding="utf-8")
            body.write_text(GOOD_BODY, encoding="utf-8")
            (Path(d) / "decisions.md").write_text(GOOD_DECISIONS.replace("D1 DEFAULT",
                                                                         "D1 RULING"))
            with contextlib.redirect_stdout(io.StringIO()) as out:
                self.assertEqual(cp.main([str(plan), str(body)]), 1)
            self.assertIn("FAIL M1", out.getvalue())


class BaseSha(unittest.TestCase):
    def test_p7_a_base_reading_with_no_sha(self):
        good = GOOD_BODY.replace("| suite | `python3 -m pytest` | 12 passed |",
                                 "| suite against the base | `python3 -m pytest` at base 1a2b3c4 "
                                 "| 12 passed |")
        bad = good.replace(" at base 1a2b3c4", "").replace("12 passed", "same as base")
        self.assertRedGreen("P7", bad, good)

    def assertRedGreen(self, cid, bad, good):
        self.assertEqual(ids(run_cp(good), cid), [])
        self.assertTrue(ids(run_cp(bad), cid))


def ask_file(d, text, name="t-0001.md"):
    p = Path(d) / name
    p.write_text(text, encoding="utf-8")
    return str(p)


class FreezeUnruled(unittest.TestCase):
    def test_f10_an_unruled_line_needs_the_blockquote_above_it(self):
        good = GOOD_BRIEF.replace("unruled: none", "> **What this is about:** the spoon.\n\n"
                                                   "unruled: E2 the spoon — default wood")
        bad = GOOD_BRIEF.replace("unruled: none", "unruled: E2 the spoon — default wood")
        self.assertEqual(ids(run_fc(GOOD_BRIEF), "F10"), [])
        self.assertEqual(ids(run_fc(good), "F10"), [])
        self.assertTrue(ids(run_fc(bad), "F10"))

    def test_f10_an_unruled_line_with_no_id_or_two(self):
        for line in ("unruled: the spoon — default wood", "unruled: E2, E3 spoons — default wood"):
            with self.subTest(line=line):
                bad = GOOD_BRIEF.replace("unruled: none",
                                         "> **What this is about:** the spoon.\n\n" + line)
                self.assertTrue(ids(run_fc(bad), "F10"))

    def test_f10_on_a_ticket_reads_the_latest_plan_note(self):
        with tempfile.TemporaryDirectory() as d:
            t = Path(d) / "t-0001.md"
            t.write_text(TICKET, encoding="utf-8")
            with contextlib.redirect_stdout(io.StringIO()) as out:
                self.assertEqual(fc.main([str(t)]), 0)
            self.assertIn("not applicable (trivial)", out.getvalue())
            t.write_text(TICKET.replace("> **What this is about:** the parser could also trim "
                                        "spaces; the note leaves that alone.\n", ""))
            with contextlib.redirect_stdout(io.StringIO()) as out:
                self.assertEqual(fc.main([str(t)]), 1)
            self.assertIn("FAIL F10", out.getvalue())


class Skeleton(unittest.TestCase):
    def skeleton(self):
        with contextlib.redirect_stdout(io.StringIO()) as out:
            self.assertEqual(cp.main(["--skeleton"]), 0)
        return out.getvalue()

    def test_the_comments_carry_run_step_6(self):
        sk = norm_ws(self.skeleton())
        for phrase in ("No plan ending, no PR", "trivial", "brief's commit",
                       "`git log <last reviewed>..HEAD -- <source paths>`", "then `empty` or one "
                       "RULING row per entry", "A PR without this section is not opened",
                       "Every row reads without the ticket or the brief",
                       "an id defined elsewhere stands only beside a link to its record",
                       "taken on the PR head", "names the base commit's SHA"):
            with self.subTest(phrase=phrase):
                self.assertIn(phrase, sk)

    def test_comments_left_in_a_body_are_not_read(self):
        with tempfile.TemporaryDirectory() as d:
            repo = Path(d)
            git(repo, "init", "-q")
            git(repo, "commit", "-q", "--allow-empty", "-m", "reviewed")
            body = GOOD_BODY.replace("REVIEWED", git(repo, "rev-parse", "--short", "HEAD")).replace(
                "5d6e7f8", git(repo, "rev-parse", "HEAD"))
            self.assertEqual(run_cp(body, repo=repo), [])
            body = body.replace("## Unreviewed since the last lane\n", "## Unreviewed since the "
                                "last lane\n\n<!-- `git log <last reviewed>..HEAD` -->\n")
            self.assertEqual(run_cp(body, repo=repo), [])


def norm_ws(s):
    return " ".join(s.split())


class RetroWorkflow(unittest.TestCase):
    JS = HERE / "retro-workflow.js"

    def test_the_replay_step_runs_before_the_critics(self):
        js = self.JS.read_text(encoding="utf-8")
        self.assertIn("label: 'replay:checkers'", js)
        self.assertLess(js.index("label: 'replay:checkers'"),
                        js.index("label: 'argue:lean critic'"))

    def test_it_parses_as_an_async_function_body(self):
        node = shutil.which("node")
        if not node:
            self.skipTest("node not installed")
        r = subprocess.run([node, "-e", "const fs=require('fs');const AsyncFunction=Object."
                            "getPrototypeOf(async function(){}).constructor;new AsyncFunction(fs."
                            "readFileSync(process.argv[1],'utf8').replace(/^export const meta/m,"
                            "'const meta'))", str(self.JS)], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)


class ReplayRefusals(unittest.TestCase):
    """Each a shape the acceptance replay found refused although the method allowed it."""

    def test_p7_a_fenced_example_in_verification_is_not_a_reading(self):
        body = GOOD_BODY.replace("| suite | `python3 -m pytest` | 12 passed |\n",
                                 "| suite | `python3 -m pytest` | 12 passed |\n\nThe stand-in "
                                 "input:\n\n```\n- 2026-01-01 | W0 DEFAULT | base unchanged |\n"
                                 "```\n")
        self.assertEqual(ids(run_cp(body), "P7"), [])

    def test_p7_a_lane_reading_whose_command_names_a_base_build(self):
        body = GOOD_BODY.replace("| suite | `python3 -m pytest` | 12 passed |",
                                 "| suite | `python3 -m pytest` | 12 passed |\n| lane 3a "
                                 "adversarial | attacks on the gate (base / mutant builds) | "
                                 "12/12 |")
        self.assertEqual(ids(run_cp(body), "P7"), [])
        bad = body.replace("| 12/12 |", "| same as base |")
        self.assertTrue(ids(run_cp(bad), "P7"), "a result that reads against the base")

    def test_m1_a_heading_and_a_prose_line_are_not_entries(self):
        dec = ("# t-0001 decisions\n\n`<date> | <id> RULING|DEFAULT | <decision> | <why>`, one "
               "per line, mirroring §9.\n\n" + GOOD_DECISIONS)
        self.assertEqual(ids(run_cp(GOOD_BODY, decisions=dec), "M1"), [])
        bad = dec + "2026-10-19 | D1, D2 (DEFAULT accepted) | both | as one\n"
        self.assertTrue(ids(run_cp(GOOD_BODY, decisions=bad), "M1"), "a dated line is read")

    def test_m1_a_stop_row_is_not_a_decision(self):
        plan = GOOD_BRIEF.replace(
            "| D1 | 2026-10-18 | default |",
            "| W3-Q1 | 2026-10-18 | ruled in A3 | §2 | — | RULING stop, review round 1 |\n"
            "| W3-Q2 | 2026-10-18 | pending | §2 | — | RULING stop |\n"
            "| D1 | 2026-10-18 | default |")
        self.assertNotEqual(plan, GOOD_BRIEF)
        self.assertEqual(ids(run_cp(GOOD_BODY, plan, decisions=GOOD_DECISIONS), "M1"), [])


# ---- round 10: asks keyed and answered in one form (D1), the plan precedes the code (D2), the go
# never answers a RULING (D4), empty inputs (D6), ranges with markup (D7), known limits (D10),
# no bytecode (D12), plan-time decisions at the freeze (D14), the v0.8 replay (D19) ------------


def commit(repo, subject, when, files=None, allow_empty=False):
    for name, text in (files or {}).items():
        f = Path(repo) / name
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text(text, encoding="utf-8")
    env = dict(GIT_ENV, GIT_AUTHOR_DATE=when, GIT_COMMITTER_DATE=when)
    subprocess.run(["git", "-C", str(repo), "add", "-A"], check=True, env=env)
    subprocess.run(["git", "-C", str(repo), "commit", "-q", "-m", subject]
                   + (["--allow-empty"] if allow_empty else []), check=True, env=env)


def main_out(mod, argv):
    with contextlib.redirect_stdout(io.StringIO()) as out:
        code = mod.main(argv)
    return code, out.getvalue()


PLAN_ENDING_TICKET = TICKET.replace(
    "Awaiting go.\n\n> **What this is about:** the parser could also trim spaces;",
    "Awaiting go.\n\n## Ask 2026-01-03 · plan-ending\n\n> **What this is about:** the parser "
    "could also trim spaces;")


class PlanEndingAsk(unittest.TestCase):
    """The house rules now put the `unruled:` line in the plan-ending ask after `## Plan`."""

    def test_p4_and_f10_read_the_unruled_line_in_the_plan_ending_ask(self):
        self.assertNotEqual(PLAN_ENDING_TICKET, TICKET)
        self.assertEqual(run_cp(TRIVIAL_SHAPES["default only, follow-up"], PLAN_ENDING_TICKET), [])
        with tempfile.TemporaryDirectory() as d:
            code, out = main_out(fc, [ask_file(d, PLAN_ENDING_TICKET)])
            self.assertEqual(code, 0, out)
            code, out = main_out(fc, [ask_file(d, PLAN_ENDING_TICKET.replace(
                "unruled: U1 trimming spaces", "unruled: trimming spaces"))])
            self.assertEqual(code, 1, out)


class PlanBeforeCode(unittest.TestCase):
    def repo(self, d, with_plan):
        repo = Path(d) / "repo"
        repo.mkdir()
        git(repo, "init", "-q")
        git(repo, "symbolic-ref", "HEAD", "refs/heads/main")
        commit(repo, "docs: base", "2026-01-01T09:00:00", {"README.md": "the parser\n"})
        commit(repo, "chore(beans): t-0001 filed", "2026-01-01T09:01:00",
               {".beans/t-0001.md": TICKET.split("## Plan")[0]})
        if with_plan:
            commit(repo, "plan(t-0001): the last field — trivial", "2026-01-01T09:02:00",
                   {".beans/t-0001.md": TICKET})
        git(repo, "checkout", "-q", "-b", "work")
        commit(repo, "fix: the parser keeps the last field", "2026-01-01T09:05:00",
               {"src/parser.py": "def split_line(s):\n    return s.split(',')\n"})
        return repo

    def test_p9_a_code_commit_with_no_plan_commit_among_its_ancestors(self):
        body = TRIVIAL_SHAPES["default only, follow-up"]
        for with_plan in (False, True):
            for base in (["--base", "main"], []):
                with self.subTest(with_plan=with_plan, base=base), \
                        tempfile.TemporaryDirectory() as d:
                    repo = self.repo(d, with_plan)
                    t, b = ask_file(d, TICKET), ask_file(d, body, "body.md")
                    _code, out = main_out(cp, [t, b, "--repo", str(repo), "--head", "work", *base])
                    self.assertEqual("FAIL P9 " in out, not with_plan, out)

    def test_p9_a_docs_only_branch_is_not_applicable(self):
        with tempfile.TemporaryDirectory() as d:
            repo = self.repo(d, False)
            git(repo, "reset", "-q", "--hard", "main")
            commit(repo, "docs: a note", "2026-01-01T09:06:00", {"docs/note.md": "x\n"})
            notes = []
            fails = cp.check(TICKET, TRIVIAL_SHAPES["default only, follow-up"], repo=repo,
                             head="work", base="main", ticket="t-0001", notes=notes)
        self.assertEqual(ids(fails, "P9"), [])
        self.assertTrue([n for n in notes if n.startswith("P9 not applicable")], notes)


class RulingNotUnruled(unittest.TestCase):
    SPOON = "> **What this is about:** the spoon.\n\n"

    def test_f10_an_unruled_id_labelled_ruling(self):
        inline = GOOD_BRIEF.replace("unruled: none",
                                    self.SPOON + "unruled: Q2 the spoon — RULING, recommend wood")
        default = GOOD_BRIEF.replace("unruled: none",
                                     self.SPOON + "unruled: E2 the spoon — default wood")
        self.assertTrue(ids(run_fc(inline), "F10"), "labelled RULING on its own line")
        self.assertEqual(ids(run_fc(default, decisions=GOOD_DECISIONS + "2026-10-18 | E2 DEFAULT | "
                                    "wood | as recommended\n"), "F10"), [])
        self.assertTrue(ids(run_fc(default, decisions=GOOD_DECISIONS + "2026-10-18 | E2 RULING | "
                                   "wood | the human: \"wood\"\n"), "F10"), "decisions.md: RULING")
        ticket = TICKET.replace("## Plan (2026-01-01)", "## Ask 2026-01-01 · interview\n\n"
                                "> **What this is about:** spaces.\n\n**U1** trim spaces too? "
                                "RULING, recommend no.\n\n## Plan (2026-01-01)")
        with tempfile.TemporaryDirectory() as d:
            code, out = main_out(fc, [ask_file(d, ticket)])
        self.assertEqual(code, 1, out)
        self.assertIn("U1 is a RULING", out)

    def test_m1_a_ruling_answered_only_by_the_run_invocation(self):
        for why in ('owner: "/shawarma run soup-1"', "/shawarma run soup-1",
                    "the owner: `/shawarma run soup-1`"):
            with self.subTest(why=why):
                dec = GOOD_DECISIONS.replace("one reason to go red", why)
                self.assertTrue(ids(run_cp(GOOD_BODY, decisions=dec), "M1"))
        for why in ('owner: "/shawarma run soup-1" and "drop it"', "accepted by the go"):
            with self.subTest(why=why):
                dec = GOOD_DECISIONS.replace("one reason to go red", why)
                self.assertEqual(ids(run_cp(GOOD_BODY, decisions=dec), "M1"), [])
        dec = GOOD_DECISIONS.replace("you can see the soup", "accepted by the go (`/shawarma run "
                                     "soup-1`)")
        self.assertEqual(ids(run_cp(GOOD_BODY, decisions=dec), "M1"), [], "a DEFAULT may")


class EmptyInputs(unittest.TestCase):
    def test_p6_a_tests_commit_with_no_python_test_file_reads_not_run(self):
        with tempfile.TemporaryDirectory() as d:
            repo = Path(d)
            git(repo, "init", "-q")
            commit(repo, "test: the lid", "2026-01-01T09:00:00",
                   {"tests/pot.test.js": "test('lid', () => {})\n"})
            sha = git(repo, "rev-parse", "HEAD")
            notes = []
            fails = run_cp(GOOD_BODY.replace("REVIEWED", sha), repo=repo, tests_commit=sha,
                           notes=notes)
        self.assertEqual(ids(fails, "P6"), [])
        self.assertTrue([n for n in notes if n.startswith("P6 NOT RUN")], notes)


class RangesWithMarkup(unittest.TestCase):
    def test_markup_on_each_end_expands_fully(self):
        cases = {"**D1**–**D29**": [f"D{k}" for k in range(1, 30)],
                 "`D1`–`D3`": ["D1", "D2", "D3"],
                 "**D1**-**D3**": ["D1", "D2", "D3"],
                 "**D1** – **D3**": ["D1", "D2", "D3"],
                 "`W3-D1`..`D3`": ["W3-D1", "W3-D2", "W3-D3"],
                 "**D1–D29**": [f"D{k}" for k in range(1, 30)]}
        for text, want in cases.items():
            with self.subTest(text=text):
                self.assertEqual(cp.ids_in(f"rows {text} ruled"), set(want))

    def test_near_misses_stay_two_ids(self):
        cases = {"**D1**–D3": {"D1", "D3"}, "**D1**–**Q3**": {"D1", "Q3"},
                 "`D1`–**D3**": {"D1", "D3"}, "D1**–**D3": {"D1", "D3"},
                 "**D1**–`D3`": {"D1", "D3"}}
        for text, want in cases.items():
            with self.subTest(text=text):
                self.assertEqual(cp.ids_in(f"rows {text} ruled"), want)

    def test_m1_reads_a_bold_range_in_the_authority_clause(self):
        plan = GOOD_BRIEF.replace("authority: the ticket's ruling Q1 (lid first)",
                                  "authority: the ticket's rulings **Q1**–**Q3**")
        dec = GOOD_DECISIONS + ("2026-10-17 | Q2 RULING | B · a deep pot · reco B · clause 10 | "
                                "the human: \"deep\"\n")
        self.assertNotEqual(plan, GOOD_BRIEF)
        self.assertEqual(ids(run_cp(GOOD_BODY, plan, decisions=dec), "M1"), [])


class KnownLimits(unittest.TestCase):
    def test_p10_a_known_limit_names_a_ticket(self):
        at = "## Verification"
        bad = {"heading": "## Known limit\n\nThe lid rattles at a full boil.\n\n",
               "line": "**Known limit:** the lid rattles at a full boil.\n\n"}
        good = {"heading": "## Known limit\n\nThe lid rattles at a full boil (`soup-4`).\n\n",
                "line": "**Known limit:** the lid rattles at a full boil, soup-4.\n\n",
                "issue": "Known limit: the lid rattles, #12.\n\n",
                "none": "No known limit.\n\n"}
        for case, text in bad.items():
            with self.subTest(bad=case):
                self.assertTrue(ids(run_cp(GOOD_BODY.replace(at, text + at)), "P10"))
        for case, text in good.items():
            with self.subTest(good=case):
                self.assertEqual(ids(run_cp(GOOD_BODY.replace(at, text + at)), "P10"), [])


class NoBytecode(unittest.TestCase):
    def test_running_the_checkers_writes_no_pycache(self):
        with tempfile.TemporaryDirectory() as d:
            for name in ("check_pr.py", "freeze_check.py", "lanes.md"):
                shutil.copy(HERE / name, d)
            env = {k: v for k, v in os.environ.items() if k != "PYTHONDONTWRITEBYTECODE"}
            r = subprocess.run([sys.executable, "freeze_check.py", "--fields"], cwd=d, env=env,
                               capture_output=True, text=True)
            self.assertEqual(r.returncode, 0, r.stderr)
            self.assertFalse((Path(d) / "__pycache__").exists(), list(Path(d).iterdir()))


class PlanTimeDecisionsAtTheFreeze(unittest.TestCase):
    def test_f11_a_decision_dated_before_the_freeze_with_no_brief_record(self):
        self.assertEqual(ids(run_fc(GOOD_BRIEF, decisions=GOOD_DECISIONS), "F11"), [])
        line = "| Q2 RULING | a deeper pot | the human: \"deeper\"\n"
        self.assertTrue(ids(run_fc(GOOD_BRIEF, decisions=GOOD_DECISIONS + "2026-10-18 " + line),
                            "F11"))
        self.assertEqual(ids(run_fc(GOOD_BRIEF, decisions=GOOD_DECISIONS + "2026-10-19 " + line),
                             "F11"), [], "a run-time line, after the freeze")


# The v0.8.0 replay (round 10, D19): each record was allowed by the method it was written under
# and is refused by v0.9's checks. The current method does not allow any of them (the id on
# `unruled:`, the strict decisions.md line, the base SHA per row, the blockquote above a question,
# answers outside the ask all came with v0.9.0), so the scope narrows: the record's format is read
# from the brief's header (`skill 0.8.0`) or `--written-under 0.8` (a ticket names none), the
# younger check prints `not applicable (pre-v0.9 format)`, and a current record still FAILs.
V08_TICKET = TICKET.replace("> **What this is about:** the parser could also trim spaces; the note "
                            "leaves that alone.\n\nunruled: U1 trimming spaces — default not "
                            "folded", "unruled: trimming spaces as well — default not folded")
V08_BRIEF = GOOD_BRIEF.replace("planned 2026-10-18 at base", "planned 2026-10-18 (a model; skill "
                               "0.8.0) at base")


class ReplayV08(unittest.TestCase):
    def files(self, d, ticket, body):
        return ask_file(d, ticket), ask_file(d, body, "body.md")

    def test_f10_a_trivial_note_with_an_id_less_unruled_line(self):
        self.assertNotEqual(V08_TICKET, TICKET)
        with tempfile.TemporaryDirectory() as d:
            t = ask_file(d, V08_TICKET)
            code, out = main_out(fc, [t, "--written-under", "0.8"])
            self.assertEqual(code, 0, out)
            self.assertIn("F10 not applicable (pre-v0.9 format)", out)
            self.assertEqual(main_out(fc, [t])[0], 1, "a current record still FAILs")

    def test_p4_a_trivial_default_row_with_no_id(self):
        body = TRIVIAL_SHAPES["default only, follow-up"].replace("| U1: trim spaces |",
                                                                 "| Trim spaces too |")
        with tempfile.TemporaryDirectory() as d:
            t, b = self.files(d, V08_TICKET, body)
            code, out = main_out(cp, [t, b, "--written-under", "0.8"])
            self.assertEqual(code, 0, out)
            self.assertIn("P4 not applicable (pre-v0.9 format)", out)
            self.assertIn("FAIL P4 ", main_out(cp, [t, b])[1])

    def test_p4_a_linter_code_in_an_id_less_row(self):
        row = "| Delete the E501 per-file ignore for the parser | DEFAULT | deleted | unused |"
        body = TRIVIAL_SHAPES["default only, follow-up"].replace(
            "| U1: trim spaces | DEFAULT | not folded | beyond the ticket |", row)
        with tempfile.TemporaryDirectory() as d:
            t, b = self.files(d, V08_TICKET, body)
            code, out = main_out(cp, [t, b, "--written-under", "0.8"])
            self.assertEqual(code, 0, out)
        control = body.replace(row, "| **U1** delete the E501 per-file ignore for the parser | "
                               "DEFAULT | deleted | unused |")
        self.assertEqual(ids(run_cp(control, TICKET), "P4"), [], "a bold lead id still reads")

    def test_m1_free_labels_in_a_v08_decisions_file(self):
        dec = ("2026-10-18 | D1 (constants) | a glass lid | as briefed\n"
               "2026-10-18 | A3, D1 (DEFAULT accepted) | both accepted | the go\n")
        notes = []
        self.assertEqual(ids(run_cp(GOOD_BODY, V08_BRIEF, decisions=dec, notes=notes), "M1"), [])
        self.assertIn("M1 not applicable (pre-v0.9 format)", notes)
        self.assertTrue(ids(run_cp(GOOD_BODY, decisions=dec), "M1"), "a current brief FAILs")
        self.assertEqual(ids(run_fc(V08_BRIEF, decisions=dec), "F11"), [])

    def test_p7_a_base_row_whose_sha_sits_in_the_row_above(self):
        body = GOOD_BODY.replace("| suite | `python3 -m pytest` | 12 passed |",
                                 "| suite against the base | `python3 -m pytest` on `5d6e7f8` and "
                                 "on base `1a2b3c4` | 12 passed |\n| lint against the base | "
                                 "`ruff check .` | the same 3 findings on head and base |")
        self.assertEqual(ids(run_cp(body, V08_BRIEF), "P7"), [])
        self.assertTrue(ids(run_cp(body), "P7"), "a current brief FAILs")



# ---- 0.10.2, script fixes between retros: a crash reads as a crash, a missing section is F1
# and nothing else breaks, an unbalanced quote is a P5 failure, F10 reads the ticket at the
# freeze, the replay prompt states the limits its check enforces, no proposer has a quota ------

def main_out_err(mod, argv):
    err = io.StringIO()
    with contextlib.redirect_stderr(err):
        code, out = main_out(mod, argv)
    return code, out, err.getvalue()


class MissingSections(unittest.TestCase):
    def test_f1_each_missing_section_fails_and_nothing_crashes(self):
        for n in range(1, 10):
            with self.subTest(section=n):
                bad = re.sub(rf"(?m)^## {n}\. ", "## ", GOOD_BRIEF, count=1)
                self.assertNotEqual(bad, GOOD_BRIEF)
                fails = run_fc(bad)  # §3, §5 and §7 raised a TypeError here
                self.assertTrue(any(f.startswith(f"FAIL F1 §{n}:") for f in fails), fails)


class Crashes(unittest.TestCase):
    """A checker that crashes prints no verdict and exits 3, never FAIL's exit code."""

    def boom(*_a, **_k):
        raise RuntimeError("the pot boiled over — and the lid flew")

    def test_a_crash_exits_3_with_no_verdict(self):
        from unittest import mock
        with tempfile.TemporaryDirectory() as d:
            plan, body = Path(d) / "plan.md", Path(d) / "body.md"
            plan.write_text(GOOD_BRIEF, encoding="utf-8")
            body.write_text(GOOD_BODY, encoding="utf-8")
            for mod, name, argv in ((fc, "check", [str(plan)]),
                                    (cp, "check", [str(plan), str(body)])):
                with self.subTest(script=mod.__name__, entry=name), \
                        mock.patch.object(mod, name, Crashes.boom):
                    code, out, err = main_out_err(mod, argv)
                    self.assertEqual(code, 3, out)
                    self.assertIn("CRASH", out)
                    self.assertIn("RuntimeError", out)
                    self.assertNotIn("PASS", out)
                    self.assertFalse([x for x in out.splitlines() if x.startswith("FAIL")], out)
                    self.assertIn("Traceback", err)
                    crash = [x for x in out.splitlines() if x.startswith("CRASH")]
                    self.assertTrue(crash and crash[0].isascii(), crash)

    def test_a_tool_or_file_that_cannot_be_opened_is_unusable_not_a_crash(self):
        from unittest import mock
        with tempfile.TemporaryDirectory() as d:
            plan = Path(d) / "plan.md"
            plan.write_text(GOOD_BRIEF, encoding="utf-8")
            with mock.patch.object(fc, "check", side_effect=FileNotFoundError(2, "no git")):
                code, out, _err = main_out_err(fc, [str(plan)])
        self.assertEqual(code, 2, out)
        self.assertTrue(out.startswith("UNUSABLE: FileNotFoundError"), out)

    def test_freeze_check_without_check_pr_beside_it_is_a_crash(self):
        with tempfile.TemporaryDirectory() as d:
            for name in ("freeze_check.py", "lanes.md"):
                shutil.copy(HERE / name, Path(d) / name)
            plan = Path(d) / "plan.md"
            plan.write_text(GOOD_BRIEF, encoding="utf-8")
            r = subprocess.run([sys.executable, "-B", str(Path(d) / "freeze_check.py"), str(plan)],
                               capture_output=True, text=True)
        self.assertEqual(r.returncode, 3, r.stdout + r.stderr)
        self.assertTrue(r.stdout.startswith("CRASH ") and r.stdout.isascii(), r.stdout)

    def test_output_survives_a_console_that_is_not_utf8(self):
        env = dict(os.environ, PYTHONIOENCODING="ascii")
        with tempfile.TemporaryDirectory() as d:
            ticket = ask_file(d, TICKET)  # trivial mode prints a line holding an en dash
            body = ask_file(d, TRIVIAL_SHAPES["default only, follow-up"].replace(
                "| U1: trim spaces |", "| U1: trim spaces — or not |"), "body.md")
            for script, argv in (("freeze_check.py", [ticket]),
                                 ("check_pr.py", [ticket, body])):
                with self.subTest(script=script):
                    r = subprocess.run([sys.executable, "-B", str(HERE / script), *argv],
                                       capture_output=True, text=True, env=env)
                    self.assertIn(r.returncode, (0, 1), r.stdout + r.stderr)
                    self.assertRegex(r.stdout, r"(?m)^(PASS|FAIL \(\d+\))$")
                    self.assertNotIn("Traceback", r.stderr)

    def test_the_docstrings_name_the_crash_exit_code(self):
        for mod in (fc, cp):
            self.assertRegex(norm_ws(mod.__doc__), r"3 when the checker itself crashes")


class UnbalancedQuote(unittest.TestCase):
    def test_p5_a_pasted_command_that_does_not_parse_fails_without_a_crash(self):
        with tempfile.TemporaryDirectory() as d:
            repo = Path(d)
            git(repo, "init", "-q")
            (repo / "src").mkdir()
            (repo / "src" / "pot.py").write_text("x = 1\n")
            git(repo, "add", "-A")
            git(repo, "commit", "-q", "-m", "reviewed")
            reviewed = git(repo, "rev-parse", "--short", "HEAD")
            body = GOOD_BODY.replace("REVIEWED", reviewed)
            self.assertEqual(ids(run_cp(body, repo=repo), "P5"), [])
            bad = body.replace("$ git log", '$ git log --format="%h')
            from unittest import mock
            with mock.patch.object(cp, "git", wraps=cp.git) as spy:
                fails = ids(run_cp(bad, repo=repo), "P5")  # shlex raised a ValueError here
            self.assertEqual(len(fails), 1, fails)
            self.assertIn("does not parse", fails[0])
            reruns = [c for c in spy.call_args_list if c.args[1:3] == ("log", "--no-ext-diff")]
            self.assertFalse(reruns, "the command was re-run")

    # with no ticket named, P9 reads NOT RUN: P5 stands alone
    NO_TICKET = GOOD_BRIEF.replace("Ticket `soup-1` · ", "")

    def repo_and_body(self, d):
        repo = Path(d)
        git(repo, "init", "-q")
        (repo / "src").mkdir()
        (repo / "src" / "pot.py").write_text("x = 1\n")
        git(repo, "add", "-A")
        git(repo, "commit", "-q", "-m", "reviewed")
        body = GOOD_BODY.replace("REVIEWED", git(repo, "rev-parse", "--short", "HEAD"))
        return repo, body.replace("5d6e7f8", git(repo, "rev-parse", "HEAD"))

    def test_p5_a_head_holding_a_backslash_fails_p5(self):
        with tempfile.TemporaryDirectory() as d:
            repo, body = self.repo_and_body(d)
            fails = ids(run_cp(body, repo=repo, head="no\\1such"), "P5")  # a regex template once
            self.assertTrue(fails and "re-run failed" in fails[0], fails)

    def test_p5_a_nul_byte_in_the_pasted_command_is_refused_and_not_re_run(self):
        from unittest import mock
        with tempfile.TemporaryDirectory() as d:
            repo, body = self.repo_and_body(d)
            bad = body.replace("$ git log", "$ git log --grep=a\0b")
            with mock.patch.object(cp, "git", wraps=cp.git) as spy:
                fails = ids(run_cp(bad, repo=repo), "P5")
            self.assertEqual(len(fails), 1, fails)
            self.assertIn("NUL byte", fails[0])
            reruns = [c for c in spy.call_args_list if c.args[1:3] == ("log", "--no-ext-diff")]
            self.assertFalse(reruns, "the command was re-run")

    def test_p5_a_git_that_cannot_run_or_be_read_is_no_verdict_on_the_record(self):
        from unittest import mock
        self.assertNotEqual(self.NO_TICKET, GOOD_BRIEF)
        with tempfile.TemporaryDirectory() as d:
            repo, body = self.repo_and_body(d)
            plan, bodyf = repo / "plan.md", repo / "body.md"
            plan.write_text(self.NO_TICKET, encoding="utf-8")
            bodyf.write_text(body, encoding="utf-8")
            argv = [str(plan), str(bodyf), "--repo", str(repo)]
            self.assertEqual(main_out(cp, argv)[0], 0, "the body passes when git runs")
            with mock.patch.object(cp.subprocess, "run", side_effect=FileNotFoundError(2, "git")):
                code, out, _err = main_out_err(cp, argv)
            self.assertEqual(code, 2, out)  # a missing tool is unusable input
            self.assertTrue(out.startswith("UNUSABLE"), out)
            self.assertNotIn("FAIL", out)
            undecodable = UnicodeDecodeError("utf-8", b"\xe9", 0, 1, "invalid continuation byte")
            with mock.patch.object(cp, "git", side_effect=undecodable):
                code, out, _err = main_out_err(cp, argv)
            self.assertEqual(code, 3, out)  # output the script cannot read: no verdict either
            self.assertNotIn("FAIL", out)

    def test_git_never_reads_the_checkers_own_input(self):
        from unittest import mock
        with tempfile.TemporaryDirectory() as d:
            repo, _body = self.repo_and_body(d)
            with mock.patch.object(cp.subprocess, "run", wraps=cp.subprocess.run) as spy:
                cp.git(repo, "status", "--short")
            self.assertIs(spy.call_args.kwargs.get("stdin"), subprocess.DEVNULL)


class FreezeReadsTheTicket(unittest.TestCase):
    """House rules may put the plan ending's `unruled:` lines on the ticket: --ticket reads them."""
    NO_LINE = GOOD_BRIEF.replace("unruled: none\n", "")
    AS_RULING = PLAN_ENDING_TICKET.replace("unruled: U1 trimming spaces — default not folded",
                                           "unruled: U1 trimming spaces — RULING, recommend no")

    def freeze(self, brief, ticket=None, decisions=None):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "plan.md"
            p.write_text(brief, encoding="utf-8")
            if decisions is not None:
                (Path(d) / "decisions.md").write_text(decisions, encoding="utf-8")
            argv = [str(p)] + (["--ticket", ask_file(d, ticket)] if ticket is not None else [])
            return main_out(fc, argv)

    def test_the_fixtures_differ(self):
        self.assertNotEqual(self.NO_LINE, GOOD_BRIEF)
        self.assertNotEqual(self.AS_RULING, PLAN_ENDING_TICKET)

    def test_f10_a_ruling_on_the_tickets_unruled_line_fails_the_freeze(self):
        code, out = self.freeze(self.NO_LINE, self.AS_RULING)
        self.assertEqual(code, 1, out)
        self.assertIn("FAIL F10 ticket line", out)
        self.assertIn("U1 is a RULING", out)

    def test_f10_reads_the_brief_and_the_ticket(self):
        code, out = self.freeze(GOOD_BRIEF, self.AS_RULING)
        self.assertEqual(code, 1, out)
        self.assertIn("U1 is a RULING", out)

    def test_a_ticket_whose_unruled_lines_are_defaults_passes(self):
        code, out = self.freeze(self.NO_LINE, PLAN_ENDING_TICKET)
        self.assertEqual(code, 0, out)
        self.assertNotIn("F10 not checked", out)

    def test_decisions_md_rulings_reach_the_tickets_ids(self):
        dec = GOOD_DECISIONS + '2026-10-18 | U1 RULING | not folded | the human: "no"\n'
        code, out = self.freeze(self.NO_LINE, PLAN_ENDING_TICKET, decisions=dec)
        self.assertIn("U1 is a RULING", out)
        self.assertEqual(code, 1, out)

    def test_no_unruled_line_and_no_ticket_says_f10_was_not_checked(self):
        code, out = self.freeze(self.NO_LINE)
        self.assertEqual(code, 0, out)
        self.assertIn("F10 not checked", out)
        self.assertIn("--ticket", out)
        self.assertNotIn("F10 not checked", self.freeze(GOOD_BRIEF)[1])

    def test_a_ticket_with_no_plan_note_is_unusable(self):
        code, out = self.freeze(self.NO_LINE, "# t-0001\n\nNo plan note yet.\n")
        self.assertEqual(code, 2, out)
        self.assertIn("UNUSABLE", out)

    def test_the_usage_line_names_the_flag(self):
        self.assertIn("[--ticket FILE]", fc.__doc__.split("\n\n")[1])

    def test_with_the_flag_and_no_unruled_line_anywhere_f10_says_not_checked(self):
        bare = PLAN_ENDING_TICKET.replace("unruled: U1 trimming spaces — default not folded\n", "")
        self.assertNotEqual(bare, PLAN_ENDING_TICKET)
        code, out = self.freeze(self.NO_LINE, bare)
        self.assertEqual(code, 0, out)
        self.assertIn("F10 not checked", out)
        lines = bare.splitlines()
        first = max(k for k, line in enumerate(lines) if line.startswith("## Plan")) + 1
        self.assertIn(f"(ticket lines {first}-{len(lines)})", out)

    def test_f11_knows_an_unruled_id_on_the_ticket(self):
        dec = GOOD_DECISIONS + "2026-10-17 | U1 DEFAULT | not folded | as recommended\n"
        code, out = self.freeze(self.NO_LINE, PLAN_ENDING_TICKET, decisions=dec)
        self.assertNotIn("F11", out)
        self.assertEqual(code, 0, out)
        code, out = self.freeze(self.NO_LINE, decisions=dec)  # without the ticket F11 cannot know
        self.assertIn("FAIL F11", out)

    def test_a_ruling_in_the_tickets_ask_reaches_the_briefs_unruled_line(self):
        brief = GOOD_BRIEF.replace("unruled: none", "> **What this is about:** the spoon.\n\n"
                                   "unruled: U1 the spoon — default wood")
        asked = PLAN_ENDING_TICKET.replace(
            "## Plan (2026-01-01)", "## Ask 2026-01-01 · interview\n\n> **What this is about:** "
            "spaces.\n\n**U1** trim spaces too? RULING, recommend no.\n\n## Plan (2026-01-01)")
        self.assertNotEqual(asked, PLAN_ENDING_TICKET)
        self.assertEqual(self.freeze(brief)[0], 0, "alone, the brief's line reads as a default")
        code, out = self.freeze(brief, asked)
        self.assertEqual(code, 1, out)
        self.assertRegex(out, r"(?m)^FAIL F10 line \d+: U1 is a RULING")

    def test_the_briefs_own_unruled_lines_are_still_read_with_the_flag(self):
        brief = GOOD_BRIEF.replace("unruled: none", "unruled: E2 the spoon — default wood")
        code, out = self.freeze(brief, PLAN_ENDING_TICKET)
        self.assertEqual(code, 1, out)
        self.assertRegex(out, r"(?m)^FAIL F10 line \d+: unruled E2 has no")

    def test_an_unreadable_ticket_file_is_unusable(self):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "plan.md"
            p.write_text(GOOD_BRIEF, encoding="utf-8")
            code, out = main_out(fc, [str(p), "--ticket", str(Path(d) / "missing.md")])
        self.assertEqual(code, 2, out)
        self.assertIn("UNUSABLE", out)

    def test_the_flag_goes_with_a_brief_not_with_a_ticket(self):
        with tempfile.TemporaryDirectory() as d:
            t = ask_file(d, TICKET)
            code, out, err = main_out_err(fc, [t, "--ticket", t])
        self.assertEqual(code, 2, out)
        self.assertIn("--ticket", err)
        with tempfile.TemporaryDirectory() as d:
            neither = ask_file(d, "# notes\n\nNothing planned here.\n", "notes.md")
            code, out, _err = main_out_err(fc, [neither, "--ticket", ask_file(d, TICKET)])
        self.assertEqual(code, 2, out)
        self.assertIn("UNUSABLE", out)


class RetroWorkflowLimits(unittest.TestCase):
    JS = HERE / "retro-workflow.js"

    def js(self):
        return self.JS.read_text(encoding="utf-8")

    def test_the_replay_prompt_states_every_limit_its_check_enforces(self):
        js = self.js()
        prompt = norm_ws(js[js.index("You replay the method's own checkers"):
                            js.index("label: 'replay:checkers'")])
        for limit in ("In a host-only run", "at most 300 characters", "no less-than sign",
                      "Nothing you return, the pasted commands included",
                      "a URL, a double slash, a percent sign or a backslash-u escape",
                      "With any extra repo given, a candidate carries the rule id and the method "
                      "line alone", "Set report_path to the word none",
                      "recorded with the verdict \\`CRASH\\` alone", "is no refusal"):
            self.assertIn(limit, prompt)
        # the limits the code enforces, so the two cannot drift apart unseen
        self.assertIn("x.length <= 300 && !x.includes('<')", js)
        self.assertIn(r"/%[0-9a-f]{2}|\\u[0-9a-f]{4}|https?:|\/\//", js)
        self.assertIn("/^(PASS|CRASH|((P|F|A|M)", js)

    def test_no_proposer_has_a_quota(self):
        js = self.js()
        lenses = [line for line in js.splitlines() if re.match(r"\s+(lean|rigor): '", line)]
        self.assertEqual(len(lenses), 2)
        for line in lenses:
            self.assertIsNone(re.search(r"\d", line), "a lens names a number")
            self.assertIn("Proposing nothing is a valid result.", line)

    def test_check_replay_keeps_plain_words_and_drops_brackets_and_long_fields(self):
        node = shutil.which("node")
        if not node:
            self.skipTest("node not installed")
        probe = r"""
const fs = require('fs');
const src = fs.readFileSync(process.argv[1], 'utf8');
const a = src.indexOf('const checkReplay = r => {'), z = src.indexOf('\nconst replayChecked');
if (a < 0 || z < 0) { console.log('checkReplay not found'); process.exit(2) }
const make = new Function('A', src.slice(a, z) + '\nreturn checkReplay');
const run = (repos, c) => {
  const out = make({ repos, outDir: '/out' })({ records: [{ repo: 'host', record: '#12',
    checker: 'check_pr', verdict: 'P7' }], candidates: [c], skipped_repos: [] });
  console.log(out.fail ? 'DROPPED: ' + out.fail : 'kept ' + out.candidates.length);
};
const cand = extra => Object.assign({ repo: 'host', record: '#12', refusal: 'P7',
  why_allowed: 'run.md:10 says a base reading names its commit',
  generic_fixture: 'a Verification row whose reading names the base with no commit' }, extra);
run([], cand({}));
run([], cand({ generic_fixture: 'a row holding <id>' }));
run([], cand({ why_allowed: 'x'.repeat(301) }));
run([], cand({ generic_fixture: 'a path such as /x%0A' }));
run([], cand({ refusal: 'CRASH' }));
run(['/other/repo-two'], cand({}));
run(['/other/repo-two'],
  cand({ refusal: 'P7', why_allowed: 'run.md:10', generic_fixture: undefined }));
run(['/other/repo-two'],
  cand({ refusal: 'CRASH', why_allowed: 'none', generic_fixture: undefined }));
run(['/other/repo-two'],
  cand({ refusal: 'P7', why_allowed: 'none', generic_fixture: undefined }));
const crashed = make({ repos: [], outDir: '/out' })({ records: [{ repo: 'host', record: '#12',
  checker: 'freeze_check', verdict: 'CRASH' }], candidates: [], skipped_repos: [] });
console.log(crashed.fail ? 'DROPPED: ' + crashed.fail
  : 'kept verdict ' + crashed.records[0].verdict);
"""
        r = subprocess.run([node, "-e", probe, str(self.JS)], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        over = "DROPPED: a host candidate field is over 300 chars or holds <"
        free = ("DROPPED: a candidate carries free text where rule ids and a method line are "
                "required")
        self.assertEqual(r.stdout.splitlines(),
                         ["kept 1", over, over, "DROPPED: a URL, // or escape sequence appears",
                          "kept 1", free, "kept 1", "kept 1", free, "kept verdict CRASH"])

    def test_check_replay_keeps_a_well_formed_repo_verdict(self):
        node = shutil.which("node")
        if not node:
            self.skipTest("node not installed")
        probe = r"""
const fs = require('fs');
const src = fs.readFileSync(process.argv[1], 'utf8');
const a = src.indexOf('const checkReplay = r => {'), z = src.indexOf('\nconst replayChecked');
const make = new Function('A', src.slice(a, z) + '\nreturn checkReplay');
const rec = extra => Object.assign({ repo: 'repo-2', record: 'repo-2#3', checker: 'check_pr',
  verdict: 'PASS', command: 'x' }, extra);
const run = records => {
  const out = make({ repos: ['/other/repo-two'], outDir: '/out' })({ records, candidates: [],
    skipped_repos: [] });
  console.log(out.fail ? 'DROPPED: ' + out.fail : JSON.stringify(out.records[0]));
};
run([rec({ head_verdict: 'P4', repo_verdict: 'P16, P4' })]);
run([rec({ repo_verdict: 'the clone lacks a row' })]);
run([rec({ head_verdict: 'the head lacks a row' })]);
"""
        r = subprocess.run([node, "-e", probe, str(self.JS)], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertEqual(r.stdout.splitlines(), [
            '{"repo":"repo-2","record":"repo-2#3","checker":"check_pr","verdict":"PASS",'
            '"head_verdict":"P4","repo_verdict":"P16, P4","command":"check_pr <repo-2#3>"}',
            "DROPPED: a record repo verdict is not PASS or rule ids",
            "DROPPED: a record head verdict is not PASS or rule ids"])
        js = self.js()
        schema = js[js.index("const REPLAY_CHECKERS"):js.index("const REPLAY_CHECKERS") + 4000]
        self.assertIn("repo_verdict: { type: 'string'", schema)
        prompt = norm_ws(js[js.index("You replay the method's own checkers"):
                            js.index("label: 'replay:checkers'")])
        self.assertIn("the second pass's reading goes in repo_verdict", prompt)

    def test_the_header_says_the_human_rules_on_the_rulings_and_the_defaults_are_listed(self):
        js = self.js()
        header = norm_ws(re.sub(r"(?m)^\s*//", "", js[:js.index("export const meta")]))
        self.assertNotIn("one question at a time)", header)
        self.assertIn("The human rules on the RULINGs, asked one at a time; the DEFAULTs are "
                      "listed", header)
        retro = norm_ws((HERE / "retro.md").read_text(encoding="utf-8"))
        self.assertIn("a proposition that changes a numbered ruling, a gate or a pre-registered "
                      "measure is a RULING", retro)

    def test_the_script_runs_end_to_end_with_fake_agents(self):
        node = shutil.which("node")
        if not node:
            self.skipTest("node not installed")
        harness = r"""
const fs = require('fs');
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const src = fs.readFileSync(process.argv[1], 'utf8').replace(/^export const meta/m, 'const meta');
const wf = new AsyncFunction('args', 'agent', 'parallel', 'pipeline', 'phase', 'log', src);
const ARGS = { repo: '/h/repo/', skillDir: '/h//skill/', lessons: '/h/repo/docs/lessons.md',
  since: '2026-10-01', outDir: '/h/repo/docs/retros/2026-11-11-x/',
  scratchDir: '/private/tmp/retro.abc123/', repos: ['/other/repo-two/'] };
const PROP = n => ({ title: 'p' + n, problem: 'x', evidence_refs: ['#1'], change: 'y',
  where: 'run.md', cost: '0' });
const CPROP = n => ({ id: 'P' + n, title: 'p' + n, problem: 'x', evidence: ['#1'],
  proposed_wording: 'w', where: 'run.md', expected_benefit: 'b', cost: '0' });
const DISP = ['t-0001', '#1', 't-0009'].map(id => ({ id, disposition: 'audited', where: 'e' }));
const REC = verdict => ({ records: [{ repo: 'host', record: '#1', checker: 'freeze_check',
  command: 'x', verdict }], candidates: [], skipped_repos: [], report_path: 'none' });
const NONE = { propositions: [] };
const EMPTY = { propositions: [], dispositions: DISP, report_path: 'x' };
const FOUND = { findings: [], report_path: 'x' };
const AUDIT = { corrections: [], extra_observations: [], report_path: 'x' };
async function scenario(name, over) {
  const calls = [], prompts = {};
  const canned = Object.assign({
    'inputs:generate': { runs: [{ id: 't-0001', source: 'git log' }, { id: '#1', source: 'gh' }],
      items: [{ id: 't-0009' }], extra_repos: [], report_path: 'x' },
    'evidence:older runs': AUDIT, 'evidence:newer runs': AUDIT, 'replay:checkers': REC('PASS'),
    'research:orchestration': FOUND, 'research:spec-and-tests': FOUND,
    'research:gates-and-review': FOUND,
    'propose:lean': { propositions: [PROP(1)], deletions: [] },
    'propose:rigor': { propositions: [PROP(2)] },
    'consolidate': { propositions: [CPROP(1), CPROP(2)], dispositions: DISP, report_path: 'x' },
    'test:replay': { results: [] }, 'argue:lean critic': { critiques: [] },
    'argue:rigor critic': { critiques: [] }, 'argue:cold reader': { critiques: [] },
    'verify:citations': { checks: [] },
  }, over || {});
  const agent = async (prompt, opts) => {
    calls.push(opts.label);
    prompts[opts.label] = prompt;
    return canned[opts.label] === undefined ? null : canned[opts.label];
  };
  const parallel = async thunks => Promise.all(thunks.map(async t => {
    try { return await t() } catch (e) { return null }
  }));
  const noPipeline = async () => { throw new Error('pipeline not used') };
  const out = await wf(ARGS, agent, parallel, noPipeline, () => {}, () => {});
  const at = calls.indexOf('consolidate');
  console.log([name, out.stopped ? 'STOPPED ' + out.stopped : 'returned',
    'after-consolidate=' + (at < 0 ? -1 : calls.length - at - 1),
    'no_propositions=' + (out.no_propositions === true),
    'counts=' + JSON.stringify(out.proposal_counts || null),
    'double-slash=' + Object.values(prompts).some(p => /[^:]\/\//.test(p)),
    'keys=' + (out.no_propositions ? Object.keys(out).sort().join(',') : '-')].join(' | '));
}
(async () => {
  await scenario('normal');
  await scenario('both empty',
    { 'propose:lean': NONE, 'propose:rigor': NONE, 'consolidate': EMPTY });
  await scenario('a proposer died', { 'propose:rigor': undefined });
  await scenario('a checker crashed', { 'replay:checkers': REC('CRASH') });
  await scenario('propositions lost', { 'consolidate': EMPTY });
  await scenario('no proposition list',
    { 'consolidate': { dispositions: DISP, report_path: 'x' } });
  await scenario('deletions lost', { 'propose:lean': { propositions: [], deletions: ['a rule'] },
    'propose:rigor': NONE, 'consolidate': EMPTY });
})().catch(e => { console.log('THREW ' + e.name + ': ' + e.message); process.exit(1) });
"""
        r = subprocess.run([node, "-e", harness, str(self.JS)], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        got = [line.split(" | ") for line in r.stdout.splitlines()]
        keys = ("checkerReplay,consolidated,evidence,inputs,no_propositions,outDir,proposal_counts,"
                "research_counts,research_not_found")
        one = 'counts={"lean":1,"rigor":1,"deletions":0}'
        self.assertEqual(got, [
            ["normal", "returned", "after-consolidate=5", "no_propositions=false", one,
             "double-slash=false", "keys=-"],
            ["both empty", "returned", "after-consolidate=0", "no_propositions=true",
             'counts={"lean":0,"rigor":0,"deletions":0}', "double-slash=false", "keys=" + keys],
            ["a proposer died", "STOPPED a proposer returned nothing", "after-consolidate=-1",
             "no_propositions=false", "counts=null", "double-slash=false", "keys=-"],
            ["a checker crashed", "returned", "after-consolidate=5", "no_propositions=false", one,
             "double-slash=false", "keys=-"],
            ["propositions lost",
             "STOPPED the consolidator returned no proposition for what the proposers returned",
             "after-consolidate=0", "no_propositions=false", one, "double-slash=false", "keys=-"],
            ["no proposition list", "STOPPED the consolidator returned no proposition list",
             "after-consolidate=0", "no_propositions=false", "counts=null", "double-slash=false",
             "keys=-"],
            ["deletions lost",
             "STOPPED the consolidator returned no proposition for what the proposers returned",
             "after-consolidate=0", "no_propositions=false",
             'counts={"lean":0,"rigor":0,"deletions":1}', "double-slash=false", "keys=-"],
        ])


# ---- round 11: the ask convention is gone (P3), the id grammar's fixes (P4), the decisions mirror
# both ways (P9), reco and reverses (P3), the gate's default rows (P11) and readings (P12), a stale
# head (P14), new failures at the head (P15), TICKET rows (P13), a record changed after the merge
# (P16), the retro's counts ------------------------------------------------------------------------

V10_BRIEF = GOOD_BRIEF.replace("planned 2026-10-18 at base", "planned 2026-10-18 (a model; skill "
                               "0.10.2) at base")
NOTE = "# ACME-12 Fix the widget\n" + TICKET.split("---\n", 2)[2]
TRIVIAL_BODY = TRIVIAL_SHAPES["default only, follow-up"]
R1_ROW = "| §5 R1 the lid holds | `python3 tools/gate_lid.py` | PASS |"
HEAD_LINE = "Readings taken on head 5d6e7f8.\n"
A3_ROW = "| A3: one duplicate test dropped | RULING | dropped | one reason to go red |\n"
TICKET_ROW = "| (plan) `handle.py:-` the handle burns | TICKET | `soup-3` | outside the pot |"
D1_S9 = "| D1 | 2026-10-18 | default | §2 2a | steel lid → glass lid |"
EARLY = "2026-01-01T09:00:00"


def tmp():
    return tempfile.TemporaryDirectory()


def new_repo(path):
    path.mkdir(parents=True, exist_ok=True)
    git(path, "init", "-q")
    git(path, "symbolic-ref", "HEAD", "refs/heads/main")
    return path


def merge(repo, ref, when):
    env = dict(GIT_ENV, GIT_AUTHOR_DATE=when, GIT_COMMITTER_DATE=when)
    subprocess.run(["git", "-C", str(repo), "merge", "-q", "--no-ff", "-m", f"merge {ref}", ref],
                   check=True, env=env, capture_output=True)


class GrammarRound11(unittest.TestCase):
    def test_to_in_the_authority_clause_expands(self):
        plan = GOOD_BRIEF.replace("authority: the ticket's ruling Q1 (lid first)",
                                  "authority: the ticket's rulings Q1 to Q5 and defaults D1 to D15")
        self.assertNotEqual(plan, GOOD_BRIEF)
        body = GOOD_BODY.replace("| E1: the lid is glass | DEFAULT |",
                                 "| D7: a deeper pot | DEFAULT |")
        dec = GOOD_DECISIONS + ("2026-10-17 | D7 DEFAULT | a deeper pot | as recommended · "
                                "risk low\n")
        for cid in ("P4", "M1"):
            with self.subTest(cid=cid):
                self.assertEqual(ids(run_cp(body, plan, decisions=dec), cid), [])
                self.assertTrue(ids(run_cp(body, decisions=dec), cid), "no clause, no D7")

    def test_a_two_letter_prefix_expands_in_the_clause(self):
        plan = GOOD_BRIEF.replace("authority: the ticket's ruling Q1 (lid first)",
                                  "authority: rulings Q1 and DF1 to DF6")
        self.assertEqual(cp.brief_records(plan).authority, {"Q1"} | {f"DF{k}" for k in range(1, 7)})

    def test_to_in_running_text_is_no_range(self):
        self.assertEqual(cp.ids_in("rulings Q1 to Q5"), {"Q1", "Q5"})
        plan = GOOD_BRIEF.replace("The pot boils over (`pot.py:3`).",
                                  "The pot boils over (`pot.py:3`); see Q1 to Q5.")
        self.assertNotEqual(plan, GOOD_BRIEF)
        self.assertNotIn("Q3", cp.brief_records(plan).authority)
        body = GOOD_BODY.replace("| E1: the lid is glass | DEFAULT | accepted |",
                                 "| Q3: a deep pot | RULING | accepted |")
        self.assertTrue(ids(run_cp(body, plan), "P4"))

    def test_p9_reads_the_ticket_id_from_a_note_headed_by_id_and_title(self):
        self.assertEqual(cp.ticket_id("plans/2026-01-03-acme-12-widget/note.md", NOTE), "ACME-12")
        self.assertEqual(cp.ticket_id("t-0001.md", TICKET), "t-0001")
        with tmp() as d:
            repo = new_repo(Path(d) / "repo")
            commit(repo, "docs: base", EARLY, {"README.md": "the widget\n"})
            commit(repo, "plan(ACME-12): the widget — trivial", EARLY,
                   {"docs/plans/widget/note.md": NOTE})
            git(repo, "checkout", "-q", "-b", "work")
            commit(repo, "fix: the widget", EARLY, {"src/widget.py": "x = 1\n"})
            b = ask_file(d, TRIVIAL_BODY, "body.md")
            _code, out = main_out(cp, [str(repo / "docs/plans/widget/note.md"), b, "--repo",
                                       str(repo), "--head", "work", "--base", "main"])
        self.assertNotIn("FAIL P9", out)
        self.assertNotIn("plan(note)", out)

    def test_an_id_leading_a_line_of_the_plan_note_is_known(self):
        ticket = TICKET.replace("> **What this is about:** the parser could also trim",
                                "Q2 (a): a tab splits a field too; unlike Q3, the note keeps "
                                "quotes.\n\n> **What this is about:** the parser could also trim")
        self.assertNotEqual(ticket, TICKET)
        u1 = "| U1: trim spaces | DEFAULT | not folded | beyond the ticket |"
        body = TRIVIAL_BODY.replace(u1, "| Q2 | RULING | a tab splits a field | the owner's "
                                    "answer |\n" + u1)
        self.assertEqual(ids(run_cp(body, ticket), "P4"), [])
        self.assertEqual(ids(run_cp(body, ticket.replace("Q2 (a):", "- Q2 (a):")), "P4"), [])
        self.assertTrue(ids(run_cp(body.replace("| Q2 |", "| Q3 |"), ticket), "P4"),
                        "an id in running text stays unknown")
        self.assertTrue(ids(run_cp(body, TICKET), "P4"))

    def test_a_plan_heading_with_a_suffix_and_the_later_note(self):
        for heading in ("## Plan (2026-01-03, trivial)", "## Plan (2026-01-03): trivial"):
            with self.subTest(heading=heading):
                ticket = TICKET.replace("## Plan (2026-01-03)", heading)
                self.assertNotEqual(ticket, TICKET)
                self.assertEqual(run_cp(TRIVIAL_BODY, ticket), [])
                older = TRIVIAL_BODY.replace("| U1: trim spaces |", "| U9: an older item |")
                self.assertTrue(ids(run_cp(older, ticket), "P4"), "the earlier note is not read")

    def test_a_bare_ask_heading_neither_crashes_nor_refuses(self):
        ticket = TICKET + "\n## Ask\n\n**Q5** keep tabs?\n\n## Ask 2026-01-04 · chat\n\nA word.\n"
        self.assertEqual(run_cp(TRIVIAL_BODY, ticket), [])
        with tmp() as d:
            code, out = main_out(cp, [ask_file(d, ticket), ask_file(d, TRIVIAL_BODY, "body.md")])
        self.assertEqual(code, 0, out)
        self.assertNotIn("UNPARSED", out)
        self.assertNotIn("--asks", cp.__doc__)
        self.assertFalse(hasattr(cp, "asks"))


class RulesRound11(unittest.TestCase):
    # P11: a default row may not change a gate rule; a file a rule runs changed needs a RULING
    def test_p11_a_default_row_that_changes_a_gate_rule(self):
        bad = {"value": "| D1 | 2026-10-18 | default | §2 2a | `spill=0` → `spill=1` |",
               "dataset": "| D1 | 2026-10-18 | default | §2 2a | R1 dataset: the stand-in pot → "
                          "the big pot |",
               "settle": "| D1 | 2026-10-18 | default | §4 | R1 settle: once → twice |"}
        good = {"reading": "| D1 | 2026-10-18 | default | §5 | R1 read by the orchestrator → read "
                           "by lane 3a |", "lid": D1_S9}
        for case, row in bad.items():
            with self.subTest(bad=case):
                self.assertTrue(ids(run_cp(GOOD_BODY, GOOD_BRIEF.replace(D1_S9, row)), "P11"))
        for case, row in good.items():
            with self.subTest(good=case):
                self.assertEqual(ids(run_cp(GOOD_BODY, GOOD_BRIEF.replace(D1_S9, row)), "P11"), [])

    def test_p11_a_default_row_that_moves_the_run_base(self):
        r2 = ("- **R2 the stock adds no salt.** `python3 tools/gate_salt.py` reads `salt=`. The "
              "base file is made by the same pipeline on `{sha}`. Dataset: the base file. Settle: "
              "once. Dry run with the fix in: `salt=0`. FAIL reading (base): `salt=2`. Cannot "
              "run: `salt=` absent, read FAIL.\n")

        def p11(sha, row):
            plan = GOOD_BRIEF.replace("- **R1 the lid holds.**", r2.format(sha=sha) +
                                      "- **R1 the lid holds.**").replace(D1_S9, row)
            self.assertNotIn(D1_S9, plan)
            return ids(run_cp(GOOD_BODY, plan), "P11")
        move = "| W0 | 2026-10-18 | default | base | `1a2b3c4` → `5d6e7f8` | the base moved |"
        self.assertEqual(p11("1a2b3c4", move), [])
        row = "| D1 | 2026-10-18 | default | §5 | {} |"
        bad = {"dataset": "R2 dataset: base file on `1a2b3c4` → on `5d6e7f8`",
               "names the rule": "R2 base `1a2b3c4` → `5d6e7f8`"}
        for case, cell in bad.items():
            with self.subTest(bad=case):
                self.assertTrue(p11("1a2b3c4", row.format(cell)))
        with self.subTest(bad="the section cell names the rule"):
            self.assertTrue(p11("1a2b3c4", move.replace("| base |", "| §5 R2 |")))
        for case, span in {"a number, not a commit id": "1048576", "no digit": "deadbeef",
                           "uppercase": "1A2B3C4", "six characters": "1a2b3c",
                           "41 characters": "1a2b3c4d5e" * 4 + "f"}.items():
            with self.subTest(bad=case):
                self.assertTrue(p11(span, row.format(f"`{span}` → `9f8e7d6`")))
        with self.subTest(bad="a command that holds a commit id"):
            on = GOOD_BRIEF.replace("`python3 tools/gate_lid.py`",
                                    "`python3 tools/gate_lid.py --on 1a2b3c4`")
            cell = ("`python3 tools/gate_lid.py --on 1a2b3c4` → "
                    "`python3 tools/gate_lid.py --on 5d6e7f8`")
            self.assertNotEqual(on, GOOD_BRIEF)
            self.assertTrue(ids(run_cp(GOOD_BODY, on.replace(D1_S9, row.format(cell))), "P11"))

    def gate_repo(self, d, change):
        repo = new_repo(Path(d) / "repo")
        commit(repo, "plan(soup-1): the brief", "2026-10-18T09:00:00",
               {"tools/gate_lid.py": "print('spill=0')\n",
                "tests/test_lid.py": "def test_lid():\n    pass\n"})
        freeze = git(repo, "rev-parse", "HEAD")
        commit(repo, "fix: the lid", "2026-10-18T10:00:00", change)
        return repo, GOOD_BODY.replace("abc1234", freeze)

    def test_p11_a_file_a_gate_rule_runs_changed_since_the_freeze(self):
        ruled = GOOD_BRIEF.replace(D1_S9, "| A4 | 2026-10-18 | the human (\"deeper\") | §5 R1 | "
                                   "the script reads a deeper pot | the pot grew |\n" + D1_S9)
        with tmp() as d:
            repo, body = self.gate_repo(d, {"tools/gate_lid.py": "print('spill=1')\n"})
            self.assertTrue(ids(run_cp(body, repo=repo), "P11"))
            self.assertEqual(ids(run_cp(body, ruled, repo=repo), "P11"), [])
        floor = GOOD_BRIEF.replace("`python3 tools/gate_lid.py`",
                                   "`python3 -m pytest tests/test_lid.py`")
        self.assertNotEqual(floor, GOOD_BRIEF)
        with tmp() as d:  # a test added: the ran count rises above the frozen floor
            repo, body = self.gate_repo(d, {"tests/test_lid.py": "def test_lid():\n    pass\n\n\n"
                                            "def test_rim():\n    pass\n"})
            self.assertEqual(ids(run_cp(body, floor, repo=repo), "P11"), [])
        with tmp() as d:
            repo, body = self.gate_repo(d, {"tests/test_lid.py": "def test_rim():\n    pass\n"})
            self.assertTrue(ids(run_cp(body, floor, repo=repo), "P11"))

    # P12: each §5 rule reads PASS in Verification, or a RULING quotes its reading
    def test_p12_each_gate_rule_reads_pass_in_verification(self):
        self.assertIn(R1_ROW, GOOD_BODY)
        self.assertTrue(ids(run_cp(GOOD_BODY.replace(R1_ROW + "\n", "")), "P12"), "no R1 row")
        self.assertEqual(ids(run_cp(GOOD_BODY.replace("| PASS |", "| `spill=0` |")), "P12"), [],
                         "the rule's own PASS token")
        odd = GOOD_BODY.replace(R1_ROW, R1_ROW.replace("PASS", "spill=2"))
        self.assertTrue(ids(run_cp(odd), "P12"))
        ruled = GOOD_BRIEF.replace(D1_S9, "| A4 | 2026-10-18 | the human (\"ship it\") | §5 R1 | "
                                   "reads `spill=2` → accepted | a wider pot |\n" + D1_S9)
        self.assertEqual(ids(run_cp(odd, ruled), "P12"), [])

    # P14: the head the readings were taken on is --head
    def test_p14_verification_names_the_head_it_read(self):
        self.assertIn(HEAD_LINE, GOOD_BODY)
        self.assertTrue(ids(run_cp(GOOD_BODY.replace(HEAD_LINE, "")), "P14"))
        with tmp() as d:
            repo = new_repo(Path(d) / "repo")
            commit(repo, "fix: the lid", EARLY, {"src/pot.py": "lid = 1\n"})
            body = GOOD_BODY.replace("5d6e7f8", git(repo, "rev-parse", "HEAD"))
            self.assertEqual(ids(run_cp(body, repo=repo), "P14"), [])
            commit(repo, "fix: the lid, again", EARLY, {"src/pot.py": "lid = 2\n"})
            stale = ids(run_cp(body, repo=repo), "P14")
        self.assertTrue(stale and "stale" in stale[0], stale)

    # P15: more failures at the head than at the base, or a test failing only there
    def test_p15_a_new_failure_at_the_head_needs_a_findings_row(self):
        at = "| §5 R1 the lid holds |"
        rattles = "| (review) the lid rattles |"
        lint = ("| lint against the base | `ruff check .` at base 1a2b3c4 and head 5d6e7f8 | "
                "base 2 findings; head 3 findings |\n")
        bad = GOOD_BODY.replace(at, lint + at)
        self.assertTrue(ids(run_cp(bad), "P15"))
        self.assertEqual(ids(run_cp(bad.replace("head 3", "head 2")), "P15"), [])
        good = bad.replace(rattles, "| (review) `pot.py:4` a new lint finding at the head | "
                           "APPLY | fixed | same file |\n" + rattles)
        self.assertEqual(ids(run_cp(good), "P15"), [])
        suite = ("| suite against the base | `python3 -m pytest` at base 1a2b3c4 and head 5d6e7f8 "
                 "| base 1 failed (`test_old_pot`); head 1 failed (`test_lid_rattle`) |\n")
        bad = GOOD_BODY.replace(at, suite + at)
        self.assertTrue(ids(run_cp(bad), "P15"))
        good = bad.replace(rattles, "| (review) `pot.py:9` `test_lid_rattle` fails at the head | "
                           "APPLY | fixed | same file |\n" + rattles)
        self.assertEqual(ids(run_cp(good), "P15"), [])

    # P13: a TICKET row names another ticket and opens with file:line
    def test_p13_a_ticket_row_names_another_ticket_and_its_line(self):
        self.assertIn(TICKET_ROW, GOOD_BODY)
        bad = {"own ticket": TICKET_ROW.replace("`soup-3`", "`soup-1`"),
               "no ticket": TICKET_ROW.replace("`soup-3`", "later"),
               "no line": TICKET_ROW.replace("`handle.py:-` ", "")}
        for case, row in bad.items():
            with self.subTest(bad=case):
                self.assertTrue(ids(run_cp(GOOD_BODY.replace(TICKET_ROW, row)), "P13"))
        lead = TICKET_ROW.replace("(plan) `handle.py:-`", "`handle.py:7` (plan)")
        self.assertEqual(ids(run_cp(GOOD_BODY.replace(TICKET_ROW, lead)), "P13"), [])

    def test_p13_with_repo_a_ticket_on_a_changed_line_names_a_decision(self):
        with tmp() as d:
            repo = new_repo(Path(d) / "repo")
            commit(repo, "fix: base", EARLY, {"src/pan.py": "a = 1\nb = 2\nc = 3\nd = 4\ne = 5\n"})
            git(repo, "checkout", "-q", "-b", "work")
            commit(repo, "fix: the pan", EARLY, {"src/pan.py": "a = 1\nb = 20\nc = 3\nd = 4\n"
                                                                "e = 5\n"})

            def p13(row):
                body = GOOD_BODY.replace(TICKET_ROW, row)
                return ids(run_cp(body, repo=repo, head="work", base="main"), "P13")
            on_hunk = TICKET_ROW.replace("`handle.py:-`", "`src/pan.py:2`")
            self.assertTrue(p13(on_hunk), "a ticket on a line the PR adds")
            self.assertEqual(p13(on_hunk.replace("outside the pot", "outside the pot (D1)")), [])
            self.assertEqual(p13(on_hunk.replace("pan.py:2", "pan.py:5")), [])
            self.assertTrue(p13(TICKET_ROW.replace("handle.py", "pot.py")), "a file §3 names")
            self.assertEqual(p13(TICKET_ROW), [])

    # M1: decisions.md's run-time ids are Decisions rows of the same label
    def test_m1_each_run_time_line_has_a_decisions_row_of_its_label(self):
        self.assertIn(A3_ROW, GOOD_BODY)
        self.assertEqual(ids(run_cp(GOOD_BODY, decisions=GOOD_DECISIONS), "M1"), [])
        self.assertTrue(ids(run_cp(GOOD_BODY.replace(A3_ROW, ""), decisions=GOOD_DECISIONS), "M1"))
        default = GOOD_BODY.replace(A3_ROW, A3_ROW.replace("RULING", "DEFAULT"))
        self.assertTrue(ids(run_cp(default, decisions=GOOD_DECISIONS), "M1"))
        q1 = ("| Plan Q1: the lid first | RULING | lid before the timer | a timer cannot stop a "
              "spill |\n")
        self.assertIn(q1, GOOD_BODY)
        self.assertEqual(ids(run_cp(GOOD_BODY.replace(q1, ""), decisions=GOOD_DECISIONS), "M1"), [],
                         "a plan-time id of the authority clause is exempt")

    def test_m1_a_range_row_is_read_id_by_id(self):
        plan = GOOD_BRIEF.replace(D1_S9, "| D2 | 2026-10-18 | default | §2 2a | thin → thick | it "
                                  "lasts |\n| D3 | 2026-10-18 | default | §2 2a | round → oval | "
                                  "it fits |\n" + D1_S9)
        dec = GOOD_DECISIONS + ("2026-10-18 | D2 DEFAULT | thick glass | it lasts · risk low\n"
                                "2026-10-18 | D3 DEFAULT | an oval lid | it fits · risk low\n")
        body = GOOD_BODY.replace("| D1: a glass lid | DEFAULT |", "| D1–D3: a thick oval glass lid "
                                 "| DEFAULT |")
        self.assertNotEqual(body, GOOD_BODY)
        self.assertEqual(ids(run_cp(body, plan, decisions=dec), "M1"), [])
        self.assertTrue(ids(run_cp(body.replace("D1–D3", "D1–D2"), plan, decisions=dec), "M1"))

    def test_m1_reco_and_the_choice_are_option_letters(self):
        for bad, word in (("reco A |", "reco drop |"), ("| A · the duplicate", "| the duplicate")):
            with self.subTest(bad=word):
                dec = GOOD_DECISIONS.replace(bad, word)
                self.assertNotEqual(dec, GOOD_DECISIONS)
                self.assertTrue(ids(run_cp(GOOD_BODY, decisions=dec), "M1"))
        none = GOOD_DECISIONS.replace("| A · the duplicate test dropped · reco A |",
                                      "| - · the duplicate test dropped · reco - |")
        self.assertNotEqual(none, GOOD_DECISIONS)
        self.assertEqual(ids(run_cp(GOOD_BODY, decisions=none), "M1"), [])

    def test_m1_a_ruling_line_carries_reco_and_reverses_an_earlier_id(self):
        no_reco = GOOD_DECISIONS.replace("dropped · reco A |", "dropped |")
        self.assertNotEqual(no_reco, GOOD_DECISIONS)
        self.assertTrue([f for f in ids(run_cp(GOOD_BODY, decisions=no_reco), "M1") if "reco" in f])
        plan = GOOD_BRIEF.replace(D1_S9, "| A4 | 2026-10-19 | the human (\"keep it\") | §4 | "
                                  "dropped → kept | a second reason |\n" + D1_S9)
        body = GOOD_BODY.replace("| D1: a glass lid |", "| A4: the duplicate test kept | RULING | "
                                 "kept | a second reason |\n| D1: a glass lid |")
        line = ("2026-10-19 | A4 RULING | B · the duplicate test kept · reco A · reverses {} · "
                "clause 5 | the "
                "human: \"keep it\"\n")
        self.assertEqual(ids(run_cp(body, plan, decisions=GOOD_DECISIONS + line.format("A3")),
                             "M1"), [])
        for gone in ("A9", "A4"):  # recorded nowhere; not on an earlier line
            with self.subTest(reverses=gone):
                fails = ids(run_cp(body, plan, decisions=GOOD_DECISIONS + line.format(gone)), "M1")
                self.assertTrue([f for f in fails if "reverses" in f], fails)

    # P16: decisions.md or §9 changed after the merge
    BRIEF_AT = "docs/plans/soup-1/plan.md"
    DEC_AT = "docs/plans/soup-1/decisions.md"

    def merged_repo(self, d):
        repo = new_repo(Path(d) / "repo")
        commit(repo, "docs: base", "2026-10-17T09:00:00", {"README.md": "soup\n"})
        git(repo, "checkout", "-q", "-b", "work")
        commit(repo, "plan(soup-1): the brief", "2026-10-18T09:00:00",
               {self.BRIEF_AT: GOOD_BRIEF, self.DEC_AT: GOOD_DECISIONS})
        commit(repo, "fix: the lid", "2026-10-18T10:00:00", {"src/pot.py": "lid = True\n"})
        git(repo, "checkout", "-q", "main")
        merge(repo, "work", "2026-10-19T09:00:00")
        return repo

    def p16(self, repo, d, *extra):
        b = ask_file(d, GOOD_BODY, "body.md")
        return main_out(cp, [str(repo / self.BRIEF_AT), b, "--repo", str(repo), "--head", "work",
                             *extra])[1]

    def test_p16_a_record_changed_after_the_merge(self):
        later = {"§1 typo": (self.BRIEF_AT, GOOD_BRIEF.replace("boils over", "boils over again"),
                             False),
                 "§9 row": (self.BRIEF_AT, GOOD_BRIEF.replace(D1_S9, D1_S9.replace("glass lid",
                                                                                   "steel lid")),
                            True),
                 "decisions.md": (self.DEC_AT, GOOD_DECISIONS.replace("a glass lid", "steel"),
                                  True)}
        for case, (path, text, red) in later.items():
            with self.subTest(case=case), tmp() as d:
                repo = self.merged_repo(d)
                self.assertNotIn("FAIL P16", self.p16(repo, d, "--base", "main"))
                self.assertIn("P16 NOT RUN", self.p16(repo, d), "no --base, no --merged")
                merged = git(repo, "rev-parse", "HEAD")
                commit(repo, "docs: after the merge", "2026-10-20T09:00:00", {path: text})
                self.assertEqual("FAIL P16" in self.p16(repo, d, "--base", "main"), red)
                self.assertEqual("FAIL P16" in self.p16(repo, d, "--merged", merged), red)

    # the version gate: a v0.10 record reads the new rules as not applicable
    def test_the_new_rules_read_a_pre_v011_record_as_not_applicable(self):
        old = (GOOD_BODY.replace(R1_ROW + "\n", "").replace(HEAD_LINE, "").replace(A3_ROW, "")
               .replace(TICKET_ROW, "| (plan) the handle burns | TICKET | `soup-1` | outside |"))
        dec = GOOD_DECISIONS.replace(" · reco A |", " |")
        plan = V10_BRIEF.replace(D1_S9, "| D1 | 2026-10-18 | default | §5 | `spill=0` → "
                                 "`spill=1` |")
        notes = []
        self.assertEqual(run_cp(old, plan, decisions=dec, notes=notes), [])
        for cid in ("P11", "P12", "P13", "P14", "P15", "M1"):
            with self.subTest(cid=cid):
                self.assertTrue([n for n in notes if n.startswith(f"{cid} ")
                                 and n.endswith("not applicable (pre-v0.11 format)")], notes)
        self.assertTrue(run_cp(old, GOOD_BRIEF, decisions=dec), "a current record FAILs")


R1_RULE = ("- **R1 the lid holds.** `python3 tools/gate_lid.py` reads `spill=`. Dataset: the stand-in "
           "pot. Settle: once. Dry run with the fix in: `spill=0`. FAIL reading (base): `spill=3`. "
           "Cannot run: `spill=` absent, read FAIL.")


def suite_rule(command, reads, dry):
    return (f"\n- **R2 the suite holds.** `{command}` reads {reads}. Dataset: the kitchen's tests. "
            f"Settle: once. Dry run with the fix in: `{dry}`. FAIL reading (base): `failed=1`. "
            "Cannot run: no summary line, read FAIL.")


# ---- round 12: a 0.11 default answered as a ruling reads as one decision (R2), clause and risk on
# decisions.md's lines (R1), a commit inside the plans folder keeps the readings (D2), a `style`
# decline shows its readings (D7) -----------------------------------------------------------------

class RulesRound12(unittest.TestCase):
    V11 = GOOD_BRIEF.replace("planned 2026-10-18 at base",
                             "planned 2026-10-18 (a model; skill 0.11.0) at base").replace(
        "authority: the ticket's ruling Q1 (lid first)",
        "authority: the ticket's ruling Q1 (lid first) and defaults DF1 to DF3")
    # the shape of a 0.11 record: defaults listed at the plan ending, then the owner's "go" on
    # all of them written as a second line, a RULING, under each id
    PAIRS = ("".join(f"2026-10-17 | DF{k} DEFAULT | a ladle of size {k} | it fits the pot\n"
                     for k in (1, 2, 3))
             + "".join(f"2026-10-17 | DF{k} RULING | - a ladle of size {k}; reco - | the cook: "
                       "\"go with reco on all defaults\"; the default as written\n"
                       for k in (1, 2, 3))
             + "2026-10-18 | D1 RULING | - a glass lid; reco - | the cook: \"go with reco\"\n")
    CURRENT = V11.replace(" (a model; skill 0.11.0)", "")

    def m1(self, dec, plan=None, body=GOOD_BODY, **kw):
        return ids(run_cp(body, plan or self.V11, decisions=dec, **kw), "M1")

    def test_the_fixtures(self):
        self.assertNotEqual(self.V11, GOOD_BRIEF)
        self.assertEqual(cp.brief_records(self.V11).version, (0, 11))
        self.assertIsNone(cp.brief_records(self.CURRENT).version)
        self.assertIn("DF3", cp.brief_records(self.CURRENT).authority)

    # R2: under 0.11, a DEFAULT line then one RULING line of its id is one decision
    def test_m1_v011_a_default_then_its_ruling_is_one_decision(self):
        dec = GOOD_DECISIONS + self.PAIRS
        self.assertEqual(self.m1(dec), [])
        ruled = GOOD_BODY.replace("| D1: a glass lid | DEFAULT |", "| D1: a glass lid | RULING |")
        self.assertNotEqual(ruled, GOOD_BODY)
        self.assertEqual(self.m1(dec, body=ruled), [], "the body's row may carry either label")
        self.assertEqual(self.m1(dec, written_under=(0, 10)), [])
        kind = self.m1(dec.replace("D1 DEFAULT | a glass lid", "D1 RULING | A · a glass lid "
                                   "· reco A"))
        self.assertTrue(kind, "RULING then RULING")

    def test_m1_v012_the_pair_fails_and_says_what_to_do(self):
        fails = self.m1(GOOD_DECISIONS + self.PAIRS, self.CURRENT)
        want = ("D1 has a second line: a RULING that changes a DEFAULT takes a new id and carries "
                "`reverses D1`")
        self.assertTrue([f for f in fails if f.endswith(want)], fails)
        self.assertEqual(len([f for f in fails if "second line" in f]), 4, fails)

    def test_m1_any_other_second_line_fails_in_every_format(self):
        extra = {"RULING then RULING": "2026-10-19 | Q1 RULING | A · lid first · reco A | the "
                                       "cook: \"again\" · clause 5\n",
                 "DEFAULT then DEFAULT": "2026-10-19 | D1 DEFAULT | glass, again | twice · risk "
                                         "low\n",
                 "RULING then DEFAULT": "2026-10-19 | A3 DEFAULT | dropped | as recommended · "
                                        "risk low\n"}
        for case, line in extra.items():
            for plan in (self.V11, self.CURRENT):
                with self.subTest(case=case, v011=plan is self.V11):
                    fails = self.m1(GOOD_DECISIONS + line, plan)
                    self.assertTrue([f for f in fails if f.endswith("has a second line")], fails)
        third = GOOD_DECISIONS + self.PAIRS + "2026-10-19 | DF2 RULING | - again; reco - | twice\n"
        fails = self.m1(third)
        self.assertEqual(fails, ["FAIL M1 decisions.md:11: DF2 has a third line"])

    def test_m1_v012_a_new_id_reverses_a_default(self):
        plan = self.CURRENT.replace(D1_S9, D1_S9 + " the cook sees the soup |\n| A4 | 2026-10-19 | "
                                    "the human (\"steel\") | §2 2a | glass lid → steel lid | it "
                                    "lasts")
        body = GOOD_BODY.replace("| E1: the lid is glass |", "| A4: a steel lid | RULING | "
                                 "steel | it lasts |\n| E1: the lid is glass |")
        line = ("2026-10-19 | A4 RULING | B · a steel lid · reco A · reverses {} · clause 5 | the "
                "human: \"steel\"\n")
        self.assertEqual(self.m1(GOOD_DECISIONS + line.format("D1"), plan, body), [])
        fails = self.m1(GOOD_DECISIONS + line.format("D9"), plan, body)
        self.assertTrue([f for f in fails if "reverses" in f], fails)

    # R1: a 0.12 RULING line carries `clause <n>` or `clause -`, a DEFAULT line `risk <level>`
    def test_m1_v012_a_ruling_line_carries_its_clause(self):
        self.assertEqual(self.m1(GOOD_DECISIONS, GOOD_BRIEF), [])
        bare = GOOD_DECISIONS.replace(" · clause 14", "")
        self.assertNotEqual(bare, GOOD_DECISIONS)
        fails = self.m1(bare, GOOD_BRIEF)
        self.assertEqual(fails, ["FAIL M1 decisions.md:2: A3 RULING carries no `clause <n>` (each "
                                 "clause of asks.md that applies, `-` when only a step names the "
                                 "ruling)"])
        for word, ok in (("clause -", True), ("clause 3 · clause 12", True), ("clause 0", False),
                         ("clause twelve", False), ("clauses 14", False)):
            with self.subTest(word=word):
                dec = GOOD_DECISIONS.replace("clause 14", word)
                self.assertEqual(self.m1(dec, GOOD_BRIEF) == [], ok)
        in_decision = bare.replace("· reco A | one reason", "· reco A · clause 14 | one reason")
        self.assertNotEqual(in_decision, bare)
        self.assertEqual(self.m1(in_decision, GOOD_BRIEF), [])

    def test_m1_v012_a_default_line_carries_its_risk(self):
        bare = GOOD_DECISIONS.replace(" · risk low", "")
        self.assertNotEqual(bare, GOOD_DECISIONS)
        fails = self.m1(bare, GOOD_BRIEF)
        self.assertEqual(fails, ["FAIL M1 decisions.md:3: D1 DEFAULT carries no `risk low`, "
                                 "`risk medium` or `risk high` (your estimate that the human "
                                 "changes it)"])
        for word, ok in (("risk medium", True), ("risk high", True), ("risk none", False),
                         ("risky", False)):
            with self.subTest(word=word):
                self.assertEqual(self.m1(GOOD_DECISIONS.replace("risk low", word), GOOD_BRIEF)
                                 == [], ok)
        moved = bare.replace("| a glass lid |", "| a glass lid · risk high |")
        self.assertEqual(self.m1(moved, GOOD_BRIEF), [], "in the decision cell")

    def test_m1_a_v011_record_is_not_read_for_clause_or_risk(self):
        bare = GOOD_DECISIONS.replace(" · clause 14", "").replace(" · clause 10", "").replace(
            " · risk low", "")
        notes = []
        self.assertEqual(ids(run_cp(GOOD_BODY, self.V11, decisions=bare, notes=notes), "M1"), [])
        self.assertIn("M1 (clause, risk) not applicable (pre-v0.12 format)", notes)
        self.assertTrue(self.m1(bare, GOOD_BRIEF))

    # D2: a commit after the readings that touches only the plans folder and the tickets
    def p14_repo(self, d, brief_at="docs/plans/soup-1/plan.md", plan=GOOD_BRIEF):
        repo = new_repo(Path(d) / "repo")
        commit(repo, "plan(soup-1): the brief", EARLY,
               {brief_at: plan, "tools/gate_lid.py": "print('spill=0')\n",
                "docs/plans/soup-1/gate/lid.py": "print('spill=0')\n",
                ".beans/soup-1.md": "# soup-1\n"})
        commit(repo, "fix: the lid", EARLY, {"src/pot.py": "lid = 1\n"})
        read_on = git(repo, "rev-parse", "HEAD")
        body = GOOD_BODY.replace(HEAD_LINE, f"Readings taken on head {read_on[:10]}.\n")
        return repo, body, str(repo / brief_at)

    def p14(self, d, change, brief_at="docs/plans/soup-1/plan.md", plan=GOOD_BRIEF, inside=True):
        repo, body, path = self.p14_repo(d, brief_at, plan)
        commit(repo, "docs: after the readings", EARLY, change)
        return ids(run_cp(body, plan, repo=repo, plan_path=path if inside else None), "P14")

    def test_p14_a_later_commit_inside_the_plans_folder_or_the_tickets_keeps_the_readings(self):
        passing = {"a lane report": {"docs/plans/soup-1/reports/3a/report.md": "all clear\n"},
                   "the brief's §9": {"docs/plans/soup-1/plan.md": GOOD_BRIEF + "\n"},
                   "a ticket": {".beans/soup-1.md": "# soup-1\n\nin review\n"},
                   "both": {"docs/plans/soup-1/decisions.md": GOOD_DECISIONS,
                            ".beans/soup-1.md": "# soup-1\n\ndone\n"}}
        for case, change in passing.items():
            with self.subTest(case=case), tmp() as d:
                self.assertEqual(self.p14(d, change), [])
        with tmp() as d:  # the brief outside --repo: the plans folder is docs/plans
            self.assertEqual(self.p14(d, {"docs/plans/soup-2/notes.md": "x\n"}, inside=False), [])

    def test_p14_a_later_commit_outside_them_or_one_a_gate_command_reads_is_stale(self):
        gate = GOOD_BRIEF.replace("`python3 tools/gate_lid.py`",
                                  "`python3 docs/plans/soup-1/gate/lid.py`")
        self.assertNotEqual(gate, GOOD_BRIEF)
        failing = {"a source file": ({"src/pot.py": "lid = 2\n"}, GOOD_BRIEF),
                   "a source file and a report": ({"src/pot.py": "lid = 2\n",
                                                   "docs/plans/soup-1/reports/r.md": "x\n"},
                                                  GOOD_BRIEF),
                   "a gate script in the plans folder": (
                       {"docs/plans/soup-1/gate/lid.py": "print('spill=1')\n"}, gate),
                   "docs outside the plans folder": ({"docs/guide.md": "x\n"}, GOOD_BRIEF)}
        for case, (change, plan) in failing.items():
            with self.subTest(case=case), tmp() as d:
                fails = self.p14(d, change, plan=plan)
                self.assertTrue(fails and "stale" in fails[0], fails)

    def test_p14_the_plans_folder_holds_the_briefs_own_folder(self):
        at = "notes/briefs/soup-1/plan.md"
        with tmp() as d:
            self.assertEqual(self.p14(d, {"notes/briefs/soup-1/reports/r.md": "x\n"}, at), [])
        with tmp() as d:
            self.assertTrue(self.p14(d, {"docs/plans/soup-1/reports/r.md": "x\n"}, at))
        with tmp() as d:  # a head that names no commit stays stale
            repo, body, path = self.p14_repo(d)
            body = body.replace("Readings taken on head", "Readings taken on head 0bad1dea; head")
            fails = ids(run_cp(body, repo=repo, plan_path=path), "P14")
            self.assertTrue([f for f in fails if "0bad1dea" in f], fails)

    def test_p14_the_lane_read_a_commit_whose_source_equals_the_head(self):
        # the open ticket's case: the lane read the code commit; the gate readings name the head,
        # one commit later, which only adds the lane's report under the plans folder
        with tmp() as d:
            repo, body, path = self.p14_repo(d)
            lane = git(repo, "rev-parse", "HEAD")
            commit(repo, "docs: the lane's report", EARLY,
                   {"docs/plans/soup-1/reports/3a/report.md": "all clear\n"})
            head = git(repo, "rev-parse", "HEAD")
            body = body.replace(f"Readings taken on head {lane[:10]}.",
                                f"Readings taken on head {head[:10]}; lane 3a read head "
                                f"{lane[:10]}.")
            self.assertEqual(ids(run_cp(body, repo=repo, plan_path=path), "P14"), [])

    # D7: a `style` decline holds its before-and-after readings, or `names no input`
    STYLE = "| (review) the lid rattles | DECLINE | — | `style`: a sound{} |"
    SEEN = "; before `2 dB` · after `2 dB`"  # GOOD_BODY's two pasted readings

    def p3(self, words, plan=GOOD_BRIEF):
        body = GOOD_BODY.replace(self.STYLE.format(self.SEEN),
                                 self.STYLE.format(words))
        self.assertIn(self.STYLE.format(words), body)
        return ids(run_cp(body, plan), "P3")

    def test_p3_v012_a_style_decline_shows_its_readings(self):
        fails = self.p3("")
        self.assertEqual(len(fails), 1, fails)
        self.assertIn("names no input", fails[0])
        self.assertIn("before and after", fails[0])
        self.assertTrue(self.p3("; `listen.sh` reads 2 dB before"), "before alone")

    def test_p3_v012_either_form_passes(self):
        self.assertEqual(self.p3("; `listen.sh` reads `2 dB` before and `2 dB` after"), [])
        self.assertEqual(self.p3("; the comment names no input"), [])
        self.assertEqual(self.p3("; Names No Input"), [])

    def test_p3_a_v011_record_is_not_read_for_style(self):
        notes = []
        body = GOOD_BODY.replace(self.STYLE.format(self.SEEN),
                                 self.STYLE.format(""))
        self.assertEqual(ids(run_cp(body, self.V11, notes=notes), "P3"), [])
        self.assertIn("P3 (style) not applicable (pre-v0.12 format)", notes)
        self.assertEqual(ids(run_cp(body, written_under=(0, 11)), "P3"), [])


# ---- round 12 review fixes: P14 reads a wider exemption rule (item 1), M1's clause names a clause
# of asks.md (item 2), a `style` decline pastes two readings (item 3), P4 names the stop row
# (item 4), M1 reads the "whose ruling" ids (item 5) -------------------------------------------

class RulesRound12Fixes(unittest.TestCase):
    p14_repo = RulesRound12.p14_repo
    p14 = RulesRound12.p14
    m1 = RulesRound12.m1
    p3 = RulesRound12.p3
    V11 = RulesRound12.V11
    STYLE, SEEN = RulesRound12.STYLE, RulesRound12.SEEN

    @staticmethod
    def gate(command):
        plan = GOOD_BRIEF.replace("`python3 tools/gate_lid.py`", f"`{command}`")
        assert plan != GOOD_BRIEF
        return plan

    def stale(self, command, change):
        """P14's FAIL lines when a later commit makes `change` and §5 R1 runs `command`."""
        with tmp() as d:
            return self.p14(d, change, plan=self.gate(command))

    # item 1: P14's exemption
    def test_p14_a_command_that_names_the_root_reads_every_path(self):
        report = {"docs/plans/soup-1/report.md": "all clear\n"}
        for command in ("ruff check .", "pytest ./"):
            with self.subTest(command=command):
                fails = self.stale(command, report)
                self.assertTrue(fails and "stale" in fails[0], fails)

    def test_p14_a_glob_names_the_folder_before_its_first_glob_character(self):
        fails = self.stale("python3 docs/plans/*/gate/lid.py",
                           {"docs/plans/soup-1/plan.md": GOOD_BRIEF + "\n"})
        self.assertTrue(fails and "stale" in fails[0], fails)
        self.assertIn("`docs/plans/*/gate/lid.py`", fails[0])
        fresh = self.stale("node --test scripts/test/*.test.mjs",
                           {"docs/plans/soup-1/report.md": "all clear\n"})
        self.assertEqual(fresh, [], "the glob's folder is elsewhere")
        self.assertEqual(cp.p14_named("`python3 */gate/lid.py`"), {("", "*/gate/lid.py")})

    def test_p14_a_span_that_is_no_path_names_nothing(self):
        # a §5 rule also quotes readings and expected values: they are no commands
        for span in ("??", "[b, a]", ".*", "***", "[a-z0-9._-]", "hybrid[1] == 1.0",
                     ". then the lid", "--sep=?", "x == []", "lids[0]"):
            with self.subTest(span=span):
                self.assertNotIn("", {g for g, _t in cp.p14_named(f"`{span}`")})
        # the forms that name the root still do
        for span in ("ruff check .", "pytest ./", "python3 */gate/lid.py", "grep -c x *.md",
                     "grep -rc x --include=*.md", "grep -rn lid *", "DIR=. make check"):
            with self.subTest(span=span):
                self.assertIn("", {g for g, _t in cp.p14_named(f"`{span}`")})
        fresh = self.stale("python3 tools/gate_lid.py`; an untracked file reads `??",
                           {".beans/t-0001.md": "a note\n"})
        self.assertEqual(fresh, [], "a reading quoted in the rule names no path")

    def test_p14_an_option_or_variable_value_is_read_as_a_path(self):
        for command, path in (("ruff check --config=docs/plans/soup-1/lint.md src", "lint.md"),
                              ("DATA=docs/plans/soup-1/pots.md python3 tools/gate.py", "pots.md")):
            with self.subTest(command=command):
                fails = self.stale(command, {f"docs/plans/soup-1/{path}": "x\n"})
                self.assertTrue(fails and "stale" in fails[0], fails)

    def test_p14_a_file_under_the_plans_folder_that_is_not_markdown_voids_the_reading(self):
        fails = self.stale("python3 tools/gate.py", {"docs/plans/soup-1/gate/pots.json": "[]\n"})
        self.assertEqual(len(fails), 1, fails)
        self.assertRegex(fails[0], r"^FAIL P14 line \d+: a stale reading: Verification read "
                                   r"head [0-9a-f]+, --head is [0-9a-f]{12}; ")
        self.assertTrue(fails[0].endswith("; docs/plans/soup-1/gate/pots.json differs and is not "
                                          "a ticket or a Markdown record under the plans folder "
                                          "(docs/plans)"), fails)
        fails = self.stale("pytest -q", {"docs/plans/soup-1/test_lid.py": "def test_x(): pass\n"})
        self.assertTrue(fails and "test_lid.py" in fails[0], fails)
        self.assertEqual(self.stale("pytest -q", {"docs/plans/soup-1/NOTES.MD": "x\n"}), [],
                         "the .md test reads any letter case")

    def test_p14_a_path_that_is_not_utf8_gives_a_verdict(self):
        with tmp() as d:
            repo, body, path = self.p14_repo(d)
            blob = subprocess.run(["git", "-C", str(repo), "hash-object", "-w", "--stdin"],
                                  input=b"x\n", capture_output=True, env=GIT_ENV, check=True)
            entry = (b"100644 " + blob.stdout.strip() + b"\tdocs/plans/soup-1/\xff.md\n")
            r = subprocess.run(["git", "-C", str(repo), "update-index", "--index-info"],
                               input=entry, capture_output=True, env=GIT_ENV)
            if r.returncode:
                self.skipTest(f"git refuses the name: {r.stderr.decode(errors='replace')}")
            env = dict(GIT_ENV, GIT_AUTHOR_DATE=EARLY, GIT_COMMITTER_DATE=EARLY)
            subprocess.run(["git", "-C", str(repo), "commit", "-q", "-m", "docs: a note"],
                           check=True, env=env)
            b = Path(d) / "body.md"
            b.write_text(body, encoding="utf-8")
            r = subprocess.run([sys.executable, "-B", str(HERE / "check_pr.py"), path, str(b),
                                "--repo", str(repo)], capture_output=True, text=True, env=GIT_ENV)
            self.assertIn(r.returncode, (0, 1), r.stdout + r.stderr)
            self.assertNotIn("CRASH", r.stdout)
            self.assertNotIn("FAIL P14", r.stdout, "a Markdown record under the plans folder")

    def test_p14_the_tickets_folder_is_an_option(self):
        change = {"tickets/t-0001.md": "# t-0001\n"}
        with tmp() as d:
            repo, body, path = self.p14_repo(d)
            commit(repo, "tickets: t-0001", EARLY, change)
            self.assertEqual(ids(run_cp(body, repo=repo, plan_path=path, tickets="tickets"),
                                 "P14"), [])
            fails = ids(run_cp(body, repo=repo, plan_path=path), "P14")
            self.assertTrue(fails and fails[0].endswith("; tickets/t-0001.md differs and is not a "
                                                        "ticket or a Markdown record under the "
                                                        "plans folder (docs/plans)"), fails)
            b = Path(d) / "body.md"
            b.write_text(body, encoding="utf-8")
            code, out = main_out(cp, [path, str(b), "--repo", str(repo), "--tickets", "tickets/"])
            self.assertNotIn("FAIL P14", out)
        self.assertIn("[--tickets FOLDER]", cp.__doc__.split("\n\n")[1])

    def test_p14_a_repo_below_the_top_folder_has_no_exemption(self):
        with tmp() as d:
            repo, body, path = self.p14_repo(d)
            commit(repo, "beans: soup-1 in review", EARLY, {".beans/soup-1.md": "# soup-1\n\nx\n"})
            fails = ids(run_cp(body, repo=repo / "src", plan_path=path), "P14")
            self.assertEqual(len(fails), 1, fails)
            self.assertIn("stale", fails[0])
            self.assertIn("not the top folder", fails[0])

    def test_p14_controls_as_before(self):
        command = "python3 docs/plans/soup-1/gate/lid.py"
        self.assertEqual(self.stale(command, {"docs/plans/soup-1/plan.md": GOOD_BRIEF + "\n",
                                              ".beans/t-0001.md": "# t-0001\n"}), [])
        fails = self.stale(command, {"docs/plans/soup-1/gate/lid.py": "print('spill=1')\n"})
        self.assertTrue(fails and "stale" in fails[0], fails)
        md = self.stale("python3 tools/gate.py --notes docs/plans/soup-1/notes.md",
                        {"docs/plans/soup-1/notes.md": "x\n"})
        self.assertTrue(md and md[0].endswith("; docs/plans/soup-1/notes.md differs and §5 R1 "
                                              "names it (`docs/plans/soup-1/notes.md`)"), md)

    # item 2: a clause names a clause of asks.md
    def test_clauses_matches_asks_md(self):
        lines = (HERE / "asks.md").read_text(encoding="utf-8").splitlines()
        a = next(k for k, x in enumerate(lines) if x.startswith("**Wait (a RULING)**"))
        z = next(k for k, x in enumerate(lines) if k > a and x.startswith("**Go on and list"))
        items = [x for x in lines[a:z] if re.match(r"^\s*\d+\.\s", x)]
        self.assertEqual(len(items), cp.CLAUSES)

    def test_m1_v012_a_clause_beyond_asks_md_fails(self):
        for n in (15, 99, 1000000):
            with self.subTest(n=n):
                dec = GOOD_DECISIONS.replace("clause 14", f"clause {n}")
                self.assertEqual(self.m1(dec, GOOD_BRIEF),
                                 [f"FAIL M1 decisions.md:2: clause {n} names no clause of asks.md "
                                  "(1 to 14)"])
        two = GOOD_DECISIONS.replace("clause 14", "clause 3 · clause 15")
        self.assertEqual(self.m1(two, GOOD_BRIEF), ["FAIL M1 decisions.md:2: clause 15 names no "
                                                    "clause of asks.md (1 to 14)"])
        for word, ok in (("clause 14", True), ("clause 1", True), ("clause -", True),
                         ("clause 0", False), ("clause -1", False)):
            with self.subTest(word=word):
                dec = GOOD_DECISIONS.replace("clause 14", word)
                self.assertEqual(self.m1(dec, GOOD_BRIEF) == [], ok)
        self.assertEqual(self.m1(GOOD_DECISIONS.replace("clause 14", "clause 15"), self.V11), [],
                         "a 0.11 record is not read for clause")

    # item 3: a `style` decline pastes two readings, or names no input
    def test_p3_v012_a_style_decline_needs_two_pasted_readings(self):
        rows = {"no span": "| (review) the gate reads the wrong pot | DECLINE | — | `style`: "
                           "looked at before the gate, nothing to do after all |",
                "one span": "| (review) the lid rattles | DECLINE | — | `style`: reproduction "
                            "pasted before and after the rename: `True False` |",
                "links": "| (review) the lid rattles | DECLINE | — | `style`: a sound, not a "
                         "spill; see [before](x) [after](y) |"}
        row0 = self.STYLE.format(self.SEEN)
        for case, row in rows.items():
            with self.subTest(case=case):
                fails = ids(run_cp(GOOD_BODY.replace(row0, row)), "P3")
                self.assertEqual(len(fails), 1, fails)
                self.assertIn("two pasted readings", fails[0])
                self.assertNotIn("the words `before` and `after`", fails[0])
        good = ("| (review) the lid rattles | DECLINE | — | `style`: before `True False` · after "
                "`True False`; equal |")
        self.assertEqual(ids(run_cp(GOOD_BODY.replace(row0, good)), "P3"), [])
        words = ids(run_cp(GOOD_BODY.replace(row0, self.STYLE.format("; `2 dB` and `2 dB`"))),
                    "P3")
        self.assertEqual(len(words), 1, words)
        self.assertIn("the words `before` and `after`", words[0])
        self.assertNotIn("two pasted readings", words[0])

    def test_the_skeleton_shows_the_style_row(self):
        sk = norm_ws(cp.SKELETON)
        self.assertIn("A `style` DECLINE pastes the reproduction's reading before and after (two "
                      "code spans, with the words before and after), or says `names no input`", sk)

    # item 4: a RULING asked at this stop
    def test_p4_a_ruling_asked_at_this_stop_names_the_stop_row(self):
        body = GOOD_BODY.replace("| E1: the lid is glass |", "| S1: a steel ladle | RULING | asked "
                                 "| waits on the cook |\n| E1: the lid is glass |")
        fails = ids(run_cp(body), "P4")
        self.assertEqual(len(fails), 1, fails)
        self.assertTrue(fails[0].endswith("(a RULING asked at this stop: give it a §9 row whose "
                                          "\"whose ruling\" cell reads `pending`)"), fails)
        plan = GOOD_BRIEF.replace(D1_S9, D1_S9 + " the cook sees the soup |\n| S1 | 2026-10-19 | "
                                  "pending | §2 2a | wooden ladle → steel ladle | asked")
        self.assertNotEqual(plan, GOOD_BRIEF)
        self.assertEqual(ids(run_cp(body, plan), "P4"), [])
        self.assertEqual(ids(run_cp(body, plan, decisions=GOOD_DECISIONS), "M1"), [])
        default = GOOD_BODY.replace("| E1: the lid is glass |", "| S1: a steel ladle | DEFAULT | "
                                    "kept | as recommended |\n| E1: the lid is glass |")
        fails = ids(run_cp(default), "P4")
        self.assertTrue(fails and "pending" not in fails[0], "a DEFAULT row gets no hint")

    # item 5: M1 reads the ids a "whose ruling" cell names
    def test_m1_a_run_time_ask_named_in_a_whose_ruling_cell(self):
        plan = GOOD_BRIEF.replace(D1_S9, D1_S9 + " the cook sees the soup |\n| A1 | 2026-01-02 | "
                                  "the human (R1, \"go with reco\") | §2 2a | a → b | c")
        # the real shape: the template names gate rules R1, R2, and runs number their asks so too
        self.assertIn("R1", cp.brief_records(plan).s5_ids)
        body = GOOD_BODY.replace("| E1: the lid is glass |", "| A1: a → b | RULING | done | c |"
                                 "\n| E1: the lid is glass |")
        dec = GOOD_DECISIONS + (
            "2026-01-02 | R1 RULING | A · go with reco · reco A | the human: \"go with reco\" · "
            "clause 10\n"
            "2026-01-02 | A1 RULING | A · a → b · reco A | the human: \"go with reco\" · "
            "clause 10\n")
        self.assertEqual(ids(run_cp(body, plan, decisions=dec), "M1"), [])
        stray = dec + "2026-01-03 | X9 RULING | A · a ladle · reco A | spare · clause 1\n"
        self.assertEqual(ids(run_cp(body, plan, decisions=stray), "M1"),
                         ["FAIL M1 decisions.md: X9 is in no §9 row, \"whose ruling\" cell, "
                          "`unruled:` line or authority clause"])
        gone = "".join(x for x in dec.splitlines(True) if "| A1 RULING" not in x)
        fails = ids(run_cp(body, plan, decisions=gone), "M1")
        self.assertIn("FAIL M1 decisions.md: A1 (RULING, §9 or `unruled:`) has no line", fails)

    # fix 2, item 1: P14's exemption needs the top folder of a work tree
    def test_p14_a_git_folder_or_a_bare_repo_has_no_exemption(self):
        with tmp() as d:
            repo, body, path = self.p14_repo(d)
            commit(repo, "beans: soup-1 in review", EARLY, {".beans/soup-1.md": "# soup-1\n\nx\n"})
            bare = Path(d) / "bare.git"
            subprocess.run(["git", "clone", "-q", "--bare", str(repo), str(bare)], check=True,
                           env=GIT_ENV, capture_output=True)
            for where in (repo / ".git", bare):
                with self.subTest(repo=where.name):
                    fails = ids(run_cp(body, repo=where, plan_path=path), "P14")
                    self.assertEqual(len(fails), 1, fails)
                    self.assertIn("stale", fails[0])
                    self.assertTrue(fails[0].endswith("; --repo is not the top folder of a work "
                                                      "tree"), fails)
            self.assertEqual(ids(run_cp(body, repo=repo, plan_path=path), "P14"), [],
                             "the work tree's top folder keeps the exemption")

    # fix 2, item 2: a record is a regular file
    def test_p14_a_link_or_a_submodule_entry_under_the_plans_folder_voids_the_reading(self):
        with tmp() as d:
            repo, body, path = self.p14_repo(d)
            (repo / "docs/plans/soup-1/link.md").symlink_to("plan.md")
            commit(repo, "docs: a link", EARLY)
            fails = ids(run_cp(body, repo=repo, plan_path=path), "P14")
            self.assertEqual(len(fails), 1, fails)
            self.assertTrue(fails[0].endswith("; docs/plans/soup-1/link.md differs and is a link "
                                              "or a submodule entry"), fails)
        with tmp() as d:
            repo, body, path = self.p14_repo(d)
            sha = git(repo, "rev-parse", "HEAD")
            git(repo, "update-index", "--add", "--cacheinfo",
                f"160000,{sha},docs/plans/soup-1/sub.md")
            env = dict(GIT_ENV, GIT_AUTHOR_DATE=EARLY, GIT_COMMITTER_DATE=EARLY)
            subprocess.run(["git", "-C", str(repo), "commit", "-q", "-m", "docs: a submodule"],
                           check=True, env=env)
            fails = ids(run_cp(body, repo=repo, plan_path=path), "P14")
            self.assertEqual(len(fails), 1, fails)
            self.assertTrue(fails[0].endswith("; docs/plans/soup-1/sub.md differs and is a link "
                                              "or a submodule entry"), fails)

    # fix 2, item 3: a command's argument names a folder by its bare name
    def test_p14_a_bare_folder_name_in_a_command_names_that_folder(self):
        notes = {"docs/plans/soup-1/notes.md": "x\n"}
        for command, tok in (("pytest docs", "docs"),
                             ("python3 tools/gate.py --root docs", "docs"),
                             ("cd docs && pytest -q", "docs")):
            with self.subTest(command=command):
                fails = self.stale(command, notes)
                self.assertEqual(len(fails), 1, fails)
                self.assertTrue(fails[0].endswith("; docs/plans/soup-1/notes.md differs and §5 R1 "
                                                  f"names it (`{tok}`)"), fails)
        self.assertIn(("docs", "--root=docs"), cp.p14_named("`tools/gate.py --root=docs`"))
        self.assertNotIn(("docs", "docs"), cp.p14_named("`docs --help`"), "a first token")
        self.assertNotIn("", {g for g, _t in cp.p14_named("`ls ''`")}, "an empty token")

    def test_p14_a_rule_that_quotes_readings_stays_fresh(self):
        rule = ("- **R1 the lid holds.** `python3 tools/gate_lid.py` reads `failed: 0` and "
                "`ran ≥ 40`. Dataset: the stand-in pot. Settle: once.")
        plan = re.sub(r"^- \*\*R1 the lid holds\.\*\*.*$", rule, GOOD_BRIEF, flags=re.M)
        self.assertIn(rule, plan)
        self.assertEqual(set(cp.spans(cp.brief_records(plan).s5_rules["R1"])),
                         {"python3 tools/gate_lid.py", "failed: 0", "ran ≥ 40"})
        with tmp() as d:
            self.assertEqual(self.p14(d, {".beans/t-0001.md": "# t-0001\n"}, plan=plan), [])

    # third pass: a lone `/` in a quoted reading, or an absolute path, names nothing in --repo
    def test_p14_a_slash_in_a_reading_or_an_absolute_path_names_nothing(self):
        self.assertEqual({p for p, _t in cp.p14_named("`passed 40 / 40`")}, {"40"})
        self.assertEqual(cp.p14_named("`cat /etc/hosts //`"), set())
        self.assertEqual({p for p, _t in cp.p14_named("`ls docs/..`")}, {""})
        rule = ("- **R1 the lid holds.** `python3 tools/gate_lid.py` reads `passed 40 / 40`. "
                "Dataset: the stand-in pot. Settle: once.")
        plan = re.sub(r"^- \*\*R1 the lid holds\.\*\*.*$", rule, GOOD_BRIEF, flags=re.M)
        self.assertIn(rule, plan)
        with tmp() as d:
            self.assertEqual(self.p14(d, {".beans/t-0001.md": "# t-0001\n"}, plan=plan), [])

    # fix 2, item 4: a reason label or white space is no pasted reading
    def test_p3_v012_a_reason_label_or_white_space_is_no_reading(self):
        row0 = self.STYLE.format(self.SEEN)
        rows = {"style:": "| (review) the lid rattles | DECLINE | — | `style:` before `2 dB`, "
                          "same after |",
                "Style.": "| (review) the lid rattles | DECLINE | — | `Style.` before `2 dB`, "
                          "same after |",
                "white space": "| (review) the lid rattles | DECLINE | — | `style`: before ` ` "
                               "· after `  ` |"}
        for case, row in rows.items():
            with self.subTest(case=case):
                fails = ids(run_cp(GOOD_BODY.replace(row0, row)), "P3")
                self.assertEqual(len(fails), 1, fails)
                self.assertIn("two pasted readings", fails[0])

    # fix 2, item 5, as corrected: an id named in a "whose ruling" cell is that row's ask, and
    # its line is of the row's kind
    def whose(self, cell, lines, base=GOOD_BRIEF):
        plan = base.replace(D1_S9, D1_S9 + " the cook sees the soup |\n| A1 | 2026-01-02 | "
                            f"{cell} | §2 2a | a → b | c")
        self.assertNotEqual(plan, base)
        kind = "DEFAULT" if cell.startswith("default") else "RULING"
        body = GOOD_BODY.replace("| E1: the lid is glass |", f"| A1: a → b | {kind} | done | c |"
                                 "\n| E1: the lid is glass |")
        own = ("2026-01-02 | A1 DEFAULT | a → b | c · risk low\n" if kind == "DEFAULT" else
               "2026-01-02 | A1 RULING | A · a → b · reco A | the human: \"b\" · clause 10\n")
        return ids(run_cp(body, plan, decisions=GOOD_DECISIONS + own + lines), "M1")

    def test_m1_an_ask_named_in_a_default_rows_cell_is_a_default_line(self):
        self.assertEqual(self.whose("default (D11)", "2026-01-03 | D11 DEFAULT | x | y · risk "
                                                     "low\n"), [])
        for cell in ("default (D11)", "default, not D11"):
            with self.subTest(cell=cell):
                fails = self.whose(cell, "2026-01-03 | D11 RULING | A · x · reco A | the human: "
                                         "\"x\" · clause 1\n")
                self.assertEqual(fails, ["FAIL M1 decisions.md: D11 is RULING there; the §9 row "
                                         "that names it is marked `default`"])

    def test_m1_an_ask_may_share_its_id_with_a_gate_rule(self):
        self.assertIn("R1", cp.brief_records(GOOD_BRIEF).s5_ids)
        self.assertEqual(self.whose("the human (R1)", "2026-01-03 | R1 RULING | A · x · reco A | "
                                                      "the human: \"x\" · clause 1\n"), [])
        self.assertEqual(self.whose("the human (R1)", "2026-01-03 | R1 DEFAULT | x | y · risk "
                                                      "low\n"),
                         ["FAIL M1 decisions.md: R1 is DEFAULT there; a §9 row names it as whose "
                          "ruling"])

    def test_m1_v011_a_pair_named_in_a_whose_ruling_cell(self):
        # before 0.12 an explicit go made a listed default a RULING: both labels were true, so a
        # pair that took the recommendation may be named by a row of either kind
        v11 = RulesRound12.V11
        pair = ("2026-01-02 | D11 DEFAULT | a ladle | it fits\n"
                "2026-01-03 | D11 RULING | {} | the cook: \"go\"\n")
        for cell in ("the human (D11)", "default (D11)"):
            with self.subTest(cell=cell):
                self.assertEqual(self.whose(cell, pair.format("A: a ladle; reco A"), v11), [])
                self.assertEqual(self.whose(cell, pair.format("- a ladle; reco -"), v11), [])
        self.assertEqual(self.whose("default (D11)", pair.format("B: a spoon; reco A"), v11),
                         ["FAIL M1 decisions.md: D11 is RULING there; the §9 row that names it "
                          "is marked `default`"])
        self.assertEqual(self.whose("the human (D11)", pair.format("B: a spoon; reco A"), v11), [])

    def test_m1_an_ask_named_in_a_whose_ruling_cell_is_a_ruling_line(self):
        self.assertEqual(self.whose("the human (B7)", "2026-01-03 | B7 RULING | A · x · reco A | "
                                                      "the human: \"x\" · clause 1\n"), [])
        self.assertEqual(self.whose("the human (B7)", "2026-01-03 | B7 DEFAULT | x | y · risk "
                                                      "low\n"),
                         ["FAIL M1 decisions.md: B7 is DEFAULT there; a §9 row names it as whose "
                          "ruling"])

    # fix 2, item 6: a pending row at the final check
    S1_ROW = " the cook sees the soup |\n| S1 | 2026-10-19 | pending | §2 2a | wooden ladle → " \
             "steel ladle | asked"

    def pending(self, plan, **kw):
        plan = plan.replace(D1_S9, D1_S9 + self.S1_ROW)
        body = GOOD_BODY.replace("| E1: the lid is glass |", "| S1: a steel ladle | RULING | "
                                 "asked | waits on the cook |\n| E1: the lid is glass |")
        line = next(k for k, x in enumerate(plan.splitlines()) if x.startswith("| S1 |")) + 1
        return plan, body, line

    def test_p4_v012_a_pending_row_fails_before_the_pull_request(self):
        plan, body, n = self.pending(GOOD_BRIEF)
        self.assertEqual(ids(run_cp(body, plan), "P4"), [], "a stop check: as before")
        with tmp() as d:
            repo, _body, path = self.p14_repo(d)
            self.assertEqual(ids(run_cp(body, plan, repo=repo, plan_path=path), "P4"),
                             [f"FAIL P4 §9 line {n}: S1 still reads `pending`: record whose "
                              "ruling it is before the pull request opens"])
            v11, body, _n = self.pending(self.V11)
            notes = []
            self.assertEqual(ids(run_cp(body, v11, repo=repo, plan_path=path, notes=notes),
                                 "P4"), [])
            self.assertIn("P4 (a pending §9 row) not applicable (pre-v0.12 format)", notes)
        ruled = plan.replace("| S1 | 2026-10-19 | pending |", "| S1 | 2026-10-19 | ruled in A9 |")
        with tmp() as d:
            repo, _body, path = self.p14_repo(d)
            self.assertEqual(ids(run_cp(body, ruled, repo=repo, plan_path=path), "P4"), [])

    def test_m1_a_stop_rows_line_names_the_stop_row(self):
        plan, body, _n = self.pending(GOOD_BRIEF)
        dec = GOOD_DECISIONS + ("2026-10-19 | S1 RULING | B · a steel ladle · reco A | the cook: "
                                "\"steel\" · clause 1\n")
        for p in (plan, self.pending(self.V11)[0]):
            with self.subTest(v011=p is not plan):
                self.assertEqual(ids(run_cp(body, p, decisions=dec), "M1"),
                                 ["FAIL M1 decisions.md: S1's §9 row still reads `pending` (or "
                                  "`ruled in`): a stop row has no line"])

    # fix 2, item 7: --tickets refuses a folder outside --repo
    def test_tickets_outside_the_repo_is_unusable(self):
        with tmp() as d:
            plan, body = Path(d) / "plan.md", Path(d) / "body.md"
            plan.write_text(GOOD_BRIEF, encoding="utf-8")
            body.write_text(GOOD_BODY, encoding="utf-8")
            for folder in ("/abs", "..", ""):
                with self.subTest(folder=folder):
                    code, out = main_out(cp, [str(plan), str(body), "--tickets", folder])
                    self.assertEqual(code, 2, out)
                    self.assertIn("UNUSABLE: --tickets needs a folder inside --repo", out)

    # fix 2, item 8: a 0.11 pair reads as DEFAULT only when the RULING took the recommendation
    def pair(self, ruling):
        plan = self.V11.replace("unruled: none", "unruled: DF1 the ladle — default size 1")
        self.assertNotEqual(plan, self.V11)
        body = GOOD_BODY.replace("| E1: the lid is glass |", "| DF1: the ladle | DEFAULT | size 1 "
                                 "| as recommended |\n| E1: the lid is glass |")
        dec = GOOD_DECISIONS + ("2026-10-17 | DF1 DEFAULT | size 1 | it fits the pot\n"
                                f"2026-10-18 | DF1 RULING | {ruling}\n")
        return plan, body, dec

    def test_m1_v011_a_pair_that_did_not_take_the_recommendation_is_a_ruling(self):
        plan, body, dec = self.pair("B: size 3 | reco A; the cook: \"the big one\"")
        fails = ids(run_cp(body, plan, decisions=dec), "M1")
        self.assertIn("FAIL M1 decisions.md: DF1 is RULING there, DEFAULT in the brief", fails)
        self.assertIn("FAIL M1 body: DF1 is RULING in decisions.md, DEFAULT in the Decisions "
                      "table", fails)
        for ruling in ("A: size 1 | reco A; the cook: \"go\"",
                       "- size 1; reco - | the cook: \"go with reco on all defaults\""):
            with self.subTest(ruling=ruling):
                plan, body, dec = self.pair(ruling)
                self.assertEqual(ids(run_cp(body, plan, decisions=dec), "M1"), [])
        plan, body, dec = self.pair("**A** size 1 | reco: a; the cook: \"go\"")
        self.assertEqual(ids(run_cp(body, plan, decisions=dec, written_under=(0, 10)), "M1"), [])
        fails = ids(run_cp(body, plan, decisions=dec), "M1")
        self.assertFalse([f for f in fails if "there," in f], fails)

    def test_took_the_recommendation(self):
        line = "2026-10-18 | DF1 RULING | {} | {}"
        for dec, why, took in (("A: wood", "reco A", True), ("**A** wood", "reco: a", True),
                               ("(A) wood", "reco (A)", True), ("a: wood", "reco A", True),
                               ("a) wood", "RECO a", True), ("- nothing", "reco -", True),
                               ("B: steel", "the cook", True), ("B: steel", "reco A", False),
                               ("B: steel", "reco -", False), ("- nothing", "reco A", False),
                               ("a steel spoon", "reco A", False), ("[A] wood", "reco A", True),
                               ("_A_ wood", "reco A", True), ("__A__ wood", "reco A", True),
                               ("[a] wood", "reco a", True), ("a. wood", "reco a", True),
                               ("an oak spoon", "reco a", False), ("A1 wood", "reco A", False)):
            with self.subTest(dec=dec, why=why):
                self.assertEqual(cp.took_reco(line.format(dec, why)), took)


class FreezeRound11(unittest.TestCase):
    def test_the_fixture_holds_r1_on_one_line(self):
        self.assertIn(R1_RULE, GOOD_BRIEF)

    # red test 2: the authority clause's `DF1 to DF6` is a range for P4, M1 and F11
    def test_df_to_range_in_the_authority_clause(self):
        plan = GOOD_BRIEF.replace("authority: the ticket's ruling Q1 (lid first)",
                                  "authority: the ticket's ruling Q1 (lid first) and defaults DF1 "
                                  "to DF6")
        self.assertNotEqual(plan, GOOD_BRIEF)
        body = GOOD_BODY.replace("| E1: the lid is glass | DEFAULT |",
                                 "| DF3: a deeper pot | DEFAULT |")
        dec = GOOD_DECISIONS + "".join(f"2026-10-17 | DF{k} DEFAULT | a deeper pot | as "
                                       "recommended · risk low\n" for k in range(2, 6))
        for cid in ("P4", "M1"):
            with self.subTest(cid=cid):
                self.assertEqual(ids(run_cp(body, plan, decisions=dec), cid), [])
                self.assertTrue(ids(run_cp(body, decisions=dec), cid), "no clause, no DF3")
        self.assertEqual(ids(run_fc(plan, decisions=dec), "F11"), [])
        self.assertEqual(len(ids(run_fc(GOOD_BRIEF, decisions=dec), "F11")), 4, "no clause")

    # P5: a test-suite rule reads a floor, never an exact count
    def test_f12_a_suite_rule_compared_to_an_exact_count(self):
        floor = suite_rule("python3 -m pytest -q", "`failed: 0` and `ran ≥ 42`, with ran printed",
                           "ran=42 failed=0")
        exact = {"pytest": suite_rule("python3 -m pytest -q", "`passed=` and `failed=`",
                                      "passed=42 failed=0"),
                 "npm": suite_rule("npm test", "`tests = 42` and `failed: 0`", "tests=42 failed=0"),
                 "unittest": suite_rule("python3 -m unittest test_lid", "`Ran 42 tests` and `OK`",
                                        "Ran 42 tests OK")}
        self.assertEqual(ids(run_fc(GOOD_BRIEF.replace(R1_RULE, R1_RULE + floor)), "F12"), [])
        self.assertEqual(run_fc(GOOD_BRIEF.replace(R1_RULE, R1_RULE + floor), LISTING), [])
        for case, rule in exact.items():
            with self.subTest(case=case):
                self.assertTrue(ids(run_fc(GOOD_BRIEF.replace(R1_RULE, R1_RULE + rule)), "F12"))
        self.assertEqual(ids(run_fc(GOOD_BRIEF), "F12"), [], "`spill=0` runs no test runner")

    # P2: a "before merge" condition belongs in §5
    def test_f13_before_merge_outside_the_gate(self):
        bad = GOOD_BRIEF.replace("The pot boils over (`pot.py:3`).",
                                 "The pot boils over (`pot.py:3`). Taste it before merge.")
        good = GOOD_BRIEF.replace("- suite and lint per run steps 3–4",
                                  "- suite and lint per run steps 3–4, before merge")
        self.assertNotEqual(bad, GOOD_BRIEF)
        self.assertNotEqual(good, GOOD_BRIEF)
        self.assertTrue(ids(run_fc(bad), "F13"))
        self.assertEqual(ids(run_fc(good), "F13"), [])

    def test_the_new_freeze_rules_read_a_pre_v011_brief_as_not_applicable(self):
        old = V10_BRIEF.replace(R1_RULE, R1_RULE + suite_rule(
            "python3 -m pytest -q", "`passed=`", "passed=42")).replace(
            "The pot boils over (`pot.py:3`).", "The pot boils over (`pot.py:3`) before merge.")
        self.assertNotEqual(old, V10_BRIEF)
        out = run_fc(old)
        self.assertEqual([f for f in out if f.startswith("FAIL")], [])
        for cid in ("F12", "F13"):
            self.assertIn(f"{cid} not applicable (pre-v0.11 format)", out)


R2_RULE = ("\n- **R2 the suite holds.** `python3 -m pytest` reads `failed: 0` and `ran ≥ 40`, with ran "
           "printed. Dataset: the kitchen's tests. Settle: once. Dry run with the fix in: `failed: 0, "
           "ran 41`. FAIL reading (base): `failed: 1, ran 41`. Cannot run: no summary line, read FAIL.")
R2_ROW = "\n| §5 R2 the suite holds | `python3 -m pytest` | {} |"


def versioned(text, ver):
    """The brief with `skill <ver>` in its header (the format it was written under)."""
    return text.replace("planned 2026-10-18 at base", f"planned 2026-10-18 (a model; skill {ver}) "
                        "at base")


class FreezeRound12(unittest.TestCase):
    # R2: under 0.11 an explicit go to a DEFAULT wrote a RULING line under the same id; the
    # shape of a public record (three `unruled:` defaults, each DEFAULT then RULING)
    THREE = "".join(f"> **What this is about:** the {w}.\n\nunruled: D{k} the {w} — default {d}\n\n"
                    for k, w, d in ((2, "ladle", "steel"), (3, "spoon", "wood"),
                                    (4, "bowl", "a new ticket")))
    GO_TWICE = GOOD_DECISIONS + "".join(
        f"2026-10-18 | D{k} DEFAULT | the {w} | as recommended\n" for k, w in
        ((2, "ladle"), (3, "spoon"), (4, "bowl"))) + "".join(
        f"2026-10-18 | D{k} RULING | A: the {w} as listed | reco A; the human's go\n" for k, w in
        ((2, "ladle"), (3, "spoon"), (4, "bowl")))

    def plan(self, ver):
        return versioned(GOOD_BRIEF, ver).replace("unruled: none\n", self.THREE)

    def test_f10_a_default_then_a_ruling_of_the_same_id_is_a_default_under_011(self):
        out = run_fc(self.plan("0.11.0"), decisions=self.GO_TWICE)
        self.assertEqual(ids(out, "F10"), [], out)
        self.assertEqual([f for f in out if f.startswith("FAIL")], [], out)

    def test_f10_the_same_record_fails_under_012(self):
        out = ids(run_fc(self.plan("0.12.0"), decisions=self.GO_TWICE), "F10")
        self.assertEqual(len(out), 3, out)
        self.assertIn("D2 is a RULING", out[0])

    def test_f10_an_id_whose_only_line_is_a_ruling_fails_under_011(self):
        only = GOOD_DECISIONS + "2026-10-18 | D3 RULING | A: the spoon | the human: \"wood\"\n"
        first = GOOD_DECISIONS + ("2026-10-18 | D3 RULING | A: the spoon | the human: \"wood\"\n"
                                  "2026-10-18 | D3 DEFAULT | the spoon | as recommended\n")
        for name, dec in (("only line", only), ("first line", first)):
            with self.subTest(name):
                out = ids(run_fc(self.plan("0.11.0"), decisions=dec), "F10")
                self.assertEqual(len(out), 1, out)
                self.assertIn("D3 is a RULING", out[0])

    # D9: an empty listing while the lessons file holds lessons after its last marker
    NONE = GOOD_BRIEF.replace(GOOD_BRIEF.split("Lessons read:")[1].split("## 1.")[0],
                              " none.\n\n")
    LESSONS = ("# Lessons\n\n- Lesson (bread): a crust test read the oven twice\n\n"
               "## RETRO 2026-10-01 round 2\n\n")
    AFTER = "## soup-0 (2026-10-10)\n\n- **Lesson:** a timer test ran once.\n"

    def freeze(self, brief, lessons, ver="0.12.0", where="beside", extra=()):
        """Exit code and output of freeze_check on brief in plans/soup-1/, with an empty
        listing; lessons written beside the plans folder, or elsewhere and named by --lessons."""
        with tempfile.TemporaryDirectory() as d:
            plans = Path(d) / "plans"
            (plans / "soup-1").mkdir(parents=True)
            plan = plans / "soup-1" / "plan.md"
            plan.write_text(versioned(brief, ver) if ver else brief, encoding="utf-8")
            (Path(d) / "listing.txt").write_text("", encoding="utf-8")
            args = [str(plan), "--listing", str(Path(d) / "listing.txt"), *extra]
            if where == "beside":
                (plans / "lessons.md").write_text(lessons, encoding="utf-8")
            else:
                (Path(d) / "kept.md").write_text(lessons, encoding="utf-8")
                args += ["--lessons", str(Path(d) / "kept.md")]
            return main_out(fc, args)

    def test_f9_an_empty_listing_beside_a_lesson_after_the_marker(self):
        self.assertNotEqual(self.NONE, GOOD_BRIEF)
        code, out = self.freeze(self.NONE, self.LESSONS + self.AFTER, where="option")
        self.assertEqual(code, 1, out)
        self.assertRegex(out, r"(?m)^FAIL F9 --listing: .*1 lesson line.* after its last "
                         r"line starting `## RETRO`.*does not match")
        for form in ("* Lesson (soup-0):", "  - lesson:", "1. Lesson (soup-0):"):
            with self.subTest(form):
                code, out = self.freeze(self.NONE, self.LESSONS + self.AFTER.replace(
                    "- **Lesson:**", form), where="option")
                self.assertIn("FAIL F9 --listing", out)

    # the shape of a lessons file whose marker has summary lines: they are list items, and
    # the lessons after it were written one dated line each
    MARKER = ("# Lessons\n\nOne line per lesson.\n\n## RETRO 2026-10-01 (round 2)\n\n"
              "Runs since the last marker: soup-0, bread-3.\n- Adopted: one pan per soup (D1).\n"
              "- Lessons: 3, adopted or dropped; 1 carried.\n- Trap bank: no trap lost.\n\n")
    DATED = ("- 2026-10-10 soup-0 (#7): a timer test ran once.\n"
             "- 2026-10-12 bread-3 (#8): the oven was read cold.\n")

    def test_f9_a_marker_summary_line_is_no_lesson(self):
        code, out = self.freeze(self.NONE, self.MARKER, where="option")
        self.assertEqual((code, out.splitlines()[-1]), (0, "PASS"), out)
        code, out = self.freeze(self.NONE, self.MARKER + "### Lessons of soup-0\n\nNone.\n",
                                where="option")
        self.assertEqual((code, out.splitlines()[-1]), (0, "PASS"), "a heading is no lesson")

    def test_f9_a_dated_line_after_the_marker_is_a_lesson(self):
        code, out = self.freeze(self.NONE, self.MARKER + self.DATED, where="option")
        self.assertEqual(code, 1, out)
        self.assertRegex(out, r"(?m)^FAIL F9 --listing: .*2 lesson line")

    def test_f9_lessons_all_before_the_last_marker_pass(self):
        code, out = self.freeze(self.NONE, self.AFTER + self.LESSONS, where="option")
        self.assertEqual((code, out.splitlines()[-1]), (0, "PASS"), out)
        code, out = self.freeze(self.NONE, "# Lessons\n\nNone yet.\n", where="option")
        self.assertEqual((code, out.splitlines()[-1]), (0, "PASS"), "a title is no lesson")

    def test_f9_reads_the_lessons_file_beside_the_plans_folder(self):
        code, out = self.freeze(self.NONE, self.LESSONS + self.AFTER)
        self.assertEqual(code, 1, out)
        self.assertIn("FAIL F9 --listing", out)
        code, out = self.freeze(self.NONE, "- **Lesson (soup-0):** the timer ran once.\n")
        self.assertIn("1 lesson line", out, "no marker: the whole file is read")

    def test_f9_a_pre_012_record_is_not_read_against_the_lessons_file(self):
        for where in ("beside", "option"):
            with self.subTest(where):
                code, out = self.freeze(self.NONE, self.LESSONS + self.AFTER, ver="0.11.1",
                                        where=where)
                self.assertEqual((code, out.splitlines()[-1]), (0, "PASS"), out)


class FreezeRound12Fixes(unittest.TestCase):
    # F10 before 0.12: a DEFAULT then a RULING of the same id stays a default only when the
    # RULING took the recommendation (its letter is its reco), or carries no reco (before 0.11)
    SPOON = "> **What this is about:** the spoon.\n\nunruled: D3 the spoon — default wood\n\n"
    D3 = "2026-10-18 | D3 DEFAULT | the spoon: wood | as recommended\n"

    def f10(self, ver, ruling):
        plan = versioned(GOOD_BRIEF, ver).replace("unruled: none\n", self.SPOON)
        self.assertIn("unruled: D3", plan)
        dec = GOOD_DECISIONS + self.D3 + f"2026-10-18 | D3 RULING | {ruling}\n"
        return ids(run_fc(plan, decisions=dec), "F10")

    def test_f10_a_ruling_that_picked_another_option_is_a_ruling_under_011(self):
        out = self.f10("0.11.0", 'B: a steel spoon | reco A; the human: "steel, not wood"')
        self.assertEqual(len(out), 1, out)
        self.assertIn("D3 is a RULING", out[0])
        out = self.f10("0.11.0", 'A: a wooden spoon | reco -; the human: "wood"')
        self.assertEqual(len(out), 1, "the letter A is not the reco -: the id is a RULING")

    def test_f10_a_ruling_that_took_the_recommendation_stays_a_default_under_011(self):
        self.assertEqual(self.f10("0.11.0", 'A: a wooden spoon | reco A; the human: "go"'), [])

    def test_f10_a_ruling_with_no_reco_stays_a_default_under_010(self):
        self.assertEqual(self.f10("0.10.2", 'B: a steel spoon | the human: "steel"'), [])

    # F10 before 0.12: a go to a default with no lettered options wrote "- …; reco -": the
    # decision "-" equals the reco "-", so the pair took the recommendation
    def test_f10_a_dash_decision_with_reco_dash_stays_a_default_under_011(self):
        out = self.f10("0.11.0", '- the spoon: wood; reco - | the human: "go with reco on all '
                                 'defaults"')
        self.assertEqual(out, [])

    # F10 before 0.12: every other pair did not take the recommendation
    def test_f10_a_pair_whose_letters_differ_is_a_ruling_under_011(self):
        for ruling in ('B: a steel spoon | reco A; the human: "steel"',
                       'B: a steel spoon | reco -; the human: "steel"',
                       '- neither; reco A | the human: "neither"',
                       'a steel spoon | reco A; the human: "steel"',
                       'B: a steel spoon | reco a; the human: "steel"',
                       'B: a steel spoon | reco: A; the human: "steel"',
                       'B: a steel spoon | reco (A); the human: "steel"'):
            with self.subTest(ruling):
                out = self.f10("0.11.0", ruling)
                self.assertEqual(len(out), 1, out)
                self.assertIn("D3 is a RULING", out[0])

    # F10 before 0.12: the forms of the reco field and of the decision letter
    def test_f10_the_forms_of_the_reco_and_the_letter_under_011(self):
        for ruling in ('A: wood | reco a; the human: "go"', 'A: wood | reco: A; the human: "go"',
                       'A: wood | reco (A); the human: "go"', '**A** wood | reco A; the human',
                       '(A) wood | reco A; the human: "go"', 'a: wood | reco A; the human: "go"',
                       'a) wood | reco A; the human: "go"', '_A_ wood | reco A; the human: "go"',
                       '__A__ wood | reco A; the human', '[a] wood | reco a; the human: "go"',
                       'a. wood | reco a; the human: "go"'):
            with self.subTest(ruling):
                self.assertEqual(self.f10("0.11.0", ruling), [])
        for ruling in ('an oak spoon | reco a; the human: "oak"', 'A1 wood | reco A; the human'):
            with self.subTest(ruling):
                self.assertIn("D3 is a RULING", " ".join(self.f10("0.11.0", ruling)))

    # F9: a line inside a fenced block is no list item, so no lesson
    def test_f9_a_fenced_line_is_no_lesson(self):
        r12 = FreezeRound12()
        for fence in ("```", "~~~"):
            with self.subTest(fence=fence):
                fenced = (FreezeRound12.LESSONS + f"## soup-0\n\n{fence}\n"
                          "- Lesson (soup-0): a timer test ran once.\n" + f"{fence}\n")
                code, out = r12.freeze(FreezeRound12.NONE, fenced, where="option")
                self.assertEqual(code, 0, out)
                self.assertEqual(out.strip().splitlines()[-1], "PASS", out)

    # third pass: the fence reading follows Markdown, and a marker inside a fence is no marker
    def test_f9_what_a_fence_is(self):
        les, after = FreezeRound12.LESSONS, "- Lesson (soup-1): a timer test ran once.\n"
        cases = {
            # a fenced `## RETRO` after a real lesson is an example, not the marker
            "marker in a fence": (les + after + "\n```\n## RETRO 2026-10-02 example\n```\n",
                                  [(7, after.strip())]),
            # a line that opens with inline code in three backticks opens no fence
            "inline code": (les + "```pytest -k lid``` was the gate\n" + after,
                            [(8, after.strip())]),
            # a fence closes only on a run at least as long as the one that opened it
            "four backticks": (les + "````\n```\n- Lesson inside the inner block.\n```\n"
                               "- Lesson (x): still inside the outer block.\n````\n" + after,
                               [(13, after.strip())]),
            # a closing fence holds nothing after it but spaces
            "an info string closes nothing": (les + "```\n- Lesson (x): fenced.\n```text\n"
                                              "- Lesson (y): still fenced.\n```\n" + after,
                                              [(12, after.strip())]),
            # an opening fence that no later line closes fences nothing: it is plain text
            "never closed": (les + "~~~\n" + after, [(8, after.strip())]),
            "never closed, in a list item": (
                "# Lessons\n\n- Lesson (soup-0): a timer test ran once.\n- see:\n  ```\n"
                "  code\n## RETRO 2026-10-01 round 2\n", []),
            "never closed, then the marker and a lesson": (
                "# Lessons\n\n- Lesson (soup-0): a timer test ran once.\n- see:\n  ```\n"
                "  code\n## RETRO 2026-10-01 round 2\n\n" + after, [(9, after.strip())]),
            # a fence in a list item closes on its closing line, however its lines are indented
            "in a list item": (les + "- see:\n  ```\n- Lesson (x): fenced.\n  ```\n" + after,
                               [(11, after.strip())]),
            # the closing line of one block does not open another
            "two blocks": (les + "```\n- Lesson (x): fenced.\n```\n" + after
                           + "```\n- Lesson (y): fenced.\n```\n", [(10, after.strip())]),
            # backticks do not close a fence of tildes
            "tildes then backticks": (les + "~~~\n```\n- Lesson (x): fenced.\n~~~\n" + after,
                                      [(11, after.strip())]),
        }
        for name, (text, want) in cases.items():
            with self.subTest(name):
                self.assertEqual(fc.lesson_lines(text), want)

    def test_f9_a_marker_in_a_fence_does_not_hide_the_lessons_before_it(self):
        r12 = FreezeRound12()
        text = (FreezeRound12.LESSONS + "- Lesson (soup-1): the marker is a line like this.\n\n"
                "```\n## RETRO 2026-10-02 example\n```\n")
        code, out = r12.freeze(FreezeRound12.NONE, text, where="option")
        self.assertEqual(code, 1, out)
        line = next(x for x in out.splitlines() if x.startswith("FAIL F9 --listing"))
        self.assertIn("holds 1 lesson line(s), the first at line 7, after its last line "
                      "starting `## RETRO`", line)
        # and with every marker fenced, the message says no marker was found
        code, out = r12.freeze(FreezeRound12.NONE, "# Lessons\n\n```\n## RETRO 2026-10-02\n```\n"
                               "- Lesson (soup-1): a timer test ran once.\n", where="option")
        line = next(x for x in out.splitlines() if x.startswith("FAIL F9 --listing"))
        self.assertIn("the first at line 6; no line starting `## RETRO` was found", line)

    # last pass: bold written with underscores, closed right after the word or the date
    def test_f9_a_lesson_in_underscore_bold_is_a_lesson(self):
        for line, want in (("- __Lesson__: the lid rattled", True),
                           ("- __2026-10-10__ the lid rattled", True),
                           ("- __Lesson:__ the lid rattled", True),
                           ("- **Lesson**: the lid rattled", True),
                           ("- __Lessons__: 7", False), ("- __Lesson__", False),
                           ("- 2026-10-101 the lid", False), ("- lesson__plan pot", False),
                           ("- __lesson__plan pot", False), ("- 2026-10-10__x the lid", False),
                           ("- Lesson_plan the soup", False)):
            with self.subTest(line):
                self.assertEqual(bool(fc.lesson_lines(line + "\n")), want)

    # fourth pass: a fence left open in a list item does not hide the marker after it
    def test_f9_a_fence_left_open_does_not_hide_the_marker(self):
        r12 = FreezeRound12()
        text = ("# Lessons\n\n- Lesson (soup-0): a timer test ran once.\n- see:\n  ```\n"
                "  code\n## RETRO 2026-10-01 round 2\n")
        code, out = r12.freeze(FreezeRound12.NONE, text, where="option")
        self.assertEqual(code, 0, out)
        self.assertEqual(out.strip().splitlines()[-1], "PASS", out)

    # F9: with two lesson lines the message gives the count 2 and the first one's line
    def test_f9_the_message_counts_two_lessons_and_names_the_first(self):
        r12 = FreezeRound12()
        two = FreezeRound12.LESSONS + FreezeRound12.AFTER + "- Lesson (soup-0): a second timer.\n"
        code, out = r12.freeze(FreezeRound12.NONE, two, where="option")
        line = next(x for x in out.splitlines() if x.startswith("FAIL F9 --listing"))
        self.assertIn("kept.md holds 2 lesson line(s), the first at line 9,", line)

    # F9: a lesson nested under a parent item, by spaces or by a tab, is a lesson
    def test_f9_a_nested_lesson_is_a_lesson(self):
        r12 = FreezeRound12()
        for indent in ("    ", "\t"):
            with self.subTest(indent=repr(indent)):
                nested = f"# Lessons\n\n- soup-0, round 2\n{indent}- Lesson (soup-0): a timer.\n"
                code, out = r12.freeze(FreezeRound12.NONE, nested, where="option")
                self.assertEqual(code, 1, out)
                self.assertRegex(out, r"(?m)^FAIL F9 --listing: .*1 lesson line")

    # F9: the message names the file, the count, the first lesson's line, the marker and the
    # two causes
    def test_f9_the_message_names_the_file_and_the_first_lesson_line(self):
        r12 = FreezeRound12()
        code, out = r12.freeze(FreezeRound12.NONE, FreezeRound12.LESSONS + FreezeRound12.AFTER,
                               where="option")
        line = next(x for x in out.splitlines() if x.startswith("FAIL F9 --listing"))
        self.assertIn("kept.md holds 1 lesson line(s)", line)
        self.assertIn("the first at line 9", line)
        self.assertIn("after its last line starting `## RETRO`", line)
        self.assertIn("does not match the file's line form", line)
        self.assertIn("read another copy of the file (pass --lessons with the file the listing "
                      "read)", line)
        self.assertIn("`Lessons read: none` does not excuse it", line)

    def test_f9_the_message_says_when_no_marker_was_found(self):
        r12 = FreezeRound12()
        code, out = r12.freeze(FreezeRound12.NONE, "# Lessons\n\n- Lesson (soup-0): a timer.\n",
                               where="option")
        line = next(x for x in out.splitlines() if x.startswith("FAIL F9 --listing"))
        self.assertIn("the first at line 3", line)
        self.assertIn("no line starting `## RETRO` was found", line)
        self.assertIn("read from the top", line)
        self.assertIn("the marker F9 reads is a line starting `## RETRO`", line)


class ReviewRound11(unittest.TestCase):
    # P12: a reading that meets the rule's own comparisons (a ran above the floor) is a PASS
    def test_p12_a_ran_count_above_the_floor_passes(self):
        plan = GOOD_BRIEF.replace(R1_RULE, R1_RULE + R2_RULE)
        self.assertNotEqual(plan, GOOD_BRIEF)

        def p12(result):
            return ids(run_cp(GOOD_BODY.replace(R1_ROW, R1_ROW + R2_ROW.format(result)), plan),
                       "P12")
        self.assertEqual(p12("failed: 0, ran 44"), [], "tests added: no §9 row")
        self.assertEqual(p12("failed: 0, ran 40"), [])
        self.assertTrue(p12("failed: 0, ran 38"), "a ran below the floor")
        self.assertTrue(p12("failed: 1, ran 44"), "a failure")
        self.assertTrue(p12("ran 44"), "failed not printed")

    # P12: the PASS token after "dry-run reading", the field's own name
    def test_p12_the_token_after_a_dry_run_reading(self):
        plan = GOOD_BRIEF.replace("Dry run with the fix in: `spill=0`",
                                  "dry-run reading with the fix in: `spill=0`")
        self.assertNotEqual(plan, GOOD_BRIEF)
        body = GOOD_BODY.replace(R1_ROW, R1_ROW.replace("PASS", "`spill=0`"))
        self.assertEqual(ids(run_cp(body, plan), "P12"), [])
        self.assertTrue(ids(run_cp(body.replace("spill=0", "spill=2"), plan), "P12"))

    # M1: `reverses` followed by words, not an id, is prose
    def test_m1_a_prose_reverses_is_not_the_field(self):
        dec = GOOD_DECISIONS.replace('the human: "lid first"',
                                     "the human: \"lid first\"; this reverses the plan's order")
        self.assertNotEqual(dec, GOOD_DECISIONS)
        self.assertEqual(ids(run_cp(GOOD_BODY, decisions=dec), "M1"), [])
        bad = dec.replace("this reverses the plan's order", "reverses Q9")
        self.assertTrue(ids(run_cp(GOOD_BODY, decisions=bad), "M1"))

    # P15: a Findings row that only says "test" does not cover a count rise
    def test_p15_a_row_saying_test_without_a_failure_is_no_cover(self):
        at = "| §5 R1 the lid holds |"
        suite = ("| suite against the base | `python3 -m pytest` at base 1a2b3c4 and head 5d6e7f8 "
                 "| base 0 failed; head 3 failed |\n")
        bad = GOOD_BODY.replace(at, suite + at).replace("the lid rattles |",
                                                        "the lid rattles in a test kitchen |")
        self.assertIn("test kitchen", bad)
        self.assertTrue(ids(run_cp(bad), "P15"))
        good = bad.replace("| (review) the lid rattles", "| (review) the suite fails 3 tests at the "
                           "head | APPLY | fixed | same file |\n| (review) the lid rattles")
        self.assertEqual(ids(run_cp(good), "P15"), [])

    # P15: clauses split at a comma too, so each count reads its own side
    def test_p15_a_comma_between_the_base_and_head_clauses(self):
        at = "| §5 R1 the lid holds |"
        suite = ("| suite against the base | `python3 -m pytest` | 0 failed at base 1a2b3c4, 3 failed "
                 "at head 5d6e7f8 |\n")
        self.assertTrue(ids(run_cp(GOOD_BODY.replace(at, suite + at)), "P15"))
        same = suite.replace("3 failed at head", "0 failed at head")
        self.assertEqual(ids(run_cp(GOOD_BODY.replace(at, same + at)), "P15"), [])
        listed = ("| suite against the base | `python3 -m pytest` | base 1a2b3c4: 0 failed; head "
                  "5d6e7f8: 2 failed (`test_lid_rattle`, `test_lid_hiss`) |\n")
        out = ids(run_cp(GOOD_BODY.replace(at, listed + at)), "P15")
        self.assertEqual(len(out), 2, out)

    # P11: a file §3 names is the contract's own change, not a gate change
    def test_p11_a_file_section_3_names_is_no_gate_change(self):
        plan = GOOD_BRIEF.replace("`python3 tools/gate_lid.py` reads", "`python3 -m pot` reads")
        self.assertNotEqual(plan, GOOD_BRIEF)

        def p11(change):
            with tmp() as d:
                repo = new_repo(Path(d) / "repo")
                commit(repo, "plan(soup-1): the brief", "2026-10-18T09:00:00",
                       {"pot.py": "lid = False\n", "tools/gate_lid.py": "print('spill=0')\n"})
                freeze = git(repo, "rev-parse", "HEAD")
                commit(repo, "fix: the lid", "2026-10-18T10:00:00", change)
                return ids(run_cp(GOOD_BODY.replace("abc1234", freeze), plan, repo=repo), "P11")
        self.assertEqual(p11({"pot.py": "lid = True\n"}), [], "§3 names pot.py")
        plan = plan.replace("`python3 -m pot` reads", "`python3 -m pot tools/gate_lid.py` reads")
        self.assertTrue(p11({"tools/gate_lid.py": "print('spill=1')\n"}), "the gate script")

    # P11: a file §3 names under a folder a gate rule runs is the contract's own change
    def test_p11_a_file_section_3_names_under_a_gate_folder_is_no_gate_change(self):
        plan = GOOD_BRIEF.replace("`python3 tools/gate_lid.py` reads",
                                  "`python3 -m pytest tools/kitchen` reads")
        plan = plan.replace("| `pot.py` | orchestrator", "| `tools/kitchen/pot.py` | orchestrator")
        self.assertNotEqual(plan.count("`tools/kitchen/pot.py`"), 0)

        def p11(change):
            with tmp() as d:
                repo = new_repo(Path(d) / "repo")
                commit(repo, "plan(soup-1): the brief", "2026-10-18T09:00:00",
                       {"tools/kitchen/pot.py": "lid = False\n",
                        "tools/kitchen/gate_lid.py": "print('spill=0')\n"})
                freeze = git(repo, "rev-parse", "HEAD")
                commit(repo, "fix: the lid", "2026-10-18T10:00:00", change)
                return ids(run_cp(GOOD_BODY.replace("abc1234", freeze), plan, repo=repo), "P11")
        self.assertEqual(p11({"tools/kitchen/pot.py": "lid = True\n"}), [],
                         "§3 names tools/kitchen/pot.py")
        out = p11({"tools/kitchen/pot.py": "lid = True\n",
                   "tools/kitchen/gate_lid.py": "print('spill=1')\n"})
        self.assertEqual(len(out), 1, out)
        self.assertIn("tools/kitchen/gate_lid.py", out[0])
        plan = plan.replace("| `tools/kitchen/pot.py` | orchestrator",
                            "| `tools/kitchen/pot.py`, `lid.py` | orchestrator")
        self.assertEqual(p11({"tools/kitchen/lid.py": "x\n"}), [], "lid.py under pot.py's folder")
        plan = GOOD_BRIEF.replace("`python3 tools/gate_lid.py` reads",
                                  "`python3 -m pytest tools/kitchen` reads")
        out = p11({"tools/kitchen/pot.py": "lid = True\n"})
        self.assertEqual(len(out), 1, "§3's bare pot.py is the root file, not the gate's")

    # F12: each exact count fails, whatever floor the rule holds elsewhere
    def test_f12_a_floor_elsewhere_does_not_clear_an_exact_count(self):
        mixed = suite_rule("python3 -m pytest -q", "`passed: 41`; also `ran ≥ 40`",
                           "passed=41 failed=0")
        self.assertTrue(ids(run_fc(GOOD_BRIEF.replace(R1_RULE, R1_RULE + mixed)), "F12"))
        floor = suite_rule("python3 -m pytest -q", "`failed: 0` and `ran ≥ 40`, with ran printed",
                           "41 passed")
        self.assertEqual(ids(run_fc(GOOD_BRIEF.replace(R1_RULE, R1_RULE + floor)), "F12"), [],
                         "a dry-run reading holds an observed count")

    # F13: the pasted lessons, a fenced block and a verbatim quote are not the brief's words
    def test_f13_quoted_text_is_not_read(self):
        quoted = {
            "lessons": ("- 5 (retro r2) one kitchen, two cooks → matches the run.",
                        "- 5 (retro r2) run the oven test before merge → matches the run."),
            "fenced": ("The pot boils over (`pot.py:3`).",
                       "The pot boils over (`pot.py:3`).\n\n```\nTaste the soup before merging.\n"
                       "```"),
            "quote": ('| "boils at 100 C" | verified |', '| "boils before merge" | verified |'),
        }
        for case, (old, new) in quoted.items():
            with self.subTest(case=case):
                plan = GOOD_BRIEF.replace(old, new)
                self.assertNotEqual(plan, GOOD_BRIEF)
                self.assertEqual(ids(run_fc(plan), "F13"), [])
        said = GOOD_BRIEF.replace("| 2a · water boils at 100 C |", "| 2a · boil before merge |")
        self.assertTrue(ids(run_fc(said), "F13"), "the sentence column is the brief's own")
        after = GOOD_BRIEF.replace(*quoted["fenced"]).replace(
            "```\n\n## 2.", "```\nTaste it before merge.\n\n## 2.")
        self.assertIn("```\nTaste it before merge.", after)
        self.assertTrue(ids(run_fc(after), "F13"), "after the fence closes")


# ---- round 12: the checker replay by script (D1), the retro lane that runs it (D1), asks.md among
# the method files a replay may cite (R1) ---------------------------------------------------------

R12_FOLDER = "docs/plans/2026-10-18-soup-1-lid"
R12_BRIEF = GOOD_BRIEF.replace("planned 2026-10-18 at base",
                               "planned 2026-10-18 (a model; skill 0.11.1) at base")
R12_D1 = "| D1 | 2026-10-18 | default | §2 2a | steel lid → glass lid | you can see the soup |\n"
R12_D2 = "| D2 | 2026-10-19 | default | §2 2a | an open lid → a vented lid | the steam goes out |\n"
R12_BODY = GOOD_BODY.replace(
    "| (review) the lid rattles | DECLINE | — | `style`: a sound, not a spill |\n", "")
R12_BODY_D2 = R12_BODY.replace(
    "| D1: a glass lid | DEFAULT | shipped (§9 D1) | the cook sees the soup |\n",
    "| D1: a glass lid | DEFAULT | shipped (§9 D1) | the cook sees the soup |\n"
    "| D2: a vented lid | DEFAULT | shipped (§9 D2) | the steam goes out |\n")
R12_TICKET_FILE = ".beans/t-0001--the-parser-keeps-the-last-field.md"


class ReplayScriptRound12(unittest.TestCase):
    """replay_checkers.py (D1) on throwaway repositories, with no network; and the retro lane that
    runs it."""

    SCRIPT = HERE / "replay_checkers.py"
    JS = HERE / "retro-workflow.js"

    def first_line(self, kind, sha, ticket, folder=None):
        link = f"[{kind} {sha[:7]}](https://example.org/c/{sha[:7]})"
        line = f"Plan ending: {link} · ticket `{ticket}`"
        return line + (f" · brief `{folder}/plan.md`" if folder else "")

    def brief_repo(self, d, decisions=None, later_row=True, path=None, folder=R12_FOLDER,
                   moved=None):
        """main: base, the plan commit; branch soup-1: the fix (the PR head); main: the §9 row D2
        (when later_row), the plan folder moved to `moved` (when given), then the merge of
        soup-1. The repository is at `path`, else at d/repo. Returns the PR data."""
        repo = new_repo(path or d / "repo")
        commit(repo, "base", "2026-10-17T09:00:00", {"pot.py": "x = 1\n"})
        files = {f"{folder}/plan.md": R12_BRIEF}
        if decisions is not None:
            files[f"{folder}/decisions.md"] = decisions
        commit(repo, "plan(soup-1): the brief", "2026-10-18T09:00:00", files)
        plan = git(repo, "rev-parse", "HEAD")
        git(repo, "checkout", "-q", "-b", "soup-1")
        commit(repo, "fix: the lid closes", "2026-10-19T09:00:00", {"pot.py": "x = 2\n"})
        head = git(repo, "rev-parse", "HEAD")
        git(repo, "checkout", "-q", "main")
        body = R12_BODY
        if later_row:
            commit(repo, "plan(soup-1): §9 D2", "2026-10-19T10:00:00",
                   {f"{folder}/plan.md": R12_BRIEF.replace(R12_D1, R12_D1 + R12_D2)})
            body = R12_BODY_D2
        if moved:
            (repo / moved).parent.mkdir(parents=True, exist_ok=True)
            git(repo, "mv", folder, moved)
            commit(repo, "plan(soup-1): the folder moves", "2026-10-19T11:00:00")
        merge(repo, "soup-1", "2026-10-20T09:00:00")
        body = body.replace(body.splitlines()[0],
                            self.first_line("brief commit", plan, "soup-1", folder))
        return repo, {"number": 7, "title": "soup-1: the lid closes on a boil", "body": body,
                      "headRefOid": head, "headRefName": "soup-1",
                      "mergeCommit": {"oid": git(repo, "rev-parse", "HEAD")},
                      "mergedAt": "2026-10-20T09:00:00Z", "plan": plan}

    def replay(self, d, repo, pr, *extra, skill=HERE, name="out"):
        data = d / f"{name}-prs.json"
        data.write_text(json.dumps([pr]), encoding="utf-8")
        r = subprocess.run([sys.executable, "-B", str(self.SCRIPT), str(repo), str(skill),
                            str(d / f"{name}-scratch"), str(d / f"{name}.json"), "7",
                            "--pr-data", str(data), *extra], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        return r, json.loads((d / f"{name}.json").read_text(encoding="utf-8"))

    def direct(self, script, *args):
        return subprocess.run([sys.executable, "-B", str(HERE / script), *map(str, args)],
                              capture_output=True, text=True).stdout.splitlines()

    def test_the_merge_reading_decides_and_the_head_reading_is_shown_beside_it(self):
        with tmp() as d:
            d = Path(d)
            repo, pr = self.brief_repo(d)
            refs = git(repo, "for-each-ref")
            r, out = self.replay(d, repo, pr)
            rec = out[0]
            self.assertEqual((rec["kind"], rec["decided_by"], rec["verdict"]),
                             ("brief", "merge", "PASS"))
            self.assertEqual(rec["readings"]["merge"]["verdict"], "PASS")
            self.assertEqual(rec["readings"]["head"]["verdict"], "P4")
            self.assertIn("merge (decides)", r.stdout.splitlines()[0])
            body = d / "body.md"
            body.write_text(pr["body"], encoding="utf-8")
            # what the checker prints, read on the repository's own tree at the merge
            self.assertEqual(rec["readings"]["merge"]["out"],
                             self.direct("check_pr.py", repo / R12_FOLDER / "plan.md", body))
            # the freeze reading: the brief at the commit the first line names
            frozen = d / "frozen" / "plan.md"
            frozen.parent.mkdir()
            frozen.write_text(git(repo, "show", f"{pr['plan']}:{R12_FOLDER}/plan.md") + "\n",
                              encoding="utf-8")
            self.assertEqual(rec["readings"]["freeze"]["out"],
                             self.direct("freeze_check.py", frozen))
            # the second pass: a clone at the merge, with --repo, --head, --base and --merged
            clone = d / "clone"
            git(d, "clone", "-q", str(repo), str(clone))
            self.assertEqual(rec["readings"]["repo"]["out"], self.direct(
                "check_pr.py", clone / R12_FOLDER / "plan.md", body, "--repo", clone, "--head",
                pr["headRefOid"], "--merged", pr["mergeCommit"]["oid"], "--base",
                git(repo, "rev-parse", "HEAD^1")))
            # nothing written into the repository read
            self.assertEqual(git(repo, "status", "--porcelain", "--ignored"), "")
            self.assertEqual(git(repo, "for-each-ref"), refs)
            _, off = self.replay(d, repo, pr, "--no-second-pass", name="off")
            self.assertNotIn("repo", off[0]["readings"])

    def test_the_export_holds_decisions_md_beside_the_brief(self):
        extra = "2026-10-19 | D7 DEFAULT | a wooden spoon | it stirs\n"
        with tmp() as d:
            d = Path(d)
            repo, pr = self.brief_repo(d, decisions=GOOD_DECISIONS + extra, later_row=False)
            body = d / "body.md"
            body.write_text(pr["body"], encoding="utf-8")
            alone = d / "alone" / "plan.md"
            alone.parent.mkdir()
            shutil.copy(repo / R12_FOLDER / "plan.md", alone)
            full = self.direct("check_pr.py", repo / R12_FOLDER / "plan.md", body)
            # the pair is refused only with decisions.md beside the brief
            self.assertEqual(self.direct("check_pr.py", alone, body)[-1], "PASS")
            self.assertTrue(full[-1].startswith("FAIL ("), full)
            _, out = self.replay(d, repo, pr, "--no-second-pass")
            self.assertEqual(out[0]["readings"]["merge"]["out"], full)
            self.assertEqual(out[0]["verdict"], ", ".join(dict.fromkeys(
                re.match(r"FAIL ([A-Z]+\d+)", x).group(1) for x in full
                if re.match(r"FAIL [A-Z]+\d+", x))))

    def test_the_redacted_form_holds_the_name_the_kind_the_verdicts_and_counts(self):
        with tmp() as d:
            d = Path(d)
            repo, pr = self.brief_repo(d)
            _, full = self.replay(d, repo, pr, name="full")
            r, out = self.replay(d, repo, pr, "--redact", "repo-2", name="red")
            want = {"record": "repo-2#1", "kind": "brief", "verdict": "PASS", "readings": {
                k: {"verdict": v["verdict"], "fails": v["fails"]}
                for k, v in full[0]["readings"].items()}}
            self.assertEqual(out, [want])
            self.assertEqual(set(want["readings"]), {"merge", "head", "freeze", "repo"})
            text = (d / "red.json").read_text(encoding="utf-8") + r.stdout + r.stderr
            for word in ("soup", "lid", "plans", "/", "FAIL", "#7", str(d), pr["plan"][:7],
                         pr["headRefOid"][:7], pr["mergeCommit"]["oid"][:7]):
                self.assertNotIn(word, text)
            self.assertEqual(r.stderr, "")
            # every table cell is a header, the name, the kind or a verdict with its count
            cells = [c for line in r.stdout.splitlines()[1:] for c in re.split(r"\s{2,}", line)]
            for c in cells:
                self.assertRegex(c, r"^(repo-2#1|brief|PASS|-|([A-Z]+\d+(, )?)+ \(\d+\))$")

    def trivial_repo(self, d, plugin=None, ticket_file=R12_TICKET_FILE):
        repo = new_repo(d / "repo")
        commit(repo, "base", "2026-01-01T09:00:00", {"parser.py": "x = 1\n", **(
            {".claude-plugin/plugin.json": json.dumps({"version": plugin})} if plugin else {})})
        commit(repo, "beans: t-0001 trivial note", "2026-01-03T09:00:00",
               {ticket_file: TICKET})
        note = git(repo, "rev-parse", "HEAD")
        git(repo, "checkout", "-q", "-b", "fix/t-0001")
        commit(repo, "fix: keep the last field", "2026-01-04T09:00:00", {"parser.py": "x = 2\n"})
        head = git(repo, "rev-parse", "HEAD")
        git(repo, "checkout", "-q", "main")
        merge(repo, "fix/t-0001", "2026-01-05T09:00:00")
        body = TRIVIAL_BODY.replace(TRIVIAL_BODY.splitlines()[0],
                                    self.first_line("trivial note", note, "t-0001"))
        return repo, {"number": 7, "title": "fix: the parser keeps the last field (t-0001)",
                      "body": body, "headRefOid": head, "headRefName": "fix/t-0001",
                      "mergeCommit": {"oid": git(repo, "rev-parse", "HEAD")},
                      "mergedAt": "2026-01-05T09:00:00Z"}

    def test_a_trivial_note_is_read_under_the_version_in_force_at_the_merge(self):
        with tmp() as d:
            d = Path(d)
            repo, pr = self.trivial_repo(d, plugin="0.9.4")
            log = d / "CHANGES.md"
            log.write_text("# Changes\n\n## [0.11.0] - 2026-01-09\n\n## [0.10.1] - 2026-01-05\n\n"
                           "## [0.10.0] - 2026-01-02\n\n## [0.8.0] - 2025-12-01\n",
                           encoding="utf-8")
            body = d / "body.md"
            body.write_text(pr["body"], encoding="utf-8")
            r, out = self.replay(d, repo, pr, "--changelog", log, "--no-second-pass")
            rec = out[0]
            self.assertEqual((rec["kind"], rec["written_under"], rec["version_source"]),
                             ("trivial", "0.10", "changelog given"))
            self.assertIn("0.10 (changelog given)", r.stdout)
            self.assertEqual(rec["readings"]["merge"]["out"], self.direct(
                "check_pr.py", repo / R12_TICKET_FILE, body, "--written-under", "0.10"))
            self.assertEqual(rec["readings"]["freeze"]["out"], self.direct(
                "freeze_check.py", repo / R12_TICKET_FILE, "--written-under", "0.10"))
            # no changelog beside a skill folder copied elsewhere: plugin.json at the merge
            skill = d / "a" / "b" / "shawarma"
            shutil.copytree(HERE, skill, ignore=shutil.ignore_patterns("__pycache__"))
            _, out = self.replay(d, repo, pr, "--no-second-pass", skill=skill, name="plugin")
            self.assertEqual((out[0]["written_under"], out[0]["version_source"]),
                             ("0.9", "plugin.json at the merge"))
            self.assertIn("--written-under", out[0]["readings"]["merge"]["command"])
        with tmp() as d:
            d = Path(d)
            repo, pr = self.trivial_repo(d)
            skill = d / "a" / "b" / "shawarma"
            shutil.copytree(HERE, skill, ignore=shutil.ignore_patterns("__pycache__"))
            _, out = self.replay(d, repo, pr, "--no-second-pass", skill=skill)
            self.assertEqual((out[0]["written_under"], out[0]["version_source"]), (None, "none"))
            self.assertNotIn("--written-under", out[0]["readings"]["merge"]["command"])

    def test_a_commit_the_repository_lacks_is_fetched_into_a_clone_under_the_scratch_folder(self):
        with tmp() as d:
            d = Path(d)
            remote, pr = self.brief_repo(d)
            local = new_repo(d / "local")  # it holds the plan commit, not the head nor the merge
            git(local, "fetch", "-q", str(remote), f"{pr['plan']}:refs/heads/plan")
            git(local, "remote", "add", "origin", str(remote))
            self.assertNotEqual(subprocess.run(["git", "-C", str(local), "cat-file", "-e",
                                                pr["headRefOid"]], capture_output=True)
                                .returncode, 0)
            refs, objects = git(local, "for-each-ref"), git(local, "count-objects", "-v")
            _, out = self.replay(d, local, pr)
            self.assertEqual(out[0]["readings"]["merge"]["verdict"], "PASS")
            self.assertEqual(out[0]["readings"]["head"]["verdict"], "P4")
            self.assertEqual((git(local, "for-each-ref"), git(local, "count-objects", "-v")),
                             (refs, objects))
            self.assertTrue((d / "out-scratch" / "fetched").is_dir())

    def test_a_scratch_folder_or_output_inside_the_repository_is_refused(self):
        with tmp() as d:
            d = Path(d)
            repo, pr = self.brief_repo(d)
            for scratch, out in ((repo / "s", d / "o.json"), (d / "s", repo / "o.json")):
                r = subprocess.run([sys.executable, "-B", str(self.SCRIPT), str(repo), str(HERE),
                                    str(scratch), str(out), "7"], capture_output=True, text=True)
                self.assertEqual(r.returncode, 2, r.stdout + r.stderr)
                self.assertFalse(scratch.exists() or out.exists())

    def linked(self, d, where):
        """brief_repo, then one more commit on main, taken as the merge: `where` is a link to a
        file outside the repository."""
        repo, pr = self.brief_repo(d, later_row=False)
        kept = d / "kept.md"
        kept.write_text(GOOD_DECISIONS + "2026-10-19 | ZZ9 DEFAULT | a saffron jar | kept\n",
                        encoding="utf-8")
        os.symlink(kept, repo / where)
        commit(repo, "plan(soup-1): one more file", "2026-10-21T09:00:00")
        pr["mergeCommit"] = {"oid": git(repo, "rev-parse", "HEAD")}
        return repo, pr

    def test_a_link_in_a_record_is_never_copied_nor_read_through(self):
        with tmp() as d:
            d = Path(d)
            repo, pr = self.linked(d, f"{R12_FOLDER}/decisions.md")
            r, out = self.replay(d, repo, pr)
            rd = out[0]["readings"]
            self.assertEqual((rd["merge"]["verdict"], rd["repo"]["verdict"]),
                             ("not read", "not read"))
            self.assertIn("link", rd["merge"]["why"])
            self.assertEqual(out[0]["verdict"], "not read")
            self.assertNotEqual(rd["head"]["verdict"], "not read", "no link at the head")
            text = (d / "out.json").read_text(encoding="utf-8") + r.stdout + r.stderr
            for word in ("ZZ9", "saffron"):
                self.assertNotIn(word, text)
            self.assertEqual([p for p in (d / "out-scratch").rglob("*") if p.is_symlink()], [])

    def test_a_link_elsewhere_in_the_repository_is_checked_out_as_a_plain_file(self):
        with tmp() as d:
            d = Path(d)
            repo, pr = self.linked(d, "notes.md")
            _, out = self.replay(d, repo, pr)
            self.assertNotEqual(out[0]["readings"]["repo"]["verdict"], "not read")
            work = d / "out-scratch" / "work"
            self.assertTrue((work / "notes.md").is_file())
            self.assertEqual([p for p in (d / "out-scratch").rglob("*") if p.is_symlink()], [])

    def test_a_checker_that_does_not_end_is_not_read(self):
        rc = load("replay_checkers")
        with tmp() as d:
            d = Path(d)
            (d / "check_pr.py").write_text("import time\ntime.sleep(8)\n", encoding="utf-8")
            rc.TIMEOUT = 1
            got = rc.checker(d, "check_pr.py", [], d)
            self.assertEqual(got["verdict"], "not read")
            self.assertIn("did not end", got["why"])

    def test_a_commit_id_that_is_none_is_never_given_to_git(self):
        with tmp() as d:
            d = Path(d)
            repo, pr = self.brief_repo(d)
            pr["headRefOid"] = "--output=x"
            _, out = self.replay(d, repo, pr)
            self.assertIn("is no commit id", out[0]["error"])
            self.assertNotIn("readings", out[0])

    def test_the_reference_holds_the_scripts_usage(self):
        rc = load("replay_checkers")
        ref = (HERE / "replay_checkers.md").read_text(encoding="utf-8")
        block = re.search(r"^## Usage\n\n```\n(.*?)```$", ref, re.S | re.M)
        self.assertIsNotNone(block, "replay_checkers.md has a ## Usage fenced block")
        self.assertEqual(block.group(1).rstrip("\n"),
                         re.sub(r"(?m)^    ", "", rc.usage()).rstrip("\n"))
        self.assertIn("```mermaid", ref.split("\n## ")[0], "a Mermaid flowchart at the top")
        r = subprocess.run([sys.executable, "-B", str(self.SCRIPT)], capture_output=True,
                           text=True)
        self.assertEqual((r.returncode, r.stderr.strip()), (2, rc.usage().strip()))

    def raw(self, d, repo, prs, scratch, *extra, numbers=None, name="out"):
        """The script on a list of pull requests; the completed process, never checked."""
        data = d / f"{name}-prs.json"
        data.write_text(json.dumps(prs), encoding="utf-8")
        nums = numbers or [str(p["number"]) for p in prs]
        return subprocess.run([sys.executable, "-B", str(self.SCRIPT), str(repo), str(HERE),
                               str(scratch), str(d / f"{name}.json"), *nums,
                               "--pr-data", str(data), *extra], capture_output=True, text=True)

    def test_a_pull_request_with_no_record_is_skipped_by_the_second_pass(self):
        with tmp() as d:
            d = Path(d)
            repo, pr = self.brief_repo(d)
            git(repo, "checkout", "-q", "-b", "shelf")
            commit(repo, "chore: tidy the shelf", "2026-10-21T09:00:00", {"shelf.txt": "spoon\n"})
            head = git(repo, "rev-parse", "HEAD")
            git(repo, "checkout", "-q", "main")
            merge(repo, "shelf", "2026-10-22T09:00:00")
            other = {"number": 8, "title": "chore: tidy the shelf", "body": "Tidy the shelf.\n",
                     "headRefOid": head, "headRefName": "shelf",
                     "mergeCommit": {"oid": git(repo, "rev-parse", "HEAD")},
                     "mergedAt": "2026-10-22T09:00:00Z"}
            r = self.raw(d, repo, [pr, other], d / "s")
            self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
            out = json.loads((d / "out.json").read_text(encoding="utf-8"))
            self.assertEqual([x["pr"] for x in out], [7, 8])
            self.assertEqual(out[0]["readings"]["merge"]["verdict"], "PASS")
            self.assertNotEqual(out[0]["readings"]["repo"]["verdict"], "not read")
            self.assertEqual(out[1]["kind"], "none")
            self.assertNotIn("repo", out[1].get("readings") or {})

    def test_a_repository_inside_the_scratch_folder_is_refused_and_kept(self):
        with tmp() as d:
            d = Path(d)
            scratch = d / "s"
            repo, pr = self.brief_repo(d, path=scratch / "work")
            r = self.raw(d, repo, [pr], scratch)
            self.assertEqual(r.returncode, 2, r.stdout + r.stderr)
            self.assertIn("UNUSABLE", r.stderr)
            self.assertTrue((repo / ".git").is_dir())
            self.assertFalse((d / "out.json").exists())

    def test_a_subfolder_of_a_work_tree_is_refused(self):
        with tmp() as d:
            d = Path(d)
            repo, pr = self.brief_repo(d)
            commit(repo, "docs: a shelf", "2026-10-23T09:00:00", {"shelf/lid.txt": "lid\n"})
            r = self.raw(d, repo / "shelf", [pr], repo / "scratch")
            self.assertEqual(r.returncode, 2, r.stdout + r.stderr)
            self.assertIn("UNUSABLE", r.stderr)
            self.assertEqual(git(repo, "status", "--porcelain", "--ignored"), "")

    def test_a_scratch_folder_that_holds_other_files_is_refused_untouched(self):
        with tmp() as d:
            d = Path(d)
            repo, pr = self.brief_repo(d)
            scratch = d / "s"
            (scratch / "rec1").mkdir(parents=True)
            (scratch / "rec1" / "pot.txt").write_text("soup\n", encoding="utf-8")
            (scratch / "spoon.txt").write_text("spoon\n", encoding="utf-8")
            r = self.raw(d, repo, [pr], scratch)
            self.assertEqual(r.returncode, 2, r.stdout + r.stderr)
            self.assertIn("UNUSABLE", r.stderr)
            self.assertEqual(sorted(p.relative_to(scratch).as_posix()
                                    for p in scratch.rglob("*")),
                             ["rec1", "rec1/pot.txt", "spoon.txt"])

    def test_a_second_run_in_the_same_scratch_folder_works(self):
        with tmp() as d:
            d = Path(d)
            repo, pr = self.brief_repo(d)
            for name in ("one", "two"):
                r = self.raw(d, repo, [pr], d / "s", name=name)
                self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
            self.assertTrue((d / "s" / ".replay_checkers").is_file())
            out = json.loads((d / "two.json").read_text(encoding="utf-8"))
            self.assertEqual(out[0]["verdict"], "PASS")

    def test_a_plan_folder_with_a_non_ascii_name_is_read(self):
        with tmp() as d:
            d = Path(d)
            repo, pr = self.brief_repo(d, folder="docs/plans/2026-10-18-soup-1-crème")
            _, out = self.replay(d, repo, pr)
            self.assertEqual(out[0]["kind"], "brief")
            self.assertEqual(out[0]["folder"], "docs/plans/2026-10-18-soup-1-crème")
            self.assertEqual(out[0]["readings"]["merge"]["verdict"], "PASS")
            self.assertNotEqual(out[0]["readings"]["repo"]["verdict"], "not read")

    def test_a_ticket_file_with_a_non_ascii_name_is_read(self):
        with tmp() as d:
            d = Path(d)
            name = ".beans/t-0001--the-parser-keeps-the-crème.md"
            repo, pr = self.trivial_repo(d, ticket_file=name)
            _, out = self.replay(d, repo, pr)
            self.assertEqual((out[0]["kind"], out[0]["ticket_file"]), ("trivial", name))
            self.assertNotEqual(out[0]["readings"]["merge"]["verdict"], "not read")

    def test_the_plan_folder_is_chosen_at_each_commit(self):
        with tmp() as d:
            d = Path(d)
            moved = "docs/plans/done/2026-10-18-soup-1-lid"
            repo, pr = self.brief_repo(d, later_row=False, moved=moved)
            body = d / "body.md"
            body.write_text(pr["body"], encoding="utf-8")
            _, out = self.replay(d, repo, pr)
            rd = out[0]["readings"]
            self.assertEqual(rd["merge"]["out"],
                             self.direct("check_pr.py", repo / moved / "plan.md", body))
            self.assertNotEqual(rd["merge"]["verdict"], "not read")
            self.assertEqual(out[0]["folder"], moved)
            self.assertNotEqual(rd["head"]["verdict"], "not read")
            self.assertNotEqual(rd["freeze"]["verdict"], "not read")
            self.assertNotEqual(rd["repo"]["verdict"], "not read")

    def test_the_second_pass_sees_every_ref_of_the_store(self):
        with tmp() as d:
            d = Path(d)
            repo, pr = self.brief_repo(d, decisions=GOOD_DECISIONS, later_row=False)
            _, before = self.replay(d, repo, pr, name="before")
            self.assertNotIn("P16", before[0]["readings"]["repo"]["verdict"])
            commit(repo, "plan(soup-1): one more decision", "2026-10-25T09:00:00",
                   {f"{R12_FOLDER}/decisions.md": GOOD_DECISIONS + "2026-10-25 | D9 DEFAULT | "
                    "a wooden spoon | it stirs\n"})
            git(repo, "update-ref", "refs/remotes/origin/main", "HEAD")
            git(repo, "reset", "-q", "--hard", "HEAD~1")
            _, out = self.replay(d, repo, pr, name="after")
            self.assertIn("P16", out[0]["readings"]["repo"]["verdict"])
            self.assertEqual(out[0]["readings"]["merge"]["verdict"],
                             before[0]["readings"]["merge"]["verdict"])

    def test_an_empty_head_keeps_the_merge_and_freeze_readings(self):
        # adapted: an empty or missing head once dropped the whole record; now the merge and
        # freeze readings stay, and the head and repo readings say why they were not read
        why = "the pull request data names no head commit"
        with tmp() as d:
            d = Path(d)
            repo, pr = self.brief_repo(d)
            _, full = self.replay(d, repo, pr, name="full")
            for name, head in (("empty", ""), ("null", None), ("missing", "drop")):
                p = dict(pr)
                if head == "drop":
                    del p["headRefOid"]
                else:
                    p["headRefOid"] = head
                r, out = self.replay(d, repo, p, name=name)
                text = (d / f"{name}.json").read_text(encoding="utf-8") + r.stdout
                self.assertNotIn("None", text)
                rd = out[0]["readings"]
                for tag in ("merge", "freeze"):
                    self.assertEqual((rd[tag]["verdict"], rd[tag]["out"]),
                                     (full[0]["readings"][tag]["verdict"],
                                      full[0]["readings"][tag]["out"]))
                    self.assertNotIn("None", rd[tag]["command"])
                self.assertEqual(out[0]["verdict"], full[0]["verdict"])
                for tag in ("head", "repo"):
                    self.assertEqual((rd[tag]["verdict"], rd[tag]["why"]), ("not read", why))
                self.assertNotIn("error", out[0])

    MARKER_TEXT = "made by replay_checkers.py, which may delete work, fetched and rec<k> here\n"

    def call(self, repo, scratch, out, prs=None, skill=HERE, d=None):
        """The script with these folders; the completed process, never checked."""
        extra = []
        if prs is not None:
            data = Path(d) / "call-prs.json"
            data.write_text(json.dumps(prs), encoding="utf-8")
            extra = ["--pr-data", str(data)]
        return subprocess.run([sys.executable, "-B", str(self.SCRIPT), str(repo), str(skill),
                               str(scratch), str(out), "7", *extra],
                              capture_output=True, text=True)

    def marked(self, scratch):
        scratch.mkdir(parents=True, exist_ok=True)
        (scratch / ".replay_checkers").write_text(self.MARKER_TEXT, encoding="utf-8")
        return scratch

    def worktree(self, main, where):
        git(main, "worktree", "add", "-q", "--detach", str(where))
        return where

    def test_a_worktree_whose_repository_sits_in_the_scratch_folder_is_refused(self):
        with tmp() as d:
            d = Path(d)
            scratch = self.marked(d / "s")
            main, pr = self.brief_repo(d, path=scratch / "rec1")
            wt = self.worktree(main, d / "wt")
            r = self.call(wt, scratch, d / "o.json", [pr], d=d)
            self.assertTrue((main / R12_FOLDER / "plan.md").is_file(), "the repository is kept")
            self.assertEqual(git(main, "status", "--porcelain"), "")
            self.assertEqual(r.returncode, 2, r.stdout + r.stderr)
            self.assertIn("git folder", r.stderr)
            self.assertFalse((d / "o.json").exists())

    def test_a_link_named_work_fetched_or_rec_is_refused(self):
        for name in ("work", "fetched", "rec1"):
            with self.subTest(name=name), tmp() as d:
                d = Path(d)
                remote, pr = self.brief_repo(d)
                local = new_repo(d / "local")  # it lacks the head and the merge: fetched is used
                git(local, "fetch", "-q", str(remote), f"{pr['plan']}:refs/heads/plan")
                git(local, "remote", "add", "origin", str(remote))
                target = local / "empty"
                target.mkdir()
                scratch = self.marked(d / "s")
                os.symlink(target, scratch / name)
                r = self.raw(d, local, [pr], scratch)
                self.assertEqual(r.returncode, 2, r.stdout + r.stderr)
                self.assertIn("UNUSABLE", r.stderr)
                self.assertEqual(list(target.iterdir()), [])
                self.assertFalse((d / "out.json").exists())

    def case_blind(self, d):
        probe = Path(d) / "case-probe"
        probe.write_text("", encoding="utf-8")
        blind = (Path(d) / "CASE-PROBE").exists()
        probe.unlink()
        if not blind:
            self.skipTest("the file system tells letter cases apart")

    def test_a_scratch_folder_inside_the_repository_in_another_case_is_refused(self):
        with tmp() as d:
            d = Path(d)
            self.case_blind(d)
            repo, pr = self.brief_repo(d)
            r = self.call(repo, d / "REPO" / "scratch", d / "o.json", [pr], d=d)
            self.assertEqual(r.returncode, 2, r.stdout + r.stderr)
            self.assertFalse((repo / "scratch").exists())
            self.assertEqual(git(repo, "status", "--porcelain", "--ignored"), "")

    def test_an_output_inside_the_repository_in_another_case_is_refused(self):
        with tmp() as d:
            d = Path(d)
            self.case_blind(d)
            repo, pr = self.brief_repo(d)
            r = self.call(repo, d / "s", d / "REPO" / "o.json", [pr], d=d)
            self.assertEqual(r.returncode, 2, r.stdout + r.stderr)
            self.assertFalse((repo / "o.json").exists())
            self.assertEqual(git(repo, "status", "--porcelain", "--ignored"), "")

    def test_the_repository_spelled_in_another_case_is_accepted(self):
        with tmp() as d:
            d = Path(d)
            self.case_blind(d)
            repo, pr = self.brief_repo(d)
            r = self.call(d / "REPO", d / "s", d / "o.json", [pr], d=d)
            self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
            out = json.loads((d / "o.json").read_text(encoding="utf-8"))
            self.assertEqual(out[0]["verdict"], "PASS")

    # third pass: the git folder of the repository is the repository too
    def test_an_output_or_a_scratch_folder_inside_the_git_folder_is_refused(self):
        with tmp() as d:
            d = Path(d)
            main, pr = self.brief_repo(d)
            wt = self.worktree(main, d / "wt")
            config = (main / ".git" / "config").read_bytes()
            for scratch, outp in ((d / "s", main / ".git" / "config"),
                                  (d / "s", main / ".git" / "o.json"),
                                  (main / ".git" / "scr", d / "o.json")):
                with self.subTest(scratch=scratch.name, outp=outp.name):
                    r = self.call(wt, scratch, outp, [pr], d=d)
                    self.assertEqual(r.returncode, 2, r.stdout + r.stderr)
                    self.assertIn("git folder", r.stderr)
            self.assertEqual((main / ".git" / "config").read_bytes(), config)
            self.assertFalse((main / ".git" / "o.json").exists())
            self.assertFalse((main / ".git" / "scr").exists())
            self.assertFalse((d / "s").exists())
            self.assertEqual(git(main, "status", "--porcelain", "--ignored"), "")

    # fourth pass: no output and no scratch folder under a folder named .git, whose ever it is
    # (a submodule's git folder lies in its parent's)
    def test_an_output_or_a_scratch_folder_under_a_folder_named_git_is_refused(self):
        with tmp() as d:
            d = Path(d)
            repo, pr = self.brief_repo(d)
            other = new_repo(d / "parent")
            config = (other / ".git" / "config").read_bytes()
            for scratch, outp in ((d / "s", other / ".git" / "config"),
                                  (d / "s", other / ".git" / "modules" / "o.json"),
                                  (other / ".git" / "s", d / "o.json"),
                                  (d / "s", d / "x" / ".GIT" / "o.json")):
                with self.subTest(scratch=str(scratch.relative_to(d)),
                                  outp=str(outp.relative_to(d))):
                    r = self.call(repo, scratch, outp, [pr], d=d)
                    self.assertEqual(r.returncode, 2, r.stdout + r.stderr)
                    self.assertIn("a folder named `.git`", r.stderr)
            self.assertEqual((other / ".git" / "config").read_bytes(), config)
            self.assertFalse((other / ".git" / "modules").exists())
            self.assertFalse((other / ".git" / "s").exists())
            self.assertFalse((d / "s").exists())
            self.assertFalse((d / "x").exists())

    # fourth pass: a path that runs through a file, or a folder that cannot be read or written,
    # is unusable input (exit 2), before anything is written
    def test_an_output_or_a_scratch_folder_that_cannot_be_used_is_refused(self):
        with tmp() as d:
            d = Path(d)
            repo, pr = self.brief_repo(d)
            (d / "plain").write_text("keep\n", encoding="utf-8")
            cases = [("under a file", d / "s", d / "plain" / "o.json"),
                     ("under a file", d / "plain" / "s", d / "o.json")]
            locked, frozen = d / "locked", d / "frozen.json"
            if getattr(os, "geteuid", lambda: 1)() != 0:  # root reads and writes everything
                locked.mkdir()
                frozen.write_text("[]\n", encoding="utf-8")
                frozen.chmod(0o400)
                cases += [(mode, s, o) for mode in (0o000, 0o500)
                          for s, o in ((d / "s", locked / "o.json"), (locked / "s", d / "o.json"))]
                cases.append(("read-only output", d / "s", frozen))
            try:
                for mode, scratch, outp in cases:
                    if isinstance(mode, int):
                        locked.chmod(mode)
                    with self.subTest(mode=mode, scratch=scratch.name, outp=outp.name):
                        r = self.call(repo, scratch, outp, [pr], d=d)
                        self.assertEqual(r.returncode, 2, r.stdout + r.stderr)
                        self.assertIn("UNUSABLE", r.stderr)
                        self.assertNotIn("Traceback", r.stderr)
                        self.assertFalse((d / "s").exists())
                        self.assertFalse((d / "o.json").exists())
            finally:
                if locked.exists():
                    locked.chmod(0o700)
            self.assertEqual((d / "plain").read_text(encoding="utf-8"), "keep\n")
            if frozen.exists():
                self.assertEqual(frozen.read_text(encoding="utf-8"), "[]\n")
            self.assertEqual(list(locked.iterdir()) if locked.exists() else [], [])

    # last pass: a path through a loop of links is unusable input, not a crash
    def test_a_path_through_a_loop_of_links_is_refused(self):
        with tmp() as d:
            d = Path(d)
            repo, pr = self.brief_repo(d)
            os.symlink(d / "loop-b", d / "loop-a")
            os.symlink(d / "loop-a", d / "loop-b")
            for scratch, outp in ((d / "s", d / "loop-a"), (d / "s", d / "loop-a" / "o.json"),
                                  (d / "loop-a" / "s", d / "o.json")):
                with self.subTest(scratch=scratch.name, outp=outp.name):
                    r = self.call(repo, scratch, outp, [pr], d=d)
                    self.assertEqual(r.returncode, 2, r.stdout + r.stderr)
                    self.assertIn("UNUSABLE", r.stderr)
                    self.assertNotIn("Traceback", r.stderr)
                    self.assertFalse((d / "s").exists())
                    self.assertFalse((d / "o.json").exists())

    # last pass: an output that cannot be written when the run ends is unusable input too
    def test_an_output_that_cannot_be_written_at_the_end_is_refused(self):
        if getattr(os, "geteuid", lambda: 1)() == 0:
            self.skipTest("root writes everywhere")
        with tmp() as d:
            d = Path(d)
            repo, pr = self.brief_repo(d)
            (d / "prs.json").write_text(json.dumps([pr]), encoding="utf-8")
            (d / "out").mkdir()
            rp = load("replay_checkers")
            first = rp.first_pass

            def locking(*a, **kw):  # the folder turns write-protected while the run reads
                (d / "out").chmod(0o500)
                return first(*a, **kw)
            err = io.StringIO()
            try:
                rp.first_pass = locking
                with contextlib.redirect_stderr(err), contextlib.redirect_stdout(io.StringIO()):
                    code = rp.main([str(repo), str(HERE), str(d / "s"), str(d / "out" / "o.json"),
                                    "7", "--pr-data", str(d / "prs.json")])
            finally:
                rp.first_pass = first
                (d / "out").chmod(0o700)
            self.assertEqual(code, 2, err.getvalue())
            self.assertIn("UNUSABLE: the output cannot be written", err.getvalue())
            self.assertNotIn("Traceback", err.getvalue())
            self.assertEqual(list((d / "out").iterdir()), [])

    # last pass: and so is a scratch folder that cannot be made once the checks are done
    def test_a_scratch_folder_that_cannot_be_made_is_refused(self):
        if getattr(os, "geteuid", lambda: 1)() == 0:
            self.skipTest("root writes everywhere")
        with tmp() as d:
            d = Path(d)
            repo, pr = self.brief_repo(d)
            (d / "prs.json").write_text(json.dumps([pr]), encoding="utf-8")
            (d / "kept").mkdir()
            rp = load("replay_checkers")
            checks, err = rp.check_paths, io.StringIO()
            try:
                rp.check_paths = lambda *a: None  # as if the folder was locked after the checks
                (d / "kept").chmod(0o500)
                with contextlib.redirect_stderr(err), contextlib.redirect_stdout(io.StringIO()):
                    code = rp.main([str(repo), str(HERE), str(d / "kept" / "s"),
                                    str(d / "o.json"), "7", "--pr-data", str(d / "prs.json")])
            finally:
                rp.check_paths = checks
                (d / "kept").chmod(0o700)
            self.assertEqual(code, 2, err.getvalue())
            self.assertIn("UNUSABLE: the scratch folder cannot be made", err.getvalue())
            self.assertNotIn("Traceback", err.getvalue())
            self.assertEqual(list((d / "kept").iterdir()), [])
            self.assertFalse((d / "o.json").exists())

    # third pass: an output that is a folder is refused before anything is written
    def test_an_output_that_is_a_folder_is_refused(self):
        with tmp() as d:
            d = Path(d)
            repo, pr = self.brief_repo(d)
            (d / "outdir").mkdir()
            r = self.call(repo, d / "s", d / "outdir", [pr], d=d)
            self.assertEqual(r.returncode, 2, r.stdout + r.stderr)
            self.assertIn("UNUSABLE", r.stderr)
            self.assertFalse((d / "s").exists())

    # third pass: a scratch folder that does not exist yet is compared with letter case ignored
    def test_an_output_inside_a_scratch_folder_still_to_be_made_in_another_case(self):
        with tmp() as d:
            d = Path(d)
            self.case_blind(d)
            repo, pr = self.brief_repo(d)
            r = self.call(repo, d / "New" / "S", d / "new" / "s" / "o.json", [pr], d=d)
            self.assertEqual(r.returncode, 2, r.stdout + r.stderr)
            self.assertFalse((d / "New").exists())

    # third pass: a field of the pull request data of the wrong type is an error, not a crash
    def test_a_field_of_the_wrong_type_is_an_error_of_its_record(self):
        for field, value in (("body", 5), ("mergedAt", 20261020), ("title", ["a"]),
                             ("headRefName", {"a": 1})):
            with self.subTest(field=field), tmp() as d:
                d = Path(d)
                repo, pr = self.brief_repo(d)
                r = self.call(repo, d / "s", d / "o.json", [dict(pr, **{field: value})], d=d)
                self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
                out = json.loads((d / "o.json").read_text(encoding="utf-8"))
                self.assertEqual(out[0].get("error"),
                                 f"the pull request data holds a {field} that is no text")
                self.assertEqual(out[0].get("readings", {}), {})

    def test_a_marker_with_other_content_is_refused_untouched(self):
        with tmp() as d:
            d = Path(d)
            repo, pr = self.brief_repo(d)
            scratch = d / "s"
            files = {"rec1/pot.txt": "soup\n", "work/pot.txt": "stew\n",
                     ".replay_checkers": "my notes"}
            for name, text in files.items():
                (scratch / name).parent.mkdir(parents=True, exist_ok=True)
                (scratch / name).write_text(text, encoding="utf-8")
            r = self.raw(d, repo, [pr], scratch)
            self.assertEqual(r.returncode, 2, r.stdout + r.stderr)
            self.assertIn(".replay_checkers", r.stderr)
            self.assertEqual({p.relative_to(scratch).as_posix(): p.read_text(encoding="utf-8")
                              for p in scratch.rglob("*") if p.is_file()}, files)

    def test_a_bare_repository_is_refused_with_its_own_message(self):
        with tmp() as d:
            d = Path(d)
            bare = d / "pot.git"
            git(d, "init", "-q", "--bare", str(bare))
            r = self.call(bare, d / "s", d / "o.json")
            self.assertEqual(r.returncode, 2, r.stdout + r.stderr)
            self.assertIn("a bare repository is not read: give a work tree", r.stderr)
            self.assertNotIn("a folder in it", r.stderr)
            self.assertFalse((d / "s").exists())

    def test_a_commit_id_that_is_no_string_is_a_malformed_id(self):
        with tmp() as d:
            d = Path(d)
            repo, pr = self.brief_repo(d)
            for name, key, value in (("num", "headRefOid", 12345678),
                                     ("list", "headRefOid", ["abc1234"]),
                                     ("merge", "mergeCommit", {"oid": 1234567})):
                p = dict(pr, **{key: value})
                r = self.raw(d, repo, [p], d / f"{name}-s", name=name)
                self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
                out = json.loads((d / f"{name}.json").read_text(encoding="utf-8"))
                self.assertIn("is no commit id", out[0]["error"])
                self.assertNotIn("readings", out[0])

    def test_an_output_inside_the_scratch_folder_is_refused(self):
        with tmp() as d:
            d = Path(d)
            repo, pr = self.brief_repo(d)
            r = self.call(repo, d / "s", d / "s" / "o.json", [pr], d=d)
            self.assertEqual(r.returncode, 2, r.stdout + r.stderr)
            self.assertFalse((d / "s").exists())
            scratch = self.marked(d / "t")
            r = self.call(repo, scratch, scratch / "rec1" / "o.json", [pr], d=d)
            self.assertEqual(r.returncode, 2, r.stdout + r.stderr)
            self.assertEqual(sorted(p.name for p in scratch.iterdir()), [".replay_checkers"])

    def test_a_repository_inside_an_empty_scratch_folder_is_refused_by_its_own_guard(self):
        with tmp() as d:
            d = Path(d)
            main, pr = self.brief_repo(d)
            scratch = d / "s"
            scratch.mkdir()
            wt = self.worktree(main, scratch / "pot")  # its git folders lie outside
            r = self.call(wt, scratch, d / "o.json", [pr], d=d)
            self.assertEqual(r.returncode, 2, r.stdout + r.stderr)
            self.assertIn("the repository and the skill folder are outside the scratch folder",
                          r.stderr)
            self.assertTrue((wt / R12_FOLDER / "plan.md").is_file())

    def test_a_repository_inside_a_marked_scratch_folder_is_refused_and_kept(self):
        with tmp() as d:
            d = Path(d)
            main, pr = self.brief_repo(d)
            scratch = self.marked(d / "s")
            wt = self.worktree(main, scratch / "rec1")  # its git folders lie outside
            r = self.call(wt, scratch, d / "o.json", [pr], d=d)
            self.assertEqual(r.returncode, 2, r.stdout + r.stderr)
            self.assertTrue((wt / R12_FOLDER / "plan.md").is_file())
            self.assertFalse((d / "o.json").exists())

    def test_a_skill_folder_inside_a_marked_scratch_folder_is_refused_and_kept(self):
        with tmp() as d:
            d = Path(d)
            repo, pr = self.brief_repo(d)
            scratch = self.marked(d / "s")
            skill = scratch / "rec1" / "shawarma"
            shutil.copytree(HERE, skill, ignore=shutil.ignore_patterns("__pycache__"))
            r = self.call(repo, scratch, d / "o.json", [pr], skill=skill, d=d)
            self.assertEqual(r.returncode, 2, r.stdout + r.stderr)
            self.assertTrue((skill / "check_pr.py").is_file())
            self.assertFalse((d / "o.json").exists())

    def test_a_marker_that_is_a_link_is_refused(self):
        with tmp() as d:
            d = Path(d)
            repo, pr = self.brief_repo(d)
            real = d / "real-marker"
            real.write_text(self.MARKER_TEXT, encoding="utf-8")
            scratch = d / "s"
            (scratch / "rec1").mkdir(parents=True)
            (scratch / "rec1" / "pot.txt").write_text("soup\n", encoding="utf-8")
            os.symlink(real, scratch / ".replay_checkers")
            r = self.raw(d, repo, [pr], scratch)
            self.assertEqual(r.returncode, 2, r.stdout + r.stderr)
            self.assertTrue((scratch / "rec1" / "pot.txt").is_file())
            self.assertTrue((scratch / ".replay_checkers").is_symlink())

    def lane(self):
        js = self.JS.read_text(encoding="utf-8")
        return js, norm_ws(js[js.index("You replay the method's own checkers"):
                              js.index("label: 'replay:checkers'")])

    def test_the_replay_lane_runs_the_script_and_the_merge_reading_decides(self):
        js, prompt = self.lane()
        for words in ("replay_checkers.py", "${A.skillDir}/replay_checkers.py",
                      "once for the host", "--redact repo-<n>",
                      "the merge reading is the record's verdict", "head_verdict",
                      "never read a record by hand to change a verdict"):
            self.assertIn(words, prompt)
        self.assertNotIn("at the PR head for check_pr", prompt)
        header = js[:js.index("export const meta")]
        self.assertIn("replay_checkers.py", header)
        self.assertIn("at the merge commit", norm_ws(header))

    def test_check_replay_reads_the_head_verdict_and_asks_md_lines(self):
        node = shutil.which("node")
        if not node:
            self.skipTest("node not installed")
        probe = r"""
const fs = require('fs');
const src = fs.readFileSync(process.argv[1], 'utf8');
const a = src.indexOf('const checkReplay = r => {'), z = src.indexOf('\nconst replayChecked');
const make = new Function('A', src.slice(a, z) + '\nreturn checkReplay');
const rec = extra => Object.assign({ repo: 'repo-2', record: 'repo-2#3', checker: 'check_pr',
  verdict: 'PASS', command: 'x' }, extra);
const cand = line => ({ repo: 'repo-2', record: 'repo-2#3', refusal: 'P4', why_allowed: line });
const run = (records, cands) => {
  const out = make({ repos: ['/other/repo-two'], outDir: '/out' })({ records,
    candidates: cands || [], skipped_repos: [] });
  console.log(out.fail ? 'DROPPED: ' + out.fail : JSON.stringify(out.records[0]));
};
run([rec({ head_verdict: 'P4' })]);
run([rec({})]);
run([rec({ head_verdict: 'the head lacks a row' })]);
run([rec({})], [cand('asks.md:12')]);
run([rec({})], [cand('notes.md:12')]);
"""
        r = subprocess.run([node, "-e", probe, str(self.JS)], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        kept = ('{"repo":"repo-2","record":"repo-2#3","checker":"check_pr","verdict":"PASS",'
                '%s"command":"check_pr <repo-2#3>"}')
        free = ("DROPPED: a candidate carries free text where rule ids and a method line are "
                "required")
        self.assertEqual(r.stdout.splitlines(), [
            kept % '"head_verdict":"P4",', kept % "",
            "DROPPED: a record head verdict is not PASS or rule ids", kept % "", free])


# ---- 0.12.0, a script fix between retros: a header wrapped between `skill` and its version still
# names the version; a brief written under 0.11 is not read under 0.12 ---------------------------

# the four wrapped shapes ("coll" a collection's name, "soup" the skill's name)
SHAPES = {"break, two words, the number": ("skill\ncoll soup {})", "0.10.1", (0, 10)),
          "two words, break, the number": ("skill coll soup\n{})", "0.10.1", (0, 10)),
          "break, the number": ("skill\n{})", "0.10.1", (0, 10)),
          "one word, break, the number": ("skill coll\n{})", "0.11.0", (0, 11))}


def wrapped(text, ver, shape="skill\ncoll soup {})"):
    """The brief with `skill <ver>)` in its header wrapped in the given shape."""
    out = text.replace(f"skill {ver})", shape.format(ver))
    assert out != text
    return out


class WrappedHeader(unittest.TestCase):
    maxDiff = None
    HEAD = "Ticket `soup-1` · planned 2026-10-18 (a model; {}) at base `1a2b3c4 chore: base`"
    # the version comes first in the parenthesis; an earlier `skill` ends a line of the header
    AUTHORITY = ("Ticket `soup-1` · authority: ruling on the skill\n0.5 s budget · planned "
                 "2026-10-18 (m; skill 0.12.0) at")
    LESSONS = ("Ticket `soup-1` · Lessons read: grow the skill\n0.9 format note · planned "
               "2026-10-18 (m; skill 0.12.0) at")

    def test_header_version_reads_the_wrapped_shapes(self):
        for name, (shape, ver, want) in SHAPES.items():
            with self.subTest(name):
                self.assertEqual(cp.header_version(self.HEAD.format(shape.format(ver)[:-1])), want)

    def test_header_version_reads_a_wrapped_version_after_marks_and_line_ends(self):
        for name, head in (
                ("a quote marker", "> " + self.HEAD.format("skill\n> coll soup 0.11.1")),
                ("leading spaces", self.HEAD.format("skill\n    0.11.1")),
                ("a tab", self.HEAD.format("skill coll soup\n\t0.11.1")),
                ("Windows line ends", self.HEAD.format("skill\r\ncoll soup 0.11.1")),
                ("a v", self.HEAD.format("skill coll soup\nv0.11.1")),
                ("a third part x", self.HEAD.format("skill\n0.11.x")),
                ("four parts", self.HEAD.format("skill\n0.11.1.2"))):
            with self.subTest(name):
                self.assertEqual(cp.header_version(head), (0, 11))

    def test_header_version_reads_no_wrapped_number_that_is_not_the_version(self):
        for name, head in (
                ("no skill, no version", "planned 2026-10-18 (model 4.5) at base `x`"),
                ("skill and name, no number", "planned 2026-10-18 (model 4.5; skill soup) at"),
                ("skill and name wrapped, no number", "planned 2026-10-18 (model 4.5; skill\n"
                 "soup) at base `bump 0.3.1`"),
                ("name and version, no skill", "planned 2026-10-18 (model 4.5; soup\n0.9.0) at"),
                ("outside any parenthesis", "planned 2026-10-18 by a model, skill\n0.11.1) at"),
                ("number not closed at once", self.HEAD.format("skill\n0.11.1 beta")),
                ("number then a comma", self.HEAD.format("skill\n0.11.1, rev 2")),
                ("two line breaks", self.HEAD.format("skill\n\n0.11.1")),
                ("two lines on", self.HEAD.format("skill\ncoll\nsoup 0.11.1")),
                ("a middle dot after the word", self.HEAD.format("skill ·\n0.11.1")),
                ("a middle dot before the number", self.HEAD.format("skill\n· 0.11.1")),
                ("another parenthesis between", self.HEAD.format("skill (coll)\n0.11.1"))):
            with self.subTest(name):
                self.assertIsNone(cp.header_version(head))

    def test_header_version_reads_no_number_after_skill_at_a_line_end_of_other_text(self):
        # authority text or a pasted lessons listing: `skill` ends a line, a number opens the next
        for name, head in (
                ("authority", "Ticket `soup-1` · authority: the skill\n0.5 s timeout from the "
                 "ticket · planned 2026-10-18"),
                ("lessons", "Ticket `soup-1` · planned 2026-10-18 at base `x`. Lessons read:\n- "
                 "2026-11-02 the skill\n0.10 rule on P7, matches §4"),
                ("a folded ticket", "Ticket `soup-1` (+ folded skill\n0.3 sibling) · planned "
                 "2026-10-18 at"),
                ("another tool's v-number", "Ticket `soup-1` · authority: lint skill\nv0.4 of the "
                 "linter · planned 2026-10-18"),
                ("a section number", "Ticket `soup-1` · the skill\n2.3 of the ADR · planned "
                 "2026-10-18")):
            with self.subTest(name):
                self.assertIsNone(cp.header_version(head))

    # a parenthesis that is not the version's: `skill` ends a line in it, a number closes it
    W12 = "planned 2026-10-18 (a model; skill\ncoll soup 0.12.0) at base `x`"
    NOV = "planned 2026-10-18 (a model) at base `x`"
    TRAPS = (
        ("a folded ticket", "Ticket `soup-1` (+ folded `soup-2`: a bug in the skill\n"
         "0.11.1) · {}"),
        ("a measured figure", "Ticket `soup-1` · authority: spike S2 (the skill's cost ratio\n"
         "was 0.8) · {}"),
        ("a p-value", "Ticket `soup-1` · authority: eval E1 (skill pass rate fell, p\n"
         "= 0.03) · {}"),
        ("two lines before the break", "Ticket `soup-1` · authority: (ruling R2,\nthe skill\n"
         "0.9) · {}"),
        ("a pasted lesson", "Ticket `soup-1` · {}. Lessons read:\n- 2026-11-02 (the skill\n0.10) "
         "matches §4"),
        ("a ticket id", "Ticket `soup-1` (+ folded `skill-12`\n0.9) · {}"),
        ("the word before the semicolon", "Ticket `soup-1` (skill soup;\nmodel 0.9) · {}"),
        ("a semicolon and other words before the word", "Ticket `soup-1` (lid first; the skill\n"
         "0.5) · {}"),
        ("the semicolon on the line before", "Ticket `soup-1` (lid first;\nthen skill\n0.5) · {}"))

    def test_header_version_reads_no_number_from_a_parenthesis_that_is_not_the_versions(self):
        for name, head in self.TRAPS:
            with self.subTest(name, own="a wrapped 0.12"):
                self.assertEqual(cp.header_version(head.format(self.W12)), (0, 12))
            with self.subTest(name, own="no version"):
                self.assertIsNone(cp.header_version(head.format(self.NOV)))

    def test_header_version_known_limit_reads_the_briefs_form_earlier_in_the_header(self):
        # known and by design: the first parenthesis in the brief's own form is read, so the same
        # form in other header text gives its number when no line names the version
        trap = "Ticket `soup-1` · authority: (lid first; skill\n0.5) · {}"
        self.assertEqual(cp.header_version(trap.format(self.W12)), (0, 5))
        self.assertEqual(cp.header_version(trap.format(self.NOV)), (0, 5))
        one_line = "planned 2026-10-18 (m; skill 0.12.0) at"  # the one-line reading still wins
        self.assertEqual(cp.header_version(trap.format(one_line)), (0, 12))

    def test_header_version_keeps_the_one_line_version_after_an_earlier_wrapped_skill(self):
        for name, head in (("authority", self.AUTHORITY), ("lessons", self.LESSONS)):
            with self.subTest(name):
                self.assertEqual(cp.header_version(head), (0, 12))

    def files(self, d, plan, body, decisions):
        for name, text in (("plan.md", plan), ("body.md", body), ("decisions.md", decisions)):
            (Path(d) / name).write_text(text, encoding="utf-8")
        return [str(Path(d) / "plan.md"), str(Path(d) / "body.md")]

    def bare(self):
        """A record without 0.12's clause and risk fields and pasted readings."""
        r = RulesRound12
        dec = GOOD_DECISIONS.replace(" · clause 14", "").replace(" · clause 10", "").replace(
            " · risk low", "")
        return GOOD_BODY.replace(r.STYLE.format(r.SEEN), r.STYLE.format("")), dec

    def test_check_pr_reads_a_wrapped_011_brief_as_the_one_line_brief(self):
        body, dec = self.bare()
        v11 = RulesRound12.V11
        with tmp() as d:
            one = main_out(cp, self.files(d, v11, body, dec))
        self.assertEqual(one, (0, "M1 (clause, risk) not applicable (pre-v0.12 format)\n"
                               "P3 (style) not applicable (pre-v0.12 format)\nPASS\n"))
        for name in SHAPES:
            with self.subTest(name), tmp() as d:
                plan = wrapped(v11, "0.11.0", SHAPES[name][0])
                self.assertEqual(main_out(cp, self.files(d, plan, body, dec)), one)
                self.assertEqual(cp.brief_records(plan).version, (0, 11))

    def test_check_pr_reads_a_012_brief_with_an_earlier_wrapped_skill_as_012(self):
        body, dec = self.bare()
        v12 = versioned(GOOD_BRIEF, "0.12.0")
        with tmp() as d:
            one = main_out(cp, self.files(d, v12, body, dec))
        self.assertEqual(one[0], 1, one[1])
        self.assertNotIn("not applicable", one[1])
        for name, old, new in (
                ("authority", "(lid first) ·", "(lid first), the skill\n0.5 s budget ·"),
                ("lessons", "→ matches the run.", "→ matches the run; keep the skill\n0.9 rule.")):
            with self.subTest(name), tmp() as d:
                plan = v12.replace(old, new)
                self.assertNotEqual(plan, v12)
                self.assertEqual(cp.brief_records(plan).version, (0, 12))
                self.assertEqual(main_out(cp, self.files(d, plan, body, dec)), one)
        # the brief's own 0.12 wraps, after a parenthesis that holds `skill`, a break and a number
        for name, shape in ((n, s[0]) for n, s in SHAPES.items()):
            with self.subTest("a trap parenthesis, then the wrapped version", shape=name), \
                    tmp() as d:
                plan = wrapped(v12, "0.12.0", shape).replace(
                    "(lid first) ·", "(lid first, see the skill\n0.5) ·")
                self.assertIn("see the skill\n0.5)", plan)
                self.assertEqual(cp.brief_records(plan).version, (0, 12))
                self.assertEqual(main_out(cp, self.files(d, plan, body, dec)), one)

    def test_freeze_check_reads_a_wrapped_011_brief_as_the_one_line_brief(self):
        f = FreezeRound12
        plan = f().plan("0.11.0")
        self.assertEqual([x for x in run_fc(plan, decisions=f.GO_TWICE) if x.startswith("FAIL")],
                         [])
        for name in SHAPES:
            shape = SHAPES[name][0]
            with self.subTest("F10 go, a 0.11 reading", shape=name):
                self.assertEqual(run_fc(wrapped(plan, "0.11.0", shape), decisions=f.GO_TWICE),
                                 run_fc(plan, decisions=f.GO_TWICE))
            for ver in ("0.11.1", "0.10.0"):
                with self.subTest("F9 lessons, a 0.12 reading", shape=name, ver=ver):
                    one = f().freeze(f.NONE, f.LESSONS + f.AFTER, ver=ver)
                    two = f().freeze(wrapped(versioned(f.NONE, ver), ver, shape),
                                     f.LESSONS + f.AFTER, ver=None)
                    self.assertEqual(two, one)
                    self.assertEqual(one[0], 0, one[1])
        self.assertIn("F12 not applicable (pre-v0.11 format)",
                      f().freeze(f.NONE, f.LESSONS + f.AFTER, ver="0.10.0")[1])

    def test_freeze_check_reads_a_012_brief_with_an_earlier_wrapped_skill_as_012(self):
        f = FreezeRound12
        plan = f().plan("0.12.0")
        one = run_fc(plan, decisions=f.GO_TWICE)
        self.assertEqual(len(ids(one, "F10")), 3, one)
        trap = plan.replace("(lid first) ·", "(lid first), the skill\n0.5 s budget ·")
        self.assertNotEqual(trap, plan)
        lines = re.compile(r"line \d+")  # the added line break moves each line number by one
        self.assertEqual([lines.sub("line N", x) for x in run_fc(trap, decisions=f.GO_TWICE)],
                         [lines.sub("line N", x) for x in one])
        for name in SHAPES:
            with self.subTest("a trap parenthesis, then the wrapped version", shape=name):
                both = wrapped(plan, "0.12.0", SHAPES[name][0]).replace(
                    "(lid first) ·", "(lid first, see the skill\n0.5) ·")
                self.assertIn("see the skill\n0.5)", both)
                self.assertEqual(
                    [lines.sub("line N", x) for x in run_fc(both, decisions=f.GO_TWICE)],
                    [lines.sub("line N", x) for x in one])


class Counts(unittest.TestCase):
    def test_counts_prints_rows_per_label_and_no_table(self):
        with tmp() as d:
            code, out = main_out(cp, ["--counts", ask_file(d, GOOD_BODY, "body.md")])
            self.assertEqual(code, 0, out)
            self.assertIn("Decisions: RULING=2 DEFAULT=2", out)
            self.assertIn("Findings: APPLY=0 DECLINE=1 TICKET=1 RULING=0", out)
            code, out = main_out(cp, ["--counts", ask_file(d, TRIVIAL_BODY, "body.md")])
            self.assertEqual(code, 0, out)
            self.assertIn("Decisions: RULING=0 DEFAULT=1", out)
            self.assertIn("Findings: no table", out)
            self.assertNotIn("APPLY=0", out)


if __name__ == "__main__":
    unittest.main()
