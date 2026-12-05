#!/usr/bin/env bash
set -eo pipefail

# Ralph loop for the NIS2 maturity survey repo.
# Runs a coding agent N times (one backlog task per run), then a full gate run.
#
# Usage:
#   ./scripts/ralph-loop.sh [options] [batch_size] [agent[,agent...]]
#
# Examples:
#   ./scripts/ralph-loop.sh                      # 5 iterations with agy, then the gate
#   ./scripts/ralph-loop.sh 10
#   ./scripts/ralph-loop.sh 10 opencode
#   ./scripts/ralph-loop.sh --agent agy,opencode 6   # alternate agents per iteration
#   ./scripts/ralph-loop.sh --no-gate 3
#   ./scripts/ralph-loop.sh --dry-run 2              # print prompts, run nothing
#
# Environment overrides:
#   AGY_ARGS         extra agy flags, e.g. AGY_ARGS="--model <name> --effort high"
#   OPENCODE_MODEL   model for opencode (default below)
#   PRINT_TIMEOUT    per-iteration time limit for agy, e.g. 45m (default: none)
#   BACKLOG_FILE     backlog file to watch (default BACKLOG.md)
#   GATE_CMD         gate command checked before the gate run (default "npm run gate")

BATCH_SIZE="5"
AGENTS="agy"
BATCH_SET=false
RUN_GATE=true
DRY_RUN=false
STOP_ON_FAIL=false

BACKLOG_FILE="${BACKLOG_FILE:-BACKLOG.md}"
GATE_CMD="${GATE_CMD:-npm run gate}"
OPENCODE_MODEL="${OPENCODE_MODEL:-opencode-go/muse-spark-1.3-contributor}"
AGY_ARGS="${AGY_ARGS:-}"
PRINT_TIMEOUT="${PRINT_TIMEOUT:-}"
SUPPORTED="agy opencode"

usage() {
  cat <<'EOF'
Usage: ./scripts/ralph-loop.sh [options] [batch_size] [agent[,agent...]]

Options:
  -a, --agent <list>   Agent or comma-separated list (agy, opencode). With several,
                       iterations rotate through them. Default: agy
  -n, --batch <N>      Number of iterations (default: 5)
      --no-gate        Skip the final gate run
      --stop-on-fail   Stop the whole script if an iteration fails (default: run the gate)
      --dry-run        Print the prompts and the plan, run nothing
  -h, --help           Show this help message

The loop also stops early when the agent prints RALPH_DONE (no unblocked tasks left).
Logs: scripts/logs/ralph-<timestamp>/iteration-<n>.log
EOF
}

is_supported() {
  local a
  for a in $SUPPORTED; do [[ "$a" == "$1" ]] && return 0; done
  return 1
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    -a|--agent)
      [[ -z "${2:-}" ]] && { echo "Error: $1 requires an argument." >&2; exit 1; }
      AGENTS="$2"; shift 2 ;;
    -n|--batch)
      [[ -z "${2:-}" || ! "$2" =~ ^[0-9]+$ ]] && { echo "Error: $1 requires a number." >&2; exit 1; }
      BATCH_SIZE="$2"; BATCH_SET=true; shift 2 ;;
    --no-gate) RUN_GATE=false; shift ;;
    --stop-on-fail) STOP_ON_FAIL=true; shift ;;
    --dry-run) DRY_RUN=true; shift ;;
    -h|--help) usage; exit 0 ;;
    *)
      if [[ "$1" =~ ^[0-9]+$ ]] && [[ "$BATCH_SET" == false ]]; then
        BATCH_SIZE="$1"; BATCH_SET=true; shift
      elif [[ "$1" =~ ^[a-z,]+$ ]]; then
        AGENTS="$1"; shift
      else
        echo "Error: Unknown argument '$1'." >&2; usage >&2; exit 1
      fi ;;
  esac
done

IFS=',' read -r -a AGENT_LIST <<< "$AGENTS"
for a in "${AGENT_LIST[@]}"; do
  is_supported "$a" || { echo "Error: Unsupported agent '$a'. Supported: $SUPPORTED." >&2; exit 1; }
  command -v "$a" >/dev/null 2>&1 || [[ "$DRY_RUN" == true ]] || { echo "Error: '$a' is not on PATH." >&2; exit 1; }
done

# Run from the repo root (parent of scripts/), whatever the caller's cwd is.
cd "$(dirname "${BASH_SOURCE[0]}")/.."

[[ -f AGENTS.md && -f "$BACKLOG_FILE" ]] || { echo "Error: AGENTS.md and $BACKLOG_FILE must exist in $(pwd)." >&2; exit 1; }

