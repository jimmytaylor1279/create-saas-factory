import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, rmSync, existsSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { execSync } from 'child_process';
import { generate, generateFiles } from './generator.js';

function makeOutputDir(): string {
  return join(tmpdir(), `saas-factory-test-${Date.now()}-${Math.random().toString(36).slice(2)}`);
}

test('generateFiles: returns in-memory file set without writing output directory', async () => {
  const outputDir = makeOutputDir();
  try {
    const result = await generateFiles({
      idea: 'in-memory generation',
      noAi: true,
      skipInstall: true,
      skipGit: true,
      output: outputDir,
    });

    assert.ok(result.files.length > 0, 'should return generated files');
    assert.ok(result.files.some((f) => f.relativePath === 'package.json'), 'package.json should be in memory file set');
    assert.equal(existsSync(outputDir), false, 'generateFiles should not write to disk');
  } finally {
    rmSync(outputDir, { recursive: true, force: true });
  }
});

test('E2E: core file structure', async () => {
  const outputDir = makeOutputDir();
  try {
    const result = await generate({
      idea: 'pet grooming marketplace',
      noAi: true,
      skipInstall: true,
      skipGit: true,
      output: outputDir,
    });

    assert.ok(result.writtenFiles.includes('package.json'), 'package.json should exist');
    assert.ok(result.writtenFiles.includes('prisma/schema.prisma'), 'prisma/schema.prisma should exist');
    assert.ok(result.writtenFiles.includes('.saas-factory.json'), '.saas-factory.json should exist');

    const manifest = JSON.parse(readFileSync(join(outputDir, '.saas-factory.json'), 'utf-8'));
    assert.ok(manifest.enabledModules.includes('core'), 'enabledModules should include core');
    assert.ok(manifest.enabledModules.includes('db-postgres'), 'enabledModules should include db-postgres');

    const schema = readFileSync(join(outputDir, 'prisma/schema.prisma'), 'utf-8');
    assert.ok(schema.includes('model User'), 'prisma schema should have model User');
  } finally {
    rmSync(outputDir, { recursive: true, force: true });
  }
});

test('E2E: module selection excludes billing', async () => {
  const outputDir = makeOutputDir();
  try {
    const result = await generate({
      idea: 'pet grooming marketplace',
      noAi: true,
      skipInstall: true,
      skipGit: true,
      output: outputDir,
      modules: 'core,db-postgres,auth-nextauth',
    });

    const hasAuth = result.writtenFiles.some((f) => f.includes('auth'));
    assert.ok(hasAuth, 'auth files should be present');

    const hasBilling = result.writtenFiles.some((f) => f.includes('billing'));
    assert.ok(!hasBilling, 'billing files should be absent');
  } finally {
    rmSync(outputDir, { recursive: true, force: true });
  }
});

test('E2E: docker module produces docker files', async () => {
  const outputDir = makeOutputDir();
  try {
    const result = await generate({
      idea: 'pet grooming marketplace',
      noAi: true,
      skipInstall: true,
      skipGit: true,
      output: outputDir,
    });

    const hasDocker = result.writtenFiles.some(
      (f) => f.toLowerCase().includes('dockerfile') || f.toLowerCase().includes('docker-compose')
    );
    assert.ok(hasDocker, 'docker files should be present in default modules');
  } finally {
    rmSync(outputDir, { recursive: true, force: true });
  }
});

