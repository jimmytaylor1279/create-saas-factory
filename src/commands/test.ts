import chalk from 'chalk';
import { existsSync, readFileSync, readdirSync, statSync } from 'fs';
import { join, relative, resolve } from 'path';
import { execSync } from 'child_process';
import { evaluateEnvReadiness } from './env-check.js';

interface TestOptions {
  build?: boolean;
  verbose?: boolean;
  json?: boolean;
}

export interface CheckResult {
  name: string;
  passed: boolean;
  message: string;
  details?: string[];
}

export interface ValidationReport {
  projectDir: string;
  enabledModules: string[];
  results: CheckResult[];
  passed: number;
  failed: number;
  total: number;
}

const BASE_CRITICAL_FILES = [
  'package.json',
  'tsconfig.json',
  'prisma/schema.prisma',
  '.env.example',
  'src/app/layout.tsx',
  'next.config.ts',
];

function walkFiles(dir: string, base: string = dir): string[] {
  const results: string[] = [];
  if (!existsSync(dir)) return results;
  const entries = readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === '.next') continue;
      results.push(...walkFiles(fullPath, base));
    } else {
      results.push(relative(base, fullPath));
    }
  }
  return results;
}

function readEnabledModules(projectDir: string): Set<string> {
  const manifestPath = join(projectDir, '.saas-factory.json');
  if (!existsSync(manifestPath)) {
    return new Set(['core', 'db-postgres', 'auth-nextauth', 'billing-stripe', 'landing', 'admin', 'email', 'devops-docker', 'devops-ci', 'testing']);
  }

  try {
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf-8')) as { enabledModules?: string[] };
    return new Set(manifest.enabledModules || []);
  } catch {
    return new Set();
  }
}

function checkFileExistence(projectDir: string, verbose: boolean, enabledModules: Set<string>): CheckResult {
  const criticalFiles = [...BASE_CRITICAL_FILES];
  if (enabledModules.has('landing')) criticalFiles.push('src/app/page.tsx');
  if (enabledModules.has('devops-docker')) criticalFiles.push('docker-compose.yml');
  if (enabledModules.has('devops-ci')) criticalFiles.push('.github/workflows/ci.yml');

  const missing: string[] = [];
  const found: string[] = [];

  for (const file of criticalFiles) {
    const filePath = join(projectDir, file);
    if (existsSync(filePath)) {
      found.push(file);
    } else {
      missing.push(file);
    }
  }

  const details = verbose
    ? [
        ...found.map((f) => chalk.green(`  + ${f}`)),
        ...missing.map((f) => chalk.red(`  - ${f}`)),
      ]
    : missing.map((f) => chalk.red(`  missing: ${f}`));

  return {
    name: 'File existence',
    passed: missing.length === 0,
    message:
      missing.length === 0
        ? `All ${criticalFiles.length} critical files present`
        : `${missing.length} critical file(s) missing`,
    details: details.length > 0 ? details : undefined,
  };
}

