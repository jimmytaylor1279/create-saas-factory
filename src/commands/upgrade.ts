import chalk from 'chalk';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'fs';
import { dirname, join, resolve } from 'path';
import { readManifest } from './add.js';
import { generateFiles } from '../engine/generator.js';
import type { GenerateFilesResult } from '../engine/generator.js';
import type { GeneratedFile, ProjectManifest, UpgradeOptions } from '../engine/types.js';

export interface UpgradePlan {
  newFiles: string[];
  modifiedFiles: string[];
  unchangedFiles: string[];
  prunableFiles: string[];
}

interface UpgradeSummary {
  status: 'ok' | 'error';
  projectDir: string;
  options: {
    force: boolean;
    prune: boolean;
    dryRun: boolean;
  };
  counts?: {
    newFiles: number;
    modifiedFiles: number;
    unchangedFiles: number;
    prunableFiles: number;
    writtenFiles: number;
    skippedModifiedFiles: number;
    deletedFiles: number;
  };
  files?: {
    newFiles: string[];
    modifiedFiles: string[];
    unchangedFiles: string[];
    prunableFiles: string[];
    writtenFiles: string[];
    skippedModifiedFiles: string[];
    deletedFiles: string[];
  };
  error?: string;
}

const IGNORE_DIRS = new Set(['node_modules', '.git', '.next', 'dist']);
const EXCLUDED_FROM_DIFF = new Set(['.saas-factory.json', '.env.example']);

function walkProjectFiles(baseDir: string, current = baseDir, out: string[] = []): string[] {
  const entries = readdirSync(current, { withFileTypes: true });

  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (IGNORE_DIRS.has(entry.name)) continue;
      walkProjectFiles(baseDir, join(current, entry.name), out);
      continue;
    }

    if (!entry.isFile()) continue;

    const rel = join(current, entry.name).slice(baseDir.length + 1).replaceAll('\\', '/');
    out.push(rel);
  }

  return out;
}

export function computeUpgradePlan(
  generatedFiles: GeneratedFile[],
  existingFiles: string[],
  projectDir: string
): UpgradePlan {
  const generatedMap = new Map(
    generatedFiles
      .filter((f) => !EXCLUDED_FROM_DIFF.has(f.relativePath))
      .map((f) => [f.relativePath, f.content])
  );
  const existingSet = new Set(existingFiles);

  const newFiles: string[] = [];
  const modifiedFiles: string[] = [];
  const unchangedFiles: string[] = [];

  for (const [relativePath, content] of generatedMap.entries()) {
    const fullPath = join(projectDir, relativePath);
    if (!existingSet.has(relativePath)) {
      newFiles.push(relativePath);
      continue;
    }

    const onDisk = readFileSync(fullPath, 'utf-8');
    if (onDisk === content) {
      unchangedFiles.push(relativePath);
    } else {
      modifiedFiles.push(relativePath);
    }
  }

  const managedTopLevelDirs = new Set(
    Array.from(generatedMap.keys())
      .filter((path) => path.includes('/'))
      .map((path) => path.split('/')[0]!)
  );

  const prunableFiles = existingFiles.filter((path) => {
    if (EXCLUDED_FROM_DIFF.has(path)) return false;
    if (generatedMap.has(path)) return false;
    if (!path.includes('/')) return false;

    const topLevelDir = path.split('/')[0]!;
    return managedTopLevelDirs.has(topLevelDir);
  });

  return {
    newFiles: newFiles.sort(),
    modifiedFiles: modifiedFiles.sort(),
    unchangedFiles: unchangedFiles.sort(),
    prunableFiles: prunableFiles.sort(),
  };
}

