import chalk from 'chalk';
import { existsSync, readFileSync } from 'fs';
import { join, resolve } from 'path';
import { evaluateEnvReadiness, summarizeEnvReadiness } from './env-check.js';

interface EnvCheckOptions {
  strict?: boolean;
  json?: boolean;
}

function readEnabledModules(projectDir: string): Set<string> {
  const manifestPath = join(projectDir, '.saas-factory.json');
  if (!existsSync(manifestPath)) {
    return new Set([
      'core',
      'db-postgres',
      'auth-nextauth',
      'billing-stripe',
      'landing',
      'admin',
      'email',
      'devops-docker',
      'devops-ci',
      'testing',
    ]);
  }

  try {
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf-8')) as { enabledModules?: string[] };
    return new Set(manifest.enabledModules || []);
  } catch {
    return new Set();
  }
}

export async function envCheckCommand(dir: string = '.', options: EnvCheckOptions): Promise<void> {
  const projectDir = resolve(dir);
  if (!existsSync(projectDir)) {
    console.error(chalk.red(`\n  Error: Directory not found: ${projectDir}\n`));
    process.exit(1);
  }

  const enabledModules = readEnabledModules(projectDir);
  const result = evaluateEnvReadiness(projectDir, enabledModules);
  const summary = summarizeEnvReadiness(result, { strict: options.strict });

  if (options.json) {
    const payload = {
      projectDir,
      enabledModules: Array.from(enabledModules),
      summary,
      requiredKeys: result.requiredKeys,
      missingFromExample: result.missingFromExample,
      missingFromDotEnv: result.missingFromDotEnv,
      placeholderInDotEnv: result.placeholderInDotEnv,
      invalidFormatInDotEnv: result.invalidFormatInDotEnv,
      hasDotEnv: result.hasDotEnv,
    };
    console.log(JSON.stringify(payload, null, 2));
    if (summary.strictFailure) process.exit(1);
    return;
  }

  console.log(chalk.bold('\n  SaaS Factory — Environment Readiness\n'));
  console.log(chalk.dim(`  Project: ${projectDir}`));
  console.log(chalk.dim(`  Modules: ${Array.from(enabledModules).join(', ') || '(none)'}\n`));

  if (result.missingFromExample.length > 0) {
    console.log(chalk.red(`  FAIL  .env.example missing ${result.missingFromExample.length} required key(s)`));
    for (const key of result.missingFromExample) {
      console.log(chalk.red(`    - ${key}`));
    }
    console.log('');
    process.exit(1);
  }

  if (!result.hasDotEnv) {
    console.log(chalk.yellow('  WARN  .env not found'));
    console.log(chalk.dim('    Copy .env.example to .env and fill required keys before deploy.\n'));
    if (summary.strictFailure) process.exit(1);
    return;
  }

  const issues: string[] = [];
  for (const key of result.missingFromDotEnv) {
    issues.push(`missing: ${key}`);
  }
  for (const key of result.placeholderInDotEnv) {
    issues.push(`placeholder: ${key}`);
  }
  for (const key of result.invalidFormatInDotEnv) {
    issues.push(`invalid-format: ${key}`);
  }

  if (issues.length === 0) {
    console.log(chalk.green(`  PASS  All ${result.requiredKeys.length} required env keys are configured\n`));
    return;
  }

  console.log(chalk.red(`  FAIL  Found ${issues.length} environment issue(s)`));
  for (const issue of issues) {
    console.log(chalk.red(`    - ${issue}`));
  }

  if (summary.unresolvedStripeKeys.length > 0) {
    console.log(chalk.yellow('\n  Billing is NOT launch-ready until Stripe keys and canonical price IDs are set:'));
    for (const key of summary.unresolvedStripeKeys) {
      console.log(chalk.yellow(`    - ${key}`));
    }
  }

  console.log('');
  process.exit(1);
}
