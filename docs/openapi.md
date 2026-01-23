# OpenAPI Support

zodmut provides built-in OpenAPI metadata and schema generation.

## Basic Usage

```typescript
import { z } from 'zod';
import { zodmut } from 'zodmut';

const zm = zodmut(z);

const UserSchema = zm
  .object({
    id: zm.string(),
    email: zm.string(),
    age: zm.number().optional(),
  })
  .openapi('User', { description: 'A user object' })
  .setFieldOpenAPI('email', { format: 'email', example: 'user@example.com' })
  .setFieldOpenAPI('age', { minimum: 0, maximum: 150 });
```

## Schema-Level Metadata

```typescript
schema.openapi('SchemaName', {
  description: 'Schema description',
  deprecated: false,
  // Any OpenAPI schema properties
});

// Or just set refId
schema.openapi('SchemaName');

// Get metadata
schema.getOpenAPIMeta(); // { refId: 'SchemaName', description: '...' }
```

## Field-Level Metadata

```typescript
schema.setFieldOpenAPI('fieldName', {
  format: 'email',
  example: 'user@example.com',
  description: 'User email address',
  deprecated: false,
});

schema.getFieldOpenAPI('fieldName'); // { format: 'email', ... }
```

## Generate OpenAPI Schema

```typescript
const openAPISchema = schema.getOpenAPISchema();
// {
//   type: 'object',
//   properties: {
//     email: { type: 'string', format: 'email' },
//     age: { type: 'number', minimum: 0 }
//   },
//   required: ['email']
// }
```

## Integration with @asteasolutions/zod-to-openapi

```typescript
import { extendZodWithOpenApi, OpenAPIRegistry } from '@asteasolutions/zod-to-openapi';

extendZodWithOpenApi(z);

const registry = new OpenAPIRegistry();
registry.register('User', UserSchema.toZod());
```

## Integration with @hono/zod-openapi

```typescript
import { OpenAPIHono, createRoute } from '@hono/zod-openapi';

const route = createRoute({
  method: 'get',
  path: '/users/{id}',
  responses: {
    200: {
      content: {
        'application/json': {
          schema: UserSchema.toZod(),
        },
      },
      description: 'User found',
    },
  },
});
```

## Metadata Preservation

OpenAPI metadata is preserved through schema operations:

```typescript
const FullSchema = zm
  .object({
    id: zm.string(),
    email: zm.string(),
    password: zm.string(),
  })
  .setFieldOpenAPI('email', { format: 'email' })
  .setFieldOpenAPI('id', { format: 'uuid' });

// Metadata is preserved when picking
const PublicSchema = FullSchema.pick(['id', 'email']);
PublicSchema.getFieldOpenAPI('email'); // { format: 'email' }

// Metadata is removed when omitting
const SafeSchema = FullSchema.omit(['password']);
```
