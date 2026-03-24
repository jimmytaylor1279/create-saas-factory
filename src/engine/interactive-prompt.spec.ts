import test from 'node:test';
import assert from 'node:assert/strict';
import { promptModuleSelection } from './interactive-prompt.js';
import type { PromptIO } from './interactive-prompt.js';
import type { ModuleDefinition } from './types.js';

function makeMod(name: string, description = ''): ModuleDefinition {
  return {
    manifest: { name, description: description || name, category: 'test', order: 0, dependencies: [] },
    templatesDir: '/tmp/fake',
    fragmentsDir: null,
  };
}

function mockIO(answers: string[]): PromptIO {
  let idx = 0;
  return {
    ask: async () => answers[idx++] ?? '',
    close: () => {},
  };
}

const allModules: ModuleDefinition[] = [
  makeMod('core', 'Core framework'),
  makeMod('db-postgres', 'PostgreSQL database'),
  makeMod('auth-nextauth', 'Authentication'),
  makeMod('billing-stripe', 'Billing'),
  makeMod('devops-docker', 'Docker support'),
  makeMod('landing', 'Landing page'),
];

test('interactive-prompt: select all modules (default Y)', async () => {
  // All default (empty answers = Y for each)
  const io = mockIO(['', '', '', '']);
  const result = await promptModuleSelection(allModules, io);

  assert.ok(result.includes('core'), 'should include core');
  assert.ok(result.includes('auth-nextauth'), 'should include auth');
  assert.ok(result.includes('billing-stripe'), 'should include billing');
  assert.ok(result.includes('devops-docker'), 'should include docker');
  assert.ok(result.includes('landing'), 'should include landing');
});

test('interactive-prompt: exclude specific modules with n', async () => {
  // Exclude auth-nextauth and billing-stripe (first two optional)
  const io = mockIO(['n', 'n', '', '']);
  const result = await promptModuleSelection(allModules, io);

  assert.ok(result.includes('core'), 'should include core');
  assert.ok(result.includes('db-postgres'), 'should include db-postgres');
  assert.ok(!result.includes('auth-nextauth'), 'should exclude auth');
  assert.ok(!result.includes('billing-stripe'), 'should exclude billing');
  assert.ok(result.includes('devops-docker'), 'should include docker');
});

test('interactive-prompt: required modules always included', async () => {
  // Even if somehow all answers are n, core and db-postgres remain
  const io = mockIO(['n', 'n', 'n', 'n']);
  const result = await promptModuleSelection(allModules, io);

  assert.ok(result.includes('core'), 'core should always be included');
  assert.ok(result.includes('db-postgres'), 'db-postgres should always be included');
});

test('interactive-prompt: empty selection defaults to required only', async () => {
  const io = mockIO(['n', 'n', 'n', 'n']);
  const result = await promptModuleSelection(allModules, io);
  const modules = result.split(',');

  assert.equal(modules.length, 2, 'should only have 2 required modules');
  assert.ok(modules.includes('core'));
  assert.ok(modules.includes('db-postgres'));
});

test('interactive-prompt: Y answer includes module', async () => {
  const io = mockIO(['Y', 'n', 'n', 'n']);
  const result = await promptModuleSelection(allModules, io);

  assert.ok(result.includes('auth-nextauth'), 'explicit Y should include module');
  assert.ok(!result.includes('billing-stripe'), 'n should exclude module');
});

test('interactive-prompt: close is called on io', async () => {
  let closed = false;
  const io: PromptIO = {
    ask: async () => 'n',
    close: () => { closed = true; },
  };

  await promptModuleSelection(allModules, io);
  assert.ok(closed, 'close should be called');
});
