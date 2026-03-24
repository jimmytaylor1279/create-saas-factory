import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, unlinkSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { generate } from '../engine/generator.js';
import { computeUpgradePlan, upgradeCommand } from './upgrade.js';
import type { GeneratedFile } from '../engine/types.js';

function captureConsoleLogs(fn: () => Promise<void>): Promise<string[]> {
  const logs: string[] = [];
  const original = console.log;
  console.log = (...args: unknown[]) => {
    logs.push(args.map((arg) => String(arg)).join(' '));
  };

  return fn().finally(() => {
    console.log = original;
  }).then(() => logs);
}

async function createProject(prefix: string): Promise<{ rootDir: string; projectDir: string }> {
  const rootDir = mkdtempSync(join(tmpdir(), prefix));
  const projectDir = join(rootDir, 'project');
  await generate({
    idea: 'CRM for dog walkers',
    name: 'dog-walker-crm',
    output: projectDir,
    noAi: true,
    skipInstall: true,
    skipGit: true,
    modules: 'core,db-postgres,auth-nextauth,landing',
  });
  return { rootDir, projectDir };
}

test('upgrade: detects new files to add', async () => {
  const { rootDir, projectDir } = await createProject('saas-factory-upgrade-new-');
  try {
    const missingFile = 'README.md';
    unlinkSync(join(projectDir, missingFile));

    const generatedFiles: GeneratedFile[] = [
      { relativePath: missingFile, content: '# Hello\n', source: 'core' },
      { relativePath: '.saas-factory.json', content: '{}\n', source: 'generator' },
    ];

    const existing = ['.saas-factory.json'];
    const plan = computeUpgradePlan(generatedFiles, existing, projectDir);
    assert.deepEqual(plan.newFiles, [missingFile]);
  } finally {
    rmSync(rootDir, { recursive: true, force: true });
  }
});

test('upgrade: detects modified files', async () => {
  const { rootDir, projectDir } = await createProject('saas-factory-upgrade-modified-');
  try {
    const file = 'README.md';
    writeFileSync(join(projectDir, file), '# Modified by user\n', 'utf-8');
    const generatedFiles: GeneratedFile[] = [
      { relativePath: file, content: '# Original\n', source: 'core' },
    ];

    const plan = computeUpgradePlan(generatedFiles, [file], projectDir);
    assert.deepEqual(plan.modifiedFiles, [file]);
  } finally {
    rmSync(rootDir, { recursive: true, force: true });
  }
});

test('upgrade: leaves unchanged files alone', async () => {
  const { rootDir, projectDir } = await createProject('saas-factory-upgrade-unchanged-');
  try {
    const file = 'README.md';
    const current = readFileSync(join(projectDir, file), 'utf-8');
    const generatedFiles: GeneratedFile[] = [{ relativePath: file, content: current, source: 'core' }];

    const plan = computeUpgradePlan(generatedFiles, [file], projectDir);
    assert.deepEqual(plan.unchangedFiles, [file]);
  } finally {
    rmSync(rootDir, { recursive: true, force: true });
  }
});

test('upgrade: --force overwrites modified files', async () => {
  const { rootDir, projectDir } = await createProject('saas-factory-upgrade-force-');
  try {
    const file = join(projectDir, 'README.md');
    writeFileSync(file, '# User override\n', 'utf-8');

    await upgradeCommand({ dir: projectDir, force: true });

    const after = readFileSync(file, 'utf-8');
    assert.ok(!after.includes('User override'));
  } finally {
    rmSync(rootDir, { recursive: true, force: true });
  }
});

test('upgrade: --dry-run reports without writing', async () => {
  const { rootDir, projectDir } = await createProject('saas-factory-upgrade-dryrun-');
  try {
    const file = join(projectDir, 'README.md');
    unlinkSync(file);

    await upgradeCommand({ dir: projectDir, dryRun: true });

    assert.equal(existsSync(file), false);
  } finally {
    rmSync(rootDir, { recursive: true, force: true });
  }
});

test('upgrade: updates .saas-factory.json metadata', async () => {
  const { rootDir, projectDir } = await createProject('saas-factory-upgrade-manifest-');
  try {
    const manifestPath = join(projectDir, '.saas-factory.json');
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf-8')) as {
      version: string;
      generatedAt?: string;
    };
    const beforeGeneratedAt = manifest.generatedAt ?? '';
    manifest.version = '0.0.1';
    writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf-8');

    await upgradeCommand({ dir: projectDir });

    const updated = JSON.parse(readFileSync(manifestPath, 'utf-8')) as {
      version: string;
      generatedAt?: string;
    };
    assert.notEqual(updated.version, '0.0.1');
    assert.ok(updated.generatedAt, 'generatedAt should be set');
    assert.notEqual(updated.generatedAt, beforeGeneratedAt);
  } finally {
    rmSync(rootDir, { recursive: true, force: true });
  }
});

test('upgrade: updates package.json dependency versions', async () => {
  const { rootDir, projectDir } = await createProject('saas-factory-upgrade-deps-');
  try {
    const pkgPath = join(projectDir, 'package.json');
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf-8')) as {
      dependencies?: Record<string, string>;
    };

    pkg.dependencies = pkg.dependencies || {};
    pkg.dependencies.chalk = '0.0.1';
    writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf-8');

    await upgradeCommand({ dir: projectDir, force: true });

    const updated = JSON.parse(readFileSync(pkgPath, 'utf-8')) as {
      dependencies: Record<string, string>;
    };
    assert.notEqual(updated.dependencies.chalk, '0.0.1');
  } finally {
    rmSync(rootDir, { recursive: true, force: true });
  }
});

test('upgrade: detects prunable files only in managed directories', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'saas-factory-upgrade-prunable-'));
  try {
    mkdirSync(join(dir, 'src'), { recursive: true });
    mkdirSync(join(dir, 'docs'), { recursive: true });
    writeFileSync(join(dir, 'src', 'old.ts'), 'legacy', 'utf-8');
    writeFileSync(join(dir, 'docs', 'notes.md'), 'keep me', 'utf-8');

    const generatedFiles: GeneratedFile[] = [
      { relativePath: 'src/new.ts', content: 'export {};\n', source: 'core' },
      { relativePath: 'README.md', content: '# Readme\n', source: 'core' },
    ];

    const plan = computeUpgradePlan(generatedFiles, ['src/old.ts', 'docs/notes.md'], dir);
    assert.deepEqual(plan.prunableFiles, ['src/old.ts']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('upgrade: --json outputs machine-readable summary', async () => {
  const { rootDir, projectDir } = await createProject('saas-factory-upgrade-json-');
  try {
    const logs = await captureConsoleLogs(async () => {
      await upgradeCommand({ dir: projectDir, dryRun: true, json: true });
    });

    assert.equal(logs.length, 1);
    const payload = JSON.parse(logs[0] || '{}') as {
      status: string;
      counts?: { newFiles: number; modifiedFiles: number; unchangedFiles: number };
      files?: { writtenFiles: string[] };
    };

    assert.equal(payload.status, 'ok');
    assert.ok(payload.counts, 'counts should exist');
    assert.ok(payload.counts!.unchangedFiles >= 1);
    assert.deepEqual(payload.files?.writtenFiles, []);
  } finally {
    rmSync(rootDir, { recursive: true, force: true });
  }
});

