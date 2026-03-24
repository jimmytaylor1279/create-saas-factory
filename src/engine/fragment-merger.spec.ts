import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { mergeDependencyFragments, mergeEnvFragments } from './fragment-merger.js';
import type { GeneratorContext, ModuleDefinition } from './types.js';

const context: GeneratorContext = {
  projectSlug: 'acme-app',
  projectName: 'Acme App',
  projectDescription: 'Acme project',
  enabledModules: ['core', 'db-postgres'],
  versions: { next: '15.3.1', typescript: '5.8.0' },
  year: 2026,
  timestamps: { generated: '2026-03-23T00:00:00.000Z' },
};

function makeModule(tempRoot: string, name: string, withFragments: boolean = true): ModuleDefinition {
  const moduleDir = join(tempRoot, name);
  const fragmentsDir = join(moduleDir, 'fragments');
  mkdirSync(moduleDir, { recursive: true });
  if (withFragments) {
    mkdirSync(fragmentsDir, { recursive: true });
  }
  return {
    manifest: { name, description: name, category: 'test', order: 1, dependencies: [] },
    templatesDir: join(moduleDir, 'templates'),
    fragmentsDir: withFragments ? fragmentsDir : null,
  };
}

test('fragment-merger: mergeDependencyFragments returns empty maps for empty modules', () => {
  const merged = mergeDependencyFragments([], context);
  assert.deepEqual(merged, { dependencies: {}, devDependencies: {}, scripts: {} });
});

test('fragment-merger: mergeDependencyFragments merges dependencies from multiple modules', () => {
  const tempRoot = mkdtempSync(join(tmpdir(), 'sf-fragments-'));
  try {
    const core = makeModule(tempRoot, 'core');
    const auth = makeModule(tempRoot, 'auth');

    writeFileSync(
      join(core.fragmentsDir!, 'dependencies.json'),
      JSON.stringify({ dependencies: { next: '{{versions.next}}' }, scripts: { dev: 'next dev' } })
    );
    writeFileSync(
      join(auth.fragmentsDir!, 'dependencies.json'),
      JSON.stringify({ devDependencies: { typescript: '{{versions.typescript}}' } })
    );

    const merged = mergeDependencyFragments([core, auth], context);
    assert.equal(merged.dependencies.next, '15.3.1');
    assert.equal(merged.devDependencies.typescript, '5.8.0');
    assert.equal(merged.scripts.dev, 'next dev');
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
});

test('fragment-merger: mergeDependencyFragments falls back to latest for unknown versions key', () => {
  const tempRoot = mkdtempSync(join(tmpdir(), 'sf-fragments-'));
  try {
    const mod = makeModule(tempRoot, 'mod');
    writeFileSync(
      join(mod.fragmentsDir!, 'dependencies.json'),
      JSON.stringify({ dependencies: { mystery: '{{versions.unknown}}' } })
    );

    const merged = mergeDependencyFragments([mod], context);
    assert.equal(merged.dependencies.mystery, 'latest');
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
});

test('fragment-merger: mergeDependencyFragments skips modules with null fragmentsDir', () => {
  const tempRoot = mkdtempSync(join(tmpdir(), 'sf-fragments-'));
  try {
    const mod = makeModule(tempRoot, 'mod', false);
    const merged = mergeDependencyFragments([mod], context);
    assert.deepEqual(merged, { dependencies: {}, devDependencies: {}, scripts: {} });
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
});

test('fragment-merger: mergeEnvFragments concatenates sections with expected heading', () => {
  const tempRoot = mkdtempSync(join(tmpdir(), 'sf-env-'));
  try {
    const billing = makeModule(tempRoot, 'billing');
    const auth = makeModule(tempRoot, 'auth');

    writeFileSync(join(billing.fragmentsDir!, 'env.fragment'), 'STRIPE_SECRET_KEY=\nSTRIPE_WEBHOOK_SECRET=');
    writeFileSync(join(auth.fragmentsDir!, 'env.fragment'), 'NEXTAUTH_SECRET=');

    const merged = mergeEnvFragments([billing, auth]);
    assert.match(merged, /# ── billing ──────────────────────────────/);
    assert.match(merged, /# ── auth ──────────────────────────────/);
    assert.match(merged, /STRIPE_SECRET_KEY=/);
    assert.match(merged, /NEXTAUTH_SECRET=/);
    assert.ok(merged.endsWith('\n'));
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
});

test('fragment-merger: mergeEnvFragments skips empty fragments and missing files', () => {
  const tempRoot = mkdtempSync(join(tmpdir(), 'sf-env-'));
  try {
    const empty = makeModule(tempRoot, 'empty');
    const missing = makeModule(tempRoot, 'missing');
    const nullFragments = makeModule(tempRoot, 'null-fragments', false);

    writeFileSync(join(empty.fragmentsDir!, 'env.fragment'), '   \n   ');

    const merged = mergeEnvFragments([empty, missing, nullFragments]);
    assert.equal(merged, '\n');
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
});
