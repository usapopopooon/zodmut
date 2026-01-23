/**
 * OpenAPI metadata types and utilities for zodmut
 *
 * Compatible with @asteasolutions/zod-to-openapi
 *
 * Usage:
 * 1. With zod-to-openapi:
 *    ```typescript
 *    import { extendZodWithOpenApi } from '@asteasolutions/zod-to-openapi';
 *    extendZodWithOpenApi(z);
 *
 *    const schema = zm.object({ ... }).openapi('MySchema', { description: '...' });
 *    const zodSchema = schema.toZod(); // Has .openapi() metadata applied
 *    ```
 *
 * 2. Standalone (without zod-to-openapi):
 *    ```typescript
 *    const schema = zm.object({ ... })
 *      .setOpenAPI({ description: 'My schema' })
 *      .setFieldOpenAPI('email', { format: 'email', example: 'user@example.com' });
 *
 *    const openApiSpec = schema.getOpenAPISchema(); // Get OpenAPI JSON Schema
 *    ```
 */

/**
 * OpenAPI metadata for a schema
 */
export interface OpenAPISchemaMetadata {
  /** Reference name for components/schemas */
  refId?: string;
  /** Schema description */
  description?: string;
  /** Example value */
  example?: unknown;
  /** Multiple examples */
  examples?: unknown[];
  /** Whether the schema is deprecated */
  deprecated?: boolean;
  /** Default value */
  default?: unknown;
  /** Format hint (e.g., 'email', 'uri', 'uuid', 'date-time') */
  format?: string;
  /** Title for the schema */
  title?: string;
  /** Minimum value for numbers */
  minimum?: number;
  /** Maximum value for numbers */
  maximum?: number;
  /** Minimum length for strings */
  minLength?: number;
  /** Maximum length for strings */
  maxLength?: number;
  /** Pattern for strings */
  pattern?: string;
  /** Additional OpenAPI schema properties */
  [key: string]: unknown;
}

/**
 * OpenAPI metadata for a field
 */
export interface OpenAPIFieldMetadata extends OpenAPISchemaMetadata {
  /** Whether the field is required (overrides schema inference) */
  required?: boolean;
  /** Whether the field is nullable */
  nullable?: boolean;
  /** Whether the field is read-only */
  readOnly?: boolean;
  /** Whether the field is write-only */
  writeOnly?: boolean;
}

/**
 * Type mapping from Zod types to OpenAPI types
 */
const zodTypeToOpenAPIType: Record<string, { type?: string; format?: string }> = {
  ZodString: { type: 'string' },
  ZodNumber: { type: 'number' },
  ZodBigInt: { type: 'integer', format: 'int64' },
  ZodBoolean: { type: 'boolean' },
  ZodDate: { type: 'string', format: 'date-time' },
  ZodArray: { type: 'array' },
  ZodObject: { type: 'object' },
  ZodEnum: { type: 'string' },
  ZodNull: { type: 'null' },
  ZodUndefined: { type: 'undefined' },
  ZodAny: {},
  ZodUnknown: {},
};

/**
 * Get the underlying Zod schema from a potentially wrapped zodmut schema
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function unwrapSchema(schema: any): any {
  if (schema && typeof schema.toZod === 'function') {
    return schema.toZod();
  }
  return schema;
}

/**
 * Get the Zod type name from a schema, unwrapping optional/nullable wrappers
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function getTypeName(schema: any): string {
  // Unwrap zodmut wrappers first
  const unwrapped = unwrapSchema(schema);

  let typeName: string | undefined;
  if (unwrapped._zod?.def?.typeName) {
    typeName = unwrapped._zod.def.typeName;
  } else if (unwrapped._def?.typeName) {
    typeName = unwrapped._def.typeName;
  } else if (unwrapped.constructor?.name) {
    typeName = unwrapped.constructor.name;
  }

  // If it's an optional/nullable/default wrapper, get the inner type
  if (typeName === 'ZodOptional' || typeName === 'ZodNullable' || typeName === 'ZodDefault') {
    const innerType = unwrapped._def?.innerType || unwrapped._zod?.def?.innerType;
    if (innerType) {
      return getTypeName(innerType);
    }
  }

  return typeName || 'unknown';
}

/**
 * Get the shape from a ZodObject
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function getZodObjectShape(zodSchema: any): Record<string, any> | null {
  const unwrapped = unwrapSchema(zodSchema);
  if (unwrapped._zod?.def?.shape) {
    const shape = unwrapped._zod.def.shape;
    return typeof shape === 'function' ? shape() : shape;
  }
  if (unwrapped._def?.shape) {
    const shape = unwrapped._def.shape;
    return typeof shape === 'function' ? shape() : shape;
  }
  return null;
}

/**
 * Check if a Zod schema is optional
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function isOptional(schema: any): boolean {
  const unwrapped = unwrapSchema(schema);

  // Get raw type name without unwrapping optional wrappers
  let typeName: string | undefined;
  if (unwrapped._zod?.def?.typeName) {
    typeName = unwrapped._zod.def.typeName;
  } else if (unwrapped._def?.typeName) {
    typeName = unwrapped._def.typeName;
  } else if (unwrapped.constructor?.name) {
    typeName = unwrapped.constructor.name;
  }

  if (typeName === 'ZodOptional') return true;
  if (typeName === 'ZodDefault') return true;

  // Check inner type for wrapped schemas
  const innerType = unwrapped._def?.innerType || unwrapped._zod?.def?.innerType;
  if (innerType) {
    return isOptional(innerType);
  }

  return false;
}

/**
 * Convert a zodmut schema to OpenAPI JSON Schema format
 */
