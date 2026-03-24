import test from 'node:test';
import assert from 'node:assert/strict';
import { buildContext } from './context-builder.js';

test('context-builder: builds slug from idea when name is not provided', () => {
  const ctx = buildContext({ idea: 'Dog Walker Marketplace' });

  assert.equal(ctx.projectSlug, 'dog-walker-marketplace');
  assert.equal(ctx.projectName, 'Dog Walker Marketplace');
  assert.equal(ctx.projectDescription, 'Dog Walker Marketplace');
});

test('context-builder: name overrides idea for slug and title', () => {
  const ctx = buildContext({
    idea: 'Internal idea text',
    name: 'Acme Pro Suite',
  });

  assert.equal(ctx.projectSlug, 'acme-pro-suite');
  assert.equal(ctx.projectName, 'Acme Pro Suite');
  assert.equal(ctx.projectDescription, 'Internal idea text');
});

test('context-builder: resolves enabled modules from include/exclude options', () => {
  const ctx = buildContext({
    idea: 'Simple app',
    modules: 'landing,auth',
    excludeModules: 'billing-stripe',
  });

  assert.deepEqual(ctx.enabledModules, ['core', 'db-postgres', 'auth-nextauth', 'landing']);
});

test('context-builder: strips special characters while slugifying', () => {
  const ctx = buildContext({
    idea: 'My $%^ SaaS!!! 2026 🚀',
  });

  assert.match(ctx.projectSlug, /^[a-z0-9-]+$/);
  assert.ok(ctx.projectSlug.endsWith('saas-2026'));
  assert.equal(ctx.projectName, 'My Dollarpercent Saas 2026');
});

test('context-builder: loads versions map from versions.json candidates', () => {
  const ctx = buildContext({ idea: 'Versioned app' });

  assert.ok(Object.keys(ctx.versions).length > 0);
  assert.equal(typeof ctx.versions.next, 'string');
});

test('context-builder: sets year and generated timestamp', () => {
  const now = new Date();
  const ctx = buildContext({ idea: 'Timestamped app' });

  assert.equal(ctx.year, now.getFullYear());
  assert.match(ctx.timestamps.generated, /^\d{4}-\d{2}-\d{2}T/);
  assert.ok(!Number.isNaN(Date.parse(ctx.timestamps.generated)));
});

test('context-builder: throws for unknown module selection', () => {
  assert.throws(
    () => buildContext({ idea: 'Bad module app', modules: 'not-real' }),
    /Unknown module\(s\): not-real/
  );
});
