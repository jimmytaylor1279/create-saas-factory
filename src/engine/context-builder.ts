import slugify from 'slugify';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import type { GeneratorContext, GenerateOptions } from './types.js';
import { resolveModuleSelection } from './module-resolver.js';

const __cb_filename = fileURLToPath(import.meta.url);
const __cb_dirname = dirname(__cb_filename);

function loadVersions(): Record<string, string> {
  // Try co-located versions.json (dev: src/engine/, built: dist/)
  const candidates = [
    join(__cb_dirname, 'versions.json'),
    join(__cb_dirname, '..', 'engine', 'versions.json'),
    join(__cb_dirname, '..', 'src', 'engine', 'versions.json'),
  ];
  for (const p of candidates) {
    try {
      return JSON.parse(readFileSync(p, 'utf-8'));
    } catch {
      // try next
    }
  }
  throw new Error(`Cannot find versions.json. Searched: ${candidates.join(', ')}`);
}

function toTitleCase(slug: string): string {
  return slug
    .split('-')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

export function buildContext(options: GenerateOptions): GeneratorContext {
  const projectSlug = options.name
    ? slugify(options.name, { lower: true, strict: true })
    : slugify(options.idea, { lower: true, strict: true });

  const projectName = toTitleCase(projectSlug);

  const enabledModules = resolveModuleSelection(options.modules, options.excludeModules);

  return {
    projectSlug,
    projectName,
    projectDescription: options.idea,
    enabledModules,
    versions: loadVersions(),
    year: new Date().getFullYear(),
    timestamps: {
      generated: new Date().toISOString(),
    },
  };
}
