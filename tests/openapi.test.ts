import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { zodmut, toOpenAPISchema } from '../src';

const zm = zodmut(z);

describe('OpenAPI Support', () => {
  describe('Schema-level OpenAPI Metadata', () => {
    it('openapi() with refId sets reference ID', () => {
      const schema = zm.object({ email: zm.string() }).openapi('UserSchema');

      expect(schema.getOpenAPIMeta().refId).toBe('UserSchema');
    });

    it('openapi() with metadata sets description and example', () => {
      const schema = zm.object({ email: zm.string() }).openapi({
        description: 'User object',
        example: { email: 'user@example.com' },
      });

      const meta = schema.getOpenAPIMeta();
      expect(meta.description).toBe('User object');
      expect(meta.example).toEqual({ email: 'user@example.com' });
    });

    it('openapi() with refId and metadata combines both', () => {
      const schema = zm
        .object({ email: zm.string() })
        .openapi('UserSchema', { description: 'User object' });

      const meta = schema.getOpenAPIMeta();
      expect(meta.refId).toBe('UserSchema');
      expect(meta.description).toBe('User object');
    });

    it('openapi() returns new instance', () => {
      const schema = zm.object({ email: zm.string() });
      const withOpenAPI = schema.openapi('UserSchema');

      expect(schema.getOpenAPIMeta().refId).toBeUndefined();
      expect(withOpenAPI.getOpenAPIMeta().refId).toBe('UserSchema');
    });
  });

  describe('Field-level OpenAPI Metadata', () => {
    it('setFieldOpenAPI sets field metadata', () => {
      const schema = zm
        .object({ email: zm.string(), age: zm.number() })
        .setFieldOpenAPI('email', {
          format: 'email',
          example: 'user@example.com',
        })
        .setFieldOpenAPI('age', {
          minimum: 0,
          maximum: 150,
          example: 25,
        });

      const emailMeta = schema.getFieldOpenAPI('email');
      expect(emailMeta?.format).toBe('email');
      expect(emailMeta?.example).toBe('user@example.com');

      const ageMeta = schema.getFieldOpenAPI('age');
      expect(ageMeta?.minimum).toBe(0);
      expect(ageMeta?.maximum).toBe(150);
    });

    it('getAllFieldOpenAPI returns all field metadata', () => {
      const schema = zm
        .object({ email: zm.string(), name: zm.string() })
        .setFieldOpenAPI('email', { format: 'email' })
        .setFieldOpenAPI('name', { minLength: 1 });

      const allMeta = schema.getAllFieldOpenAPI();

      expect(allMeta).toEqual({
        email: { format: 'email' },
        name: { minLength: 1 },
      });
    });

    it('field metadata is preserved through mutable operations', () => {
      const schema = zm
        .object({ email: zm.string() })
        .setFieldOpenAPI('email', { format: 'email' })
        .mutable();

      const updated = schema.addField('name', zm.string());

      expect(updated.getFieldOpenAPI('email')?.format).toBe('email');
    });

    it('field metadata is removed when field is removed', () => {
      const schema = zm
        .object({ email: zm.string(), name: zm.string() })
        .setFieldOpenAPI('email', { format: 'email' })
        .setFieldOpenAPI('name', { minLength: 1 })
        .mutable();

      const updated = schema.removeField('name');

      expect(updated.getFieldOpenAPI('email')?.format).toBe('email');
      expect(updated.getFieldOpenAPI('name')).toBeUndefined();
    });
  });

  describe('getOpenAPISchema()', () => {
    it('generates OpenAPI JSON Schema from zodmut schema', () => {
      const schema = zm
        .object({
          email: zm.string(),
          age: zm.number().optional(),
          active: zm.boolean(),
        })
        .openapi({ description: 'User object' });

      const openAPISchema = schema.getOpenAPISchema();

      expect(openAPISchema.type).toBe('object');
      expect(openAPISchema.description).toBe('User object');
      expect(openAPISchema.properties.email).toEqual({ type: 'string' });
      expect(openAPISchema.properties.age).toEqual({ type: 'number' });
      expect(openAPISchema.properties.active).toEqual({ type: 'boolean' });
      expect(openAPISchema.required).toContain('email');
      expect(openAPISchema.required).toContain('active');
      expect(openAPISchema.required).not.toContain('age');
    });

    it('includes field-level OpenAPI metadata', () => {
      const schema = zm.object({ email: zm.string() }).setFieldOpenAPI('email', {
        format: 'email',
        example: 'user@example.com',
        description: 'User email address',
      });

      const openAPISchema = schema.getOpenAPISchema();

      expect(openAPISchema.properties.email).toEqual({
        type: 'string',
        format: 'email',
        example: 'user@example.com',
        description: 'User email address',
      });
    });

    it('handles nested objects', () => {
      const schema = zm.object({
        user: zm.object({
          name: zm.string(),
          email: zm.string(),
        }),
      });

      const openAPISchema = schema.getOpenAPISchema();

      expect(openAPISchema.properties.user.type).toBe('object');
      expect(openAPISchema.properties.user.properties.name.type).toBe('string');
      expect(openAPISchema.properties.user.properties.email.type).toBe('string');
    });

    it('handles arrays', () => {
      const schema = zm.object({
        tags: zm.array(z.string()),
      });

      const openAPISchema = schema.getOpenAPISchema();

      expect(openAPISchema.properties.tags.type).toBe('array');
      expect(openAPISchema.properties.tags.items).toEqual({ type: 'string' });
    });
  });

  describe('toOpenAPISchema utility function', () => {
    it('works with plain Zod schemas', () => {
      const zodSchema = z.object({
        name: z.string(),
        age: z.number(),
      });

      const openAPISchema = toOpenAPISchema(zodSchema);

      expect(openAPISchema.type).toBe('object');
      expect(openAPISchema.properties.name.type).toBe('string');
      expect(openAPISchema.properties.age.type).toBe('number');
    });

    it('works with zodmut schemas', () => {
      const schema = zm.object({
        email: zm.string(),
      });

      const openAPISchema = toOpenAPISchema(schema);

      expect(openAPISchema.type).toBe('object');
      expect(openAPISchema.properties.email.type).toBe('string');
    });
  });

  describe('OpenAPI preservation through operations', () => {
    it('preserves schema metadata through pick()', () => {
      const schema = zm
        .object({ email: zm.string(), name: zm.string(), age: zm.number() })
        .openapi('UserSchema')
        .setFieldOpenAPI('email', { format: 'email' });

      const picked = schema.pick(['email', 'name']);

      expect(picked.getOpenAPIMeta().refId).toBe('UserSchema');
      expect(picked.getFieldOpenAPI('email')?.format).toBe('email');
    });

    it('preserves schema metadata through omit()', () => {
      const schema = zm
        .object({ email: zm.string(), name: zm.string(), age: zm.number() })
        .openapi('UserSchema')
        .setFieldOpenAPI('email', { format: 'email' });

      const omitted = schema.omit(['age']);

      expect(omitted.getOpenAPIMeta().refId).toBe('UserSchema');
      expect(omitted.getFieldOpenAPI('email')?.format).toBe('email');
    });

    it('merges OpenAPI metadata in merge()', () => {
      const schema1 = zm
        .object({ email: zm.string() })
        .openapi({ description: 'User email' })
        .setFieldOpenAPI('email', { format: 'email' });

      const schema2 = zm
        .object({ name: zm.string() })
        .openapi({ title: 'User name' })
        .setFieldOpenAPI('name', { minLength: 1 });

      const merged = schema1.merge(schema2);

      const meta = merged.getOpenAPIMeta();
      expect(meta.description).toBe('User email');
      expect(meta.title).toBe('User name');
      expect(merged.getFieldOpenAPI('email')?.format).toBe('email');
      expect(merged.getFieldOpenAPI('name')?.minLength).toBe(1);
    });

    it('preserves OpenAPI through extend()', () => {
      const schema = zm
        .object({ email: zm.string() })
        .openapi('BaseSchema')
        .setFieldOpenAPI('email', { format: 'email' });

      const extended = schema.extend({ name: zm.string() });

      expect(extended.getOpenAPIMeta().refId).toBe('BaseSchema');
      expect(extended.getFieldOpenAPI('email')?.format).toBe('email');
    });

    it('preserves OpenAPI through freeze()', () => {
      const mutable = zm
        .object({ email: zm.string() })
        .openapi('Schema')
        .setFieldOpenAPI('email', { format: 'email' })
        .mutable();

      const updated = mutable.addField('name', zm.string());
      const frozen = updated.freeze();

      expect(frozen.getOpenAPIMeta().refId).toBe('Schema');
      expect(frozen.getFieldOpenAPI('email')?.format).toBe('email');
    });
  });

  describe('Integration with Form Metadata', () => {
    it('works with setFieldMeta for combined documentation', () => {
      const schema = zm
        .object({ email: zm.string() })
        .setFieldMeta('email', {
          label: 'Email Address',
          placeholder: 'Enter your email',
        })
        .setFieldOpenAPI('email', {
          format: 'email',
          description: 'User email for login',
          example: 'user@example.com',
        });

      // Form metadata
      const formMeta = schema.getFieldMeta('email');
      expect(formMeta?.label).toBe('Email Address');

      // OpenAPI metadata
      const openAPIMeta = schema.getFieldOpenAPI('email');
      expect(openAPIMeta?.format).toBe('email');

      // Combined in OpenAPI schema output
      const openAPISchema = schema.getOpenAPISchema();
      expect(openAPISchema.properties.email.format).toBe('email');
    });
  });

  describe('Enum handling', () => {
    it('handles enum fields in OpenAPI schema', () => {
      const schema = zm.object({
        status: z.enum(['active', 'inactive', 'pending']),
      });

      const openAPISchema = schema.getOpenAPISchema();

      expect(openAPISchema.properties.status.type).toBe('string');
      expect(openAPISchema.properties.status.enum).toEqual(['active', 'inactive', 'pending']);
    });
  });

  describe('Field metadata options', () => {
    it('handles all field metadata options', () => {
      const schema = zm.object({ value: zm.number() }).setFieldOpenAPI('value', {
        default: 0,
        deprecated: true,
        readOnly: true,
        writeOnly: false,
        minimum: 0,
        maximum: 100,
        minLength: 1,
        maxLength: 10,
        pattern: '^[a-z]+$',
      });

      const openAPISchema = schema.getOpenAPISchema();

      expect(openAPISchema.properties.value.default).toBe(0);
      expect(openAPISchema.properties.value.deprecated).toBe(true);
      expect(openAPISchema.properties.value.readOnly).toBe(true);
      expect(openAPISchema.properties.value.minimum).toBe(0);
      expect(openAPISchema.properties.value.maximum).toBe(100);
      expect(openAPISchema.properties.value.minLength).toBe(1);
      expect(openAPISchema.properties.value.maxLength).toBe(10);
      expect(openAPISchema.properties.value.pattern).toBe('^[a-z]+$');
    });

    it('handles required field override', () => {
      const schema = zm
        .object({ optField: zm.string().optional() })
        .setFieldOpenAPI('optField', { required: true });

      const openAPISchema = schema.getOpenAPISchema();

      expect(openAPISchema.required).toContain('optField');
    });
  });

  describe('Schema-level metadata', () => {
    it('includes title in schema', () => {
      const schema = zm.object({ name: zm.string() }).openapi({
        title: 'User Schema',
        deprecated: true,
        example: { name: 'John' },
      });

      const openAPISchema = schema.getOpenAPISchema();

      expect(openAPISchema.title).toBe('User Schema');
      expect(openAPISchema.deprecated).toBe(true);
      expect(openAPISchema.example).toEqual({ name: 'John' });
    });
  });

  describe('Object optional/nullable', () => {
    it('optional() wraps object schema', () => {
      const schema = zm.object({ name: zm.string() }).optional();

      expect(schema.safeParse({ name: 'John' }).success).toBe(true);
      expect(schema.safeParse(undefined).success).toBe(true);
    });

    it('nullable() wraps object schema', () => {
      const schema = zm.object({ name: zm.string() }).nullable();

      expect(schema.safeParse({ name: 'John' }).success).toBe(true);
      expect(schema.safeParse(null).success).toBe(true);
    });
  });
});
