#!/bin/bash
# SaaS Factory — Autonomous Forge Build Loop
# Runs Forge team roles sequentially, then iterates on the code.
# Designed to run overnight via cron.

set -e

PROJECT="forge-saas-factory"
FORGE_DIR="$HOME/the-forge"
BUILD_DIR="$HOME/the-forge/saas-factory"
LOG_DIR="$BUILD_DIR/logs"
LOCK_FILE="/tmp/saas-factory-build.lock"
BRAIN="python3 $HOME/second-brain/brain.py"

mkdir -p "$LOG_DIR"

# ── Lock (prevent overlapping runs) ────────────────────────────────
if [ -f "$LOCK_FILE" ]; then
    LOCK_PID=$(cat "$LOCK_FILE")
    if kill -0 "$LOCK_PID" 2>/dev/null; then
        echo "Build already running (PID $LOCK_PID). Skipping."
        exit 0
    fi
    rm -f "$LOCK_FILE"
fi
echo $$ > "$LOCK_FILE"
trap 'rm -f "$LOCK_FILE"' EXIT

# ── Determine current phase ────────────────────────────────────────
get_phase() {
    $BRAIN query -p "$PROJECT" -e \
        "[x['text'] for x in items if 'phase' in x.get('tags',[])][-1:]" 2>/dev/null \
        | python3 -c "
import sys, json
try:
    data = json.load(sys.stdin)
    if data and len(data) > 0:
        print(data[0].split(':')[0].strip() if ':' in data[0] else data[0])
    else:
        print('init')
except:
    print('init')
"
}

PHASE_RAW=$(get_phase)

normalize_phase() {
    local raw
    raw=$(echo "$1" | tr '[:upper:]' '[:lower:]')

    if [[ "$raw" == init* ]] || [[ "$raw" == initialized* ]]; then
        echo "init"
    elif [[ "$raw" == strategy* ]]; then
        echo "strategy"
    elif [[ "$raw" == architecture* ]] || [[ "$raw" == *"phase 2 architecture"* ]]; then
        echo "architecture"
    elif [[ "$raw" == build-core* ]] || [[ "$raw" == *"phase 3"* ]] || [[ "$raw" == *"core build"* ]]; then
        echo "build-core"
    elif [[ "$raw" == build-api* ]] || [[ "$raw" == *"phase 4"* ]] || [[ "$raw" == *"api + billing"* ]]; then
        echo "build-api"
    elif [[ "$raw" == build-ops* ]] || [[ "$raw" == *"phase 5"* ]] || [[ "$raw" == *"devops + email"* ]]; then
        echo "build-ops"
    elif [[ "$raw" == iterate* ]] || [[ "$raw" == *"phase 6"* ]] || [[ "$raw" == *"iterate"* ]]; then
        echo "iterate"
    else
        echo "init"
    fi
}

PHASE=$(normalize_phase "$PHASE_RAW")
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
LOG_FILE="$LOG_DIR/build_${TIMESTAMP}.log"

echo "[saas-factory] Phase raw: $PHASE_RAW" | tee -a "$LOG_FILE"
echo "[saas-factory] Phase normalized: $PHASE | $(date)" | tee -a "$LOG_FILE"

# ── Helper: run a Forge role via Claude ────────────────────────────
run_role() {
    local role="$1"
    local extra_instructions="$2"
    local timeout_sec="${3:-900}"  # 15 min default

    echo "[saas-factory] Running role: $role | $(date)" | tee -a "$LOG_FILE"

    # Get the role prompt from forge
    local prompt
    prompt=$(python3 "$FORGE_DIR/forge.py" run "$role" -p "$PROJECT" 2>/dev/null)

    if [ -n "$extra_instructions" ]; then
        prompt="$prompt

## Additional Instructions for This Phase

$extra_instructions"
    fi

    # Run via claude CLI
    timeout "$timeout_sec" claude -p "$prompt" \
        --allowedTools "Bash,Read,Write,Edit,Glob,Grep,Agent,WebSearch,WebFetch" \
        --output-format text \
        -d "$BUILD_DIR" \
        >> "$LOG_FILE" 2>&1

    local exit_code=$?
    echo "[saas-factory] Role $role finished with exit=$exit_code | $(date)" | tee -a "$LOG_FILE"
    return $exit_code
}

# ── Helper: record phase transition ────────────────────────────────
set_phase() {
    local phase="$1"
    local description="$2"
    $BRAIN add -p "$PROJECT" --text "$phase: $description" --tags "phase,status" --source "build-loop" 2>/dev/null
}

# ── Phase Machine ──────────────────────────────────────────────────

case "$PHASE" in
    init|initialized*)
        echo "[saas-factory] === PHASE 1: Strategy + Research ===" | tee -a "$LOG_FILE"
        set_phase "strategy" "Starting strategy and research phase"

        # Run strategist and researcher in parallel via a single claude session
        run_role "lead" "
You are starting this project fresh. Do the following IN ORDER:

1. Read the project briefing carefully.
2. Spawn the Strategist and Researcher roles as parallel Agent subagents.
   - Strategist: Analyze the SaaS boilerplate generator market. What exists? (create-t3-app, SaaSBold, Shipfast, etc.) What are their gaps? What would make ours better? Define our differentiator and MVP feature set.
   - Researcher: Find the best libraries/tools for each component: auth (NextAuth vs Clerk vs Lucia), billing (Stripe SDK patterns), ORM (Prisma vs Drizzle), email (Resend vs SendGrid), deployment (Docker patterns). Find real production boilerplate repos on GitHub for reference.
3. After both finish, review their findings.
4. Spawn the Critic to review the strategy.
5. Create a phased build plan and store it with --tags 'lead,plan'.
6. Store a handoff for the Architect with --tags 'lead,handoff,architect'.

