import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import {
  getAllModules,
  resolveModuleSelection,
  resolveModules,
  walkDir,
} from './module-resolver.js';

test('module-resolver: resolveModuleSelection defaults to ordered module list', () => {
  const selected = resolveModuleSelection();

  assert.equal(selected[0], 'core');
  assert.equal(selected[1], 'db-postgres');
  assert.ok(selected.includes('auth-nextauth'));
  assert.ok(selected.includes('billing-stripe'));
  assert.ok(selected.length >= 10);
});

test('module-resolver: include CSV keeps required modules', () => {
  const selected = resolveModuleSelection('landing');

  assert.deepEqual(selected, ['core', 'db-postgres', 'auth-nextauth', 'landing']);
});

test('module-resolver: module aliases resolve correctly', () => {
  const selected = resolveModuleSelection('auth');

  assert.deepEqual(selected, ['core', 'db-postgres', 'auth-nextauth']);
});

test('module-resolver: dependencies are auto-included', () => {
  const selected = resolveModuleSelection('admin');

  assert.ok(selected.includes('admin'));
  assert.ok(selected.includes('auth-nextauth'));
  assert.ok(selected.includes('core'));
  assert.ok(selected.includes('db-postgres'));
});

test('module-resolver: exclude CSV removes optional modules but never required ones', () => {
  const selected = resolveModuleSelection(undefined, 'landing,core');

  assert.equal(selected.includes('landing'), false);
  assert.equal(selected.includes('core'), true);
  assert.equal(selected.includes('db-postgres'), true);
});



test('module-resolver: exclude CSV cannot remove auth-nextauth (required)', () => {
  const selected = resolveModuleSelection(undefined, 'auth-nextauth');

  assert.equal(selected.includes('auth-nextauth'), true);
});

test('module-resolver: throws on unknown modules in include/exclude', () => {
  assert.throws(
    () => resolveModuleSelection('unknown-module'),
    /Unknown module\(s\): unknown-module/
  );

  assert.throws(
    () => resolveModuleSelection(undefined, 'missing-module'),
    /Unknown module\(s\): missing-module/
  );
});

test('module-resolver: resolveModules returns sorted module definitions', () => {
  const modules = resolveModules(['billing-stripe', 'core', 'db-postgres']);
  const names = modules.map((m) => m.manifest.name);

  assert.deepEqual(names, ['core', 'db-postgres', 'billing-stripe']);
});

test('module-resolver: resolveModules throws for missing module', () => {
  assert.throws(
    () => resolveModules(['definitely-not-a-module']),
    /Module "definitely-not-a-module" not found/
  );
});

test('module-resolver: getAllModules includes known baseline modules', () => {
  const modules = getAllModules().map((m) => m.manifest.name);

  assert.ok(modules.includes('core'));
  assert.ok(modules.includes('db-postgres'));
  assert.ok(modules.includes('auth-nextauth'));
});

test('module-resolver: walkDir returns relative file paths recursively', () => {
  const dir = mkdtempSync(join(tmpdir(), 'saas-factory-walkdir-'));

  try {
    mkdirSync(join(dir, 'nested'), { recursive: true });
    writeFileSync(join(dir, 'root.txt'), 'root');
    writeFileSync(join(dir, 'nested', 'child.txt'), 'child');

    const files = walkDir(dir).sort();

    assert.deepEqual(files, ['nested/child.txt', 'root.txt']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('module-resolver: walkDir skips brace-artifact entries', () => {
  const dir = mkdtempSync(join(tmpdir(), 'saas-factory-walkdir-braces-'));

  try {
    writeFileSync(join(dir, 'ok.txt'), 'ok');
    writeFileSync(join(dir, '{bad}.txt'), 'bad');

    const files = walkDir(dir);

    assert.deepEqual(files, ['ok.txt']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('module-resolver: walkDir returns empty array for missing directory', () => {
  const missing = join(tmpdir(), 'saas-factory-missing-dir-never-created');
  assert.deepEqual(walkDir(missing), []);
});
