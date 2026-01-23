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

  it('creates union schema', () => {
    const zm = zodmut(z);
    const schema = zm.union([z.string(), z.number()]);

    expect(schema.safeParse('hello').success).toBe(true);
    expect(schema.safeParse(42).success).toBe(true);
    expect(schema.safeParse(true).success).toBe(false);
  });

  it('creates tuple schema', () => {
    const zm = zodmut(z);
    const schema = zm.tuple([z.string(), z.number()]);

    expect(schema.safeParse(['hello', 42]).success).toBe(true);
    expect(schema.safeParse(['hello']).success).toBe(false);
    expect(schema.safeParse([42, 'hello']).success).toBe(false);
  });

  it('creates record schema', () => {
    const zm = zodmut(z);
    const schema = zm.record(z.string(), z.number());

    expect(schema.safeParse({ a: 1, b: 2 }).success).toBe(true);
    expect(schema.safeParse({ a: 'x' }).success).toBe(false);
  });
});

describe('ZodmNumber', () => {
  it('negative() validates negative numbers', () => {
    const zm = zodmut(z);
    const schema = zm.number().negative();

    expect(schema.safeParse(-1).success).toBe(true);
    expect(schema.safeParse(0).success).toBe(false);
    expect(schema.safeParse(1).success).toBe(false);
  });

  it('nonnegative() validates non-negative numbers', () => {
    const zm = zodmut(z);
    const schema = zm.number().nonnegative();

    expect(schema.safeParse(0).success).toBe(true);
    expect(schema.safeParse(1).success).toBe(true);
    expect(schema.safeParse(-1).success).toBe(false);
  });

  it('nonpositive() validates non-positive numbers', () => {
    const zm = zodmut(z);
    const schema = zm.number().nonpositive();

    expect(schema.safeParse(0).success).toBe(true);
    expect(schema.safeParse(-1).success).toBe(true);
    expect(schema.safeParse(1).success).toBe(false);
  });

  it('finite() validates finite numbers', () => {
    const zm = zodmut(z);
    const schema = zm.number().finite();

    expect(schema.safeParse(42).success).toBe(true);
    expect(schema.safeParse(Infinity).success).toBe(false);
    expect(schema.safeParse(-Infinity).success).toBe(false);
  });

  it('multipleOf() validates multiples', () => {
    const zm = zodmut(z);
    const schema = zm.number().multipleOf(5);

    expect(schema.safeParse(10).success).toBe(true);
    expect(schema.safeParse(15).success).toBe(true);
    expect(schema.safeParse(7).success).toBe(false);
  });

  it('parseAsync() works', async () => {
    const zm = zodmut(z);
    const schema = zm.number();

    await expect(schema.parseAsync(42)).resolves.toBe(42);
  });

  it('safeParseAsync() works', async () => {
    const zm = zodmut(z);
    const schema = zm.number();

    const result = await schema.safeParseAsync(42);
    expect(result.success).toBe(true);
  });

  it('nullable() works', () => {
    const zm = zodmut(z);
    const schema = zm.number().nullable();

    expect(schema.safeParse(42).success).toBe(true);
    expect(schema.safeParse(null).success).toBe(true);
    expect(schema.safeParse(undefined).success).toBe(false);
  });

  it('default() works', () => {
    const zm = zodmut(z);
    const schema = zm.number().default(0);

    expect(schema.parse(undefined)).toBe(0);
    expect(schema.parse(42)).toBe(42);
  });

  it('refine() works', () => {
    const zm = zodmut(z);
    const schema = zm.number().refine((val) => val % 2 === 0, { message: 'Must be even' });

    expect(schema.safeParse(2).success).toBe(true);
    expect(schema.safeParse(3).success).toBe(false);
  });

  it('transform() works', () => {
    const zm = zodmut(z);
    const schema = zm.number().transform((val) => val * 2);

    expect(schema.parse(5)).toBe(10);
  });
});

describe('ZodmBoolean', () => {
  it('parse() works', () => {
    const zm = zodmut(z);
    const schema = zm.boolean();

    expect(schema.parse(true)).toBe(true);
    expect(schema.parse(false)).toBe(false);
  });

  it('parseAsync() works', async () => {
    const zm = zodmut(z);
    const schema = zm.boolean();

    await expect(schema.parseAsync(true)).resolves.toBe(true);
  });

  it('safeParseAsync() works', async () => {
    const zm = zodmut(z);
    const schema = zm.boolean();

    const result = await schema.safeParseAsync(true);
    expect(result.success).toBe(true);
  });

  it('optional() works', () => {
    const zm = zodmut(z);
    const schema = zm.boolean().optional();

    expect(schema.safeParse(true).success).toBe(true);
    expect(schema.safeParse(undefined).success).toBe(true);
  });

  it('nullable() works', () => {
    const zm = zodmut(z);
    const schema = zm.boolean().nullable();

    expect(schema.safeParse(true).success).toBe(true);
    expect(schema.safeParse(null).success).toBe(true);
  });

  it('default() works', () => {
    const zm = zodmut(z);
    const schema = zm.boolean().default(false);

    expect(schema.parse(undefined)).toBe(false);
    expect(schema.parse(true)).toBe(true);
  });
});