Work in $BUILD_DIR. Store ALL findings in second-brain project $PROJECT.
Do NOT start coding yet — this phase is strategy and planning only." 900

        set_phase "architecture" "Strategy complete, moving to architecture"
        ;;

    strategy|architecture*)
        echo "[saas-factory] === PHASE 2: Architecture + Design ===" | tee -a "$LOG_FILE"

        run_role "lead" "
Read all findings from the strategy/research phase in second-brain.

1. Spawn the Architect role as an Agent subagent.
   - The Architect should: read strategist+researcher findings, design the full system architecture, define the template/plugin system, create file structure, choose exact package versions, design the CLI interface, design the code generation approach (Handlebars/EJS templates vs AST manipulation vs string templates).
   - Key design decisions needed: How does the generator customize the boilerplate per idea? What's configurable? How are plugins/modules structured?
2. After Architect finishes, spawn the Critic to review the architecture.
3. Resolve any critical issues the Critic raises.
4. Store the final architecture decision with --tags 'lead,handoff,builder'.

Work in $BUILD_DIR. All output to second-brain project $PROJECT.
Do NOT start coding yet — this phase is design only." 900

        set_phase "build-core" "Architecture complete, starting core build"
        ;;

    build-core*)
        echo "[saas-factory] === PHASE 3: Build Core Generator ===" | tee -a "$LOG_FILE"

        run_role "lead" "
Read the architecture design from second-brain.

1. Spawn the Builder as an Agent subagent with these instructions:
   - Build the core CLI tool: saas-factory generate --idea 'description' --name my-project
   - Implement the template engine that generates project files
   - Start with the skeleton: package.json, tsconfig, docker-compose, .env.template, README
   - Implement the Next.js frontend template (landing page with pricing, features, CTA sections)
   - Implement auth scaffolding (NextAuth with email+Google OAuth)
   - All generated code must actually work — not just placeholder files

2. After Builder finishes, spawn the Tester:
   - Run the generator with a test idea
   - Verify the output project structure is correct
   - Try to install dependencies and start the dev server
   - Report any issues

3. If Tester finds issues, spawn Builder again to fix them.
4. Store progress with --tags 'lead,milestone'.

Working directory: $BUILD_DIR
All code goes in $BUILD_DIR.
Store progress in second-brain project $PROJECT." 900

        set_phase "build-api" "Core generator built, adding API + billing"
        ;;

    build-api*)
        echo "[saas-factory] === PHASE 4: Build API + Billing ===" | tee -a "$LOG_FILE"

        run_role "lead" "
Read the current state of the codebase in $BUILD_DIR and progress from second-brain.

1. Spawn the Builder to add:
   - API template (NestJS or FastAPI based on architect's decision) with OpenAPI/Swagger docs
   - Stripe billing integration (subscriptions + one-time payments, webhook handling, customer portal)
   - Database setup (PostgreSQL + Prisma migrations template)
   - Admin dashboard template (user management, subscription overview, metrics)

2. Spawn the Tester to verify:
   - Generate a test project
   - Check API routes are defined correctly
   - Check Stripe integration code compiles
   - Check Prisma schema is valid
   - Check admin dashboard renders

3. Fix any issues found.
4. Store progress with --tags 'lead,milestone'.

Working directory: $BUILD_DIR" 900

        set_phase "build-ops" "API + billing done, adding DevOps + email"
        ;;

    build-ops*)
        echo "[saas-factory] === PHASE 5: DevOps + Email + Polish ===" | tee -a "$LOG_FILE"

        run_role "lead" "
Read the current state of the codebase in $BUILD_DIR and progress from second-brain.

1. Spawn the Builder to add:
   - Docker Compose template (app + postgres + redis)
   - GitHub Actions CI/CD template (lint, test, build, deploy)
   - Email templates (welcome, password reset, invoice) using the chosen email service
   - Environment management (.env.example with all vars documented)
   - Comprehensive README generation (setup instructions, architecture overview, deployment guide)

2. Spawn the Toolsmith to build:
   - A 'saas-factory test' command that validates a generated project is complete and working
   - A 'saas-factory list-modules' command showing available template modules

3. Spawn the Tester for a full end-to-end test:
   - Generate a complete project from scratch
   - Verify ALL files are present and syntactically correct
   - Try docker compose config validation
   - Run the test command the Toolsmith built

4. Store progress with --tags 'lead,milestone'.

Working directory: $BUILD_DIR" 900

        set_phase "iterate" "Core build complete, entering iteration phase"
        ;;

    iterate*)
        echo "[saas-factory] === PHASE 6: Iterate + Polish ===" | tee -a "$LOG_FILE"

        run_role "lead" "
The SaaS Factory core is built. Now iterate on quality.

1. Spawn the Critic to do a thorough review:
   - Code quality of generated output
   - Missing features vs the original briefing
   - Security issues in generated auth/billing code
   - Developer experience (is the CLI intuitive? are error messages helpful?)
   - Template extensibility (can users add custom modules?)

2. Based on the Critic's findings, prioritize the top 3 issues.

3. Spawn the Builder to fix those 3 issues.

4. Spawn the Tester to verify fixes.

5. Generate a demo project and store a summary of what the tool can do now with --tags 'lead,milestone,deliverable'.

Working directory: $BUILD_DIR

After completing this iteration, set the phase tag to 'iterate' again so the next loop continues improving." 900

        # Keep iterating
        set_phase "iterate" "Completed iteration cycle, continuing"
        ;;

    *)
        echo "[saas-factory] Unknown phase: $PHASE. Resetting to init." | tee -a "$LOG_FILE"
        set_phase "init" "Reset to init"
        ;;
esac

echo "[saas-factory] Build step complete at $(date)" | tee -a "$LOG_FILE"