function updateManifestVersion(
  projectDir: string,
  manifest: ProjectManifest,
  _generatedOutput: GenerateFilesResult
): void {
  manifest.version = '0.1.0';
  manifest.generatedAt = new Date().toISOString();
  writeFileSync(join(projectDir, '.saas-factory.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf-8');
}

export async function upgradeCommand(options: UpgradeOptions): Promise<void> {
  const projectDir = resolve(options.dir || process.cwd());
  const force = options.force ?? false;
  const prune = options.prune ?? false;
  const dryRun = options.dryRun ?? false;
  const verbose = options.verbose ?? false;
  const json = options.json ?? false;

  if (!json) {
    console.log(chalk.bold('\n🏭 SaaS Factory — Upgrade\n'));
    console.log(chalk.dim(`  Project: ${projectDir}`));
    console.log(chalk.dim(`  Overwrite modified: ${force ? 'yes' : 'no'}`));
    console.log(chalk.dim(`  Prune stale files: ${prune ? 'yes' : 'no'}`));
    console.log(chalk.dim(`  Dry run: ${dryRun ? 'yes' : 'no'}`));
    console.log('');
  }

  try {
    const manifest = readManifest(projectDir);

    const generatedOutput = await generateFiles({
      idea: manifest.idea,
      name: manifest.projectSlug,
      modules: manifest.enabledModules.join(','),
      noAi: true,
      skipInstall: true,
      skipGit: true,
      output: projectDir,
    });

    const existingFiles = walkProjectFiles(projectDir);
    const plan = computeUpgradePlan(generatedOutput.files, existingFiles, projectDir);

    const writtenFiles: string[] = [];
    const skippedModified: string[] = [];
    const deletedFiles: string[] = [];

    if (!dryRun) {
      const generatedMap = new Map(generatedOutput.files.map((f) => [f.relativePath, f.content]));

      for (const relativePath of plan.newFiles) {
        const outputPath = join(projectDir, relativePath);
        mkdirSync(dirname(outputPath), { recursive: true });
        writeFileSync(outputPath, generatedMap.get(relativePath)!, 'utf-8');
        writtenFiles.push(relativePath);
      }

      for (const relativePath of plan.modifiedFiles) {
        if (!force) {
          skippedModified.push(relativePath);
          continue;
        }

        const outputPath = join(projectDir, relativePath);
        mkdirSync(dirname(outputPath), { recursive: true });
        writeFileSync(outputPath, generatedMap.get(relativePath)!, 'utf-8');
        writtenFiles.push(relativePath);
      }

      if (prune) {
        for (const relativePath of plan.prunableFiles) {
          rmSync(join(projectDir, relativePath), { force: true });
          deletedFiles.push(relativePath);
        }
      }

      updateManifestVersion(projectDir, manifest, generatedOutput);
    } else {
      skippedModified.push(...plan.modifiedFiles.filter(() => !force));
    }

    const summary: UpgradeSummary = {
      status: 'ok',
      projectDir,
      options: { force, prune, dryRun },
      counts: {
        newFiles: plan.newFiles.length,
        modifiedFiles: plan.modifiedFiles.length,
        unchangedFiles: plan.unchangedFiles.length,
        prunableFiles: plan.prunableFiles.length,
        writtenFiles: writtenFiles.length,
        skippedModifiedFiles: skippedModified.length,
        deletedFiles: deletedFiles.length,
      },
      files: {
        newFiles: plan.newFiles,
        modifiedFiles: plan.modifiedFiles,
        unchangedFiles: plan.unchangedFiles,
        prunableFiles: plan.prunableFiles,
        writtenFiles,
        skippedModifiedFiles: skippedModified,
        deletedFiles,
      },
    };

    if (json) {
      console.log(JSON.stringify(summary, null, 2));
      return;
    }

    console.log(chalk.green('✅ Upgrade plan computed'));
    console.log(chalk.dim(`  New files: ${plan.newFiles.length}`));
    console.log(chalk.dim(`  Modified files: ${plan.modifiedFiles.length}`));
    console.log(chalk.dim(`  Unchanged files: ${plan.unchangedFiles.length}`));
    console.log(chalk.dim(`  Prunable files: ${plan.prunableFiles.length}`));

    if (!dryRun) {
      console.log(chalk.dim(`  Files written: ${writtenFiles.length}`));
      if (!force && skippedModified.length > 0) {
        console.log(chalk.yellow(`  Modified files skipped (use --force): ${skippedModified.length}`));
      }
      if (prune) {
        console.log(chalk.dim(`  Files deleted: ${deletedFiles.length}`));
      }
    }

    if (verbose) {
      if (plan.newFiles.length > 0) {
        console.log('\n  New:');
        for (const file of plan.newFiles) {
          console.log(chalk.dim(`    + ${file}`));
        }
      }
      if (plan.modifiedFiles.length > 0) {
        console.log('\n  Modified:');
        for (const file of plan.modifiedFiles) {
          console.log(chalk.dim(`    ~ ${file}`));
        }
      }
      if (plan.prunableFiles.length > 0) {
        console.log('\n  Prunable:');
        for (const file of plan.prunableFiles) {
          console.log(chalk.dim(`    - ${file}`));
        }
      }
      if (skippedModified.length > 0) {
        console.log('\n  Skipped modified (no --force):');
        for (const file of skippedModified) {
          console.log(chalk.dim(`    ! ${file}`));
        }
      }
    }

    console.log('');
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (json) {
      const summary: UpgradeSummary = {
        status: 'error',
        projectDir,
        options: { force, prune, dryRun },
        error: message,
      };
      console.log(JSON.stringify(summary, null, 2));
    } else {
      console.error(chalk.red(`\n  Error: ${message}\n`));
    }
    process.exit(1);
  }
}
