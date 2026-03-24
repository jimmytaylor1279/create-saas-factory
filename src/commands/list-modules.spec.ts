import test from 'node:test';
import assert from 'node:assert/strict';
import { listModulesCommand } from './list-modules.js';

test('list-modules: --json outputs valid JSON array of module manifests', async () => {
  const logs: string[] = [];
  const origLog = console.log;
  console.log = (...args: unknown[]) => logs.push(args.map(String).join(' '));

  try {
    await listModulesCommand({ json: true });
    const output = logs.join('\n');
    const parsed = JSON.parse(output);
    assert.ok(Array.isArray(parsed));
    assert.ok(parsed.length >= 10);
    assert.ok(parsed.every((m: { name: string }) => typeof m.name === 'string'));
  } finally {
    console.log = origLog;
  }
});

test('list-modules: human-readable output lists module names', async () => {
  const logs: string[] = [];
  const origLog = console.log;
  console.log = (...args: unknown[]) => logs.push(args.map(String).join(' '));

  try {
    await listModulesCommand({});
    const output = logs.join('\n');
    assert.ok(output.includes('core'));
    assert.ok(output.includes('auth-nextauth'));
    assert.ok(output.includes('Available Modules'));
  } finally {
    console.log = origLog;
  }
});
