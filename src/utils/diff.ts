import type { z as ZodNamespace } from 'zod';

/**
 * Schema difference types
 */
export type SchemaDiffType = 'added' | 'removed' | 'changed' | 'unchanged';

/**
 * A single field difference
 */
export interface FieldDiff {
  field: string;
  type: SchemaDiffType;
  oldType?: string;
  newType?: string;
  path: string[];
}

/**
 * Schema diff result
 */
export interface SchemaDiff {
  fields: FieldDiff[];
  added: string[];
  removed: string[];
  changed: string[];
  unchanged: string[];
  hasChanges: boolean;
}

/**
 * Get the Zod type name from a schema
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function getTypeName(schema: any): string {
  // Zod v4
  if (schema._zod?.def?.typeName) {
    return schema._zod.def.typeName;
  }
  // Zod v3
  if (schema._def?.typeName) {
    return schema._def.typeName;
  }
  // Handle wrapped schemas
  if (schema._zod) {
    return getTypeName(schema._zod);
  }
  // Constructor name fallback
  if (schema.constructor?.name) {
    return schema.constructor.name;
  }
  return 'unknown';
}

/**
 * Get the shape from a ZodObject, compatible with both Zod v3 and v4.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function getZodObjectShape(zodSchema: any): ZodNamespace.ZodRawShape | null {
  // Zod v4: _zod.def.shape()
  if (zodSchema._zod?.def?.shape) {
    const shape = zodSchema._zod.def.shape;
    return typeof shape === 'function' ? shape() : shape;
  }
  // Zod v3: _def.shape()
  if (zodSchema._def?.shape) {
    const shape = zodSchema._def.shape;
    return typeof shape === 'function' ? shape() : shape;
  }
  return null;
}

/**
 * Check if two schemas have the same type structure
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function schemasEqual(a: any, b: any): boolean {
  const typeA = getTypeName(a);
  const typeB = getTypeName(b);

  if (typeA !== typeB) {
    return false;
  }

  // For objects, compare shapes recursively
  if (typeA === 'ZodObject') {
    const shapeA = getZodObjectShape(a);
    const shapeB = getZodObjectShape(b);

    if (!shapeA || !shapeB) {
      return false;
    }

    const keysA = Object.keys(shapeA);
    const keysB = Object.keys(shapeB);

    if (keysA.length !== keysB.length) {
      return false;
    }

    for (const key of keysA) {
      if (!(key in shapeB)) {
        return false;
      }
      if (!schemasEqual(shapeA[key], shapeB[key])) {
        return false;
      }
    }

    return true;
  }

  // For arrays, compare element types
  if (typeA === 'ZodArray') {
    const elementA = a._def?.type || a._zod?.def?.type || a.element;
    const elementB = b._def?.type || b._zod?.def?.type || b.element;
    return schemasEqual(elementA, elementB);
  }

  // For primitives, type name match is sufficient
  return true;
}

/**
 * Compare two object schemas and return the differences.
 *
 * @param oldSchema - The original schema (or schema-like object with shape property)
 * @param newSchema - The new schema (or schema-like object with shape property)
 * @returns A SchemaDiff object describing the differences
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function diffSchemas(oldSchema: any, newSchema: any): SchemaDiff {
  const oldShape = oldSchema.shape || getZodObjectShape(oldSchema) || {};
  const newShape = newSchema.shape || getZodObjectShape(newSchema) || {};

  const oldKeys = new Set(Object.keys(oldShape));
  const newKeys = new Set(Object.keys(newShape));

  const fields: FieldDiff[] = [];
  const added: string[] = [];
  const removed: string[] = [];
  const changed: string[] = [];
  const unchanged: string[] = [];

  // Check for added fields
  for (const key of newKeys) {
    if (!oldKeys.has(key)) {
      added.push(key);
      fields.push({
        field: key,
        type: 'added',
        newType: getTypeName(newShape[key]),
        path: [key],
      });
    }
  }

  // Check for removed fields
  for (const key of oldKeys) {
    if (!newKeys.has(key)) {
      removed.push(key);
      fields.push({
        field: key,
        type: 'removed',
        oldType: getTypeName(oldShape[key]),
        path: [key],
      });
    }
  }

  // Check for changed fields
  for (const key of oldKeys) {
    if (newKeys.has(key)) {
      const oldField = oldShape[key];
      const newField = newShape[key];

      if (schemasEqual(oldField, newField)) {
        unchanged.push(key);
        fields.push({
          field: key,
          type: 'unchanged',
          oldType: getTypeName(oldField),
          newType: getTypeName(newField),
          path: [key],
        });
      } else {
        changed.push(key);
        fields.push({
          field: key,
          type: 'changed',
          oldType: getTypeName(oldField),
          newType: getTypeName(newField),
          path: [key],
        });
      }
    }
  }

  return {
    fields,
    added,
    removed,
    changed,
    unchanged,
    hasChanges: added.length > 0 || removed.length > 0 || changed.length > 0,
  };
}

/**
 * Compare two schemas deeply, including nested objects.
 *
 * @param oldSchema - The original schema
 * @param newSchema - The new schema
 * @param path - Current path (for recursive calls)
 * @returns A SchemaDiff object describing all differences including nested ones
 */
