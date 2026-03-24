import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, readFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { removeCommand } from './remove.js';

/** Create a minimal saas-factory project directory for testing. */
function scaffoldProject(
  dir: string,
  enabledModules: string[] = ['core', 'db-postgres', 'auth-nextauth', 'billing-stripe']
): void {
  const manifest = {
    version: '0.1.0',
    generatedAt: new Date().toISOString(),
    idea: 'Test SaaS',
    projectSlug: 'test-saas',
    projectName: 'Test Saas',
    enabledModules,
  };
  writeFileSync(join(dir, '.saas-factory.json'), JSON.stringify(manifest, null, 2));
  writeFileSync(
    join(dir, 'package.json'),
    JSON.stringify(
      {
        name: 'test-saas',
        dependencies: { stripe: '17.7.0', 'next-auth': '5.0.0' },
        devDependencies: {},
        scripts: {},
      },
      null,
      2
    )
  );
}

// Silence console output during tests and capture process.exit
function withSilentExit(fn: () => Promise<void>): Promise<{ exitCode: number | null; error: string }> {
  return new Promise(async (resolve) => {
    const origLog = console.log;
    const origError = console.error;
    const origExit = process.exit;
    let exitCode: number | null = null;
    let errorOutput = '';

    console.log = () => {};
    console.error = (...args: unknown[]) => {
      errorOutput += args.map(String).join(' ');
    };
    // @ts-expect-error - overriding process.exit for test
    process.exit = (code?: number) => {
      exitCode = code ?? 0;
    };

    try {
      await fn();
    } catch {
      // swallow
    } finally {
      console.log = origLog;
      console.error = origError;
      process.exit = origExit;
    }

    resolve({ exitCode, error: errorOutput });
  });
}

test('remove: errors on non-saas-factory project (no .saas-factory.json)', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'saas-factory-test-remove-'));
  try {
    const result = await withSilentExit(() => removeCommand('core', { dir }));
    assert.equal(result.exitCode, 1);
    assert.ok(result.error.includes('Not a saas-factory project'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('remove: errors on module not installed', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'saas-factory-test-remove-'));
  try {
    scaffoldProject(dir, ['core', 'db-postgres']);
    const result = await withSilentExit(() => removeCommand('landing', { dir }));
    assert.equal(result.exitCode, 1);
    assert.ok(result.error.includes('not installed'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('remove: errors when dependents exist (billing-stripe depends on auth-nextauth)', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'saas-factory-test-remove-'));
  try {
    scaffoldProject(dir, ['core', 'db-postgres', 'auth-nextauth', 'billing-stripe']);
    const result = await withSilentExit(() => removeCommand('auth-nextauth', { dir }));
    assert.equal(result.exitCode, 1);
    assert.ok(result.error.includes('billing-stripe'));
    assert.ok(result.error.includes('depend'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('remove: errors on required module without --force', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'saas-factory-test-remove-'));
  try {
    // db-postgres is required but has no dependents when only core+db-postgres are installed
    // (core doesn't depend on db-postgres, only the reverse)
    scaffoldProject(dir, ['core', 'db-postgres']);
    const result = await withSilentExit(() => removeCommand('db-postgres', { dir }));
    assert.equal(result.exitCode, 1);
    assert.ok(result.error.includes('required'));
    assert.ok(result.error.includes('--force'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('remove: succeeds removing required module with --force', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'saas-factory-test-remove-'));
  try {
    // Only core+db-postgres so db-postgres has no dependents other than itself
    scaffoldProject(dir, ['core', 'db-postgres']);
    const result = await withSilentExit(() => removeCommand('db-postgres', { dir, force: true }));
    // Should NOT exit with error
    assert.notEqual(result.exitCode, 1);
    const manifest = JSON.parse(readFileSync(join(dir, '.saas-factory.json'), 'utf-8'));
    assert.equal(manifest.enabledModules.includes('db-postgres'), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('remove: removes module, updates manifest and deletes files', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'saas-factory-test-remove-'));
  try {
    scaffoldProject(dir, ['core', 'db-postgres', 'auth-nextauth', 'billing-stripe']);
    // Create a fake file that billing-stripe templates would produce
    mkdirSync(join(dir, 'src', 'app', 'api', 'stripe'), { recursive: true });
    writeFileSync(join(dir, 'src', 'app', 'api', 'stripe', 'route.ts'), 'export {}');

    const result = await withSilentExit(() => removeCommand('billing-stripe', { dir }));
    assert.notEqual(result.exitCode, 1);

    const manifest = JSON.parse(readFileSync(join(dir, '.saas-factory.json'), 'utf-8'));
    assert.equal(manifest.enabledModules.includes('billing-stripe'), false);
    assert.ok(manifest.enabledModules.includes('core'));
    assert.ok(manifest.enabledModules.includes('auth-nextauth'));

    // Verify package.json had stripe dep removed
    const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf-8'));
    assert.equal(pkg.dependencies['stripe'], undefined);
    // next-auth should remain (used by auth-nextauth)
    assert.ok(pkg.dependencies['next-auth'] !== undefined);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('remove: --keep-files keeps generated files but updates manifest', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'saas-factory-test-remove-'));
  try {
    scaffoldProject(dir, ['core', 'db-postgres', 'landing']);
    // Create a file that landing would produce
    mkdirSync(join(dir, 'landing-page'), { recursive: true });
    writeFileSync(join(dir, 'landing-page', 'index.html'), '<html></html>');

    const result = await withSilentExit(() => removeCommand('landing', { dir, keepFiles: true }));
    assert.notEqual(result.exitCode, 1);

    const manifest = JSON.parse(readFileSync(join(dir, '.saas-factory.json'), 'utf-8'));
    assert.equal(manifest.enabledModules.includes('landing'), false);
    // Files should still exist
    assert.ok(existsSync(join(dir, 'landing-page', 'index.html')));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('remove: prunes empty parent directories after deleting module files', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'saas-factory-test-remove-'));
  try {
    scaffoldProject(dir, ['core', 'db-postgres', 'landing']);

    const heroPath = join(dir, 'src', 'components', 'landing', 'Hero.tsx');
    mkdirSync(join(dir, 'src', 'components', 'landing'), { recursive: true });
    writeFileSync(heroPath, 'export default function Hero() { return null; }');

    const result = await withSilentExit(() => removeCommand('landing', { dir }));
    assert.notEqual(result.exitCode, 1);

    assert.equal(existsSync(heroPath), false);
    assert.equal(existsSync(join(dir, 'src', 'components', 'landing')), false);
    assert.equal(existsSync(join(dir, 'src', 'components')), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
