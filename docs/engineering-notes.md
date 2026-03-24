# Engineering Notes

## 2026-03-23 — AI output validation hardening

- Extracted AI prompt construction to `src/engine/ai-prompts.ts` so prompt policy is centralized and reusable.
- Added `src/engine/ai-schema.ts` with Zod schema for model output shape.
- `generateAIContent` now treats schema-invalid JSON as a failed attempt and retries/falls back to deterministic defaults.
- Added regression test coverage for schema-invalid responses to guarantee invariants:
  - exactly 6 features
  - exactly 3 pricing plans
  - middle pricing plan remains featured

## 2026-03-23 — Sanitizer recursion guard

- Added a max-depth guard to `sanitizeDeep` (`src/engine/sanitize.ts`) to prevent runaway recursion on deeply nested AI payloads.
- Default depth is `12`, and callers can override for testing/special cases.
- Added tests in `src/engine/sanitize.spec.ts` validating both:
  - depth-limited behavior (deep nodes remain untouched when past the limit)
  - full sanitization when sufficient depth is allowed.

## 2026-03-23 — `env-check --json` for CI/automation

- Added machine-readable JSON output to `saas-factory env-check` via new `--json` flag.
- Introduced `summarizeEnvReadiness()` in `src/commands/env-check.ts` to centralize pass/warn/fail + strict behavior.
- JSON report now includes:
  - project path and enabled modules
  - required keys and missing/placeholder breakdown
  - normalized summary (`status`, `issueCount`, `strictFailure`)
  - `unresolvedStripeKeys` for launch-gate enforcement in CI pipelines
- Added unit tests in `src/commands/env-check.spec.ts` for warning/failure summarization and Stripe blocker detection.
