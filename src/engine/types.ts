import type { DomainSpec } from './ai-types.js';

export interface GeneratorContext {
  projectSlug: string;
  projectName: string;
  projectDescription: string;
  enabledModules: string[];
  versions: Record<string, string>;
  year: number;
  timestamps: { generated: string };
}

export interface AIGeneratedContent {
  domain?: DomainSpec;
  landing: {
    hero: {
      badge: string;
      headline: string;
      subheadline: string;
      cta: string;
      socialProof: string;
    };
    features: Array<{
      name: string;
      description: string;
      iconName: string;
    }>;
    pricing: {
      plans: Array<{
        name: string;
        price: number;
        interval: 'month' | 'year';
        description: string;
        features: string[];
        featured: boolean;
        cta: string;
      }>;
    };
    cta: {
      headline: string;
      subheadline: string;
      buttonText: string;
    };
  };
  readme: {
    description: string;
    setupNotes: string[];
    apiRouteDescriptions: Array<{
      route: string;
      method: string;
      description: string;
    }>;
  };
}

export interface EnrichedGeneratorContext extends GeneratorContext {
  ai: AIGeneratedContent;
}

export interface ModuleManifest {
  name: string;
  description: string;
  category: string;
  order: number;
  dependencies: string[];
}

export interface GenerateOptions {
  idea: string;
  name?: string;
  output?: string;
  modules?: string;
  excludeModules?: string;
  skipInstall?: boolean;
  skipGit?: boolean;
  dryRun?: boolean;
  verbose?: boolean;
  noAi?: boolean;
  aiModel?: string;
  interactive?: boolean;
  config?: string;
}

export interface ProjectManifest {
  version: string;
  generatedAt: string;
  idea: string;
  projectSlug: string;
  projectName: string;
  enabledModules: string[];
}

export interface AddOptions {
  dir?: string;
  force?: boolean;
  withDeps?: boolean;
  verbose?: boolean;
}

export interface RemoveOptions {
  dir?: string;
  force?: boolean;
  keepFiles?: boolean;
  verbose?: boolean;
}

export interface UpgradeOptions {
  dir?: string;
  force?: boolean;
  prune?: boolean;
  dryRun?: boolean;
  verbose?: boolean;
  json?: boolean;
}

export interface ModuleDefinition {
  manifest: ModuleManifest;
  templatesDir: string;
  fragmentsDir: string | null;
}

export interface GeneratedFile {
  relativePath: string;
  content: string;
  source: string; // module name
}