export function diffSchemasDeep(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  oldSchema: any,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  newSchema: any,
  path: string[] = []
): SchemaDiff {
  const oldShape = oldSchema.shape || getZodObjectShape(oldSchema) || {};
  const newShape = newSchema.shape || getZodObjectShape(newSchema) || {};

  const oldKeys = new Set(Object.keys(oldShape));
  const newKeys = new Set(Object.keys(newShape));

  const fields: FieldDiff[] = [];
  const added: string[] = [];
  const removed: string[] = [];
  const changed: string[] = [];
  const unchanged: string[] = [];

  // Check for added fields
  for (const key of newKeys) {
    if (!oldKeys.has(key)) {
      const fullPath = [...path, key].join('.');
      added.push(fullPath);
      fields.push({
        field: key,
        type: 'added',
        newType: getTypeName(newShape[key]),
        path: [...path, key],
      });
    }
  }

  // Check for removed fields
  for (const key of oldKeys) {
    if (!newKeys.has(key)) {
      const fullPath = [...path, key].join('.');
      removed.push(fullPath);
      fields.push({
        field: key,
        type: 'removed',
        oldType: getTypeName(oldShape[key]),
        path: [...path, key],
      });
    }
  }

  // Check for changed/unchanged fields
  for (const key of oldKeys) {
    if (newKeys.has(key)) {
      const oldField = oldShape[key];
      const newField = newShape[key];
      const currentPath = [...path, key];
      const fullPath = currentPath.join('.');

      const oldType = getTypeName(oldField);
      const newType = getTypeName(newField);

      // If both are objects, recurse
      if (oldType === 'ZodObject' && newType === 'ZodObject') {
        const nestedDiff = diffSchemasDeep(oldField, newField, currentPath);

        fields.push(...nestedDiff.fields);
        added.push(...nestedDiff.added);
        removed.push(...nestedDiff.removed);
        changed.push(...nestedDiff.changed);
        unchanged.push(...nestedDiff.unchanged);
      } else if (schemasEqual(oldField, newField)) {
        unchanged.push(fullPath);
        fields.push({
          field: key,
          type: 'unchanged',
          oldType,
          newType,
          path: currentPath,
        });
      } else {
        changed.push(fullPath);
        fields.push({
          field: key,
          type: 'changed',
          oldType,
          newType,
          path: currentPath,
        });
      }
    }
  }

  return {
    fields,
    added,
    removed,
    changed,
    unchanged,
    hasChanges: added.length > 0 || removed.length > 0 || changed.length > 0,
  };
}
