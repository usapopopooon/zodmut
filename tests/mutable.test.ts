import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { zodmut } from '../src';

const zm = zodmut(z);

describe('Mutable Operations', () => {
  it('requires mutable() before mutation', () => {
    const schema = zm.object({ email: zm.string().email() });

    expect(() => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (schema as any).addField('name', zm.string());
    }).toThrow(/mutable/);
  });

  it('addField adds new field', () => {
    const schema = zm.object({ email: zm.string().email() }).mutable();

    const updated = schema.addField('name', zm.string().min(1));

    expect(updated.snapshot()).toEqual(['email', 'name']);
    expect(updated.safeParse({ email: 'a@b.com', name: 'John' }).success).toBe(true);
    expect(updated.safeParse({ email: 'a@b.com' }).success).toBe(false);
  });

  it('addField accepts both zodmut and zod schemas', () => {
    const schema = zm.object({ email: zm.string() }).mutable();

    const updated = schema.addField('name', zm.string().min(1)).addField('age', z.number().min(0));

    expect(updated.snapshot()).toEqual(['email', 'name', 'age']);
  });

  it('removeField removes field', () => {
    const schema = zm
      .object({
        email: zm.string(),
        name: zm.string(),
      })
      .mutable();

    const updated = schema.removeField('name');

    expect(updated.snapshot()).toEqual(['email']);
    expect(updated.safeParse({ email: 'a@b.com' }).success).toBe(true);
  });

  it('updateField replaces field schema', () => {
    const schema = zm
      .object({
        name: zm.string().min(1),
      })
      .mutable();

    const updated = schema.updateField('name', zm.string().min(5));

    expect(updated.safeParse({ name: 'John' }).success).toBe(false);
    expect(updated.safeParse({ name: 'Johnny' }).success).toBe(true);
  });

  it('updateField throws for non-existent field', () => {
    const schema = zm.object({ email: zm.string() }).mutable();

    expect(() => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      schema.updateField('name' as any, zm.string());
    }).toThrow(/does not exist/);
  });

  it('mutable() creates independent copy', () => {
    const original = zm.object({ email: zm.string() });
    const mutable1 = original.mutable();
    const mutable2 = original.mutable();

    const updated1 = mutable1.addField('name', zm.string());
    const updated2 = mutable2.addField('age', zm.number());

    expect(updated1.snapshot()).toEqual(['email', 'name']);
    expect(updated2.snapshot()).toEqual(['email', 'age']);
  });

  it('supports chained mutations', () => {
    const schema = zm
      .object({ a: zm.string() })
      .mutable()
      .addField('b', zm.string())
      .addField('c', zm.number())
      .removeField('a');

    expect(schema.snapshot()).toEqual(['b', 'c']);
  });

  it('freeze() returns immutable schema', () => {
    const mutable = zm.object({ email: zm.string() }).mutable();
    const updated = mutable.addField('name', zm.string());

    const frozen = updated.freeze();

    expect(() => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (frozen as any).addField('age', zm.number());
    }).toThrow(/mutable/);
  });

  it('original schema is not affected by mutations', () => {
    const original = zm.object({ email: zm.string() });
    const mutable = original.mutable();

    const updated = mutable.addField('name', zm.string());

    expect(original.snapshot()).toEqual(['email']);
    expect(updated.snapshot()).toEqual(['email', 'name']);
  });

  describe('Immutable API', () => {
    it('addField returns new instance without modifying original', () => {
      const mutable = zm.object({ email: zm.string() }).mutable();
      const updated = mutable.addField('name', zm.string());

      // Original should not be modified
      expect(mutable.snapshot()).toEqual(['email']);
      expect(updated.snapshot()).toEqual(['email', 'name']);
    });

    it('removeField returns new instance without modifying original', () => {
      const mutable = zm.object({ email: zm.string(), name: zm.string() }).mutable();
      const updated = mutable.removeField('name');

      // Original should not be modified
      expect(mutable.snapshot()).toEqual(['email', 'name']);
      expect(updated.snapshot()).toEqual(['email']);
    });

    it('updateField returns new instance without modifying original', () => {
      const mutable = zm.object({ name: zm.string().min(1) }).mutable();
      const updated = mutable.updateField('name', zm.string().min(10));

      // Original validation should still work
      expect(mutable.safeParse({ name: 'Hi' }).success).toBe(true);
      // Updated validation requires longer string
      expect(updated.safeParse({ name: 'Hi' }).success).toBe(false);
    });
  });

  describe('updateField Type Change', () => {
    it('can change field type from string to number', () => {
      const schema = zm.object({ value: zm.string() }).mutable();

      const updated = schema.updateField('value', zm.number());

      expect(updated.safeParse({ value: 42 }).success).toBe(true);
      expect(updated.safeParse({ value: 'hello' }).success).toBe(false);
    });

    it('can change field to nullable', () => {
      const schema = zm.object({ name: zm.string() }).mutable();

      const updated = schema.updateField('name', z.string().nullable());

      expect(updated.safeParse({ name: 'John' }).success).toBe(true);
      expect(updated.safeParse({ name: null }).success).toBe(true);
    });
  });

  describe('Refinement Preservation', () => {
    it('preserves refine() after addField', () => {
      const schema = zm
        .object({ age: zm.number() })
        .refine((data) => (data as { age: number }).age >= 0, {
          message: 'Age must be non-negative',
        })
        .mutable();

      const updated = schema.addField('name', zm.string());

      // Refinement should still be applied
      expect(updated.safeParse({ age: -1, name: 'John' }).success).toBe(false);
      expect(updated.safeParse({ age: 18, name: 'John' }).success).toBe(true);
    });

    it('preserves refine() after removeField', () => {
      const schema = zm
        .object({ age: zm.number(), name: zm.string() })
        .refine((data) => (data as { age: number }).age >= 0, {
          message: 'Age must be non-negative',
        })
        .mutable();

      const updated = schema.removeField('name');

      // Refinement should still be applied
      expect(updated.safeParse({ age: -1 }).success).toBe(false);
      expect(updated.safeParse({ age: 18 }).success).toBe(true);
    });

    it('preserves superRefine() after mutations', () => {
      const schema = zm
        .object({ password: zm.string(), confirmPassword: zm.string() })
        .superRefine((data, ctx) => {
          const d = data as { password: string; confirmPassword: string };
          if (d.password !== d.confirmPassword) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: 'Passwords do not match',
              path: ['confirmPassword'],
            });
          }
        })
        .mutable();

      const updated = schema.addField('email', zm.string().email());

      // Super refinement should still work
      expect(
        updated.safeParse({
          password: 'abc123',
          confirmPassword: 'abc123',
          email: 'test@example.com',
        }).success
      ).toBe(true);
      expect(
        updated.safeParse({
          password: 'abc123',
          confirmPassword: 'different',
          email: 'test@example.com',
        }).success
      ).toBe(false);
    });
  });

  describe('Nested Operations', () => {
    it('updateFieldAt updates nested field with dot notation', () => {
      const schema = zm
        .object({
          user: z.object({
            profile: z.object({
              name: z.string(),
            }),
          }),
        })
        .mutable();

      const updated = schema.updateFieldAt('user.profile.name', z.string().min(5));

      expect(updated.safeParse({ user: { profile: { name: 'John' } } }).success).toBe(false);
      expect(updated.safeParse({ user: { profile: { name: 'Johnny' } } }).success).toBe(true);
    });

    it('updateFieldAt throws for non-object field in path', () => {
      const schema = zm.object({ name: zm.string() }).mutable();

      expect(() => {
        schema.updateFieldAt('name.nested', zm.string());
      }).toThrow(/not an object schema/);
    });

    it('updateFieldAt throws for non-existent field', () => {
      const schema = zm.object({ user: z.object({ name: z.string() }) }).mutable();

      expect(() => {
        schema.updateFieldAt('user.age', zm.number());
      }).toThrow(/does not exist/);
    });

    it('updateNested updates nested object with callback', () => {
      const schema = zm
        .object({
          user: z.object({
            name: z.string(),
          }),
        })
        .mutable();

      const updated = schema.updateNested('user', (nested) => nested.addField('age', z.number()));

      expect(updated.safeParse({ user: { name: 'John' } }).success).toBe(false);
      expect(updated.safeParse({ user: { name: 'John', age: 25 } }).success).toBe(true);
    });

    it('updateNested throws for non-object field', () => {
      const schema = zm.object({ name: zm.string() }).mutable();

      expect(() => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        schema.updateNested('name' as any, (nested) => nested);
      }).toThrow(/not an object schema/);
    });
  });

  describe('Unknown Key Handling', () => {
    it('strict() rejects unknown keys', () => {
      const schema = zm.object({ name: zm.string() }).strict();

      expect(schema.safeParse({ name: 'John' }).success).toBe(true);
      expect(schema.safeParse({ name: 'John', extra: 'field' }).success).toBe(false);
    });

    it('strip() removes unknown keys', () => {
      const schema = zm.object({ name: zm.string() }).strip();

      const result = schema.parse({ name: 'John', extra: 'field' });
      expect(result).toEqual({ name: 'John' });
    });

    it('passthrough() allows unknown keys', () => {
      const schema = zm.object({ name: zm.string() }).passthrough();

      const result = schema.parse({ name: 'John', extra: 'field' });
      expect(result).toEqual({ name: 'John', extra: 'field' });
    });
  });

  describe('Partial and Required', () => {
    it('partial() makes all fields optional', () => {
      const schema = zm.object({ name: zm.string(), age: zm.number() }).partial();

      expect(schema.safeParse({}).success).toBe(true);
      expect(schema.safeParse({ name: 'John' }).success).toBe(true);
      expect(schema.safeParse({ name: 'John', age: 25 }).success).toBe(true);
    });

    it('required() makes all fields required', () => {
      const schema = zm
        .object({ name: zm.string().optional(), age: zm.number().optional() })
        .required();

      expect(schema.safeParse({}).success).toBe(false);
      expect(schema.safeParse({ name: 'John' }).success).toBe(false);
      expect(schema.safeParse({ name: 'John', age: 25 }).success).toBe(true);
    });
  });
});
