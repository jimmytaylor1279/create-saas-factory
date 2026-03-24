import { Command } from 'commander';
import { generateCommand } from './commands/generate.js';
import { listModulesCommand } from './commands/list-modules.js';
import { initCommand } from './commands/init.js';
import { testCommand } from './commands/test.js';
import { addCommand } from './commands/add.js';
import { removeCommand } from './commands/remove.js';
import { envCheckCommand } from './commands/env-check-cli.js';
import { upgradeCommand } from './commands/upgrade.js';

const program = new Command();

program
  .name('saas-factory')
  .description('Generate production-ready Next.js SaaS projects')
  .version('0.1.0');

program
  .command('generate')
  .description('Generate a new SaaS project')
  .option('--idea <string>', 'Short description of the SaaS')
  .option('--name <string>', 'Project directory name (default: slugified idea)')
  .option('--output <path>', 'Output directory (default: ./<name>)')
  .option('--config <path>', 'Load defaults from saas-factory.config.json (CLI flags override)')
  .option('--modules <list>', 'Comma-separated modules to include (dependencies auto-added)')
  .option('--exclude-modules <list>', 'Comma-separated modules to exclude (required modules cannot be excluded)')
  .option('--skip-install', 'Do not run pnpm install after generation')
  .option('--skip-git', 'Do not initialize git repo')
  .option('--dry-run', 'Print file list without writing to disk')
  .option('--no-ai', 'Skip AI generation (use deterministic defaults)')
  .option('--ai-model <model>', 'AI model identifier (reserved for future AI provider integration)')
  .option('--verbose', 'Show detailed generation logs')
  .option('-i, --interactive', 'Prompt Y/n for each optional module before generation')
  .action(generateCommand);

program
  .command('list-modules')
  .description('List available modules')
  .option('--json', 'Output as JSON')
  .action(listModulesCommand);

program
  .command('init')
  .description('Interactive wizard to create saas-factory.config.json')
  .action(initCommand);

program
  .command('test <dir>')
  .description('Validate a generated SaaS project')
  .option('--build', 'Also run next build (slower)')
  .option('--verbose', 'Show detailed output')
  .option('--json', 'Output machine-readable JSON report')
  .action(testCommand);

program
  .command('add <module>')
  .description('Add a module to an existing saas-factory project')
  .option('--dir <path>', 'Project directory (default: cwd)')
  .option('--force', 'Overwrite existing files')
  .option('--with-deps', 'Also add missing dependencies for the selected module')
  .option('--verbose', 'Show detailed output')
  .action(addCommand);

program
  .command('remove <module>')
  .description('Remove a module from an existing saas-factory project')
  .option('--dir <path>', 'Project directory (default: cwd)')
  .option('--force', 'Allow removing required modules')
  .option('--keep-files', 'Keep generated files on disk')
  .option('--verbose', 'Show detailed output')
  .action(removeCommand);

program
  .command('env-check [dir]')
  .description('Check required environment keys and Stripe launch readiness')
  .option('--strict', 'Fail when .env file is missing')
  .option('--json', 'Output machine-readable JSON report')
  .action(envCheckCommand);

program
  .command('upgrade')
  .description('Upgrade an existing saas-factory project to latest templates')
  .option('--dir <path>', 'Project directory (default: cwd)')
  .option('--force', 'Overwrite modified files')
  .option('--prune', 'Remove files no longer in template set')
  .option('--dry-run', 'Show upgrade plan without writing')
  .option('--verbose', 'Show detailed output')
  .option('--json', 'Output machine-readable JSON report')
  .action(upgradeCommand);

program.parse();