# Make sure the work is under git so every iteration can commit.
if ! git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  echo "Not a git repo. Initialising one (branch: main)."
  [[ "$DRY_RUN" == true ]] || { git init -b main >/dev/null; git add -A; git commit -qm "chore: initial spec, backlog and agent instructions"; }
fi

open_tasks() { grep -c '^| \[ \] NIS-' "$BACKLOG_FILE" || true; }

run_agent() {
  local agent="$1" prompt="$2"
  case "$agent" in
    agy)
      local extra=()
      [[ -n "$PRINT_TIMEOUT" ]] && extra+=(--print-timeout "$PRINT_TIMEOUT")
      # shellcheck disable=SC2086
      agy --dangerously-skip-permissions $AGY_ARGS "${extra[@]}" -p "$prompt" ;;
    opencode)
      opencode run --auto --model "$OPENCODE_MODEL" "$prompt" ;;
  esac
}

ITERATION_PROMPT="Follow AGENTS.md. Inspect 'git status', BACKLOG.md and SPEC.md, then implement the next 1 unblocked, non-HUMAN backlog task (first open '[ ]' row in milestone order).

Rules for this session:
- Do exactly one task. Do not start another.
- Do NOT run pre-flight tests before writing code.
- Implement the task and write tests for its acceptance criteria (node --test; see AGENTS.md section 3).
- Before committing, run 'npm test' and 'npm run lint' if they exist, and fix any failure. If the task creates them, run them.
- When the acceptance criteria are met: change the row's '[ ]' to '[x]' in BACKLOG.md, commit as 'feat(NIS-xxx): ...', push only if a remote named origin exists, and exit with a 3-6 line summary.
- If the task needs a human decision, add a dated line under 'Blocked / notes' in BACKLOG.md, do not tick it, and stop.
- If no unblocked non-HUMAN task remains, print RALPH_DONE as the last line of your reply."

GATE_PROMPT="Follow section 5 of AGENTS.md: run the full gate.
1. If package.json defines a 'gate' script, run 'npm run gate'. If it does not exist yet, say so and exit without changes.
2. If anything fails, diagnose and fix the code (never weaken or delete tests to make them pass) until the gate passes.
3. If you made fixes, commit as 'fix(gate): resolve post-batch regressions' and push only if a remote named origin exists.
4. Show 'git log -n 10 --oneline' and give a concise summary of the batch, including how many '[ ]' rows remain in BACKLOG.md."

echo "========================================================"
echo " Ralph loop: up to $BATCH_SIZE iterations, agents: ${AGENT_LIST[*]}, gate: $RUN_GATE"
echo " Open backlog tasks at start: $(open_tasks)"
echo "========================================================"

if [[ "$DRY_RUN" == true ]]; then
  echo; echo "--- ITERATION PROMPT ---"; echo "$ITERATION_PROMPT"
  echo; echo "--- GATE PROMPT ---"; echo "$GATE_PROMPT"
  exit 0
fi

LOG_DIR="scripts/logs/ralph-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$LOG_DIR"
echo "Logs: $LOG_DIR"

DONE=false
FAILED=false
for i in $(seq 1 "$BATCH_SIZE"); do
  agent="${AGENT_LIST[$(( (i - 1) % ${#AGENT_LIST[@]} ))]}"
  log="$LOG_DIR/iteration-$i.log"
  echo
  echo "=== [Ralph Loop] Iteration $i of $BATCH_SIZE (agent: $agent, open tasks: $(open_tasks)) ==="
  echo

  if run_agent "$agent" "$ITERATION_PROMPT" 2>&1 | tee "$log"; then
    if grep -qx 'RALPH_DONE' "$log"; then
      echo "=== [Ralph Loop] Agent reported RALPH_DONE. Stopping iterations. ==="
      DONE=true
      break
    fi
  else
    echo "=== [Ralph Loop] Iteration $i failed (agent: $agent). ==="
    FAILED=true
    break
  fi
done

if [[ "$FAILED" == true && "$STOP_ON_FAIL" == true ]]; then
  echo "Stopping because --stop-on-fail was set."
  exit 1
fi

if [[ "$RUN_GATE" == true ]]; then
  echo
  echo "=== [Ralph Loop] Running gate (agent: ${AGENT_LIST[0]}) ==="
  echo
  run_agent "${AGENT_LIST[0]}" "$GATE_PROMPT" 2>&1 | tee "$LOG_DIR/gate.log"
fi

echo
echo "=== [Ralph Loop] Finished. Open backlog tasks: $(open_tasks). Done flag: $DONE. Failed flag: $FAILED ==="
