import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { zodmut, diffSchemas, diffSchemasDeep } from '../src';

const zm = zodmut(z);

describe('Array Operations', () => {
  it('updateElement changes array element schema', () => {
    const schema = zm.array(z.string());
    const updated = schema.updateElement(z.number());

    expect(updated.safeParse([1, 2, 3]).success).toBe(true);
    expect(updated.safeParse(['a', 'b']).success).toBe(false);
  });

  it('updateElement preserves constraints', () => {
    const schema = zm.array(z.string()).min(2).max(5);
    const updated = schema.updateElement(z.number());

    expect(updated.safeParse([1, 2]).success).toBe(true);
    expect(updated.safeParse([1]).success).toBe(false);
    expect(updated.safeParse([1, 2, 3, 4, 5, 6]).success).toBe(false);
  });

  it('element getter returns current element schema', () => {
    const stringSchema = z.string();
    const schema = zm.array(stringSchema);

    expect(schema.element).toBe(stringSchema);
  });

  it('getConstraints returns current constraints', () => {
    const schema = zm.array(z.string()).min(1).max(10);
    const constraints = schema.getConstraints();

    expect(constraints.min?.value).toBe(1);
    expect(constraints.max?.value).toBe(10);
  });

  it('nonempty sets min to 1', () => {
    const schema = zm.array(z.string()).nonempty();
    const constraints = schema.getConstraints();

    expect(constraints.min?.value).toBe(1);
  });
});

