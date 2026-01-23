import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { zodmut } from '../src';

const zm = zodmut(z);

describe('zod compatibility', () => {
  it('toZod() output works with zod methods', () => {
    const zodmSchema = zm.object({
      email: zm.string().email(),
      age: zm.number().optional(),
    });

    const zodSchema = zodmSchema.toZod();

    const extended = zodSchema.extend({ name: z.string() });
    expect(extended.safeParse({ email: 'a@b.com', name: 'John' }).success).toBe(true);
  });

  it('mutable schema toZod() reflects current state', () => {
    const schema = zm.object({ email: zm.string() }).mutable();
    const updated = schema.addField('name', zm.string().min(1));

    const zodSchema = updated.toZod();

    expect(zodSchema.safeParse({ email: 'a@b.com' }).success).toBe(false);
    expect(zodSchema.safeParse({ email: 'a@b.com', name: 'John' }).success).toBe(true);
  });

  it('works with z.infer', () => {
    const schema = zm.object({
      email: zm.string(),
      age: zm.number().optional(),
    });

    type User = z.infer<ReturnType<typeof schema.toZod>>;

    const user: User = { email: 'a@b.com' };
    expect(schema.safeParse(user).success).toBe(true);
  });

  it('error format matches zod', () => {
    const zodmSchema = zm.object({
      email: zm.string().email(),
    });

    const result = zodmSchema.safeParse({ email: 'invalid' });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBeInstanceOf(z.ZodError);
      expect(result.error.issues[0].path).toEqual(['email']);
    }
  });

  it('nested objects work correctly', () => {
    const schema = zm.object({
      user: zm.object({
        name: zm.string(),
        email: zm.string().email(),
      }),
    });

    expect(
      schema.safeParse({
        user: { name: 'John', email: 'a@b.com' },
      }).success
    ).toBe(true);

    expect(
      schema.safeParse({
        user: { name: 'John', email: 'invalid' },
      }).success
    ).toBe(false);
  });

  it('arrays work correctly', () => {
    const schema = zm.object({
      tags: zm.array(z.string()).min(1).max(5),
    });

    expect(schema.safeParse({ tags: ['a', 'b'] }).success).toBe(true);
    expect(schema.safeParse({ tags: [] }).success).toBe(false);
  });

  it('pick() works correctly', () => {
    const schema = zm.object({
      email: zm.string(),
      name: zm.string(),
      age: zm.number(),
    });

    const picked = schema.pick(['email', 'name']);

    expect(picked.safeParse({ email: 'a@b.com', name: 'John' }).success).toBe(true);
    expect(picked.snapshot()).toEqual(['email', 'name']);
  });

  it('omit() works correctly', () => {
    const schema = zm.object({
      email: zm.string(),
      name: zm.string(),
      age: zm.number(),
    });

    const omitted = schema.omit(['age']);

    expect(omitted.safeParse({ email: 'a@b.com', name: 'John' }).success).toBe(true);
    expect(omitted.snapshot()).toEqual(['email', 'name']);
  });

  it('extend() works correctly', () => {
    const schema = zm.object({
      email: zm.string(),
    });

    const extended = schema.extend({ name: zm.string() });

    expect(extended.safeParse({ email: 'a@b.com', name: 'John' }).success).toBe(true);
    expect(extended.snapshot()).toEqual(['email', 'name']);
  });

  it('partial() works correctly', () => {
    const schema = zm.object({
      email: zm.string(),
      name: zm.string(),
    });

    const partial = schema.partial();

    expect(partial.safeParse({}).success).toBe(true);
    expect(partial.safeParse({ email: 'a@b.com' }).success).toBe(true);
  });

  it('passthrough() works correctly', () => {
    const schema = zm
      .object({
        email: zm.string(),
      })
      .passthrough();

    const result = schema.safeParse({ email: 'a@b.com', extra: 'field' });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toEqual({ email: 'a@b.com', extra: 'field' });
    }
  });

  it('strict() works correctly', () => {
    const schema = zm
      .object({
        email: zm.string(),
      })
      .strict();

    expect(schema.safeParse({ email: 'a@b.com' }).success).toBe(true);
    expect(schema.safeParse({ email: 'a@b.com', extra: 'field' }).success).toBe(false);
  });
});
