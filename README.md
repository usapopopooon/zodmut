# zodmut

Mutable Pipeline extension for [zod](https://zod.dev/) - runtime-adaptive validation.

[![npm version](https://img.shields.io/npm/v/zodmut.svg)](https://www.npmjs.com/package/zodmut)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

## Why zodmut?

zod is great for static validation. But what if your rules need to change at runtime?

- Multi-tenant apps with tenant-specific rules
- Form builders where users define fields
- Feature flags that modify validation
- Permission-based validation rules
- Wizard / multi-step forms

zodmut adds **mutable operations** to zod schemas—add, remove, and update fields dynamically.

For more background on the Mutable Pipeline Pattern, see: [Mutable Pipeline Pattern: Revisiting My Thoughts on Dynamic Pipelines](https://dev.to/usapopopooon/mutable-pipeline-pattern-revisiting-my-thoughts-on-dynamic-pipelines-25op)

## Installation

```bash
npm install zodmut zod
```

## Quick Start

```typescript
import { z } from 'zod';
import { zodmut } from 'zodmut';

const zm = zodmut(z);

// Define schema (same as zod)
const schema = zm.object({
  email: zm.string().email(),
  name: zm.string().min(1),
});

// Make it mutable
const mutable = schema.mutable();

// Add fields dynamically
mutable.addField('company', zm.string().min(1));

// Remove fields
mutable.removeField('name');

// Update existing fields
mutable.updateField('email', zm.string().email().max(255));

// Check current structure
mutable.snapshot(); // ['email', 'company']

// Validate
const result = mutable.safeParse(data);

// Use with zod ecosystem (React Hook Form, tRPC, etc.)
const zodSchema = mutable.toZod();
```

## API

### Initialization

```typescript
import { z } from 'zod';
import { zodmut } from 'zodmut';

const zm = zodmut(z);
```

### Schema Creation

All zod types are supported:

```typescript
zm.string()
zm.number()
zm.boolean()
zm.date()
zm.array(schema)
zm.object({ ... })
zm.enum(['a', 'b'])
zm.union([...])
zm.literal(value)
// etc.
```

### Mutable Operations

```typescript
const schema = zm.object({ ... });

// Create mutable copy
const mutable = schema.mutable();

// Add new field
mutable.addField(name, schema);

// Remove field
mutable.removeField(name);

// Update existing field
mutable.updateField(name, newSchema);

// Get current field names
mutable.snapshot();

// Freeze back to immutable
mutable.freeze();

// Get zod schema (for ecosystem compatibility)
mutable.toZod();
```

### Using with React Hook Form

```typescript
import { zodResolver } from '@hookform/resolvers/zod';

const schema = zm.object({ email: zm.string().email() }).mutable();
schema.addField('name', zm.string());

useForm({
  resolver: zodResolver(schema.toZod()),
});
```

## Why zod?

[zod](https://zod.dev/) is an exceptional validation library. Its TypeScript-first approach, excellent type inference, and elegant API have made it the de facto standard for schema validation in the TypeScript ecosystem.

zodmut doesn't try to replace zod—it builds on top of it. All the heavy lifting (parsing, validation, error handling, type inference) is done by zod. zodmut simply adds a thin layer for runtime mutability.

If you haven't tried zod yet, you should. It's fantastic.

## Acknowledgments

Built with respect and gratitude for [zod](https://zod.dev/) by [@colinhacks](https://github.com/colinhacks).

## License

MIT
