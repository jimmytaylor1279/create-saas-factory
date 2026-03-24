import { readFileSync, existsSync, readdirSync, statSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import type { ModuleDefinition, ModuleManifest } from './types.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

export const REQUIRED_MODULES = ['core', 'db-postgres', 'auth-nextauth'];
const MODULE_ALIASES: Record<string, string> = {
  auth: 'auth-nextauth',
  billing: 'billing-stripe',
  db: 'db-postgres',
  docker: 'devops-docker',
  ci: 'devops-ci',
};

function getModulesBaseDir(): string {
  // In development, modules are in src/modules
  // In built dist, they should be bundled or co-located
  const srcModules = join(__dirname, '..', 'modules');
  if (existsSync(srcModules)) {
    return srcModules;
  }
  // Fallback for built version
  const distModules = join(__dirname, 'modules');
  if (existsSync(distModules)) {
    return distModules;
  }
  throw new Error(`Cannot find modules directory. Searched: ${srcModules}, ${distModules}`);
}

function parseModuleCsv(raw?: string): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean)
    .map((m) => MODULE_ALIASES[m] || m);
}

function getModuleMap(): Map<string, ModuleDefinition> {
  const modules = getAllModules();
  return new Map(modules.map((m) => [m.manifest.name, m]));
}

export function resolveModuleSelection(includeCsv?: string, excludeCsv?: string): string[] {
  const moduleMap = getModuleMap();
  const allModuleNames = Array.from(moduleMap.keys());

  const requestedInclude = parseModuleCsv(includeCsv);
  const requestedExclude = parseModuleCsv(excludeCsv);

  const unknown = [...requestedInclude, ...requestedExclude].filter((name) => !moduleMap.has(name));
  if (unknown.length > 0) {
    throw new Error(`Unknown module(s): ${unknown.join(', ')}`);
  }

  const selected = new Set<string>(REQUIRED_MODULES);

  if (requestedInclude.length > 0) {
    for (const name of requestedInclude) selected.add(name);
  } else {
    for (const name of allModuleNames) selected.add(name);
  }

  for (const name of requestedExclude) {
    if (REQUIRED_MODULES.includes(name)) continue;
    selected.delete(name);
  }

  const toVisit = Array.from(selected);
  while (toVisit.length > 0) {
    const current = toVisit.pop()!;
    const mod = moduleMap.get(current);
    if (!mod) continue;

    for (const dep of mod.manifest.dependencies || []) {
      if (!moduleMap.has(dep)) {
        throw new Error(`Module "${current}" depends on unknown module "${dep}"`);
      }
      if (!selected.has(dep)) {
        selected.add(dep);
        toVisit.push(dep);
      }
    }
  }

  if (requestedInclude.length > 0) {
    const missingRequested = requestedInclude.filter((name) => !selected.has(name));
    if (missingRequested.length > 0) {
      throw new Error(`Requested modules could not be resolved: ${missingRequested.join(', ')}`);
    }
  }

  return allModuleNames
    .filter((name) => selected.has(name))
    .sort((a, b) => {
      const ma = moduleMap.get(a)!.manifest.order;
      const mb = moduleMap.get(b)!.manifest.order;
      return ma - mb;
    });
}

export function resolveModules(enabledModules: string[]): ModuleDefinition[] {
  const baseDir = getModulesBaseDir();
  const modules: ModuleDefinition[] = [];

  for (const moduleName of enabledModules) {
    const moduleDir = join(baseDir, moduleName);
    const manifestPath = join(moduleDir, 'module.json');

    if (!existsSync(manifestPath)) {
      throw new Error(`Module "${moduleName}" not found at ${moduleDir}`);
    }

    const manifest: ModuleManifest = JSON.parse(readFileSync(manifestPath, 'utf-8'));

    const templatesDir = join(moduleDir, 'templates');
    const fragmentsDir = join(moduleDir, 'fragments');

    modules.push({
      manifest,
      templatesDir: existsSync(templatesDir) ? templatesDir : moduleDir,
      fragmentsDir: existsSync(fragmentsDir) ? fragmentsDir : null,
    });
  }

  // Sort by order
  modules.sort((a, b) => a.manifest.order - b.manifest.order);

  return modules;
}

export function getAllModules(): ModuleDefinition[] {
  const baseDir = getModulesBaseDir();
  const dirs = readdirSync(baseDir).filter((d) => statSync(join(baseDir, d)).isDirectory());

  return resolveModules(dirs);
}

/**
 * Recursively walk a directory and return all file paths relative to root.
 */
export function walkDir(dir: string, root?: string): string[] {
  root = root || dir;
  const files: string[] = [];

  if (!existsSync(dir)) return files;

  for (const entry of readdirSync(dir)) {
    // Defensive: skip malformed template artifacts from accidental brace-expansion paths.
    // Example bad names: "{src", "users}", "{templates}".
    if (entry.includes('{') || entry.includes('}')) {
      continue;
    }

    const fullPath = join(dir, entry);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      files.push(...walkDir(fullPath, root));
    } else {
      files.push(fullPath.slice(root.length + 1));
    }
  }

  return files;
}
