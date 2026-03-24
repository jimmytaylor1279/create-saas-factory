// Engine functions
export { generateFiles, generate } from "./engine/generator.js";
export type { GenerateResult, GenerateFilesResult } from "./engine/generator.js";
export { buildContext } from "./engine/context-builder.js";
export { enrichContext } from "./engine/ai-enricher.js";
export { resolveModuleSelection, getAllModules, REQUIRED_MODULES } from "./engine/module-resolver.js";

// Types
export type {
  GenerateOptions,
  GeneratorContext,
  EnrichedGeneratorContext,
  GeneratedFile,
  ModuleManifest,
  ModuleDefinition,
  ProjectManifest,
  AddOptions,
  RemoveOptions,
  UpgradeOptions,
  AIGeneratedContent,
} from "./engine/types.js";
