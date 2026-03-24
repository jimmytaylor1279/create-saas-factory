import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, existsSync, readFileSync, mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { writeFiles } from './file-writer.js';
import type { GeneratedFile } from './types.js';

const sampleFiles: GeneratedFile[] = [
  { relativePath: 'README.md', content: '# Hello', source: 'core' },
  { relativePath: 'src/index.ts', content: 'console.log("ok")', source: 'core' },
];

test('file-writer: dry-run returns file list without writing output dir', () => {
  const outDir = join(tmpdir(), `sf-dry-run-${Date.now()}`);
  const result = writeFiles(sampleFiles, outDir, true);

  assert.deepEqual(result.writtenFiles, ['README.md', 'src/index.ts']);
  assert.equal(result.outputDir, outDir);
  assert.equal(existsSync(outDir), false);
});

test('file-writer: writes files to output directory in normal mode', () => {
  const base = mkdtempSync(join(tmpdir(), 'sf-writer-'));
  const outDir = join(base, 'generated');
  try {
    const result = writeFiles(sampleFiles, outDir);
    assert.equal(result.outputDir, outDir);
    assert.equal(result.writtenFiles.length, 2);
    assert.equal(readFileSync(join(outDir, 'README.md'), 'utf-8'), '# Hello');
    assert.equal(readFileSync(join(outDir, 'src/index.ts'), 'utf-8'), 'console.log("ok")');
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

test('file-writer: creates nested directories automatically', () => {
  const base = mkdtempSync(join(tmpdir(), 'sf-writer-'));
  const outDir = join(base, 'generated');
  try {
    writeFiles([{ relativePath: 'a/b/c/d.txt', content: 'nested', source: 'core' }], outDir);
    assert.equal(readFileSync(join(outDir, 'a/b/c/d.txt'), 'utf-8'), 'nested');
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

test('file-writer: throws when outputDir already exists', () => {
  const base = mkdtempSync(join(tmpdir(), 'sf-writer-'));
  const outDir = join(base, 'generated');
  try {
    mkdirSync(outDir, { recursive: true });
    assert.throws(() => writeFiles(sampleFiles, outDir), /already exists/);
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

test('file-writer: does not write generated files when outputDir already exists', () => {
  const base = mkdtempSync(join(tmpdir(), 'sf-writer-'));
  const outDir = join(base, 'generated');
  try {
    mkdirSync(outDir, { recursive: true });
    assert.throws(() => writeFiles(sampleFiles, outDir), /already exists/);
    assert.deepEqual(readdirSync(outDir), []);
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

test('file-writer: returns written relative paths in write order', () => {
  const base = mkdtempSync(join(tmpdir(), 'sf-writer-'));
  const outDir = join(base, 'generated');
  try {
    const files: GeneratedFile[] = [
      { relativePath: 'a.txt', content: 'A', source: 'core' },
      { relativePath: 'b.txt', content: 'B', source: 'core' },
      { relativePath: 'sub/c.txt', content: 'C', source: 'core' },
    ];
    const result = writeFiles(files, outDir);
    assert.deepEqual(result.writtenFiles, ['a.txt', 'b.txt', 'sub/c.txt']);
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});