describe('Discriminated Union Operations', () => {
  const catSchema = z.object({ type: z.literal('cat'), meow: z.boolean() });
  const dogSchema = z.object({ type: z.literal('dog'), bark: z.boolean() });
  const birdSchema = z.object({ type: z.literal('bird'), fly: z.boolean() });

  it('creates discriminated union from variants', () => {
    const schema = zm.discriminatedUnion('type', [catSchema, dogSchema]);

    expect(schema.safeParse({ type: 'cat', meow: true }).success).toBe(true);
    expect(schema.safeParse({ type: 'dog', bark: true }).success).toBe(true);
    expect(schema.safeParse({ type: 'bird', fly: true }).success).toBe(false);
  });

  it('addVariant adds new variant', () => {
    const schema = zm.discriminatedUnion('type', [catSchema, dogSchema]);
    const updated = schema.addVariant(birdSchema);

    expect(updated.safeParse({ type: 'bird', fly: true }).success).toBe(true);
    expect(updated.getDiscriminatorValues()).toContain('bird');
  });

  it('addVariant returns new instance', () => {
    const schema = zm.discriminatedUnion('type', [catSchema, dogSchema]);
    const updated = schema.addVariant(birdSchema);

    // Original should not be modified
    expect(schema.hasVariant('bird')).toBe(false);
    expect(updated.hasVariant('bird')).toBe(true);
  });

  it('addVariant throws for duplicate discriminator value', () => {
    const schema = zm.discriminatedUnion('type', [catSchema, dogSchema]);

    expect(() => {
      schema.addVariant(z.object({ type: z.literal('cat'), purr: z.boolean() }));
    }).toThrow(/already exists/);
  });

  it('removeVariant removes variant', () => {
    const schema = zm.discriminatedUnion('type', [catSchema, dogSchema, birdSchema]);
    const updated = schema.removeVariant('bird');

    expect(updated.safeParse({ type: 'bird', fly: true }).success).toBe(false);
    expect(updated.hasVariant('bird')).toBe(false);
  });

  it('removeVariant throws for non-existent variant', () => {
    const schema = zm.discriminatedUnion('type', [catSchema, dogSchema]);

    expect(() => {
      schema.removeVariant('fish');
    }).toThrow(/not found/);
  });

  it('removeVariant throws when removing last variant', () => {
    const schema = zm.discriminatedUnion('type', [catSchema]);

    expect(() => {
      schema.removeVariant('cat');
    }).toThrow(/Cannot remove the last variant/);
  });

  it('updateVariant updates existing variant', () => {
    const schema = zm.discriminatedUnion('type', [catSchema, dogSchema]);
    const newCatSchema = z.object({
      type: z.literal('cat'),
      meow: z.boolean(),
      whiskers: z.number(),
    });

    const updated = schema.updateVariant('cat', newCatSchema);

    expect(updated.safeParse({ type: 'cat', meow: true, whiskers: 12 }).success).toBe(true);
    expect(updated.safeParse({ type: 'cat', meow: true }).success).toBe(false);
  });

  it('updateVariant throws for mismatched discriminator', () => {
    const schema = zm.discriminatedUnion('type', [catSchema, dogSchema]);
    const newSchema = z.object({ type: z.literal('fish'), swim: z.boolean() });

    expect(() => {
      schema.updateVariant('cat', newSchema);
    }).toThrow(/does not match/);
  });

  it('getVariants returns all variants', () => {
    const schema = zm.discriminatedUnion('type', [catSchema, dogSchema]);
    const variants = schema.getVariants();

    expect(variants.size).toBe(2);
    expect(variants.has('cat')).toBe(true);
    expect(variants.has('dog')).toBe(true);
  });

  it('getDiscriminatorValues returns list of values', () => {
    const schema = zm.discriminatedUnion('type', [catSchema, dogSchema]);
    const values = schema.getDiscriminatorValues();

    expect(values).toContain('cat');
    expect(values).toContain('dog');
  });

  it('discriminator getter returns discriminator key', () => {
    const schema = zm.discriminatedUnion('type', [catSchema, dogSchema]);

    expect(schema.discriminator).toBe('type');
  });

  it('parseAsync works', async () => {
    const schema = zm.discriminatedUnion('type', [catSchema, dogSchema]);

    await expect(schema.parseAsync({ type: 'cat', meow: true })).resolves.toEqual({
      type: 'cat',
      meow: true,
    });
  });

  it('safeParseAsync works', async () => {
    const schema = zm.discriminatedUnion('type', [catSchema, dogSchema]);

    const result = await schema.safeParseAsync({ type: 'cat', meow: true });
    expect(result.success).toBe(true);
  });

  it('optional() works', () => {
    const schema = zm.discriminatedUnion('type', [catSchema, dogSchema]).optional();

    expect(schema.safeParse({ type: 'cat', meow: true }).success).toBe(true);
    expect(schema.safeParse(undefined).success).toBe(true);
  });

  it('nullable() works', () => {
    const schema = zm.discriminatedUnion('type', [catSchema, dogSchema]).nullable();

    expect(schema.safeParse({ type: 'cat', meow: true }).success).toBe(true);
    expect(schema.safeParse(null).success).toBe(true);
  });
});

describe('Transform Preservation', () => {
  it('preserves transform after addField', () => {
    const schema = zm
      .object({ name: zm.string() })
      .transform((data) => ({
        ...(data as { name: string }),
        uppercaseName: (data as { name: string }).name.toUpperCase(),
      }))
      .mutable();

    const updated = schema.addField('age', zm.number());
    const result = updated.parse({ name: 'john', age: 25 });

    expect(result).toEqual({ name: 'john', age: 25, uppercaseName: 'JOHN' });
  });

  it('preserves transform after removeField', () => {
    const schema = zm
      .object({ name: zm.string(), temp: zm.string() })
      .transform((data) => ({
        ...(data as { name: string }),
        processed: true,
      }))
      .mutable();

    const updated = schema.removeField('temp');
    const result = updated.parse({ name: 'john' });

    expect(result).toHaveProperty('processed', true);
  });
});

