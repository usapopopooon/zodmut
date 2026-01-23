/**
 * Integration tests for Zod v4 compatibility
 *
 * These tests verify that zodmut works correctly with Zod v4.
 * Zod v4 is installed as 'zod4' alias.
 */
import { describe, it, expect } from 'vitest';
// @ts-expect-error - zod4 is an npm alias for zod@^4.0.0
import { z as z4 } from 'zod4';
import { zodmut } from '../../src';

const zm = zodmut(z4);

describe('Zod v4 Compatibility', () => {
  describe('Basic Schema Creation', () => {
    it('creates object schema with Zod v4', () => {
      const schema = zm.object({
        name: zm.string(),
        age: zm.number(),
      });

      const result = schema.safeParse({ name: 'John', age: 30 });
      expect(result.success).toBe(true);
    });

    it('creates string schema with constraints', () => {
      const schema = zm.string().min(3).max(10).email();

      expect(schema.safeParse('a@b.co').success).toBe(true);
      expect(schema.safeParse('ab').success).toBe(false);
    });

    it('creates number schema with constraints', () => {
      const schema = zm.number().min(0).max(100);

      expect(schema.safeParse(50).success).toBe(true);
      expect(schema.safeParse(-1).success).toBe(false);
    });

    it('creates boolean schema', () => {
      const schema = zm.boolean();

      expect(schema.safeParse(true).success).toBe(true);
      expect(schema.safeParse(false).success).toBe(true);
      expect(schema.safeParse('true').success).toBe(false);
    });

    it('creates array schema', () => {
      const schema = zm.array(z4.string());

      expect(schema.safeParse(['a', 'b']).success).toBe(true);
      expect(schema.safeParse([1, 2]).success).toBe(false);
    });
  });

  describe('Mutable Operations with Zod v4', () => {
    it('addField works', () => {
      const schema = zm.object({ name: zm.string() }).mutable();
      const updated = schema.addField('age', zm.number());

      expect(updated.safeParse({ name: 'John', age: 30 }).success).toBe(true);
      expect(updated.safeParse({ name: 'John' }).success).toBe(false);
    });

    it('removeField works', () => {
      const schema = zm.object({ name: zm.string(), age: zm.number() }).mutable();
      const updated = schema.removeField('age');

      expect(updated.safeParse({ name: 'John' }).success).toBe(true);
    });

    it('updateField works', () => {
      const schema = zm.object({ value: zm.string() }).mutable();
      const updated = schema.updateField('value', zm.number());

      expect(updated.safeParse({ value: 42 }).success).toBe(true);
      expect(updated.safeParse({ value: 'test' }).success).toBe(false);
    });
  });

  describe('Schema Operations with Zod v4', () => {
    it('pick works', () => {
      const schema = zm.object({
        a: zm.string(),
        b: zm.number(),
        c: zm.boolean(),
      });

      const picked = schema.pick(['a', 'c']);

      expect(picked.safeParse({ a: 'test', c: true }).success).toBe(true);
    });

    it('omit works', () => {
      const schema = zm.object({
        a: zm.string(),
        b: zm.number(),
        c: zm.boolean(),
      });

      const omitted = schema.omit(['b']);

      expect(omitted.safeParse({ a: 'test', c: true }).success).toBe(true);
    });

    it('extend works', () => {
      const schema = zm.object({ a: zm.string() });
      const extended = schema.extend({ b: zm.number() });

      expect(extended.safeParse({ a: 'test', b: 42 }).success).toBe(true);
    });

    it('merge works', () => {
      const schema1 = zm.object({ a: zm.string() });
      const schema2 = zm.object({ b: zm.number() });
      const merged = schema1.merge(schema2);

      expect(merged.safeParse({ a: 'test', b: 42 }).success).toBe(true);
    });
  });

  describe('Refinements with Zod v4', () => {
    it('refine works', () => {
      const schema = zm
        .object({
          password: zm.string(),
          confirmPassword: zm.string(),
        })
        .refine(
          (data) =>
            (data as { password: string; confirmPassword: string }).password ===
            (data as { password: string; confirmPassword: string }).confirmPassword,
          {
            message: 'Passwords must match',
          }
        );

      expect(schema.safeParse({ password: 'abc', confirmPassword: 'abc' }).success).toBe(true);
      expect(schema.safeParse({ password: 'abc', confirmPassword: 'xyz' }).success).toBe(false);
    });

    it('refinements are preserved through mutations', () => {
      const schema = zm
        .object({ value: zm.number() })
        .refine((data) => (data as { value: number }).value > 0, { message: 'Must be positive' })
        .mutable();

      const updated = schema.addField('name', zm.string());

      expect(updated.safeParse({ value: 1, name: 'test' }).success).toBe(true);
      expect(updated.safeParse({ value: -1, name: 'test' }).success).toBe(false);
    });
  });

  describe('Transform with Zod v4', () => {
    it('transform works', () => {
      const schema = zm.object({ name: zm.string() }).transform((data) => ({
        ...(data as { name: string }),
        upperName: (data as { name: string }).name.toUpperCase(),
      }));

      const result = schema.parse({ name: 'john' });
      expect(result).toEqual({ name: 'john', upperName: 'JOHN' });
    });

    it('transforms are preserved through mutations', () => {
      const schema = zm
        .object({ name: zm.string() })
        .transform((data) => ({
          ...(data as { name: string }),
          processed: true,
        }))
        .mutable();

      const updated = schema.addField('age', zm.number());
      const result = updated.parse({ name: 'john', age: 30 });

      expect(result).toHaveProperty('processed', true);
    });
  });

  describe('Optional/Nullable with Zod v4', () => {
    it('optional fields work', () => {
      const schema = zm.object({
        required: zm.string(),
        optional: zm.string().optional(),
      });

      expect(schema.safeParse({ required: 'test' }).success).toBe(true);
      expect(schema.safeParse({ required: 'test', optional: 'value' }).success).toBe(true);
    });

    it('nullable fields work', () => {
      const schema = zm.object({
        value: zm.string().nullable(),
      });

      expect(schema.safeParse({ value: 'test' }).success).toBe(true);
      expect(schema.safeParse({ value: null }).success).toBe(true);
    });
  });

  describe('Metadata with Zod v4', () => {
    it('field metadata works', () => {
      const schema = zm
        .object({ email: zm.string() })
        .setFieldMeta('email', { label: 'Email Address' });

      expect(schema.getFieldMeta('email')?.label).toBe('Email Address');
    });

    it('OpenAPI metadata works', () => {
      const schema = zm
        .object({ email: zm.string() })
        .openapi('UserSchema')
        .setFieldOpenAPI('email', { format: 'email' });

      expect(schema.getOpenAPIMeta().refId).toBe('UserSchema');
      expect(schema.getFieldOpenAPI('email')?.format).toBe('email');
    });

    it('Protobuf metadata works', () => {
      const schema = zm
        .object({ email: zm.string() })
        .setProtobuf({ packageName: 'user', messageName: 'User' })
        .setFieldProtobuf('email', { fieldNumber: 1 });

      expect(schema.getProtobufMeta().packageName).toBe('user');
      expect(schema.getFieldProtobuf('email')?.fieldNumber).toBe(1);
    });
  });

  describe('getOpenAPISchema with Zod v4', () => {
    it('generates OpenAPI schema', () => {
      const schema = zm
        .object({
          email: zm.string(),
          age: zm.number().optional(),
        })
        .openapi({ description: 'User' })
        .setFieldOpenAPI('email', { format: 'email' });

      const openAPI = schema.getOpenAPISchema();

      expect(openAPI.type).toBe('object');
      expect(openAPI.properties.email.format).toBe('email');
    });
  });

  describe('getProtobufSchema with Zod v4', () => {
    it('generates Protobuf schema', () => {
      const schema = zm
        .object({
          email: zm.string(),
          age: zm.number(),
        })
        .setProtobuf({ packageName: 'user', messageName: 'User' })
        .setFieldProtobuf('email', { fieldNumber: 1 })
        .setFieldProtobuf('age', { fieldNumber: 2, type: 'int32' });

      const proto = schema.getProtobufSchema();

      expect(proto).toContain('package user;');
      expect(proto).toContain('message User {');
      expect(proto).toContain('email = 1');
      expect(proto).toContain('int32 age = 2');
    });
  });

  describe('toZod compatibility', () => {
    it('toZod returns Zod v4 schema', () => {
      const schema = zm.object({ name: zm.string() });
      const zodSchema = schema.toZod();

      // Verify it's a valid Zod schema
      expect(zodSchema.parse({ name: 'test' })).toEqual({ name: 'test' });
    });

    it('shape contains Zod v4 schemas', () => {
      const schema = zm.object({
        name: zm.string(),
        age: zm.number(),
      });

      // Verify shape schemas work
      const nameSchema = schema.shape.name;
      expect(nameSchema.parse('test')).toBe('test');
    });
  });
});
