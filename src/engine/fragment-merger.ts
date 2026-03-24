import { readFileSync, existsSync } from 'fs';
import { join } from 'path';
import type { ModuleDefinition, GeneratorContext } from './types.js';

/**
 * Merge package.json dependency fragments from all modules.
 * Each module can have a fragments/dependencies.json with:
 * { "dependencies": {...}, "devDependencies": {...}, "scripts": {...} }
 */
export function mergeDependencyFragments(
  modules: ModuleDefinition[],
  context: GeneratorContext
): {
  dependencies: Record<string, string>;
  devDependencies: Record<string, string>;
  scripts: Record<string, string>;
} {
  const merged = {
    dependencies: {} as Record<string, string>,
    devDependencies: {} as Record<string, string>,
    scripts: {} as Record<string, string>,
  };

  for (const mod of modules) {
    if (!mod.fragmentsDir) continue;
    const depFile = join(mod.fragmentsDir, 'dependencies.json');
    if (!existsSync(depFile)) continue;

    const raw = readFileSync(depFile, 'utf-8');
    // Replace version placeholders like {{versions.next}} with actual values
    const resolved = raw.replace(
      /\{\{versions\.([^}]+)\}\}/g,
      (_, key: string) => context.versions[key] || 'latest'
    );

    const fragment = JSON.parse(resolved);

    if (fragment.dependencies) {
      Object.assign(merged.dependencies, fragment.dependencies);
    }
    if (fragment.devDependencies) {
      Object.assign(merged.devDependencies, fragment.devDependencies);
    }
    if (fragment.scripts) {
      Object.assign(merged.scripts, fragment.scripts);
    }
  }

  return merged;
}

/**
 * Merge .env fragments from all modules into a single .env.example content.
 * Each module can have a fragments/env.fragment file.
 */
export function mergeEnvFragments(modules: ModuleDefinition[]): string {
  const sections: string[] = [];

  for (const mod of modules) {
    if (!mod.fragmentsDir) continue;
    const envFile = join(mod.fragmentsDir, 'env.fragment');
    if (!existsSync(envFile)) continue;

    const content = readFileSync(envFile, 'utf-8').trim();
    if (content) {
      sections.push(`# ── ${mod.manifest.name} ──────────────────────────────\n${content}`);
    }
  }

  return sections.join('\n\n') + '\n';
}