test('E2E: no broken Handlebars in output', async () => {
  const outputDir = makeOutputDir();
  try {
    const result = await generate({
      idea: 'pet grooming marketplace',
      noAi: true,
      skipInstall: true,
      skipGit: true,
      output: outputDir,
    });

    const helperPattern = /\{\{[#\/][a-zA-Z]/;
    const variablePattern = /\{\{[a-zA-Z]/;

    for (const relPath of result.writtenFiles) {
      if (relPath.endsWith('.hbs')) continue;
      const content = readFileSync(join(outputDir, relPath), 'utf-8');
      const hasHelper = helperPattern.test(content);
      const hasVariable = variablePattern.test(content);
      assert.ok(
        !hasHelper && !hasVariable,
        `Unresolved Handlebars found in ${relPath}`
      );
    }
  } finally {
    rmSync(outputDir, { recursive: true, force: true });
  }
});

test('E2E: smoke test with mocked AI domain models', async () => {
  const outputDir = join(tmpdir(), `saas-factory-ai-e2e-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const originalFetch = global.fetch;
  const originalKey = process.env.ANTHROPIC_API_KEY;

  // Set API key so AI generator activates
  process.env.ANTHROPIC_API_KEY = 'test-key-e2e';

  // Mock fetch to return complete valid AI response on first call
  global.fetch = (async () => ({
    ok: true,
    json: async () => ({
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            landing: {
              hero: {
                badge: 'New',
                headline: 'Book appointments instantly',
                subheadline: 'The easiest way to manage appointments',
                cta: 'Get Started',
                socialProof: 'Trusted by 500+ businesses',
              },
              features: [
                { name: 'Online Booking', description: 'Let clients book online 24/7', iconName: 'Calendar' },
                { name: 'Reminders', description: 'Automated email reminders', iconName: 'Bell' },
                { name: 'Analytics', description: 'Track your business metrics', iconName: 'BarChart3' },
              ],
              pricing: {
                plans: [
                  { name: 'Free', price: 0, interval: 'month', description: 'For individuals', features: ['5 appointments/mo'], featured: false, cta: 'Start Free' },
                  { name: 'Pro', price: 29, interval: 'month', description: 'For teams', features: ['Unlimited appointments', 'Analytics'], featured: true, cta: 'Go Pro' },
                  { name: 'Enterprise', price: 99, interval: 'month', description: 'For large orgs', features: ['Everything in Pro', 'Priority support'], featured: false, cta: 'Contact Us' },
                ],
              },
              cta: {
                headline: 'Ready to grow?',
                subheadline: 'Start managing appointments today',
                buttonText: 'Sign Up Free',
              },
            },
            readme: {
              description: 'An appointment scheduling SaaS',
              setupNotes: ['Run pnpm db:push', 'Set environment variables'],
              apiRouteDescriptions: [
                { route: '/api/appointments', method: 'GET', description: 'List appointments' },
                { route: '/api/services', method: 'GET', description: 'List services' },
              ],
            },
            domain: {
              models: [
                {
                  name: 'Appointment',
                  description: 'A scheduled appointment',
                  tableName: 'appointments',
                  fields: [
                    { name: 'title', type: 'String', optional: false, isUnique: false },
                    { name: 'startsAt', type: 'DateTime', optional: false, isUnique: false },
                    { name: 'duration', type: 'Int', optional: false, isUnique: false },
                    { name: 'notes', type: 'String', optional: true, isUnique: false },
                  ],
                },
                {
                  name: 'Service',
                  description: 'A bookable service',
                  tableName: 'services',
                  fields: [
                    { name: 'name', type: 'String', optional: false, isUnique: true },
                    { name: 'price', type: 'Float', optional: false, isUnique: false },
                    { name: 'durationMins', type: 'Int', optional: false, isUnique: false },
                  ],
                },
              ],
              routes: [
                { path: '/api/appointments', method: 'GET', description: 'List appointments', modelName: 'Appointment', operation: 'list' },
                { path: '/api/services', method: 'GET', description: 'List services', modelName: 'Service', operation: 'list' },
              ],
              seedData: [
                { modelName: 'Appointment', records: [{ title: 'Demo Appointment', duration: 30 }] },
                { modelName: 'Service', records: [{ name: 'Haircut', price: 25, durationMins: 45 }] },
              ],
            },
          }),
        },
      ],
    }),
  })) as unknown as typeof fetch;

  try {
    const result = await generate({
      idea: 'appointment scheduling app',
      skipInstall: true,
      skipGit: true,
      output: outputDir,
    });

    // Verify Prisma schema contains domain models
    const schema = readFileSync(join(outputDir, 'prisma/schema.prisma'), 'utf-8');
    assert.ok(schema.includes('model Appointment'), 'schema should contain Appointment model');
    assert.ok(schema.includes('model Service'), 'schema should contain Service model');
    assert.ok(schema.includes('User'), 'schema should still contain User model');
    // Check fields
    assert.ok(schema.includes('title'), 'Appointment should have title field');
    assert.ok(schema.includes('startsAt'), 'Appointment should have startsAt field');
    assert.ok(schema.includes('durationMins'), 'Service should have durationMins field');

    // Verify API routes generated
    assert.ok(
      result.writtenFiles.some((f) => f.includes('src/app/api/appointments/route.ts')),
      'appointments API route should exist'
    );
    assert.ok(
      result.writtenFiles.some((f) => f.includes('src/app/api/services/route.ts')),
      'services API route should exist'
    );

    // Verify seed data
    const seedPath = join(outputDir, 'prisma/seed.ts');
    assert.ok(existsSync(seedPath), 'seed.ts should exist');
    const seedContent = readFileSync(seedPath, 'utf-8');
    assert.ok(seedContent.includes('appointment'), 'seed should reference appointment');
    assert.ok(seedContent.includes('service'), 'seed should reference service');

    // Verify admin pages generated
    assert.ok(
      result.writtenFiles.some((f) => f.includes('src/app/(admin)/admin/appointments/page.tsx')),
      'admin appointments page should exist'
    );
    assert.ok(
      result.writtenFiles.some((f) => f.includes('src/app/(admin)/admin/services/page.tsx')),
      'admin services page should exist'
    );

    // Verify no broken Handlebars in any output file
    const helperPattern = /\{\{[#\/][a-zA-Z]/;
    const variablePattern = /\{\{[a-zA-Z]/;
    for (const relPath of result.writtenFiles) {
      if (relPath.endsWith('.hbs')) continue;
      const content = readFileSync(join(outputDir, relPath), 'utf-8');
      assert.ok(
        !helperPattern.test(content) && !variablePattern.test(content),
        `Unresolved Handlebars found in ${relPath}`
      );
    }
  } finally {
    global.fetch = originalFetch;
    if (originalKey !== undefined) {
      process.env.ANTHROPIC_API_KEY = originalKey;
    } else {
      delete process.env.ANTHROPIC_API_KEY;
    }
    rmSync(outputDir, { recursive: true, force: true });
  }
});

test('E2E: devops-ci preview.yml is generated', async () => {
  const outputDir = makeOutputDir();
  try {
    const result = await generate({
      idea: 'task management app',
      noAi: true,
      skipInstall: true,
      skipGit: true,
      output: outputDir,
    });

    assert.ok(
      result.writtenFiles.some((f) => f.includes('.github/workflows/preview.yml')),
      'preview.yml should be generated'
    );
  } finally {
    rmSync(outputDir, { recursive: true, force: true });
  }
});

test('E2E: health route contains checks array when db-postgres enabled', async () => {
  const outputDir = makeOutputDir();
  try {
    const result = await generate({
      idea: 'task management app',
      noAi: true,
      skipInstall: true,
      skipGit: true,
      output: outputDir,
    });

    const healthRoute = readFileSync(join(outputDir, 'src/app/api/health/route.ts'), 'utf-8');
    assert.ok(healthRoute.includes('checks'), 'health route should contain checks array');
    assert.ok(healthRoute.includes('$queryRaw'), 'health route should contain Prisma DB probe with db-postgres');
  } finally {
    rmSync(outputDir, { recursive: true, force: true });
  }
});

test('E2E: health route is generated as .ts not .hbs', async () => {
  const outputDir = makeOutputDir();
  try {
    const result = await generate({
      idea: 'task management app',
      noAi: true,
      skipInstall: true,
      skipGit: true,
      output: outputDir,
    });

    assert.ok(
      result.writtenFiles.includes('src/app/api/health/route.ts'),
      'health route should be generated as .ts'
    );
    assert.ok(
      !result.writtenFiles.includes('src/app/api/health/route.ts.hbs'),
      'health route should not be generated as .hbs'
    );
  } finally {
    rmSync(outputDir, { recursive: true, force: true });
  }
});

test('E2E: devops-ci Docker deploy section absent without devops-docker', async () => {
  const outputDir = makeOutputDir();
  try {
    const result = await generate({
      idea: 'task management app',
      noAi: true,
      skipInstall: true,
      skipGit: true,
      output: outputDir,
      modules: 'core,db-postgres,devops-ci',
    });

    const ciYml = readFileSync(join(outputDir, '.github/workflows/ci.yml'), 'utf-8');
    assert.ok(
      !ciYml.includes('Docker Build & Push'),
      'Docker deploy section should be absent without devops-docker module'
    );
  } finally {
    rmSync(outputDir, { recursive: true, force: true });
  }
});

test('E2E: README omits Docker prerequisite/quickstart when devops-docker is excluded', async () => {
  const outputDir = makeOutputDir();
  try {
    await generate({
      idea: 'task management app',
      noAi: true,
      skipInstall: true,
      skipGit: true,
      output: outputDir,
      modules: 'core,db-postgres,auth-nextauth',
    });

    const readme = readFileSync(join(outputDir, 'README.md'), 'utf-8');
    assert.ok(!readme.includes('[Docker](https://www.docker.com/) and Docker Compose'));
    assert.ok(!readme.includes('# 4. Start infrastructure (PostgreSQL + Redis)'));
    assert.ok(readme.includes('# 4. Start PostgreSQL and Redis (managed externally)'));
  } finally {
    rmSync(outputDir, { recursive: true, force: true });
  }
});

test('E2E: README includes Docker quickstart when devops-docker is enabled', async () => {
  const outputDir = makeOutputDir();
  try {
    await generate({
      idea: 'task management app',
      noAi: true,
      skipInstall: true,
      skipGit: true,
      output: outputDir,
      modules: 'core,db-postgres,devops-docker',
    });

    const readme = readFileSync(join(outputDir, 'README.md'), 'utf-8');
    assert.ok(readme.includes('[Docker](https://www.docker.com/) and Docker Compose'));
    assert.ok(readme.includes('docker compose up -d postgres redis'));
  } finally {
    rmSync(outputDir, { recursive: true, force: true });
  }
});

test('E2E: dry-run returns files without writing to disk', async () => {
  const outputDir = makeOutputDir();
  try {
    const result = await generate({
      idea: 'dry-run-test',
      noAi: true,
      skipInstall: true,
      skipGit: true,
      dryRun: true,
      output: outputDir,
    });

    assert.ok(result.writtenFiles.length > 0, 'dry-run should return file list');
    assert.ok(!existsSync(outputDir), 'dry-run should not create output directory');
  } finally {
    rmSync(outputDir, { recursive: true, force: true });
  }
});



test('E2E: generated project with core+db+auth (no billing/email) passes tsc --noEmit', { timeout: 180000 }, async () => {
  const outputDir = makeOutputDir();
  try {
    await generate({
      idea: 'auth-only-tsc-test',
      noAi: true,
      skipInstall: true,
      skipGit: true,
      output: outputDir,
      modules: 'core,db-postgres,auth-nextauth',
    });

    assert.ok(!existsSync(join(outputDir, 'src/app/api/billing')), 'billing routes should not exist');
    assert.ok(!existsSync(join(outputDir, 'src/emails')), 'email templates should not exist');

    try {
      execSync('pnpm install', { cwd: outputDir, stdio: 'pipe', timeout: 120000 });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      return test.skip(`pnpm install failed: ${msg.slice(0, 200)}`);
    }

    try {
      execSync('npx tsc --noEmit', { cwd: outputDir, stdio: 'pipe', timeout: 60000 });
    } catch (err: unknown) {
      const stdout = (err as { stdout?: Buffer })?.stdout?.toString() ?? '';
      const stderr = (err as { stderr?: Buffer })?.stderr?.toString() ?? '';
      assert.fail(`tsc failed for core+db+auth subset:
${stdout.slice(0, 1500)}
${stderr.slice(0, 500)}`);
    }
  } finally {
    rmSync(outputDir, { recursive: true, force: true });
  }
});

test('E2E: generated project with core+db+auth+billing (no email) passes tsc --noEmit', { timeout: 180000 }, async () => {
  const outputDir = makeOutputDir();
  try {
    await generate({
      idea: 'billing-no-email-tsc-test',
      noAi: true,
      skipInstall: true,
      skipGit: true,
      output: outputDir,
      modules: 'core,db-postgres,auth-nextauth,billing-stripe',
    });

    assert.ok(existsSync(join(outputDir, 'src/app/api/billing')), 'billing routes should exist');
    assert.ok(!existsSync(join(outputDir, 'src/emails')), 'email templates should not exist');

    try {
      execSync('pnpm install', { cwd: outputDir, stdio: 'pipe', timeout: 120000 });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      return test.skip(`pnpm install failed: ${msg.slice(0, 200)}`);
    }

    try {
      execSync('npx tsc --noEmit', { cwd: outputDir, stdio: 'pipe', timeout: 60000 });
    } catch (err: unknown) {
      const stdout = (err as { stdout?: Buffer })?.stdout?.toString() ?? '';
      const stderr = (err as { stderr?: Buffer })?.stderr?.toString() ?? '';
      assert.fail(`tsc failed for core+db+auth+billing subset:
${stdout.slice(0, 1500)}
${stderr.slice(0, 500)}`);
    }
  } finally {
    rmSync(outputDir, { recursive: true, force: true });
  }
});

test('E2E: generated project passes tsc --noEmit', { timeout: 180000 }, async () => {
  const outputDir = makeOutputDir();
  try {
    await generate({
      idea: 'type-check-test',
      noAi: true,
      skipInstall: true,
      skipGit: true,
      output: outputDir,
    });

    try {
      execSync('pnpm install', { cwd: outputDir, stdio: 'pipe', timeout: 120000 });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      return test.skip(`pnpm install failed: ${msg.slice(0, 200)}`);
    }

    try {
      execSync('npx tsc --noEmit', { cwd: outputDir, stdio: 'pipe', timeout: 60000 });
    } catch (err: unknown) {
      const stdout = (err as { stdout?: Buffer })?.stdout?.toString() ?? '';
      const stderr = (err as { stderr?: Buffer })?.stderr?.toString() ?? '';
      assert.fail(`tsc --noEmit failed:\n${stdout.slice(0, 1500)}\n${stderr.slice(0, 500)}`);
    }
  } finally {
    rmSync(outputDir, { recursive: true, force: true });
  }
});
