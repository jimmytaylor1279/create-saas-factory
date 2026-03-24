import chalk from 'chalk';
import ora from 'ora';
import { execSync } from 'child_process';
import { createInterface } from 'readline';
import { existsSync, readFileSync } from 'fs';
import { resolve } from 'path';
import { generate } from '../engine/generator.js';
import { getAllModules } from '../engine/module-resolver.js';
import { buildOnboardingSteps } from '../engine/onboarding.js';
import { promptModuleSelection as promptModules } from '../engine/interactive-prompt.js';
import type { PromptIO } from '../engine/interactive-prompt.js';
import type { GenerateOptions } from '../engine/types.js';

interface GenerateConfigFile {
  idea?: string;
  name?: string;
  output?: string;
  modules?: string[] | string;
  excludeModules?: string[] | string;
  skipInstall?: boolean;
  skipGit?: boolean;
  dryRun?: boolean;
  noAi?: boolean;
  aiModel?: string;
}

async function interactiveModuleSelection(): Promise<string> {
  const rl = createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  const io: PromptIO = {
    ask: (prompt: string) => new Promise((res) => rl.question(chalk.cyan(prompt), res)),
    close: () => rl.close(),
  };

  const allModules = getAllModules();
  return promptModules(allModules, io);
}

function normalizeModuleList(value?: string[] | string): string | undefined {
  if (!value) return undefined;
  if (typeof value === 'string') return value;
  return value.join(',');
}

function loadConfig(pathFromOption?: string): GenerateConfigFile {
  const configPath = resolve(pathFromOption || 'saas-factory.config.json');
  if (!existsSync(configPath)) {
    throw new Error(`Config file not found: ${configPath}`);
  }
  const parsed = JSON.parse(readFileSync(configPath, 'utf-8')) as GenerateConfigFile;
  return parsed;
}

export function mergeGenerateOptions(options: GenerateOptions): GenerateOptions {
  if (!options.config) return options;

  const cfg = loadConfig(options.config);
  return {
    ...cfg,
    modules: normalizeModuleList(cfg.modules),
    excludeModules: normalizeModuleList(cfg.excludeModules),
    ...options,
  };
}

export async function generateCommand(inputOptions: GenerateOptions): Promise<void> {
  let options: GenerateOptions;
  try {
    options = mergeGenerateOptions(inputOptions);
  } catch (error) {
    console.error(chalk.red(`\n  Error: ${error instanceof Error ? error.message : String(error)}\n`));
    process.exit(1);
  }

  if (!options.idea || options.idea.trim().length === 0) {
    console.error(chalk.red('\n  Error: Missing required idea. Pass --idea or set "idea" in config.\n'));
    process.exit(1);
  }

  console.log(
    chalk.bold('\n🏭 SaaS Factory\n')
  );
  console.log(chalk.dim(`  Idea: ${options.idea}`));
  if (options.name) console.log(chalk.dim(`  Name: ${options.name}`));
  if (options.noAi) {
    console.log(chalk.dim('  AI: disabled (--no-ai)'));
  } else if (!process.env.ANTHROPIC_API_KEY) {
    console.log(chalk.yellow('  AI: fallback mode (set ANTHROPIC_API_KEY to enable idea-specific copy)'));
  } else {
    console.log(chalk.dim('  AI: enabled'));
  }
  if (options.aiModel) console.log(chalk.dim(`  AI model: ${options.aiModel}`));
  console.log('');

  // Interactive module selection
  if (options.interactive && !options.modules) {
    console.log(chalk.bold('  Select modules to include:\n'));
    options.modules = await interactiveModuleSelection();
    console.log('');
  }

  const spinner = ora('Generating project...').start();

  try {
    const result = await generate(options);

    if (options.dryRun) {
      spinner.succeed('Dry run complete. Files that would be generated:');
      console.log('');
      for (const file of result.writtenFiles.sort()) {
        console.log(chalk.dim(`  ${file}`));
      }
      console.log(chalk.dim(`\n  Total: ${result.writtenFiles.length} files`));
      return;
    }

    spinner.succeed(
      `Generated ${result.writtenFiles.length} files in ${chalk.cyan(result.outputDir)}`
    );

    if (options.verbose) {
      console.log('');
      for (const file of result.writtenFiles.sort()) {
        console.log(chalk.dim(`  ${file}`));
      }
    }

    // Initialize git repo
    if (!options.skipGit) {
      const gitSpinner = ora('Initializing git repository...').start();
      try {
        execSync('git init', { cwd: result.outputDir, stdio: 'pipe' });
        execSync('git add -A', { cwd: result.outputDir, stdio: 'pipe' });
        execSync('git commit -m "Initial commit from saas-factory"', {
          cwd: result.outputDir,
          stdio: 'pipe',
        });
        gitSpinner.succeed('Git repository initialized');
      } catch {
        gitSpinner.warn('Git initialization failed (git may not be installed)');
      }
    }

    // Install dependencies
    if (!options.skipInstall) {
      const installSpinner = ora('Installing dependencies with pnpm...').start();
      try {
        execSync('pnpm install', {
          cwd: result.outputDir,
          stdio: 'pipe',
          timeout: 120000,
        });
        installSpinner.succeed('Dependencies installed');
      } catch {
        installSpinner.warn(
          'Dependency installation failed. Run "pnpm install" manually in the project directory.'
        );
      }
    }

    // Print summary
    console.log(
      chalk.bold.green('\n✅ Project ready!\n')
    );
    console.log(`  ${chalk.bold(result.context.projectName)}`);
    console.log(chalk.dim(`  ${result.context.projectDescription}\n`));
    console.log('  Next steps:');
    const steps = buildOnboardingSteps(result.context);
    for (const step of steps) {
      if (step.command) {
        console.log(chalk.cyan(`    ${step.command}`));
      } else {
        console.log(chalk.cyan(`    # ${step.label}`));
      }
    }
    console.log('');
  } catch (error) {
    spinner.fail('Generation failed');
    if (error instanceof Error) {
      console.error(chalk.red(`\n  Error: ${error.message}\n`));
      if (options.verbose && error.stack) {
        console.error(chalk.dim(error.stack));
      }
    }
    process.exit(1);
  }
}