describe('Metadata API', () => {
  it('setFieldMeta and getFieldMeta work correctly', () => {
    const schema = zm
      .object({ email: zm.string(), name: zm.string() })
      .setFieldMeta('email', { label: 'Email Address', placeholder: 'user@example.com' })
      .setFieldMeta('name', { label: 'Full Name', description: 'Your legal name' });

    expect(schema.getFieldMeta('email')).toEqual({
      label: 'Email Address',
      placeholder: 'user@example.com',
    });
    expect(schema.getFieldMeta('name')).toEqual({
      label: 'Full Name',
      description: 'Your legal name',
    });
  });

  it('getAllMeta returns all field metadata', () => {
    const schema = zm
      .object({ email: zm.string(), name: zm.string() })
      .setFieldMeta('email', { label: 'Email' })
      .setFieldMeta('name', { label: 'Name' });

    const allMeta = schema.getAllMeta();

    expect(allMeta).toEqual({
      email: { label: 'Email' },
      name: { label: 'Name' },
    });
  });

  it('metadata is preserved through mutable operations', () => {
    const schema = zm
      .object({ email: zm.string() })
      .setFieldMeta('email', { label: 'Email' })
      .mutable();

    const updated = schema.addField('name', zm.string());

    expect(updated.getFieldMeta('email')).toEqual({ label: 'Email' });
  });

  it('metadata is removed when field is removed', () => {
    const schema = zm
      .object({ email: zm.string(), name: zm.string() })
      .setFieldMeta('email', { label: 'Email' })
      .setFieldMeta('name', { label: 'Name' })
      .mutable();

    const updated = schema.removeField('name');

    expect(updated.getFieldMeta('email')).toEqual({ label: 'Email' });
    expect(updated.getFieldMeta('name')).toBeUndefined();
  });

  it('setFieldMeta returns new instance', () => {
    const schema = zm.object({ email: zm.string() });
    const updated = schema.setFieldMeta('email', { label: 'Email' });

    expect(schema.getFieldMeta('email')).toBeUndefined();
    expect(updated.getFieldMeta('email')).toEqual({ label: 'Email' });
  });
});

describe('Default/Catch API', () => {
  it('setFieldDefault and getFieldDefault work correctly', () => {
    const schema = zm
      .object({ role: zm.string(), status: zm.string() })
      .setFieldDefault('role', 'user')
      .setFieldDefault('status', 'active');

    expect(schema.getFieldDefault('role')).toBe('user');
    expect(schema.getFieldDefault('status')).toBe('active');
  });

  it('merges catch values in merge()', () => {
    const schema1 = zm.object({ a: zm.string() }).setFieldCatch('a', 'default-a');

    const schema2 = zm.object({ b: zm.string() }).setFieldCatch('b', 'default-b');

    const merged = schema1.merge(schema2);

    expect(merged.getFieldCatch('a')).toBe('default-a');
    expect(merged.getFieldCatch('b')).toBe('default-b');
  });

  it('getAllDefaults returns all default values', () => {
    const schema = zm
      .object({ role: zm.string(), count: zm.number() })
      .setFieldDefault('role', 'user')
      .setFieldDefault('count', 0);

    const defaults = schema.getAllDefaults();

    expect(defaults).toEqual({
      role: 'user',
      count: 0,
    });
  });

  it('setFieldCatch and getFieldCatch work correctly', () => {
    const schema = zm.object({ value: zm.number() }).setFieldCatch('value', -1);

    expect(schema.getFieldCatch('value')).toBe(-1);
  });

  it('defaults are preserved through mutable operations', () => {
    const schema = zm.object({ role: zm.string() }).setFieldDefault('role', 'user').mutable();

    const updated = schema.addField('name', zm.string());

    expect(updated.getFieldDefault('role')).toBe('user');
  });

  it('defaults are removed when field is removed', () => {
    const schema = zm
      .object({ role: zm.string(), temp: zm.string() })
      .setFieldDefault('role', 'user')
      .setFieldDefault('temp', 'value')
      .mutable();

    const updated = schema.removeField('temp');

    expect(updated.getFieldDefault('role')).toBe('user');
    expect(updated.getFieldDefault('temp')).toBeUndefined();
  });
});

