import { mkdirSync, writeFileSync, renameSync, rmSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { tmpdir } from 'os';
import { randomUUID } from 'crypto';
import type { GeneratedFile } from './types.js';

/**
 * Write generated files to a temp dir first, then move to final location.
 * Clean up temp dir on failure.
 */
export function writeFiles(
  files: GeneratedFile[],
  outputDir: string,
  dryRun: boolean = false
): { writtenFiles: string[]; outputDir: string } {
  const writtenFiles: string[] = [];

  if (dryRun) {
    for (const file of files) {
      writtenFiles.push(file.relativePath);
    }
    return { writtenFiles, outputDir };
  }

  // Write to temp dir first
  const tempDir = join(tmpdir(), `saas-factory-${randomUUID()}`);
  mkdirSync(tempDir, { recursive: true });

  try {
    for (const file of files) {
      const fullPath = join(tempDir, file.relativePath);
      mkdirSync(dirname(fullPath), { recursive: true });
      writeFileSync(fullPath, file.content, 'utf-8');
      writtenFiles.push(file.relativePath);
    }

    // Move temp dir to final location
    if (existsSync(outputDir)) {
      throw new Error(
        `Output directory "${outputDir}" already exists. Use a different --name or --output.`
      );
    }

    mkdirSync(dirname(outputDir), { recursive: true });
    renameSync(tempDir, outputDir);
  } catch (error) {
    // Clean up temp dir on failure
    try {
      rmSync(tempDir, { recursive: true, force: true });
    } catch {
      // ignore cleanup errors
    }
    throw error;
  }

  return { writtenFiles, outputDir };
}
