import { existsSync, readFileSync } from 'fs';
import { join } from 'path';

const PLACEHOLDER_PATTERNS = [
  'your-',
  'replace-me',
  'changeme',
  'example',
  'xxx',
];

const FORMAT_VALIDATORS: Record<string, RegExp> = {
  STRIPE_SECRET_KEY: /^sk_(test|live)_[A-Za-z0-9]+$/,
  STRIPE_WEBHOOK_SECRET: /^whsec_[A-Za-z0-9]+$/,
  STRIPE_PRICE_ID_STARTER: /^price_[A-Za-z0-9]+$/,
  STRIPE_PRICE_ID_PRO: /^price_[A-Za-z0-9]+$/,
  STRIPE_PRICE_ID_ENTERPRISE: /^price_[A-Za-z0-9]+$/,
  NEXTAUTH_URL: /^https?:\/\/.+/,
};

export function parseDotEnv(content: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const rawLine of content.split('\n')) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    const value = line.slice(eq + 1).trim().replace(/^['\"]|['\"]$/g, '');
    if (key) map.set(key, value);
  }
  return map;
}

export function requiredEnvKeys(enabledModules: Set<string>): string[] {
  const keys = ['DATABASE_URL', 'NEXTAUTH_SECRET', 'NEXTAUTH_URL'];

  if (enabledModules.has('billing-stripe')) {
    keys.push(
      'STRIPE_SECRET_KEY',
      'STRIPE_PUBLISHABLE_KEY',
      'STRIPE_WEBHOOK_SECRET',
      'STRIPE_PRICE_ID_STARTER',
      'STRIPE_PRICE_ID_PRO',
      'STRIPE_PRICE_ID_ENTERPRISE'
    );
  }

  if (enabledModules.has('email')) {
    keys.push('RESEND_API_KEY', 'RESEND_DOMAIN');
  }

  return keys;
}

export function isPlaceholderValue(value: string): boolean {
  if (!value) return true;
  const lower = value.toLowerCase();
  return PLACEHOLDER_PATTERNS.some((pattern) => lower.includes(pattern));
}

export function isInvalidFormat(key: string, value: string): boolean {
  if (!value) return true;
  if (key === 'DATABASE_URL') {
    return !value.includes('://');
  }
  const validator = FORMAT_VALIDATORS[key];
  if (!validator) return false;
  return !validator.test(value);
}

export function getEnvMapFromFile(filePath: string): Map<string, string> {
  if (!existsSync(filePath)) return new Map();
  return parseDotEnv(readFileSync(filePath, 'utf-8'));
}

export interface EnvReadinessResult {
  requiredKeys: string[];
  missingFromExample: string[];
  missingFromDotEnv: string[];
  placeholderInDotEnv: string[];
  invalidFormatInDotEnv: string[];
  hasDotEnv: boolean;
}

export interface EnvReadinessSummary {
  status: 'pass' | 'warn' | 'fail';
  issueCount: number;
  strictFailure: boolean;
  unresolvedStripeKeys: string[];
}

export function summarizeEnvReadiness(
  result: EnvReadinessResult,
  options: { strict?: boolean } = {}
): EnvReadinessSummary {
  if (result.missingFromExample.length > 0) {
    return {
      status: 'fail',
      issueCount: result.missingFromExample.length,
      strictFailure: true,
      unresolvedStripeKeys: [],
    };
  }

  if (!result.hasDotEnv) {
    return {
      status: options.strict ? 'fail' : 'warn',
      issueCount: 0,
      strictFailure: Boolean(options.strict),
      unresolvedStripeKeys: [],
    };
  }

  const issueCount = result.missingFromDotEnv.length + result.placeholderInDotEnv.length + result.invalidFormatInDotEnv.length;
  const stripeCritical = [
    'STRIPE_SECRET_KEY',
    'STRIPE_WEBHOOK_SECRET',
    'STRIPE_PRICE_ID_STARTER',
    'STRIPE_PRICE_ID_PRO',
    'STRIPE_PRICE_ID_ENTERPRISE',
  ];
  const unresolvedStripeKeys = stripeCritical.filter(
    (key) =>
      result.missingFromDotEnv.includes(key) ||
      result.placeholderInDotEnv.includes(key) ||
      result.invalidFormatInDotEnv.includes(key)
  );

  return {
    status: issueCount === 0 ? 'pass' : 'fail',
    issueCount,
    strictFailure: issueCount > 0,
    unresolvedStripeKeys,
  };
}

export function evaluateEnvReadiness(projectDir: string, enabledModules: Set<string>): EnvReadinessResult {
  const requiredKeys = requiredEnvKeys(enabledModules);
  const exampleMap = getEnvMapFromFile(join(projectDir, '.env.example'));
  const dotEnvPath = join(projectDir, '.env');
  const dotEnvMap = getEnvMapFromFile(dotEnvPath);

  const missingFromExample = requiredKeys.filter((k) => !exampleMap.has(k));
  const hasDotEnv = dotEnvMap.size > 0;
  const missingFromDotEnv = hasDotEnv ? requiredKeys.filter((k) => !dotEnvMap.has(k)) : [];
  const placeholderInDotEnv = hasDotEnv
    ? requiredKeys.filter((k) => {
        const value = dotEnvMap.get(k);
        return typeof value === 'string' && isPlaceholderValue(value);
      })
    : [];
  const invalidFormatInDotEnv = hasDotEnv
    ? requiredKeys.filter((k) => {
        const value = dotEnvMap.get(k);
        if (typeof value !== 'string') return false;
        if (isPlaceholderValue(value)) return false;
        return isInvalidFormat(k, value);
      })
    : [];

  return {
    requiredKeys,
    missingFromExample,
    missingFromDotEnv,
    placeholderInDotEnv,
    invalidFormatInDotEnv,
    hasDotEnv,
  };
}
