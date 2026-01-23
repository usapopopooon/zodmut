/**
 * Protocol Buffers metadata types and utilities for zodmut
 *
 * Compatible with zod-to-protobuf and @globalart/zod-to-proto
 *
 * Usage:
 * 1. Standalone protobuf generation:
 *    ```typescript
 *    const schema = zm.object({ ... })
 *      .setProtobuf({ packageName: 'user', messageName: 'User' })
 *      .setFieldProtobuf('email', { fieldNumber: 1 })
 *      .setFieldProtobuf('age', { fieldNumber: 2 });
 *
 *    const proto = schema.getProtobufSchema();
 *    // syntax = "proto3";
 *    // package user;
 *    // message User { ... }
 *    ```
 *
 * 2. With zod-to-protobuf:
 *    ```typescript
 *    import { zodToProtobuf } from 'zod-to-protobuf';
 *    const schema = zm.object({ ... });
 *    const proto = zodToProtobuf(schema.toZod(), { packageName: 'user' });
 *    ```
 */

/**
 * Protobuf metadata for a message schema
 */
export interface ProtobufSchemaMetadata {
  /** Package name (e.g., 'user.service') */
  packageName?: string;
  /** Message name (defaults to 'Message') */
  messageName?: string;
  /** Type prefix for nested messages */
  typePrefix?: string;
  /** Comment/documentation for the message */
  comment?: string;
  /** Import statements to include */
  imports?: string[];
  /** Additional options */
  options?: Record<string, string>;
}

/**
 * Protobuf metadata for a field
 */
export interface ProtobufFieldMetadata {
  /** Field number (required for stable protobuf serialization) */
  fieldNumber?: number;
  /** Override the inferred type (e.g., 'int32', 'fixed64', 'bytes') */
  type?: string;
  /** Mark as repeated (array) */
  repeated?: boolean;
  /** Mark as optional */
  optional?: boolean;
  /** Mark as deprecated */
  deprecated?: boolean;
  /** Comment/documentation for the field */
  comment?: string;
  /** Default value */
  default?: string;
  /** JSON name override */
  jsonName?: string;
}

/**
 * Protobuf scalar types
 */
type ProtobufScalarType =
  | 'double'
  | 'float'
  | 'int32'
  | 'int64'
  | 'uint32'
  | 'uint64'
  | 'sint32'
  | 'sint64'
  | 'fixed32'
  | 'fixed64'
  | 'sfixed32'
  | 'sfixed64'
  | 'bool'
  | 'string'
  | 'bytes';

/**
 * Type mapping from Zod types to Protobuf types
 */