function checkPackageJson(projectDir: string, verbose: boolean): CheckResult {
  const pkgPath = join(projectDir, 'package.json');
  if (!existsSync(pkgPath)) {
    return {
      name: 'package.json validity',
      passed: false,
      message: 'package.json not found',
    };
  }

  try {
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf-8'));
    const issues: string[] = [];

    if (!pkg.name) issues.push('missing "name" field');
    if (!pkg.dependencies || Object.keys(pkg.dependencies).length === 0)
      issues.push('missing or empty "dependencies"');
    if (!pkg.scripts || Object.keys(pkg.scripts).length === 0)
      issues.push('missing or empty "scripts"');

    const details: string[] = [];
    if (verbose) {
      details.push(`  name: ${pkg.name || '(missing)'}`);
      details.push(
        `  dependencies: ${pkg.dependencies ? Object.keys(pkg.dependencies).length : 0}`
      );
      details.push(
        `  scripts: ${pkg.scripts ? Object.keys(pkg.scripts).join(', ') : '(none)'}`
      );
    }
    if (issues.length > 0) {
      details.push(...issues.map((i) => chalk.red(`  ${i}`)));
    }

    return {
      name: 'package.json validity',
      passed: issues.length === 0,
      message:
        issues.length === 0
          ? 'package.json has required fields'
          : `package.json issues: ${issues.join('; ')}`,
      details: details.length > 0 ? details : undefined,
    };
  } catch (err) {
    return {
      name: 'package.json validity',
      passed: false,
      message: `Failed to parse package.json: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

function checkTemplateResidue(projectDir: string, verbose: boolean): CheckResult {
  const allFiles = walkFiles(projectDir);
  const scanExtensions = ['.ts', '.tsx', '.yml', '.yaml', '.json'];
  const skipPatterns = ['.env', 'README'];

  const filesToScan = allFiles.filter((f) => {
    const shouldSkip = skipPatterns.some((p) => f.includes(p));
    if (shouldSkip) return false;
    return scanExtensions.some((ext) => f.endsWith(ext));
  });

  const filesWithResidue: { file: string; matches: string[] }[] = [];

  for (const file of filesToScan) {
    const fullPath = join(projectDir, file);
    try {
      const content = readFileSync(fullPath, 'utf-8');
      const lines = content.split('\n');
      const matches: string[] = [];

      for (let i = 0; i < lines.length; i++) {
        // Match {{ but not ${{ (GitHub Actions expressions) or escaped \{{
        const regex = /\{\{[^}]*\}\}/g;
        let match: RegExpExecArray | null;
        while ((match = regex.exec(lines[i])) !== null) {
          // Skip GitHub Actions expressions: ${{ ... }}
          const charBefore = match.index > 0 ? lines[i][match.index - 1] : '';
          if (charBefore === '$') continue;
          matches.push(`line ${i + 1}: ${match[0]}`);
        }
      }

      if (matches.length > 0) {
        filesWithResidue.push({ file, matches });
      }
    } catch {
      // Skip unreadable files
    }
  }

  const details: string[] = [];
  if (filesWithResidue.length > 0) {
    for (const { file, matches } of filesWithResidue) {
      details.push(chalk.red(`  ${file}`));
      if (verbose) {
        for (const m of matches) {
          details.push(chalk.dim(`    ${m}`));
        }
      }
    }
  }

  return {
    name: 'Template residue',
    passed: filesWithResidue.length === 0,
    message:
      filesWithResidue.length === 0
        ? `No unresolved template markers found (scanned ${filesToScan.length} files)`
        : `Found unresolved {{…}} markers in ${filesWithResidue.length} file(s)`,
    details: details.length > 0 ? details : undefined,
  };
}

function checkEnvironment(projectDir: string, verbose: boolean, enabledModules: Set<string>): CheckResult {
  const env = evaluateEnvReadiness(projectDir, enabledModules);

  if (env.missingFromExample.length > 0) {
    return {
      name: 'Environment configuration',
      passed: false,
      message: `.env.example is missing ${env.missingFromExample.length} required key(s)`,
      details: env.missingFromExample.map((key) => chalk.red(`  missing in .env.example: ${key}`)),
    };
  }

  if (!env.hasDotEnv) {
    return {
      name: 'Environment configuration',
      passed: true,
      message: '.env not found (copy .env.example to .env before running locally)',
    };
  }

  const details: string[] = [];
  if (env.missingFromDotEnv.length > 0) {
    details.push(...env.missingFromDotEnv.map((key) => chalk.red(`  missing in .env: ${key}`)));
  }
  if (env.placeholderInDotEnv.length > 0) {
    details.push(...env.placeholderInDotEnv.map((key) => chalk.yellow(`  placeholder value in .env: ${key}`)));
  }

  if (verbose && details.length === 0) {
    details.push(chalk.dim(`  checked ${env.requiredKeys.length} required keys`));
  }

  return {
    name: 'Environment configuration',
    passed: env.missingFromDotEnv.length === 0 && env.placeholderInDotEnv.length === 0,
    message:
      env.missingFromDotEnv.length === 0 && env.placeholderInDotEnv.length === 0
        ? `All ${env.requiredKeys.length} required environment keys are set`
        : `${env.missingFromDotEnv.length + env.placeholderInDotEnv.length} environment issue(s) detected`,
    details: details.length > 0 ? details : undefined,
  };
}

function checkTypeScript(projectDir: string, verbose: boolean): CheckResult {
  const nodeModulesPath = join(projectDir, 'node_modules');
  if (!existsSync(nodeModulesPath)) {
    return {
      name: 'TypeScript compilation',
      passed: true,
      message: 'Skipped (node_modules not found — run pnpm install first)',
    };
  }

  try {
    execSync('npx tsc --noEmit', {
      cwd: projectDir,
      stdio: 'pipe',
      timeout: 60000,
    });
    return {
      name: 'TypeScript compilation',
      passed: true,
      message: 'tsc --noEmit passed with no errors',
    };
  } catch (err: unknown) {
    const stderr =
      err && typeof err === 'object' && 'stderr' in err
        ? (err as { stderr: Buffer }).stderr?.toString()
        : '';
    const stdout =
      err && typeof err === 'object' && 'stdout' in err
        ? (err as { stdout: Buffer }).stdout?.toString()
        : '';
    const output = (stdout + '\n' + stderr).trim();
    const lines = output.split('\n').filter(Boolean);
    const details = verbose ? lines.map((l) => `  ${l}`) : lines.slice(0, 10).map((l) => `  ${l}`);
    if (!verbose && lines.length > 10) {
      details.push(chalk.dim(`  ... and ${lines.length - 10} more errors`));
    }

    return {
      name: 'TypeScript compilation',
      passed: false,
      message: `TypeScript compilation failed (${lines.length} error lines)`,
      details,
    };
  }
}

function checkDockerCompose(projectDir: string, verbose: boolean, enabledModules: Set<string>): CheckResult {
  if (!enabledModules.has('devops-docker')) {
    return {
      name: 'Docker Compose validation',
      passed: true,
      message: 'Skipped (devops-docker module not enabled)',
    };
  }

  const composePath = join(projectDir, 'docker-compose.yml');
  if (!existsSync(composePath)) {
    return {
      name: 'Docker Compose validation',
      passed: false,
      message: 'docker-compose.yml not found',
    };
  }

  try {
    const output = execSync('docker compose config', {
      cwd: projectDir,
      stdio: 'pipe',
      timeout: 15000,
    }).toString();

    return {
      name: 'Docker Compose validation',
      passed: true,
      message: 'docker-compose.yml is valid',
      details: verbose ? [`  ${output.split('\n').length} lines of config`] : undefined,
    };
  } catch (err: unknown) {
    // docker compose may not be installed
    const stderr =
      err && typeof err === 'object' && 'stderr' in err
        ? (err as { stderr: Buffer }).stderr?.toString()
        : '';
    if (stderr.includes('not found') || stderr.includes('command not found')) {
      return {
        name: 'Docker Compose validation',
        passed: true,
        message: 'Skipped (docker compose not available)',
      };
    }

    return {
      name: 'Docker Compose validation',
      passed: false,
      message: 'docker-compose.yml has syntax errors',
      details: verbose ? stderr.split('\n').map((l) => `  ${l}`) : undefined,
    };
  }
}

function checkNextBuild(projectDir: string, verbose: boolean): CheckResult {
  const nodeModulesPath = join(projectDir, 'node_modules');
  if (!existsSync(nodeModulesPath)) {
    return {
      name: 'Next.js build',
      passed: false,
      message: 'Cannot build — node_modules not found (run pnpm install first)',
    };
  }

  try {
    execSync('pnpm build', {
      cwd: projectDir,
      stdio: 'pipe',
      timeout: 300000, // 5 minute timeout for builds
    });
    return {
      name: 'Next.js build',
      passed: true,
      message: 'pnpm build succeeded',
    };
  } catch (err: unknown) {
    const stderr =
      err && typeof err === 'object' && 'stderr' in err
        ? (err as { stderr: Buffer }).stderr?.toString()
        : '';
    const stdout =
      err && typeof err === 'object' && 'stdout' in err
        ? (err as { stdout: Buffer }).stdout?.toString()
        : '';
    const output = (stdout + '\n' + stderr).trim();
    const lines = output.split('\n').filter(Boolean);
    const details = verbose ? lines.map((l) => `  ${l}`) : lines.slice(-10).map((l) => `  ${l}`);

    return {
      name: 'Next.js build',
      passed: false,
      message: 'pnpm build failed',
      details,
    };
  }
}

export function runProjectValidation(projectDir: string, options: TestOptions = {}): ValidationReport {
  const verbose = options.verbose ?? false;
  const results: CheckResult[] = [];
  const enabledModules = readEnabledModules(projectDir);

  // Run checks
  results.push(checkFileExistence(projectDir, verbose, enabledModules));
  results.push(checkPackageJson(projectDir, verbose));
  results.push(checkTemplateResidue(projectDir, verbose));
  results.push(checkEnvironment(projectDir, verbose, enabledModules));
  results.push(checkTypeScript(projectDir, verbose));
  results.push(checkDockerCompose(projectDir, verbose, enabledModules));

  if (options.build) {
    results.push(checkNextBuild(projectDir, verbose));
  }

  const passed = results.filter((r) => r.passed).length;
  const failed = results.filter((r) => !r.passed).length;

  return {
    projectDir,
    enabledModules: Array.from(enabledModules),
    results,
    passed,
    failed,
    total: results.length,
  };
}

export async function testCommand(dir: string, options: TestOptions): Promise<void> {
  const projectDir = resolve(dir);

  if (!existsSync(projectDir)) {
    console.error(chalk.red(`\n  Error: Directory not found: ${projectDir}\n`));
    process.exit(1);
  }

  if (!statSync(projectDir).isDirectory()) {
    console.error(chalk.red(`\n  Error: Not a directory: ${projectDir}\n`));
    process.exit(1);
  }

  const report = runProjectValidation(projectDir, options);

  if (options.json) {
    console.log(JSON.stringify(report, null, 2));
    if (report.failed > 0) {
      process.exit(1);
    }
    return;
  }

  console.log(chalk.bold('\n  SaaS Factory — Project Validation\n'));
  console.log(chalk.dim(`  Project: ${projectDir}\n`));

  // Print results
  for (const result of report.results) {
    const icon = result.passed ? chalk.green('PASS') : chalk.red('FAIL');
    console.log(`  ${icon}  ${result.name}: ${result.message}`);
    if (result.details) {
      for (const line of result.details) {
        console.log(line);
      }
    }
  }

  console.log('');
  if (report.failed === 0) {
    console.log(chalk.bold.green(`  All ${report.total} checks passed.\n`));
  } else {
    console.log(
      chalk.bold.red(`  ${report.failed}/${report.total} checks failed.`) +
        chalk.dim(` (${report.passed} passed)\n`)
    );
  }

  if (report.failed > 0) {
    process.exit(1);
  }
}
