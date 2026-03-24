import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { mergeGenerateOptions } from './generate.js';

test('mergeGenerateOptions returns original options when config is not set', () => {
  const input = { idea: 'test idea', skipGit: true };
  const merged = mergeGenerateOptions(input);

  assert.deepEqual(merged, input);
});

test('mergeGenerateOptions loads config defaults and lets CLI flags override', () => {
  const dir = mkdtempSync(join(tmpdir(), 'saas-factory-config-'));
  const configPath = join(dir, 'saas-factory.config.json');

  try {
    writeFileSync(
      configPath,
      JSON.stringify(
        {
          idea: 'config idea',
          modules: ['core', 'db-postgres', 'email'],
          excludeModules: ['testing'],
          skipInstall: true,
        },
        null,
        2
      )
    );

    const merged = mergeGenerateOptions({
      config: configPath,
      idea: 'cli idea',
      skipInstall: false,
    });

    assert.equal(merged.idea, 'cli idea');
    assert.equal(merged.modules, 'core,db-postgres,email');
    assert.equal(merged.excludeModules, 'testing');
    assert.equal(merged.skipInstall, false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