export function toOpenAPISchema(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  schema: any,
  fieldMeta?: Map<string, OpenAPIFieldMetadata>,
  schemaMeta?: OpenAPISchemaMetadata
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
): Record<string, any> {
  // Get the underlying Zod schema
  const zodSchema = schema.toZod ? schema.toZod() : schema;
  const shape = schema.shape || getZodObjectShape(zodSchema);

  if (!shape) {
    // Not an object schema, return basic type info
    const typeName = getTypeName(zodSchema);
    const typeInfo = zodTypeToOpenAPIType[typeName] || {};
    return { ...typeInfo, ...schemaMeta };
  }

  const properties: Record<string, unknown> = {};
  const required: string[] = [];

  for (const [key, fieldSchema] of Object.entries(shape)) {
    const fieldTypeName = getTypeName(fieldSchema);
    const baseType = zodTypeToOpenAPIType[fieldTypeName] || {};
    const fieldMetadata = fieldMeta?.get(key) || {};

    // Build field schema
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const fieldOpenAPI: Record<string, any> = { ...baseType };

    // Apply field metadata
    if (fieldMetadata.description) fieldOpenAPI.description = fieldMetadata.description;
    if (fieldMetadata.example !== undefined) fieldOpenAPI.example = fieldMetadata.example;
    if (fieldMetadata.format) fieldOpenAPI.format = fieldMetadata.format;
    if (fieldMetadata.default !== undefined) fieldOpenAPI.default = fieldMetadata.default;
    if (fieldMetadata.deprecated) fieldOpenAPI.deprecated = fieldMetadata.deprecated;
    if (fieldMetadata.readOnly) fieldOpenAPI.readOnly = fieldMetadata.readOnly;
    if (fieldMetadata.writeOnly) fieldOpenAPI.writeOnly = fieldMetadata.writeOnly;
    if (fieldMetadata.minimum !== undefined) fieldOpenAPI.minimum = fieldMetadata.minimum;
    if (fieldMetadata.maximum !== undefined) fieldOpenAPI.maximum = fieldMetadata.maximum;
    if (fieldMetadata.minLength !== undefined) fieldOpenAPI.minLength = fieldMetadata.minLength;
    if (fieldMetadata.maxLength !== undefined) fieldOpenAPI.maxLength = fieldMetadata.maxLength;
    if (fieldMetadata.pattern) fieldOpenAPI.pattern = fieldMetadata.pattern;

    // Handle nested objects
    if (fieldTypeName === 'ZodObject') {
      const nestedShape = getZodObjectShape(fieldSchema);
      if (nestedShape) {
        const nestedSchema = toOpenAPISchema(fieldSchema);
        Object.assign(fieldOpenAPI, nestedSchema);
      }
    }

    // Handle arrays
    if (fieldTypeName === 'ZodArray') {
      const unwrappedField = unwrapSchema(fieldSchema);
      const elementType =
        unwrappedField._def?.type ||
        unwrappedField._zod?.def?.type ||
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (fieldSchema as any).element;
      if (elementType) {
        const itemTypeName = getTypeName(elementType);
        const itemType = zodTypeToOpenAPIType[itemTypeName] || {};
        fieldOpenAPI.items = { ...itemType };
      }
    }

    // Handle enums
    if (fieldTypeName === 'ZodEnum') {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const values = (fieldSchema as any)._def?.values || (fieldSchema as any)._zod?.def?.values;
      if (values) {
        fieldOpenAPI.enum = values;
      }
    }

    properties[key] = fieldOpenAPI;

    // Determine if required
    const isFieldRequired = fieldMetadata.required ?? !isOptional(fieldSchema);
    if (isFieldRequired) {
      required.push(key);
    }
  }

  // Build final schema
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const result: Record<string, any> = {
    type: 'object',
    properties,
  };

  if (required.length > 0) {
    result.required = required;
  }

  // Apply schema-level metadata
  if (schemaMeta) {
    if (schemaMeta.description) result.description = schemaMeta.description;
    if (schemaMeta.title) result.title = schemaMeta.title;
    if (schemaMeta.example !== undefined) result.example = schemaMeta.example;
    if (schemaMeta.deprecated) result.deprecated = schemaMeta.deprecated;
  }

  return result;
}

/**
 * Apply OpenAPI metadata to a Zod schema that has been extended with zod-to-openapi
 */
export function applyOpenAPIToZod(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  zodSchema: any,
  metadata: OpenAPISchemaMetadata
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
): any {
  // Check if the schema has been extended with zod-to-openapi
  if (typeof zodSchema.openapi === 'function') {
    const { refId, ...rest } = metadata;
    if (refId) {
      return zodSchema.openapi(refId, rest);
    }
    return zodSchema.openapi(rest);
  }

  // If not extended, just return the schema as-is
  // The metadata will need to be accessed via getOpenAPISchema()
  return zodSchema;
}
