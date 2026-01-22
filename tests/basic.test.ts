import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { zodmut } from '../src';

describe('zodmut()', () => {
  it('accepts zod instance', () => {
    const zm = zodmut(z);
    expect(zm.zod).toBe(z);
  });

  it('creates string schema', () => {
    const zm = zodmut(z);
    const schema = zm.string().email();

    expect(schema.safeParse('test@example.com').success).toBe(true);
    expect(schema.safeParse('invalid').success).toBe(false);
  });

  it('creates number schema', () => {
    const zm = zodmut(z);
    const schema = zm.number().min(0).max(100);

    expect(schema.safeParse(50).success).toBe(true);
    expect(schema.safeParse(-1).success).toBe(false);
    expect(schema.safeParse(101).success).toBe(false);
  });

  it('creates object schema', () => {
    const zm = zodmut(z);
    const schema = zm.object({
      email: zm.string().email(),
      age: zm.number().min(0),
    });

    expect(schema.safeParse({ email: 'a@b.com', age: 25 }).success).toBe(true);
    expect(schema.safeParse({ email: 'invalid', age: 25 }).success).toBe(false);
  });

  it('toZod() returns zod schema', () => {
    const zm = zodmut(z);
    const zodmSchema = zm.string().email();
    const zodSchema = zodmSchema.toZod();

    expect(zodSchema.safeParse('a@b.com').success).toBe(true);
    expect(zodSchema).toBeInstanceOf(z.ZodString);
  });

  it('supports refine()', () => {
    const zm = zodmut(z);
    const schema = zm.string().refine((val) => val.includes('@'), { message: 'Must contain @' });

    expect(schema.safeParse('test@example').success).toBe(true);
    expect(schema.safeParse('test').success).toBe(false);
  });

  it('creates boolean schema', () => {
    const zm = zodmut(z);
    const schema = zm.boolean();

    expect(schema.safeParse(true).success).toBe(true);
    expect(schema.safeParse(false).success).toBe(true);
    expect(schema.safeParse('true').success).toBe(false);
  });

  it('creates array schema', () => {
    const zm = zodmut(z);
    const schema = zm.array(z.string()).min(1).max(3);

    expect(schema.safeParse(['a', 'b']).success).toBe(true);
    expect(schema.safeParse([]).success).toBe(false);
    expect(schema.safeParse(['a', 'b', 'c', 'd']).success).toBe(false);
  });

  it('creates date schema', () => {
    const zm = zodmut(z);
    const schema = zm.date();

    expect(schema.safeParse(new Date()).success).toBe(true);
    expect(schema.safeParse('2021-01-01').success).toBe(false);
  });

  it('creates enum schema', () => {
    const zm = zodmut(z);
    const schema = zm.enum(['a', 'b', 'c']);

    expect(schema.safeParse('a').success).toBe(true);
    expect(schema.safeParse('d').success).toBe(false);
  });

  it('creates literal schema', () => {
    const zm = zodmut(z);
    const schema = zm.literal('hello');

    expect(schema.safeParse('hello').success).toBe(true);
    expect(schema.safeParse('world').success).toBe(false);
  });

  it('supports optional()', () => {
    const zm = zodmut(z);
    const schema = zm.string().optional();

    expect(schema.safeParse('hello').success).toBe(true);
    expect(schema.safeParse(undefined).success).toBe(true);
    expect(schema.safeParse(null).success).toBe(false);
  });

  it('supports nullable()', () => {
    const zm = zodmut(z);
    const schema = zm.string().nullable();

    expect(schema.safeParse('hello').success).toBe(true);
    expect(schema.safeParse(null).success).toBe(true);
    expect(schema.safeParse(undefined).success).toBe(false);
  });

  it('supports default()', () => {
    const zm = zodmut(z);
    const schema = zm.string().default('default');

    expect(schema.parse(undefined)).toBe('default');
    expect(schema.parse('hello')).toBe('hello');
  });

  it('supports transform()', () => {
    const zm = zodmut(z);
    const schema = zm.string().transform((val) => val.toUpperCase());

    expect(schema.parse('hello')).toBe('HELLO');
  });
});
