import type { GeneratorContext } from './types.js';

export interface OnboardingStep {
  label: string;
  command?: string;
}

/**
 * Build module-aware ordered onboarding steps for post-generation output.
 */
export function buildOnboardingSteps(ctx: GeneratorContext): OnboardingStep[] {
  const steps: OnboardingStep[] = [];

  // Always present: navigate to project
  steps.push({ label: 'Navigate to project', command: `cd ${ctx.projectSlug}` });

  // Install deps (always shown — user may have used --skip-install)
  steps.push({ label: 'Install dependencies', command: 'pnpm install' });

  // Copy env
  steps.push({ label: 'Copy environment file', command: 'cp .env.example .env' });

  // Edit env
  steps.push({ label: 'Edit .env with your API keys' });

  // Auth-specific: generate secret
  if (ctx.enabledModules.includes('auth-nextauth')) {
    steps.push({
      label: 'Generate NEXTAUTH_SECRET',
      command: 'openssl rand -base64 32',
    });
  }

  // Stripe-specific
  if (ctx.enabledModules.includes('billing-stripe')) {
    steps.push({
      label: 'Start Stripe CLI for webhook forwarding',
      command: 'stripe listen --forward-to localhost:3000/api/billing/webhook',
    });
  }

  // Docker-specific
  if (ctx.enabledModules.includes('devops-docker')) {
    steps.push({
      label: 'Start PostgreSQL with Docker',
      command: 'docker compose up -d',
    });
  }

  // DB setup (always present since db-postgres is required)
  steps.push({ label: 'Push database schema', command: 'pnpm db:push' });
  steps.push({ label: 'Seed database', command: 'pnpm db:seed' });

  // Start dev server (always last)
  steps.push({ label: 'Start development server', command: 'pnpm dev' });

  return steps;
}
