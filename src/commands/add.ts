import chalk from 'chalk';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'fs';
import { join, resolve, dirname } from 'path';
import { buildContext } from '../engine/context-builder.js';
import { mergeDependencyFragments } from '../engine/fragment-merger.js';
import { resolveModuleSelection, resolveModules, walkDir, getAllModules } from '../engine/module-resolver.js';
import { registerHelpers, renderTemplate } from '../engine/template-engine.js';
import type { AddOptions, GeneratorContext, ProjectManifest, ModuleDefinition } from '../engine/types.js';

export function readManifest(projectDir: string): ProjectManifest {
  const manifestPath = join(projectDir, '.saas-factory.json');
  if (!existsSync(manifestPath)) {
    throw new Error(`Not a saas-factory project: missing ${manifestPath}`);
  }

  const manifest = JSON.parse(readFileSync(manifestPath, 'utf-8')) as ProjectManifest;
  if (!manifest.idea || !manifest.projectSlug || !Array.isArray(manifest.enabledModules)) {
    throw new Error('Invalid .saas-factory.json: missing required fields');
  }

  return manifest;
}

export function buildProjectContext(manifest: ProjectManifest): GeneratorContext {
  const context = buildContext({
    idea: manifest.idea,
    name: manifest.projectSlug,
  });

  return {
    ...context,
    projectName: manifest.projectName || context.projectName,
    enabledModules: manifest.enabledModules,
  };
}

export function ensureUnique<T>(arr: T[]): T[] {
  return Array.from(new Set(arr));
}

export function appendEnvFragment(projectDir: string, moduleToAdd: ModuleDefinition): void {
  if (!moduleToAdd.fragmentsDir) return;

  const envFragmentPath = join(moduleToAdd.fragmentsDir, 'env.fragment');
  if (!existsSync(envFragmentPath)) return;

  const fragment = readFileSync(envFragmentPath, 'utf-8').trim();
  if (!fragment) return;

  const envPath = join(projectDir, '.env.example');
  const sectionHeader = `# ── ${moduleToAdd.manifest.name} `;
  const existingEnv = existsSync(envPath) ? readFileSync(envPath, 'utf-8') : '';

  if (existingEnv.includes(sectionHeader)) return;

  const section = `# ── ${moduleToAdd.manifest.name} ──────────────────────────────\n${fragment}\n`;
  const updated = existingEnv.trim() ? `${existingEnv.trimEnd()}\n\n${section}` : `${section}`;
  writeFileSync(envPath, updated, 'utf-8');
}

