import type { ModuleDefinition } from './types.js';

/**
 * Abstraction over readline I/O for dependency injection in tests.
 */
export interface PromptIO {
  ask(prompt: string): Promise<string>;
  close(): void;
}

const REQUIRED_MODULES = ['core', 'db-postgres'];

/**
 * Prompt user to select optional modules. Required modules are always included.
 * Returns a comma-separated string of selected module names.
 */
export async function promptModuleSelection(
  allModules: ModuleDefinition[],
  io: PromptIO
): Promise<string> {
  const selected: string[] = [...REQUIRED_MODULES];

  try {
    for (const mod of allModules) {
      const name = mod.manifest.name;
      if (REQUIRED_MODULES.includes(name)) continue;

      const answer = await io.ask(
        `  Include module "${name}" (${mod.manifest.description})? [Y/n] `
      );
      if (answer.trim().toLowerCase() !== 'n') {
        selected.push(name);
      }
    }
  } finally {
    io.close();
  }

  // If nothing beyond required was selected, return just the required ones
  return selected.join(',');
}