describe('Schema Diff', () => {
  it('diffSchemas detects added fields', () => {
    const oldSchema = zm.object({ email: zm.string() });
    const newSchema = zm.object({ email: zm.string(), name: zm.string() });

    const diff = diffSchemas(oldSchema, newSchema);

    expect(diff.hasChanges).toBe(true);
    expect(diff.added).toContain('name');
    expect(diff.removed).toHaveLength(0);
    expect(diff.changed).toHaveLength(0);
  });

  it('diffSchemas detects removed fields', () => {
    const oldSchema = zm.object({ email: zm.string(), name: zm.string() });
    const newSchema = zm.object({ email: zm.string() });

    const diff = diffSchemas(oldSchema, newSchema);

    expect(diff.hasChanges).toBe(true);
    expect(diff.removed).toContain('name');
    expect(diff.added).toHaveLength(0);
  });

  it('diffSchemas detects changed fields', () => {
    const oldSchema = zm.object({ value: zm.string() });
    const newSchema = zm.object({ value: zm.number() });

    const diff = diffSchemas(oldSchema, newSchema);

    expect(diff.hasChanges).toBe(true);
    expect(diff.changed).toContain('value');
  });

  it('diffSchemas detects unchanged fields', () => {
    const oldSchema = zm.object({ email: zm.string(), name: zm.string() });
    const newSchema = zm.object({ email: zm.string(), name: zm.string() });

    const diff = diffSchemas(oldSchema, newSchema);

    expect(diff.hasChanges).toBe(false);
    expect(diff.unchanged).toContain('email');
    expect(diff.unchanged).toContain('name');
  });

  it('diffSchemas provides field details', () => {
    const oldSchema = zm.object({ name: zm.string() });
    const newSchema = zm.object({ name: zm.number() });

    const diff = diffSchemas(oldSchema, newSchema);
    const fieldDiff = diff.fields.find((f) => f.field === 'name');

    expect(fieldDiff).toBeDefined();
    expect(fieldDiff?.type).toBe('changed');
    expect(fieldDiff?.oldType).toBe('ZodString');
    expect(fieldDiff?.newType).toBe('ZodNumber');
  });

  it('diffSchemasDeep handles nested objects', () => {
    const oldSchema = zm.object({
      user: zm.object({
        name: zm.string(),
        age: zm.number(),
      }),
    });
    const newSchema = zm.object({
      user: zm.object({
        name: zm.string(),
        email: zm.string(),
      }),
    });

    const diff = diffSchemasDeep(oldSchema, newSchema);

    expect(diff.hasChanges).toBe(true);
    expect(diff.added).toContain('user.email');
    expect(diff.removed).toContain('user.age');
    expect(diff.unchanged).toContain('user.name');
  });

  it('works with plain Zod schemas', () => {
    const oldSchema = z.object({ a: z.string() });
    const newSchema = z.object({ a: z.string(), b: z.number() });

    const diff = diffSchemas(oldSchema, newSchema);

    expect(diff.hasChanges).toBe(true);
    expect(diff.added).toContain('b');
  });

  it('diffSchemas detects array element type changes', () => {
    const oldSchema = zm.object({ items: zm.array(z.string()) });
    const newSchema = zm.object({ items: zm.array(z.number()) });

    const diff = diffSchemas(oldSchema, newSchema);

    expect(diff.hasChanges).toBe(true);
    expect(diff.changed).toContain('items');
  });

  it('diffSchemas detects unchanged arrays', () => {
    const oldSchema = zm.object({ items: zm.array(z.string()) });
    const newSchema = zm.object({ items: zm.array(z.string()) });

    const diff = diffSchemas(oldSchema, newSchema);

    expect(diff.hasChanges).toBe(false);
    expect(diff.unchanged).toContain('items');
  });

  it('diffSchemasDeep detects changed primitive fields', () => {
    const oldSchema = zm.object({
      user: zm.object({
        name: zm.string(),
      }),
    });
    const newSchema = zm.object({
      user: zm.object({
        name: zm.number(),
      }),
    });

    const diff = diffSchemasDeep(oldSchema, newSchema);

    expect(diff.hasChanges).toBe(true);
    expect(diff.changed).toContain('user.name');
  });

  it('diffSchemas handles objects with different keys', () => {
    const oldSchema = zm.object({ a: zm.string(), b: zm.string() });
    const newSchema = zm.object({ a: zm.string(), c: zm.string() });

    const diff = diffSchemas(oldSchema, newSchema);

    expect(diff.hasChanges).toBe(true);
    expect(diff.removed).toContain('b');
    expect(diff.added).toContain('c');
    expect(diff.unchanged).toContain('a');
  });

  it('diffSchemas handles nested object type changes', () => {
    const oldSchema = zm.object({
      data: zm.object({ value: zm.string() }),
    });
    const newSchema = zm.object({
      data: zm.string(),
    });

    const diff = diffSchemas(oldSchema, newSchema);

    expect(diff.hasChanges).toBe(true);
    expect(diff.changed).toContain('data');
  });

  it('diffSchemas handles identical flat schemas', () => {
    const oldSchema = zm.object({
      name: zm.string(),
      age: zm.number(),
    });
    const newSchema = zm.object({
      name: zm.string(),
      age: zm.number(),
    });

    const diff = diffSchemas(oldSchema, newSchema);

    expect(diff.hasChanges).toBe(false);
    expect(diff.unchanged).toContain('name');
    expect(diff.unchanged).toContain('age');
  });

  it('diffSchemas detects nested object field count differences', () => {
    const oldSchema = zm.object({
      user: zm.object({
        name: zm.string(),
      }),
    });
    const newSchema = zm.object({
      user: zm.object({
        name: zm.string(),
        email: zm.string(),
      }),
    });

    const diff = diffSchemas(oldSchema, newSchema);

    expect(diff.hasChanges).toBe(true);
    expect(diff.changed).toContain('user');
  });

  it('diffSchemas detects nested object missing key', () => {
    const oldSchema = zm.object({
      config: zm.object({
        host: zm.string(),
        port: zm.number(),
      }),
    });
    const newSchema = zm.object({
      config: zm.object({
        host: zm.string(),
        timeout: zm.number(),
      }),
    });

    const diff = diffSchemas(oldSchema, newSchema);

    expect(diff.hasChanges).toBe(true);
    expect(diff.changed).toContain('config');
  });
});

