import chalk from 'chalk';
import { existsSync, readFileSync, writeFileSync, rmSync, readdirSync } from 'fs';
import { join, resolve, dirname } from 'path';
import { readManifest } from './add.js';
import { mergeDependencyFragments } from '../engine/fragment-merger.js';
import {
  resolveModules,
  getAllModules,
  walkDir,
  REQUIRED_MODULES,
} from '../engine/module-resolver.js';
import type { RemoveOptions, GeneratorContext } from '../engine/types.js';
import { buildProjectContext } from './add.js';

function pruneEmptyParentDirs(startPath: string, stopPath: string): void {
  let current = dirname(startPath);
  const root = resolve(stopPath);

  while (current.startsWith(root) && current !== root) {
    if (!existsSync(current)) break;
    const entries = readdirSync(current);
    if (entries.length > 0) break;
    rmSync(current, { recursive: true, force: true });
    current = dirname(current);
  }
}

export async function removeCommand(moduleName: string, options: RemoveOptions): Promise<void> {
  const projectDir = resolve(options.dir || process.cwd());
  const force = options.force ?? false;
  const keepFiles = options.keepFiles ?? false;
  const verbose = options.verbose ?? false;

  console.log(chalk.bold('\n🏭 SaaS Factory — Remove Module\n'));
  console.log(chalk.dim(`  Project: ${projectDir}`));
  console.log(chalk.dim(`  Module: ${moduleName}`));
  console.log('');

  try {
    // Step 1: Read manifest (validates it's a saas-factory project)
    const manifest = readManifest(projectDir);

    // Step 2: Validate module is installed
    if (!manifest.enabledModules.includes(moduleName)) {
      throw new Error(
        `Module "${moduleName}" is not installed. Installed modules: ${manifest.enabledModules.join(', ')}`
      );
    }

    // Step 3: Check dependents — other installed modules that depend on this one
    const allModuleDefs = getAllModules();
    const installedModuleDefs = allModuleDefs.filter((m) =>
      manifest.enabledModules.includes(m.manifest.name)
    );
    const dependents = installedModuleDefs
      .filter(
        (m) =>
          m.manifest.name !== moduleName &&
          m.manifest.dependencies.includes(moduleName)
      )
      .map((m) => m.manifest.name);

    if (dependents.length > 0) {
      throw new Error(
        `Cannot remove "${moduleName}": the following installed modules depend on it: ${dependents.join(', ')}. Remove them first.`
      );
    }

    // Step 4: Check required modules
    if (REQUIRED_MODULES.includes(moduleName) && !force) {
      throw new Error(
        `Module "${moduleName}" is required and cannot be removed without --force.`
      );
    }

    // Step 5: Resolve the module being removed
    const [removedModule] = resolveModules([moduleName]);

    // Step 6: Delete files (unless --keep-files)
    if (!keepFiles) {
      const templateFiles = walkDir(removedModule.templatesDir);
      for (const relPath of templateFiles) {
        const outputRelPath = relPath.endsWith('.hbs') ? relPath.replace(/\.hbs$/, '') : relPath;
        const outputPath = join(projectDir, outputRelPath);
        if (existsSync(outputPath)) {
          rmSync(outputPath, { force: true });
          pruneEmptyParentDirs(outputPath, projectDir);
          if (verbose) {
            console.log(chalk.dim(`  Deleted: ${outputRelPath}`));
          }
        }
      }
    }

    // Step 7: Update manifest
    manifest.enabledModules = manifest.enabledModules.filter((m) => m !== moduleName);
    writeFileSync(
      join(projectDir, '.saas-factory.json'),
      JSON.stringify(manifest, null, 2) + '\n',
      'utf-8'
    );

    // Step 8: Update package.json dependencies
    const pkgPath = join(projectDir, 'package.json');
    if (existsSync(pkgPath)) {
      const pkg = JSON.parse(readFileSync(pkgPath, 'utf-8'));
      const context = buildProjectContext(manifest);

      // Get deps from the removed module
      const removedFragment = mergeDependencyFragments([removedModule], context);

      // Get deps from all remaining enabled modules
      const remainingModuleDefs = allModuleDefs.filter((m) =>
        manifest.enabledModules.includes(m.manifest.name)
      );
      const remainingFragment = mergeDependencyFragments(remainingModuleDefs, context);

      // Only remove deps that are in removed fragment but NOT in remaining modules
      for (const dep of Object.keys(removedFragment.dependencies)) {
        if (!remainingFragment.dependencies[dep]) {
          delete pkg.dependencies?.[dep];
        }
      }
      for (const dep of Object.keys(removedFragment.devDependencies)) {
        if (!remainingFragment.devDependencies[dep]) {
          delete pkg.devDependencies?.[dep];
        }
      }

      writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf-8');
    }

    console.log(chalk.green(`✅ Removed module: ${moduleName}`));
    if (keepFiles) {
      console.log(chalk.yellow('  Files were kept (--keep-files).'));
    }
    console.log('');
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(chalk.red(`\n  Error: ${message}\n`));
    process.exit(1);
  }
}