const zodTypeToProtobufType: Record<string, ProtobufScalarType | string> = {
  ZodString: 'string',
  ZodNumber: 'double',
  ZodBigInt: 'int64',
  ZodBoolean: 'bool',
  ZodDate: 'google.protobuf.Timestamp',
  ZodNull: 'google.protobuf.NullValue',
  ZodUndefined: 'google.protobuf.NullValue',
  ZodAny: 'google.protobuf.Any',
  ZodUnknown: 'google.protobuf.Any',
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
 * Get the Zod type name from a schema
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function getTypeName(schema: any): string {
  const unwrapped = unwrapSchema(schema);

  let typeName: string | undefined;
  if (unwrapped._zod?.def?.typeName) {
    typeName = unwrapped._zod.def.typeName;
  } else if (unwrapped._def?.typeName) {
    typeName = unwrapped._def.typeName;
  } else if (unwrapped.constructor?.name) {
    typeName = unwrapped.constructor.name;
  }

  // Unwrap optional/nullable wrappers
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

  let typeName: string | undefined;
  if (unwrapped._zod?.def?.typeName) {
    typeName = unwrapped._zod.def.typeName;
  } else if (unwrapped._def?.typeName) {
    typeName = unwrapped._def.typeName;
  }

  if (typeName === 'ZodOptional') return true;
  if (typeName === 'ZodNullable') return true;

  const innerType = unwrapped._def?.innerType || unwrapped._zod?.def?.innerType;
  if (innerType) {
    return isOptional(innerType);
  }

  return false;
}

/**
 * Get the protobuf type for a field
 */
function getProtobufType(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  fieldSchema: any,
  fieldMeta?: ProtobufFieldMetadata,
  nestedMessages?: Map<string, string>,
  parentName?: string,
  fieldName?: string
): string {
  // Use explicit type override if provided
  if (fieldMeta?.type) {
    return fieldMeta.type;
  }

  const typeName = getTypeName(fieldSchema);

  // Handle arrays
  if (typeName === 'ZodArray') {
    const unwrapped = unwrapSchema(fieldSchema);
    const elementType =
      unwrapped._def?.type ||
      unwrapped._zod?.def?.type ||
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (fieldSchema as any).element;
    if (elementType) {
      const innerType = getProtobufType(
        elementType,
        undefined,
        nestedMessages,
        parentName,
        fieldName
      );
      return innerType; // Will be marked as repeated separately
    }
    return 'bytes';
  }

  // Handle nested objects
  if (typeName === 'ZodObject') {
    const nestedName =
      parentName && fieldName
        ? `${parentName}_${capitalize(fieldName)}`
        : fieldName
          ? capitalize(fieldName)
          : 'NestedMessage';

    if (nestedMessages) {
      const nestedProto = generateMessageFromShape(
        fieldSchema,
        nestedName,
        new Map(),
        nestedMessages
      );
      nestedMessages.set(nestedName, nestedProto);
    }

    return nestedName;
  }

  // Handle enums
  if (typeName === 'ZodEnum') {
    const unwrapped = unwrapSchema(fieldSchema);
    const values = unwrapped._def?.values || unwrapped._zod?.def?.values;
    if (values && Array.isArray(values)) {
      const enumName =
        parentName && fieldName
          ? `${parentName}_${capitalize(fieldName)}`
          : fieldName
            ? capitalize(fieldName)
            : 'Enum';

      if (nestedMessages) {
        const enumDef = generateEnumDefinition(enumName, values);
        nestedMessages.set(enumName, enumDef);
      }

      return enumName;
    }
    return 'string';
  }

  // Handle maps/records
  if (typeName === 'ZodRecord') {
    const unwrapped = unwrapSchema(fieldSchema);
    const keyType = unwrapped._def?.keyType || unwrapped._zod?.def?.keyType;
    const valueType = unwrapped._def?.valueType || unwrapped._zod?.def?.valueType;

    const keyProtoType = keyType ? getProtobufType(keyType) : 'string';
    const valueProtoType = valueType
      ? getProtobufType(valueType, undefined, nestedMessages, parentName, fieldName)
      : 'string';

    return `map<${keyProtoType}, ${valueProtoType}>`;
  }

  return zodTypeToProtobufType[typeName] || 'bytes';
}

/**
 * Capitalize first letter
 */
function capitalize(str: string): string {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

/**
 * Generate enum definition
 */
function generateEnumDefinition(name: string, values: string[]): string {
  const lines: string[] = [];
  lines.push(`enum ${name} {`);

  values.forEach((value, index) => {
    const enumValue = value.toUpperCase().replace(/[^A-Z0-9_]/g, '_');
    lines.push(`  ${enumValue} = ${index};`);
  });

  lines.push('}');
  return lines.join('\n');
}

/**
 * Generate message definition from shape
 */
function generateMessageFromShape(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  schema: any,
  messageName: string,
  fieldMeta: Map<string, ProtobufFieldMetadata>,
  nestedMessages: Map<string, string>
): string {
  const shape = schema.shape || getZodObjectShape(schema);
  if (!shape) {
    return `message ${messageName} {}`;
  }

  const lines: string[] = [];
  lines.push(`message ${messageName} {`);

  let fieldNumber = 1;
  for (const [key, fieldSchema] of Object.entries(shape)) {
    const meta = fieldMeta.get(key) || {};
    const currentFieldNumber = meta.fieldNumber || fieldNumber;

    // Generate comment if provided
    if (meta.comment) {
      lines.push(`  // ${meta.comment}`);
    }

    const protoType = getProtobufType(fieldSchema, meta, nestedMessages, messageName, key);
    const isArray = getTypeName(fieldSchema) === 'ZodArray' || meta.repeated;
    const isOpt = meta.optional ?? isOptional(fieldSchema);
    const isMap = protoType.startsWith('map<');

    // Build field options
    const fieldOptions: string[] = [];
    if (meta.deprecated) fieldOptions.push('deprecated = true');
    if (meta.jsonName) fieldOptions.push(`json_name = "${meta.jsonName}"`);
    if (meta.default) fieldOptions.push(`default = ${meta.default}`);

    const optionsStr = fieldOptions.length > 0 ? ` [${fieldOptions.join(', ')}]` : '';

    // Generate field
    if (isMap) {
      lines.push(`  ${protoType} ${key} = ${currentFieldNumber}${optionsStr};`);
    } else if (isArray) {
      lines.push(`  repeated ${protoType} ${key} = ${currentFieldNumber}${optionsStr};`);
    } else if (isOpt) {
      lines.push(`  optional ${protoType} ${key} = ${currentFieldNumber}${optionsStr};`);
    } else {
      lines.push(`  ${protoType} ${key} = ${currentFieldNumber}${optionsStr};`);
    }

    fieldNumber = currentFieldNumber + 1;
  }

  lines.push('}');
  return lines.join('\n');
}

/**
 * Convert a zodmut schema to Protocol Buffers definition
 */
export function toProtobufSchema(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  schema: any,
  fieldMeta?: Map<string, ProtobufFieldMetadata>,
  schemaMeta?: ProtobufSchemaMetadata
): string {
  const packageName = schemaMeta?.packageName || 'default';
  const messageName = schemaMeta?.messageName || 'Message';
  const typePrefix = schemaMeta?.typePrefix || '';

  const lines: string[] = [];

  // Syntax
  lines.push('syntax = "proto3";');
  lines.push('');

  // Package
  lines.push(`package ${packageName};`);
  lines.push('');

  // Imports
  const imports = new Set<string>(schemaMeta?.imports || []);

  // Check if we need well-known types
  const shape = schema.shape || getZodObjectShape(schema);
  if (shape) {
    for (const [, fieldSchema] of Object.entries(shape)) {
      const typeName = getTypeName(fieldSchema);
      if (typeName === 'ZodDate') {
        imports.add('google/protobuf/timestamp.proto');
      }
      if (typeName === 'ZodAny' || typeName === 'ZodUnknown') {
        imports.add('google/protobuf/any.proto');
      }
    }
  }

  if (imports.size > 0) {
    for (const imp of imports) {
      lines.push(`import "${imp}";`);
    }
    lines.push('');
  }

  // Options
  if (schemaMeta?.options) {
    for (const [key, value] of Object.entries(schemaMeta.options)) {
      lines.push(`option ${key} = "${value}";`);
    }
    lines.push('');
  }

  // Generate nested messages first
  const nestedMessages = new Map<string, string>();
  const fullMessageName = typePrefix ? `${typePrefix}${messageName}` : messageName;

  // Comment
  if (schemaMeta?.comment) {
    lines.push(`// ${schemaMeta.comment}`);
  }

  // Main message
  const mainMessage = generateMessageFromShape(
    schema,
    fullMessageName,
    fieldMeta || new Map(),
    nestedMessages
  );

  // Add nested messages
  for (const [, nestedDef] of nestedMessages) {
    lines.push(nestedDef);
    lines.push('');
  }

  // Add main message
  lines.push(mainMessage);

  return lines.join('\n');
}
