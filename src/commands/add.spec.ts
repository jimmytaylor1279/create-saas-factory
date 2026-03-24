import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, readFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { readManifest, ensureUnique, appendEnvFragment } from './add.js';
import type { ModuleDefinition } from '../engine/types.js';

test('add: readManifest throws when .saas-factory.json is missing', () => {
  const dir = mkdtempSync(join(tmpdir(), 'saas-factory-test-add-'));
  try {
    assert.throws(() => readManifest(dir), /Not a saas-factory project/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('add: readManifest throws on invalid manifest (missing required fields)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'saas-factory-test-add-'));
  try {
    writeFileSync(join(dir, '.saas-factory.json'), JSON.stringify({ version: '0.1.0' }));
    assert.throws(() => readManifest(dir), /Invalid .saas-factory.json/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('add: readManifest returns valid manifest', () => {
  const dir = mkdtempSync(join(tmpdir(), 'saas-factory-test-add-'));
  try {
    const manifest = {
      version: '0.1.0',
      generatedAt: new Date().toISOString(),
      idea: 'Test idea',
      projectSlug: 'test-project',
      projectName: 'Test Project',
      enabledModules: ['core', 'db-postgres'],
    };
    writeFileSync(join(dir, '.saas-factory.json'), JSON.stringify(manifest));
    const result = readManifest(dir);
    assert.equal(result.idea, 'Test idea');
    assert.equal(result.projectSlug, 'test-project');
    assert.deepEqual(result.enabledModules, ['core', 'db-postgres']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('add: ensureUnique deduplicates arrays', () => {
  assert.deepEqual(ensureUnique([1, 2, 2, 3, 1]), [1, 2, 3]);
  assert.deepEqual(ensureUnique(['a', 'b', 'a']), ['a', 'b']);
});

test('add: appendEnvFragment appends env section to .env.example', () => {
  const dir = mkdtempSync(join(tmpdir(), 'saas-factory-test-add-'));
  try {
    writeFileSync(join(dir, 'env.fragment'), 'TEST_KEY=test_value');
    const mod: ModuleDefinition = {
      manifest: { name: 'test-mod', description: '', category: '', order: 0, dependencies: [] },
      templatesDir: dir,
      fragmentsDir: dir,
    };
    appendEnvFragment(dir, mod);
    const envContent = readFileSync(join(dir, '.env.example'), 'utf-8');
    assert.ok(envContent.includes('test-mod'));
    assert.ok(envContent.includes('TEST_KEY=test_value'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('add: appendEnvFragment skips if section already present', () => {
  const dir = mkdtempSync(join(tmpdir(), 'saas-factory-test-add-'));
  try {
    writeFileSync(join(dir, 'env.fragment'), 'TEST_KEY=test_value');
    writeFileSync(join(dir, '.env.example'), '# ── test-mod ──────────────────────────────\nTEST_KEY=old');
    const mod: ModuleDefinition = {
      manifest: { name: 'test-mod', description: '', category: '', order: 0, dependencies: [] },
      templatesDir: dir,
      fragmentsDir: dir,
    };
    appendEnvFragment(dir, mod);
    const envContent = readFileSync(join(dir, '.env.example'), 'utf-8');
    // Should not duplicate
    const count = (envContent.match(/test-mod/g) || []).length;
    assert.equal(count, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('add: appendEnvFragment skips when no fragment file exists', () => {
  const dir = mkdtempSync(join(tmpdir(), 'saas-factory-test-add-'));
  try {
    const mod: ModuleDefinition = {
      manifest: { name: 'test-mod', description: '', category: '', order: 0, dependencies: [] },
      templatesDir: dir,
      fragmentsDir: dir,
    };
    // No env.fragment file in dir
    appendEnvFragment(dir, mod);
    assert.equal(existsSync(join(dir, '.env.example')), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
