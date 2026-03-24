# saas-factory

Generate production-ready Next.js SaaS projects from a single command.

## What you get

`saas-factory generate` scaffolds a deployable SaaS starter with module-based features such as:

- Next.js App Router foundation
- PostgreSQL + Prisma
- Auth (NextAuth)
- Stripe billing
- Email templates
- Admin UI + API scaffolding
- CI/CD + optional Docker support

## Install

```bash
# Quickest way (no install needed)
npm create saas-factory

# Or run directly with npx
npx create-saas-factory generate --idea "Marketplace for dog walkers"

# Global install
npm install -g create-saas-factory
```

Local development in this repo:

```bash
pnpm install
pnpm build
node dist/cli.js --help
```

## Quick start

```bash
saas-factory generate \
  --idea "Marketplace for dog walkers" \
  --name dogwalker-pro \
  --modules core,db-postgres,auth-nextauth,billing-stripe,landing,email,admin
```

Then validate launch readiness:

```bash
saas-factory env-check dogwalker-pro
saas-factory test dogwalker-pro
```

## Commands

### `generate`
Create a new project.

Key flags:
- `--idea <string>` required project concept
- `--name <string>` output directory name
- `--output <path>` custom output path
- `--modules <csv>` include modules (dependencies auto-added)
- `--exclude-modules <csv>` exclude optional modules
- `--interactive` guided module selection wizard
- `--no-ai` deterministic generation without model calls
- `--dry-run` preview generated files only
- `--skip-install`, `--skip-git`, `--verbose`

### `list-modules`
List available modules.

- `--json` machine-readable output

### `init`
Interactive wizard that creates `saas-factory.config.json`.

### `add <module>`
Add a module to an existing generated project.

- `--dir <path>` target project directory
- `--with-deps` auto-install missing dependencies for selected module
- `--force` overwrite existing files
- `--verbose`

### `remove <module>`
Remove a module from an existing generated project.

- `--dir <path>` target project directory
- `--keep-files` keep files, only update manifest/deps
- `--force` allow removal of required modules
- `--verbose`

### `upgrade`
Upgrade an existing project to latest saas-factory templates.

- `--dir <path>` target project directory
- `--force` overwrite files modified since generation
- `--prune` remove files no longer in template set
- `--dry-run` show plan without writing
- `--verbose` list individual file actions
- `--json` machine-readable report for CI/CD

### `env-check [dir]`
Validate required environment variables and Stripe launch blockers.

- `--strict` fail if `.env` is missing
- `--json` machine-readable report for CI/CD

Stripe readiness requires:
- `STRIPE_SECRET_KEY`
- `STRIPE_WEBHOOK_SECRET`
- `STRIPE_PRICE_ID_STARTER`
- `STRIPE_PRICE_ID_PRO`
- `STRIPE_PRICE_ID_ENTERPRISE`

### `test <dir>`
Validate generated project integrity.

- `--build` include `next build`
- `--json` machine-readable output
- `--verbose`

## Module-aware config file

You can set defaults in `saas-factory.config.json` and override with CLI flags:

```json
{
  "idea": "Vertical SaaS for HVAC shops",
  "name": "hvac-os",
  "modules": ["core", "db-postgres", "auth-nextauth", "billing-stripe", "landing"],
  "excludeModules": ["devops-docker"],
  "skipInstall": false,
  "skipGit": false,
  "noAi": false,
  "verbose": false
}
```

Use with:

```bash
saas-factory generate --config ./saas-factory.config.json --name hvac-os-prod
```

## Reliability policies (important)

- Required modules (`core`, `db-postgres`, `auth-nextauth`) cannot be excluded by default.
- AI enrichment is optional and non-blocking; deterministic fallback always exists.
- Billing is treated as incomplete until Stripe runtime keys + canonical price IDs are set.
- Generated project manifest (`.saas-factory.json`) is the source of truth for incremental `add`/`remove` operations.

## Development

```bash
pnpm typecheck
pnpm test
pnpm build
```
