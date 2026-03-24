import { writeFileSync } from 'fs';
import { join } from 'path';
import chalk from 'chalk';
import { createInterface } from 'readline';
import { getAllModules } from '../engine/module-resolver.js';

async function question(rl: ReturnType<typeof createInterface>, prompt: string): Promise<string> {
  return new Promise((resolve) => {
    rl.question(prompt, resolve);
  });
}

export async function initCommand(): Promise<void> {
  console.log(chalk.bold('\n🏭 SaaS Factory — Project Configuration\n'));

  const rl = createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  try {
    const idea = await question(rl, chalk.cyan('  What is your SaaS idea? '));
    const name = await question(rl, chalk.cyan('  Project name (leave empty for auto): '));
    const skipInstall = (await question(rl, chalk.cyan('  Skip pnpm install? (y/N): '))).toLowerCase() === 'y';
    const skipGit = (await question(rl, chalk.cyan('  Skip git init? (y/N): '))).toLowerCase() === 'y';

    const allModules = getAllModules().map((m) => m.manifest.name);

    const config = {
      idea,
      name: name || undefined,
      skipInstall,
      skipGit,
      modules: allModules,
    };

    const configPath = join(process.cwd(), 'saas-factory.config.json');
    writeFileSync(configPath, JSON.stringify(config, null, 2) + '\n');

    console.log(chalk.green(`\n  ✅ Config written to ${configPath}\n`));
    console.log(chalk.dim('  Run "saas-factory generate --config saas-factory.config.json" to generate your project.\n'));
  } finally {
    rl.close();
  }
}
