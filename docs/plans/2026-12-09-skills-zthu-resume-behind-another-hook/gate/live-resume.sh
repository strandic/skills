#!/bin/bash
# Usage: live-resume.sh <config-dir> [plugin-dir]
# Runs the skills-zthu resume scenario in a new herdr tab and prints one line per step and `graded <n>/4`.
# Reference: live-resume.md beside this script.
set -u
CFG=$1; MOD=${2:-}
if [ -z "${HERDR_WORKSPACE_ID:-}" ]; then echo "cannot run: HERDR_WORKSPACE_ID is not set (run inside herdr)"; echo "graded 0/4"; exit 2; fi
BIN=/Users/jonathan/.local/bin/claude
SCRATCH=$(mktemp -d /private/tmp/zthu-live.XXXXXX)
R=$SCRATCH/repo
mkdir -p "$R/.shawarma" && cd "$R" || exit 2
git init -q && printf '*\n' > .shawarma/.gitignore
printf 'demo-1\ntrivial\n' > .shawarma/active-demo-1
printf 'demo-2\ntrivial\n' > .shawarma/active-demo-2
echo x > README && git add README && git -c user.email=gate@example.invalid -c user.name=gate commit -qm init
PANE=$(herdr tab create --workspace "$HERDR_WORKSPACE_ID" --cwd "$R" --label zthu-gate --no-focus | python3 -c 'import json,sys;print(json.load(sys.stdin)["result"]["root_pane"]["pane_id"])' 2>/dev/null)
if [ -z "$PANE" ]; then echo "cannot run: herdr made no tab"; echo "graded 0/4"; exit 2; fi
PROJ=$CFG/projects/$(printf '%s' "$(cd "$R" && pwd -P)" | sed 's|[/.]|-|g')
EXTRA=(); [ -n "$MOD" ] && EXTRA=(--plugin-dir "$MOD")

idle() { for _ in $(seq 1 30); do herdr pane read "$PANE" --source visible --lines 8 | grep -qE '^❯ *$' && return 0; sleep 1; done; return 1; }
band() { herdr pane read "$PANE" --source visible --lines 12 | grep -oE 'demo-[0-9] · trivial' | tail -1 | cut -c1-6; }
say() { # <text> [esc]: type, Enter, optional Esc, empty the prompt an interrupt puts back
  idle; herdr pane send-text "$PANE" "$1"; sleep 2; herdr pane send-keys "$PANE" Enter
  if [ "${2:-}" = esc ]; then
    sleep 1.5; herdr pane send-keys "$PANE" Escape; sleep 3
    for _ in 1 2 3 4 5; do herdr pane read "$PANE" --source visible --lines 8 | grep -qE '^❯ *$' && break; herdr pane send-keys "$PANE" ctrl+u; sleep 1; done
  fi
  idle; sleep 2
}
start() { # [resume-id]
  local args="--model claude-haiku-5-5 ${EXTRA[*]:-}"; [ -n "${1:-}" ] && args="$args --resume $1"
  herdr pane run "$PANE" "CLAUDE_CONFIG_DIR=$CFG $BIN $args" >/dev/null
  herdr pane wait-output "$PANE" --regex 'trust this folder|auto mode' --timeout 60000 >/dev/null 2>&1; sleep 1
  if herdr pane read "$PANE" --source visible --lines 20 | grep -q 'trust this folder'; then
    herdr pane send-keys "$PANE" Down Enter; herdr pane wait-output "$PANE" --match 'auto mode' --timeout 60000 >/dev/null 2>&1
  fi
  sleep 6
}
quit() { herdr pane send-keys "$PANE" ctrl+u; sleep 1; herdr pane send-text "$PANE" /exit; sleep 1; herdr pane send-keys "$PANE" Enter; sleep 5; }
newest() { ls -t "$PROJ"/*.jsonl 2>/dev/null | head -1 | xargs basename 2>/dev/null | sed 's/\.jsonl$//'; }
n=0
grade() { # <step> <expected>: reads the band for up to 10 s, until it shows the expected ticket
  local got=; for _ in $(seq 1 10); do got=$(band); [ "$got" = "$2" ] && break; sleep 1; done
  local r=FAIL; [ "$2" = "$got" ] && { r=PASS; n=$((n + 1)); }
  echo "step $1 expected=$2 got=${got:-none} $r"
}

herdr pane wait-output "$PANE" --regex '[%$#>❯] *$' --timeout 15000 >/dev/null 2>&1; sleep 1
start
say '/strandic:shawarma plan demo-1' esc; C=$(newest)
say /clear;                                   grade 1-clear-keeps demo-1
say '/strandic:shawarma plan demo-2' esc; D=$(newest)
say "/resume $C"; say 'Reply with the single word ok.'; grade 2-resume-restores demo-1
quit; start "$C";                             grade 3-fresh-resume-C demo-1
quit; start "$D";                             grade 4-fresh-resume-D demo-2
quit; herdr pane close "$PANE" >/dev/null 2>&1
echo "sessions C=$C D=$D scratch=$SCRATCH"
echo "graded $n/4"
