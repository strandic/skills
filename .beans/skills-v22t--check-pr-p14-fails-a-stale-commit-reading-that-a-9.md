---
# skills-v22t
title: check_pr P14 fails a stale-commit reading that a §9 ruling accepts
status: todo
type: bug
priority: normal
created_at: 2026-12-09T11:38:47Z
updated_at: 2026-12-16T21:57:38Z
---

check_pr.py (strandic 0.11.1) fails a Verification reading taken on an earlier commit, even when the brief's §9 amendment table records a ruling that accepts that reading.

## Background

P14 compares the commit named in each Verification row with `--head` and fails any reading taken on another commit. That is right in general: a reading should come from the code being merged. But some gate readings cannot be retaken after a rebase. Example: a check needs a temporary access grant that a later gate step removes on purpose. The brief's §9 table can record a ruling that the earlier reading stands. P12 (the gate-result check) already accepts a §5 reading that such a ruling quotes. P14 does not consult those rulings, so it fails anyway.

Related: skills-0oya (P14 reads a lane reading as stale when only plans-folder files changed since). Same check, different exemption.

## Reproduction

Bash, needs git and python3. Set C to the checker's path.

```bash
C=/path/to/check_pr.py
d=$(mktemp -d) && cd "$d"
export GIT_AUTHOR_NAME=demo GIT_AUTHOR_EMAIL=demo@example.invalid GIT_COMMITTER_NAME=demo GIT_COMMITTER_EMAIL=demo@example.invalid
git init -q && git commit -q --allow-empty -m base
echo a > a.txt && git add a.txt && git commit -q -m "reading taken here" && X=$(git rev-parse --short HEAD)
echo b > b.txt && git add b.txt && git commit -q -m "rebased head" && Y=$(git rev-parse --short HEAD)
cat > plan.md <<EOF
# T-1 — demo

## 5. Accept gate

- **R1** The probe answers. Command: \`probe.sh\`, reading \`ok: n/2\`. Settle: once.

## 9. Amendments (append-only after \`run\`)

| id | date | whose ruling (\`<the human>\` · \`default\`) | section | was → now | why |
|---|---|---|---|---|---|
| RB2 | 2026-01-01 | the human (A) | §5 R1 | R1 settled at the head it ran on → R1's reading \`ok: 2/2\` at \`$X\` stands at the rebased head | R1 cannot be re-run |
EOF
cat > body.md <<EOF
Plan ending: [brief commit $X](https://example.invalid/commit/$X) · ticket \`T-1\` · brief \`plan.md\`

## What

A demo.

## Verification

Readings taken on head \`$Y\` unless a row says otherwise.

| reading | command | result |
|---|---|---|
| §5 R1 (ruling RB2: \`ok: 2/2\` at head \`$X\`) | \`probe.sh\` | PASS |

## Unreviewed since the last lane

\`\`\`
\$ git log $Y..HEAD -- a.txt
\`\`\`
empty

## Follow-up

- none
EOF
python3 "$C" plan.md body.md --repo . --head "$Y"     # variant
sed "s/ at head \`$X\`//" body.md > control.md
python3 "$C" plan.md control.md --repo . --head "$Y"  # control
```

## Observed

- Variant: `FAIL P14 line 13: a stale reading: Verification read head <X>, --head is <Y>`, then `FAIL (1)`.
- Control (same body without the earlier commit in the row): PASS. Two lines read NOT RUN in both runs: no ticket id, and no merge commit.

## Expected

The variant passes. The row names an earlier commit, but the §9 table holds a ruling that names the same rule and quotes that reading at that commit. P12 already accepts this case.

## Why the workaround is poor

The only way to pass is the control, which drops the commit the reading was taken on. The PR body then says less truthfully where its evidence came from.

## Suggested fix

In P14, skip a reading whose row names a §5 rule when a §9 ruling names that rule and quotes the reading. Reuse P12's test.

Seen once, in one run (2026-12-09).



## Round 12 (2026-12-14, skill 0.12.0)

Not changed by round 12. It stays a script fix: scripts may be fixed between retros, with a failing test first, a patch version and a changelog line. A change to a checker rule also ships the replay's output over the records merged since the last retro marker.
