import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { runProjectValidation } from './test.js';

function makeValidProject(): string {
  const dir = mkdtempSync(join(tmpdir(), 'sf-test-'));

  mkdirSync(join(dir, 'prisma'), { recursive: true });
  mkdirSync(join(dir, 'src/app'), { recursive: true });

  writeFileSync(
    join(dir, '.saas-factory.json'),
    JSON.stringify({ enabledModules: ['core', 'db-postgres'] }, null, 2)
  );

  writeFileSync(
    join(dir, 'package.json'),
    JSON.stringify(
      {
        name: 'demo-app',
        dependencies: { next: '15.0.0' },
        scripts: { dev: 'next dev', build: 'next build' },
      },
      null,
      2
    )
  );

  writeFileSync(join(dir, 'tsconfig.json'), JSON.stringify({ compilerOptions: {} }, null, 2));
  writeFileSync(join(dir, 'next.config.ts'), 'export default {}\n');
  writeFileSync(join(dir, 'prisma/schema.prisma'), 'datasource db { provider = "postgresql" url = env("DATABASE_URL") }\n');
  writeFileSync(join(dir, 'src/app/layout.tsx'), 'export default function Layout({ children }: { children: React.ReactNode }) { return <html><body>{children}</body></html>; }\n');

  const env = [
    'DATABASE_URL=postgresql://localhost:5432/demo',
    'NEXTAUTH_SECRET=super-secret-value',
    'NEXTAUTH_URL=http://localhost:3000',
  ].join('\n');

  writeFileSync(join(dir, '.env.example'), env + '\n');
  writeFileSync(join(dir, '.env'), env + '\n');

  return dir;
}

test('runProjectValidation: passes for minimal valid core+db project', () => {
  const dir = makeValidProject();
  try {
    const report = runProjectValidation(dir, { verbose: false });
    assert.equal(report.failed, 0);
    assert.equal(report.total, 6);
    assert.deepEqual(report.enabledModules.sort(), ['core', 'db-postgres']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('runProjectValidation: fails when a critical file is missing', () => {
  const dir = makeValidProject();
  try {
    rmSync(join(dir, 'next.config.ts'));

    const report = runProjectValidation(dir, { verbose: false });
    assert.ok(report.failed > 0);

    const fileCheck = report.results.find((r) => r.name === 'File existence');
    assert.ok(fileCheck);
    assert.equal(fileCheck?.passed, false);
    assert.match(fileCheck?.message ?? '', /missing/i);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
