# Ecosystem Integrations

zodmut is designed to work seamlessly with the Zod ecosystem. Use `toZod()` to get a standard Zod schema.

## Tested Libraries

| Library | Status | Notes |
|---------|--------|-------|
| @asteasolutions/zod-to-openapi | ✅ | Use `toZod()` or `toZodWithOpenAPI()` |
| @hono/zod-openapi | ✅ | Use `toZod()` in route definitions |
| @hono/zod-validator | ✅ | Use `toZod()` with `zValidator()` |
| @globalart/zod-to-proto | ✅ | Use `toZod()` for service definitions |
| drizzle-zod | ✅ | Use `fromZod()` to wrap Drizzle schemas |
| zod-validation-error | ✅ | Works with validation errors directly |
| React Hook Form | ✅ | Use `toZod()` with `zodResolver` |
| tRPC | ✅ | Use `toZod()` for input/output schemas |

## React Hook Form

```typescript
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';

const schema = zm.object({
  email: zm.string().email(),
  name: zm.string().min(1),
});

const { register, handleSubmit } = useForm({
  resolver: zodResolver(schema.toZod()),
});
```

## Hono

### With zod-validator

```typescript
import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';

const app = new Hono();

const CreateUserSchema = zm.object({
  name: zm.string(),
  email: zm.string().email(),
});

app.post('/users', zValidator('json', CreateUserSchema.toZod()), (c) => {
  const body = c.req.valid('json');
  return c.json({ success: true, data: body });
});
```

### With zod-openapi

```typescript
import { OpenAPIHono, createRoute } from '@hono/zod-openapi';

const app = new OpenAPIHono();

const UserSchema = zm.object({
  id: zm.string(),
  name: zm.string(),
});

const route = createRoute({
  method: 'get',
  path: '/users/{id}',
  responses: {
    200: {
      content: {
        'application/json': { schema: UserSchema.toZod() },
      },
      description: 'User found',
    },
  },
});

app.openapi(route, (c) => {
  return c.json({ id: '1', name: 'John' });
});
```

## drizzle-zod

Use `fromZod()` to wrap Drizzle-generated schemas:

```typescript
import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';
import { createInsertSchema, createSelectSchema } from 'drizzle-zod';

const users = sqliteTable('users', {
  id: integer('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull(),
});

// Wrap Drizzle schema with zodmut
const insertSchema = zm.fromZod(createInsertSchema(users));

// Now you can use zodmut features
const extendedSchema = insertSchema
  .mutable()
  .addField('confirmEmail', zm.string().email())
  .freeze();

// Add metadata
insertSchema
  .openapi('CreateUser')
  .setFieldOpenAPI('email', { format: 'email' });
```

## zod-validation-error

```typescript
import { fromZodError } from 'zod-validation-error';

const schema = zm.object({
  email: zm.string().email(),
  age: zm.number().positive(),
});

const result = schema.safeParse({ email: 'bad', age: -1 });

if (!result.success) {
  const error = fromZodError(result.error);
  console.log(error.message);
  // "Validation error: Invalid email at "email"; Number must be greater than 0 at "age""
}
```

## tRPC

```typescript
import { initTRPC } from '@trpc/server';

const t = initTRPC.create();

const CreateUserSchema = zm.object({
  name: zm.string(),
  email: zm.string().email(),
});

const appRouter = t.router({
  createUser: t.procedure
    .input(CreateUserSchema.toZod())
    .mutation(({ input }) => {
      return { id: '1', ...input };
    }),
});
```

## Zod v4 Compatibility

zodmut supports both Zod v3 and v4:

```typescript
// package.json: "zod": "^4.0.0"
import { z } from 'zod';
import { zodmut } from 'zodmut';

const zm = zodmut(z);
// Works the same way
```
