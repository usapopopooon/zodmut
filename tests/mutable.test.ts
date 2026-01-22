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

    schema.addField('name', zm.string().min(1));

    expect(schema.snapshot()).toEqual(['email', 'name']);
    expect(schema.safeParse({ email: 'a@b.com', name: 'John' }).success).toBe(true);
    expect(schema.safeParse({ email: 'a@b.com' }).success).toBe(false);
  });

  it('addField accepts both zodmut and zod schemas', () => {
    const schema = zm.object({ email: zm.string() }).mutable();

    schema.addField('name', zm.string().min(1));
    schema.addField('age', z.number().min(0));

    expect(schema.snapshot()).toEqual(['email', 'name', 'age']);
  });

  it('removeField removes field', () => {
    const schema = zm
      .object({
        email: zm.string(),
        name: zm.string(),
      })
      .mutable();

    schema.removeField('name');

    expect(schema.snapshot()).toEqual(['email']);
    expect(schema.safeParse({ email: 'a@b.com' }).success).toBe(true);
  });

  it('updateField replaces field schema', () => {
    const schema = zm
      .object({
        name: zm.string().min(1),
      })
      .mutable();

    schema.updateField('name', zm.string().min(5));

    expect(schema.safeParse({ name: 'John' }).success).toBe(false);
    expect(schema.safeParse({ name: 'Johnny' }).success).toBe(true);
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

    mutable1.addField('name', zm.string());
    mutable2.addField('age', zm.number());

    expect(mutable1.snapshot()).toEqual(['email', 'name']);
    expect(mutable2.snapshot()).toEqual(['email', 'age']);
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
    mutable.addField('name', zm.string());

    const frozen = mutable.freeze();

    expect(() => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (frozen as any).addField('age', zm.number());
    }).toThrow(/mutable/);
  });

  it('original schema is not affected by mutations', () => {
    const original = zm.object({ email: zm.string() });
    const mutable = original.mutable();

    mutable.addField('name', zm.string());

    expect(original.snapshot()).toEqual(['email']);
    expect(mutable.snapshot()).toEqual(['email', 'name']);
  });
});
