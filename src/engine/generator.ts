import { readFileSync, existsSync } from 'fs';
import { join } from 'path';
import { buildContext } from './context-builder.js';
import { registerHelpers, renderTemplate } from './template-engine.js';
import { resolveModules, walkDir } from './module-resolver.js';
import { mergeDependencyFragments, mergeEnvFragments } from './fragment-merger.js';
import { writeFiles } from './file-writer.js';
import { enrichContext } from './ai-enricher.js';
import { generateAIContent } from './ai-generator.js';
import { generatePrismaDSL, buildUserRelationFields } from './prisma-generator.js';
import { generateRouteFiles, filterRouteCollisions } from './route-generator.js';
import { generateSeedBlock } from './seed-generator.js';
import { generateAdminPages } from './admin-generator.js';
import { sanitizeDeep } from './sanitize.js';
import type {
  EnrichedGeneratorContext,
  GenerateOptions,
  GeneratedFile,
  GeneratorContext,
} from './types.js';

export interface GenerateResult {
  outputDir: string;
  writtenFiles: string[];
  context: EnrichedGeneratorContext;
}

export interface GenerateFilesResult {
  outputDir: string;
  files: GeneratedFile[];
  context: EnrichedGeneratorContext;
}

export async function generateFiles(options: GenerateOptions): Promise<GenerateFilesResult> {
  // 1. Build context
  const context = buildContext(options);

  // 2. Register Handlebars helpers
  registerHelpers();

  // 3. AI content generation with safe fallback
  const aiContent = options.noAi
    ? undefined
    : await generateAIContent(context, {
        apiKey: process.env.ANTHROPIC_API_KEY,
        model: options.aiModel,
      });

  // 4. Enrich context
  const enrichedContext = enrichContext(context, aiContent);

  // 5. Resolve modules
  const modules = resolveModules(enrichedContext.enabledModules);

  // 6. Collect all generated files
  const files: GeneratedFile[] = [];

  for (const mod of modules) {
    const templateFiles = walkDir(mod.templatesDir);

    for (const relPath of templateFiles) {
      const fullPath = join(mod.templatesDir, relPath);
      const rawContent = readFileSync(fullPath, 'utf-8');

      if (relPath.endsWith('.hbs')) {
        const rendered = renderTemplate(rawContent, enrichedContext);
        const outputPath = relPath.replace(/\.hbs$/, '');
        files.push({
          relativePath: outputPath,
          content: rendered,
          source: mod.manifest.name,
        });
      } else {
        files.push({
          relativePath: relPath,
          content: rawContent,
          source: mod.manifest.name,
        });
      }
    }
  }

  const domain = enrichedContext.ai?.domain;
  if (domain && domain.models.length > 0) {
    const sanitizedDomain = sanitizeDeep(domain);

    const prismaDSL = generatePrismaDSL(sanitizedDomain.models);
    if (prismaDSL) {
      const schemaIndex = files.findIndex((f) => f.relativePath === 'prisma/schema.prisma');
      if (schemaIndex !== -1) {
        files[schemaIndex].content += '\n' + prismaDSL;

        const relationFields = buildUserRelationFields(sanitizedDomain.models);
        if (relationFields) {
          files[schemaIndex].content = files[schemaIndex].content.replace(
            /^([ \t]*)@@map\("users"\)/m,
            (_match, indent: string) => `${relationFields}\n${indent}@@map("users")`
          );
        }
      }
    }

    const templatePaths = new Set(files.map((f) => f.relativePath));
    for (const model of sanitizedDomain.models) {
      const routeFiles = generateRouteFiles(model, enrichedContext);
      const filtered = filterRouteCollisions(routeFiles, templatePaths);
      for (const rf of filtered) {
        files.push(rf);
        templatePaths.add(rf.relativePath);
      }
    }

    const adminPages = generateAdminPages(sanitizedDomain.models, enrichedContext);
    for (const ap of adminPages) {
      if (!templatePaths.has(ap.relativePath)) {
        files.push(ap);
        templatePaths.add(ap.relativePath);
      }
    }

    if (
      enrichedContext.enabledModules.includes('auth-nextauth') &&
      sanitizedDomain.seedData &&
      sanitizedDomain.seedData.length > 0
    ) {
      const validModelNames = sanitizedDomain.models.map((m) => m.name);
      const seedBlock = generateSeedBlock(sanitizedDomain.seedData, validModelNames);
      if (seedBlock) {
        const seedIndex = files.findIndex((f) => f.relativePath === 'prisma/seed.ts');
        if (seedIndex !== -1) {
          const marker = '  console.log("✅ Seeding complete!");';
          if (files[seedIndex].content.includes(marker)) {
            files[seedIndex].content = files[seedIndex].content.replace(
              marker,
              `${seedBlock}\n${marker}`
            );
          } else {
            files[seedIndex].content = files[seedIndex].content.replace(
              /\n}\n\nmain\(\)/,
              `\n${seedBlock}\n}\n\nmain()`
            );
          }
        } else {
          files.push({
            relativePath: 'prisma/seed.ts',
            content: `import { PrismaClient } from "@prisma/client";\n\nconst prisma = new PrismaClient();\n\nasync function main() {\n${seedBlock}\n  console.log("✅ Seeding complete!");\n}\n\nmain()\n  .catch((e) => {\n    console.error(e);\n    process.exit(1);\n  })\n  .finally(async () => {\n    await prisma.$disconnect();\n  });\n`,
            source: 'ai-domain',
          });
        }
      }
    }
  }

  const depFragments = mergeDependencyFragments(modules, enrichedContext);
  const pkgJsonIndex = files.findIndex((f) => f.relativePath === 'package.json');

  if (pkgJsonIndex !== -1) {
    const pkgJson = JSON.parse(files[pkgJsonIndex].content);
    pkgJson.dependencies = {
      ...pkgJson.dependencies,
      ...depFragments.dependencies,
    };
    pkgJson.devDependencies = {
      ...pkgJson.devDependencies,
      ...depFragments.devDependencies,
    };
    pkgJson.scripts = {
      ...pkgJson.scripts,
      ...depFragments.scripts,
    };

    pkgJson.dependencies = sortObject(pkgJson.dependencies);
    pkgJson.devDependencies = sortObject(pkgJson.devDependencies);

    files[pkgJsonIndex].content = JSON.stringify(pkgJson, null, 2) + '\n';
  }

  const envContent = mergeEnvFragments(modules);
  if (envContent.trim()) {
    files.push({
      relativePath: '.env.example',
      content: envContent,
      source: 'fragment-merger',
    });
  }

  files.push({
    relativePath: '.saas-factory.json',
    content:
      JSON.stringify(
        {
          version: '0.1.0',
          generatedAt: context.timestamps.generated,
          idea: context.projectDescription,
          projectSlug: context.projectSlug,
          projectName: context.projectName,
          enabledModules: enrichedContext.enabledModules,
        },
        null,
        2
      ) + '\n',
    source: 'generator',
  });

  const outputDir = options.output || join(process.cwd(), enrichedContext.projectSlug);

  return {
    outputDir,
    files,
    context: enrichedContext,
  };
}

export async function generate(options: GenerateOptions): Promise<GenerateResult> {
  const generated = await generateFiles(options);
  const { writtenFiles } = writeFiles(generated.files, generated.outputDir, options.dryRun);

  return {
    outputDir: generated.outputDir,
    writtenFiles,
    context: generated.context,
  };
}

function sortObject(obj: Record<string, string>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(obj).sort(([a], [b]) => a.localeCompare(b))
  );
}