export async function addCommand(moduleName: string, options: AddOptions): Promise<void> {
  const projectDir = resolve(options.dir || process.cwd());
  const force = options.force ?? false;
  const verbose = options.verbose ?? false;
  const withDeps = options.withDeps ?? false;

  console.log(chalk.bold('\n🏭 SaaS Factory — Add Module\n'));
  console.log(chalk.dim(`  Project: ${projectDir}`));
  console.log(chalk.dim(`  Module: ${moduleName}`));
  console.log(chalk.dim(`  Include dependencies: ${withDeps ? 'yes' : 'no'}`));
  console.log('');

  try {
    const allModules = getAllModules().map((m) => m.manifest.name);
    if (!allModules.includes(moduleName)) {
      throw new Error(
        `Unknown module "${moduleName}". Use "saas-factory list-modules" to see available modules.`
      );
    }

    const manifest = readManifest(projectDir);

    if (manifest.enabledModules.includes(moduleName)) {
      console.log(chalk.yellow(`Module "${moduleName}" is already installed. Nothing to do.\n`));
      return;
    }

    const requestedModule = resolveModules([moduleName])[0];
    const missingDeps = requestedModule.manifest.dependencies.filter(
      (dep) => !manifest.enabledModules.includes(dep)
    );

    if (missingDeps.length > 0 && !withDeps) {
      throw new Error(
        `Cannot add "${moduleName}" yet. Missing dependencies: ${missingDeps.join(', ')}. ` +
          `Re-run with --with-deps to add them in dependency order.`
      );
    }

    const selectedWithDeps = withDeps ? resolveModuleSelection(moduleName) : [moduleName];
    const moduleNamesToAdd = selectedWithDeps.filter((name) => !manifest.enabledModules.includes(name));

    if (moduleNamesToAdd.length === 0) {
      console.log(chalk.yellow('No new modules to add.\n'));
      return;
    }

    const modulesToAdd = resolveModules(moduleNamesToAdd);
    const context = buildProjectContext(manifest);
    registerHelpers();

    const addedFiles: string[] = [];
    const skippedFiles: string[] = [];

    for (const moduleToAdd of modulesToAdd) {
      const templateFiles = walkDir(moduleToAdd.templatesDir);
      for (const relPath of templateFiles) {
        const sourcePath = join(moduleToAdd.templatesDir, relPath);
        const outputRelPath = relPath.endsWith('.hbs') ? relPath.replace(/\.hbs$/, '') : relPath;
        const outputPath = join(projectDir, outputRelPath);

        if (existsSync(outputPath) && !force) {
          skippedFiles.push(outputRelPath);
          continue;
        }

        const raw = readFileSync(sourcePath, 'utf-8');
        const content = relPath.endsWith('.hbs') ? renderTemplate(raw, context) : raw;
        mkdirSync(dirname(outputPath), { recursive: true });
        writeFileSync(outputPath, content, 'utf-8');
        addedFiles.push(outputRelPath);
      }

      appendEnvFragment(projectDir, moduleToAdd);
    }

    const depFragment = mergeDependencyFragments(modulesToAdd, context);
    const pkgPath = join(projectDir, 'package.json');
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf-8'));

    pkg.dependencies = {
      ...(pkg.dependencies || {}),
      ...depFragment.dependencies,
    };
    pkg.devDependencies = {
      ...(pkg.devDependencies || {}),
      ...depFragment.devDependencies,
    };
    pkg.scripts = {
      ...(pkg.scripts || {}),
      ...depFragment.scripts,
    };

    pkg.dependencies = Object.fromEntries(
      Object.entries(pkg.dependencies).sort(([a], [b]) => a.localeCompare(b))
    );
    pkg.devDependencies = Object.fromEntries(
      Object.entries(pkg.devDependencies).sort(([a], [b]) => a.localeCompare(b))
    );

    writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf-8');

    manifest.enabledModules = ensureUnique([...manifest.enabledModules, ...moduleNamesToAdd]);
    writeFileSync(
      join(projectDir, '.saas-factory.json'),
      JSON.stringify(manifest, null, 2) + '\n',
      'utf-8'
    );

    console.log(chalk.green(`✅ Added module set: ${moduleNamesToAdd.join(', ')}`));
    console.log(chalk.dim(`  Files added: ${addedFiles.length}`));
    if (skippedFiles.length > 0) {
      console.log(chalk.yellow(`  Files skipped (already existed): ${skippedFiles.length}`));
    }

    if (verbose) {
      if (addedFiles.length > 0) {
        console.log('\n  Added files:');
        for (const file of addedFiles.sort()) {
          console.log(chalk.dim(`    + ${file}`));
        }
      }
      if (skippedFiles.length > 0) {
        console.log('\n  Skipped files:');
        for (const file of skippedFiles.sort()) {
          console.log(chalk.dim(`    - ${file}`));
        }
      }
    }

    console.log(chalk.cyan('\nNext steps:'));
    console.log(chalk.cyan('  pnpm install'));
    if (moduleNamesToAdd.some((name) => ['db-postgres', 'auth-nextauth', 'billing-stripe'].includes(name))) {
      console.log(chalk.cyan('  pnpm db:push'));
    }
    console.log(chalk.cyan('  saas-factory test .'));
    console.log('');
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(chalk.red(`\n  Error: ${message}\n`));
    process.exit(1);
  }
}