describe('ZodmString', () => {
  it('toLowerCase() transforms to lowercase', () => {
    const zm = zodmut(z);
    const schema = zm.string().toLowerCase();

    expect(schema.parse('HELLO')).toBe('hello');
  });

  it('toUpperCase() transforms to uppercase', () => {
    const zm = zodmut(z);
    const schema = zm.string().toUpperCase();

    expect(schema.parse('hello')).toBe('HELLO');
  });

  it('startsWith() validates prefix', () => {
    const zm = zodmut(z);
    const schema = zm.string().startsWith('http');

    expect(schema.safeParse('https://example.com').success).toBe(true);
    expect(schema.safeParse('ftp://example.com').success).toBe(false);
  });

  it('endsWith() validates suffix', () => {
    const zm = zodmut(z);
    const schema = zm.string().endsWith('.com');

    expect(schema.safeParse('example.com').success).toBe(true);
    expect(schema.safeParse('example.org').success).toBe(false);
  });

  it('trim() removes whitespace', () => {
    const zm = zodmut(z);
    const schema = zm.string().trim();

    expect(schema.parse('  hello  ')).toBe('hello');
  });

  it('parseAsync() works', async () => {
    const zm = zodmut(z);
    const schema = zm.string();

    await expect(schema.parseAsync('hello')).resolves.toBe('hello');
  });

  it('safeParseAsync() works', async () => {
    const zm = zodmut(z);
    const schema = zm.string();

    const result = await schema.safeParseAsync('hello');
    expect(result.success).toBe(true);
  });

  it('nullable() works for string', () => {
    const zm = zodmut(z);
    const schema = zm.string().nullable();

    expect(schema.safeParse('hello').success).toBe(true);
    expect(schema.safeParse(null).success).toBe(true);
  });

  it('default() works for string', () => {
    const zm = zodmut(z);
    const schema = zm.string().default('default');

    expect(schema.parse(undefined)).toBe('default');
  });

  it('url() validates URLs', () => {
    const zm = zodmut(z);
    const schema = zm.string().url();

    expect(schema.safeParse('https://example.com').success).toBe(true);
    expect(schema.safeParse('not-a-url').success).toBe(false);
  });

  it('uuid() validates UUIDs', () => {
    const zm = zodmut(z);
    const schema = zm.string().uuid();

    expect(schema.safeParse('550e8400-e29b-41d4-a716-446655440000').success).toBe(true);
    expect(schema.safeParse('not-a-uuid').success).toBe(false);
  });

  it('regex() validates patterns', () => {
    const zm = zodmut(z);
    const schema = zm.string().regex(/^[A-Z]+$/);

    expect(schema.safeParse('ABC').success).toBe(true);
    expect(schema.safeParse('abc').success).toBe(false);
  });

  it('length() validates exact length', () => {
    const zm = zodmut(z);
    const schema = zm.string().length(5);

    expect(schema.safeParse('hello').success).toBe(true);
    expect(schema.safeParse('hi').success).toBe(false);
  });
});

describe('ZodmNumber - additional methods', () => {
  it('int() validates integers', () => {
    const zm = zodmut(z);
    const schema = zm.number().int();

    expect(schema.safeParse(42).success).toBe(true);
    expect(schema.safeParse(42.5).success).toBe(false);
  });

  it('parse() throws on invalid input', () => {
    const zm = zodmut(z);
    const schema = zm.number();

    expect(schema.parse(42)).toBe(42);
    expect(() => schema.parse('not a number')).toThrow();
  });
});

describe('ZodmArray', () => {
  it('parseAsync() works', async () => {
    const zm = zodmut(z);
    const schema = zm.array(z.string());

    await expect(schema.parseAsync(['a', 'b'])).resolves.toEqual(['a', 'b']);
  });

  it('safeParseAsync() works', async () => {
    const zm = zodmut(z);
    const schema = zm.array(z.string());

    const result = await schema.safeParseAsync(['a', 'b']);
    expect(result.success).toBe(true);
  });

  it('optional() works', () => {
    const zm = zodmut(z);
    const schema = zm.array(z.string()).optional();

    expect(schema.safeParse(['a']).success).toBe(true);
    expect(schema.safeParse(undefined).success).toBe(true);
  });

  it('nullable() works', () => {
    const zm = zodmut(z);
    const schema = zm.array(z.string()).nullable();

    expect(schema.safeParse(['a']).success).toBe(true);
    expect(schema.safeParse(null).success).toBe(true);
  });

  it('length() validates exact length', () => {
    const zm = zodmut(z);
    const schema = zm.array(z.string()).length(2);

    expect(schema.safeParse(['a', 'b']).success).toBe(true);
    expect(schema.safeParse(['a']).success).toBe(false);
    expect(schema.safeParse(['a', 'b', 'c']).success).toBe(false);
  });

  it('nonempty() validates non-empty arrays', () => {
    const zm = zodmut(z);
    const schema = zm.array(z.string()).nonempty();

    expect(schema.safeParse(['a']).success).toBe(true);
    expect(schema.safeParse([]).success).toBe(false);
  });

  it('getConstraints() returns constraints', () => {
    const zm = zodmut(z);
    const schema = zm.array(z.string()).min(1).max(5);

    const constraints = schema.getConstraints();
    expect(constraints.min?.value).toBe(1);
    expect(constraints.max?.value).toBe(5);
  });

  it('updateElement() updates element schema', () => {
    const zm = zodmut(z);
    const schema = zm.array(z.string()).min(1);
    const updated = schema.updateElement(z.number());

    expect(updated.safeParse([1, 2, 3]).success).toBe(true);
    expect(updated.safeParse(['a', 'b']).success).toBe(false);
    expect(updated.getConstraints().min?.value).toBe(1);
  });

  it('element getter returns element schema', () => {
    const zm = zodmut(z);
    const elementSchema = z.string();
    const schema = zm.array(elementSchema);

    expect(schema.element).toBe(elementSchema);
  });
});
