import {
  ALLOWED_FIELD_TYPES,
  RESERVED_MODEL_NAMES,
  type PrismaModelSpec,
} from './ai-types.js';

/**
 * Convert an array of PrismaModelSpec into Prisma DSL text.
 * Auto-adds id, userId + User relation, createdAt, updatedAt, @@map.
 * Filters reserved model names, disallowed field types, and cross-model references.
 */
export function generatePrismaDSL(models: PrismaModelSpec[]): string {
  const modelNames = new Set(models.map((m) => m.name));

  const validModels = models
    .filter((m) => !RESERVED_MODEL_NAMES.has(m.name))
    .map((m) => ({
      ...m,
      fields: m.fields.filter(
        (f) => ALLOWED_FIELD_TYPES.has(f.type) && !modelNames.has(f.type)
      ),
    }))
    .filter((m) => m.fields.length > 0);

  if (validModels.length === 0) {
    return '';
  }

  const blocks: string[] = [];

  for (const model of validModels) {
    const tableName = model.tableName || model.name.toLowerCase() + 's';
    const lines: string[] = [];

    lines.push(`model ${model.name} {`);
    lines.push(`  id        String   @id @default(cuid())`);
    lines.push(`  userId    String`);
    lines.push(`  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)`);

    for (const field of model.fields) {
      const parts: string[] = [`  ${field.name}`];
      parts.push(field.type + (field.optional ? '?' : ''));

      if (field.isUnique) {
        parts.push('@unique');
      }
      if (field.defaultValue) {
        parts.push(`@default(${field.defaultValue})`);
      }

      lines.push(parts.join('  '));
    }

    lines.push(`  createdAt DateTime @default(now())`);
    lines.push(`  updatedAt DateTime @updatedAt`);
    lines.push('');
    lines.push(`  @@map("${tableName}")`);
    lines.push('}');

    blocks.push(lines.join('\n'));
  }

  return blocks.join('\n\n') + '\n';
}

/**
 * Generate relation array fields for the User model.
 * For each model with belongsToUser (all generated models have userId),
 * produce: `  fieldName  ModelName[]`
 * Deduplicates on tableName.
 */
export function buildUserRelationFields(models: PrismaModelSpec[]): string {
  const validModels = models.filter(
    (m) => !RESERVED_MODEL_NAMES.has(m.name)
  );

  // Deduplicate on tableName
  const seen = new Set<string>();
  const deduped: PrismaModelSpec[] = [];
  for (const m of validModels) {
    const table = m.tableName || m.name.toLowerCase() + 's';
    if (!seen.has(table)) {
      seen.add(table);
      deduped.push(m);
    }
  }

  if (deduped.length === 0) {
    return '';
  }

  const lines: string[] = [];
  for (const m of deduped) {
    // camelCase plural field name
    const fieldName = m.name.charAt(0).toLowerCase() + m.name.slice(1) + 's';
    lines.push(`  ${fieldName}  ${m.name}[]`);
  }

  return lines.join('\n') + '\n';
}
