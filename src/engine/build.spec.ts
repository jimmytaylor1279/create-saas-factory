import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const projectRoot = join(__dirname, '..', '..');

const distExists = existsSync(join(projectRoot, 'dist', 'cli.js'));

test('build: dist/cli.js starts with shebang', { skip: !distExists && 'dist not built' }, () => {
  const firstLine = readFileSync(join(projectRoot, 'dist', 'cli.js'), 'utf-8').split('\n')[0];
  assert.equal(firstLine, '#!/usr/bin/env node');
});

test('build: dist/modules directories match src/modules', { skip: !distExists && 'dist not built' }, () => {
  const srcModules = readdirSync(join(projectRoot, 'src', 'modules'), { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();
  const distModules = readdirSync(join(projectRoot, 'dist', 'modules'), { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();
  assert.deepEqual(distModules, srcModules);
});

test('build: dist/versions.json is valid JSON with expected keys', { skip: !distExists && 'dist not built' }, () => {
  const versionsPath = join(projectRoot, 'dist', 'versions.json');
  assert.ok(existsSync(versionsPath), 'dist/versions.json should exist');
  const srcVersions = JSON.parse(readFileSync(join(projectRoot, 'src', 'engine', 'versions.json'), 'utf-8'));
  const distVersions = JSON.parse(readFileSync(versionsPath, 'utf-8'));
  assert.deepEqual(distVersions, srcVersions);
});

test('build: npm pack includes only dist, README, and LICENSE', { skip: !distExists && 'dist not built' }, () => {
  const output = execSync('npm pack --dry-run --json', {
    cwd: projectRoot,
    encoding: 'utf-8',
    timeout: 30000,
  });
  const parsed = JSON.parse(output);
  const files: { path: string }[] = parsed[0].files;
  for (const f of files) {
    const ok =
      f.path.startsWith('dist/') ||
      f.path === 'README.md' ||
      f.path === 'LICENSE' ||
      f.path === 'package.json';
    assert.ok(ok, `Unexpected file in npm pack: ${f.path}`);
  }
  // Ensure no src/ files
  const hasSrc = files.some((f) => f.path.startsWith('src/'));
  assert.ok(!hasSrc, 'npm pack should not include src/ files');
});

test('build: package.json version matches cli.ts .version() call', () => {
  const pkgJson = JSON.parse(readFileSync(join(projectRoot, 'package.json'), 'utf-8'));
  const cliSource = readFileSync(join(projectRoot, 'src', 'cli.ts'), 'utf-8');
  const match = cliSource.match(/\.version\(['"]([^'"]+)['"]\)/);
  assert.ok(match, 'cli.ts should have a .version() call');
  assert.equal(pkgJson.version, match[1], 'package.json version should match cli.ts .version()');
});

test('build: README documents core lifecycle commands', () => {
  const readmePath = join(projectRoot, 'README.md');
  assert.ok(existsSync(readmePath), 'README.md should exist');
  const readme = readFileSync(readmePath, 'utf-8');
  for (const command of ['generate', 'add <module>', 'remove <module>', 'env-check', 'test <dir>', 'upgrade']) {
    assert.ok(readme.includes(command), `README.md should document command: ${command}`);
  }
});
