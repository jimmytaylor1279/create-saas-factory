import chalk from 'chalk';
import { getAllModules } from '../engine/module-resolver.js';

export async function listModulesCommand(options: { json?: boolean }): Promise<void> {
  const modules = getAllModules();

  if (options.json) {
    console.log(
      JSON.stringify(
        modules.map((m) => m.manifest),
        null,
        2
      )
    );
    return;
  }

  console.log(chalk.bold('\nAvailable Modules:\n'));

  for (const mod of modules) {
    const deps =
      mod.manifest.dependencies.length > 0
        ? chalk.dim(` (requires: ${mod.manifest.dependencies.join(', ')})`)
        : '';
    console.log(
      `  ${chalk.cyan(mod.manifest.name.padEnd(20))} ${mod.manifest.description}${deps}`
    );
  }

  console.log(chalk.dim(`\n  Total: ${modules.length} modules\n`));
}