describe('Mutable with New Features Combined', () => {
  it('all features work together', () => {
    const schema = zm
      .object({
        email: zm.string().email(),
        age: zm.number(),
      })
      .setFieldMeta('email', { label: 'Email Address' })
      .setFieldDefault('age', 18)
      .transform((data) => ({
        ...(data as { email: string; age: number }),
        isAdult: (data as { email: string; age: number }).age >= 18,
      }))
      .refine((data) => (data as { age: number }).age >= 0, { message: 'Age must be positive' })
      .mutable();

    const updated = schema
      .addField('name', zm.string())
      .setFieldMeta('name', { label: 'Full Name' })
      .setFieldDefault('name', 'Anonymous');

    // Metadata
    expect(updated.getFieldMeta('email')).toEqual({ label: 'Email Address' });
    expect(updated.getFieldMeta('name')).toEqual({ label: 'Full Name' });

    // Defaults
    expect(updated.getFieldDefault('age')).toBe(18);
    expect(updated.getFieldDefault('name')).toBe('Anonymous');

    // Transform still works
    const result = updated.parse({ email: 'a@b.com', age: 25, name: 'John' });
    expect(result).toHaveProperty('isAdult', true);

    // Refinement still works
    expect(updated.safeParse({ email: 'a@b.com', age: -1, name: 'John' }).success).toBe(false);
  });
});
