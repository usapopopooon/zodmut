import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { zodmut, toProtobufSchema } from '../src';

const zm = zodmut(z);

describe('Protobuf Support', () => {
  describe('Schema-level Protobuf Metadata', () => {
    it('setProtobuf sets message metadata', () => {
      const schema = zm.object({ email: zm.string() }).setProtobuf({
        packageName: 'user',
        messageName: 'User',
      });

      const meta = schema.getProtobufMeta();
      expect(meta.packageName).toBe('user');
      expect(meta.messageName).toBe('User');
    });

    it('setProtobuf with all options', () => {
      const schema = zm.object({ email: zm.string() }).setProtobuf({
        packageName: 'user.service',
        messageName: 'UserRequest',
        typePrefix: 'Api',
        comment: 'User request message',
        imports: ['google/protobuf/timestamp.proto'],
        options: { java_package: 'com.example.user' },
      });

      const meta = schema.getProtobufMeta();
      expect(meta.packageName).toBe('user.service');
      expect(meta.messageName).toBe('UserRequest');
      expect(meta.typePrefix).toBe('Api');
      expect(meta.comment).toBe('User request message');
      expect(meta.imports).toContain('google/protobuf/timestamp.proto');
      expect(meta.options?.java_package).toBe('com.example.user');
    });

    it('setProtobuf returns new instance', () => {
      const schema = zm.object({ email: zm.string() });
      const withProtobuf = schema.setProtobuf({ packageName: 'test' });

      expect(schema.getProtobufMeta().packageName).toBeUndefined();
      expect(withProtobuf.getProtobufMeta().packageName).toBe('test');
    });
  });

  describe('Field-level Protobuf Metadata', () => {
    it('setFieldProtobuf sets field metadata', () => {
      const schema = zm
        .object({ email: zm.string(), age: zm.number() })
        .setFieldProtobuf('email', { fieldNumber: 1, comment: 'User email' })
        .setFieldProtobuf('age', { fieldNumber: 2, type: 'int32' });

      const emailMeta = schema.getFieldProtobuf('email');
      expect(emailMeta?.fieldNumber).toBe(1);
      expect(emailMeta?.comment).toBe('User email');

      const ageMeta = schema.getFieldProtobuf('age');
      expect(ageMeta?.fieldNumber).toBe(2);
      expect(ageMeta?.type).toBe('int32');
    });

    it('getAllFieldProtobuf returns all field metadata', () => {
      const schema = zm
        .object({ email: zm.string(), name: zm.string() })
        .setFieldProtobuf('email', { fieldNumber: 1 })
        .setFieldProtobuf('name', { fieldNumber: 2 });

      const allMeta = schema.getAllFieldProtobuf();

      expect(allMeta).toEqual({
        email: { fieldNumber: 1 },
        name: { fieldNumber: 2 },
      });
    });

    it('field metadata is preserved through mutable operations', () => {
      const schema = zm
        .object({ email: zm.string() })
        .setFieldProtobuf('email', { fieldNumber: 1 })
        .mutable();

      const updated = schema.addField('name', zm.string());

      expect(updated.getFieldProtobuf('email')?.fieldNumber).toBe(1);
    });

    it('field metadata is removed when field is removed', () => {
      const schema = zm
        .object({ email: zm.string(), name: zm.string() })
        .setFieldProtobuf('email', { fieldNumber: 1 })
        .setFieldProtobuf('name', { fieldNumber: 2 })
        .mutable();

      const updated = schema.removeField('name');

      expect(updated.getFieldProtobuf('email')?.fieldNumber).toBe(1);
      expect(updated.getFieldProtobuf('name')).toBeUndefined();
    });
  });

  describe('getProtobufSchema()', () => {
    it('generates basic protobuf schema', () => {
      const schema = zm
        .object({
          email: zm.string(),
          age: zm.number(),
          active: zm.boolean(),
        })
        .setProtobuf({ packageName: 'user', messageName: 'User' });

      const proto = schema.getProtobufSchema();

      expect(proto).toContain('syntax = "proto3";');
      expect(proto).toContain('package user;');
      expect(proto).toContain('message User {');
      expect(proto).toContain('string email');
      expect(proto).toContain('double age');
      expect(proto).toContain('bool active');
    });

    it('includes field numbers', () => {
      const schema = zm
        .object({ email: zm.string(), name: zm.string() })
        .setProtobuf({ packageName: 'user', messageName: 'User' })
        .setFieldProtobuf('email', { fieldNumber: 1 })
        .setFieldProtobuf('name', { fieldNumber: 2 });

      const proto = schema.getProtobufSchema();

      expect(proto).toContain('email = 1');
      expect(proto).toContain('name = 2');
    });

    it('handles optional fields', () => {
      const schema = zm
        .object({
          email: zm.string(),
          nickname: zm.string().optional(),
        })
        .setProtobuf({ packageName: 'user', messageName: 'User' });

      const proto = schema.getProtobufSchema();

      expect(proto).toContain('string email');
      expect(proto).toContain('optional string nickname');
    });

    it('handles arrays as repeated', () => {
      const schema = zm
        .object({
          tags: zm.array(z.string()),
        })
        .setProtobuf({ packageName: 'item', messageName: 'Item' });

      const proto = schema.getProtobufSchema();

      expect(proto).toContain('repeated string tags');
    });

    it('includes field comments', () => {
      const schema = zm
        .object({ email: zm.string() })
        .setProtobuf({ packageName: 'user', messageName: 'User' })
        .setFieldProtobuf('email', { fieldNumber: 1, comment: 'User email address' });

      const proto = schema.getProtobufSchema();

      expect(proto).toContain('// User email address');
    });

    it('handles type overrides', () => {
      const schema = zm
        .object({ age: zm.number(), id: zm.number() })
        .setProtobuf({ packageName: 'user', messageName: 'User' })
        .setFieldProtobuf('age', { type: 'int32' })
        .setFieldProtobuf('id', { type: 'fixed64' });

      const proto = schema.getProtobufSchema();

      expect(proto).toContain('int32 age');
      expect(proto).toContain('fixed64 id');
    });

    it('handles deprecated fields', () => {
      const schema = zm
        .object({ oldField: zm.string() })
        .setProtobuf({ packageName: 'test', messageName: 'Test' })
        .setFieldProtobuf('oldField', { fieldNumber: 1, deprecated: true });

      const proto = schema.getProtobufSchema();

      expect(proto).toContain('[deprecated = true]');
    });
  });

  describe('toProtobufSchema utility function', () => {
    it('works with plain Zod schemas', () => {
      const zodSchema = z.object({
        name: z.string(),
        age: z.number(),
      });

      const proto = toProtobufSchema(zodSchema, undefined, {
        packageName: 'user',
        messageName: 'User',
      });

      expect(proto).toContain('syntax = "proto3";');
      expect(proto).toContain('package user;');
      expect(proto).toContain('message User {');
    });

    it('works with zodmut schemas', () => {
      const schema = zm.object({
        email: zm.string(),
      });

      const proto = toProtobufSchema(schema, undefined, {
        packageName: 'user',
        messageName: 'User',
      });

      expect(proto).toContain('message User {');
      expect(proto).toContain('string email');
    });
  });

  describe('Protobuf preservation through operations', () => {
    it('preserves schema metadata through pick()', () => {
      const schema = zm
        .object({ email: zm.string(), name: zm.string(), age: zm.number() })
        .setProtobuf({ packageName: 'user', messageName: 'User' })
        .setFieldProtobuf('email', { fieldNumber: 1 });

      const picked = schema.pick(['email', 'name']);

      expect(picked.getProtobufMeta().packageName).toBe('user');
      expect(picked.getFieldProtobuf('email')?.fieldNumber).toBe(1);
    });

    it('preserves schema metadata through omit()', () => {
      const schema = zm
        .object({ email: zm.string(), name: zm.string(), age: zm.number() })
        .setProtobuf({ packageName: 'user', messageName: 'User' })
        .setFieldProtobuf('email', { fieldNumber: 1 });

      const omitted = schema.omit(['age']);

      expect(omitted.getProtobufMeta().packageName).toBe('user');
      expect(omitted.getFieldProtobuf('email')?.fieldNumber).toBe(1);
    });

    it('merges Protobuf metadata in merge()', () => {
      const schema1 = zm
        .object({ email: zm.string() })
        .setProtobuf({ packageName: 'user' })
        .setFieldProtobuf('email', { fieldNumber: 1 });

      const schema2 = zm
        .object({ name: zm.string() })
        .setProtobuf({ messageName: 'Combined' })
        .setFieldProtobuf('name', { fieldNumber: 2 });

      const merged = schema1.merge(schema2);

      const meta = merged.getProtobufMeta();
      expect(meta.packageName).toBe('user');
      expect(meta.messageName).toBe('Combined');
      expect(merged.getFieldProtobuf('email')?.fieldNumber).toBe(1);
      expect(merged.getFieldProtobuf('name')?.fieldNumber).toBe(2);
    });

    it('preserves Protobuf through extend()', () => {
      const schema = zm
        .object({ email: zm.string() })
        .setProtobuf({ packageName: 'user' })
        .setFieldProtobuf('email', { fieldNumber: 1 });

      const extended = schema.extend({ name: zm.string() });

      expect(extended.getProtobufMeta().packageName).toBe('user');
      expect(extended.getFieldProtobuf('email')?.fieldNumber).toBe(1);
    });

    it('preserves Protobuf through freeze()', () => {
      const mutable = zm
        .object({ email: zm.string() })
        .setProtobuf({ packageName: 'user' })
        .setFieldProtobuf('email', { fieldNumber: 1 })
        .mutable();

      const updated = mutable.addField('name', zm.string());
      const frozen = updated.freeze();

      expect(frozen.getProtobufMeta().packageName).toBe('user');
      expect(frozen.getFieldProtobuf('email')?.fieldNumber).toBe(1);
    });
  });

  describe('Complex Schema Generation', () => {
    it('handles nested objects', () => {
      const schema = zm
        .object({
          user: zm.object({
            name: zm.string(),
            email: zm.string(),
          }),
        })
        .setProtobuf({ packageName: 'api', messageName: 'Request' });

      const proto = schema.getProtobufSchema();

      expect(proto).toContain('message Request_User {');
      expect(proto).toContain('Request_User user');
    });

    it('handles enums', () => {
      const schema = zm
        .object({
          status: z.enum(['active', 'inactive', 'pending']),
        })
        .setProtobuf({ packageName: 'user', messageName: 'User' });

      const proto = schema.getProtobufSchema();

      expect(proto).toContain('enum User_Status {');
      expect(proto).toContain('ACTIVE');
      expect(proto).toContain('INACTIVE');
      expect(proto).toContain('PENDING');
    });

    it('handles bigint as int64', () => {
      const schema = zm
        .object({
          id: z.bigint(),
        })
        .setProtobuf({ packageName: 'item', messageName: 'Item' });

      const proto = schema.getProtobufSchema();

      expect(proto).toContain('int64 id');
    });

    it('includes imports for well-known types', () => {
      const schema = zm
        .object({
          createdAt: z.date(),
        })
        .setProtobuf({ packageName: 'item', messageName: 'Item' });

      const proto = schema.getProtobufSchema();

      expect(proto).toContain('import "google/protobuf/timestamp.proto"');
      expect(proto).toContain('google.protobuf.Timestamp createdAt');
    });
  });

  describe('Integration with OpenAPI Metadata', () => {
    it('works with both OpenAPI and Protobuf metadata', () => {
      const schema = zm
        .object({ email: zm.string() })
        .openapi('UserSchema', { description: 'User object' })
        .setProtobuf({ packageName: 'user', messageName: 'User' })
        .setFieldOpenAPI('email', { format: 'email' })
        .setFieldProtobuf('email', { fieldNumber: 1 });

      // OpenAPI metadata
      expect(schema.getOpenAPIMeta().refId).toBe('UserSchema');
      expect(schema.getFieldOpenAPI('email')?.format).toBe('email');

      // Protobuf metadata
      expect(schema.getProtobufMeta().packageName).toBe('user');
      expect(schema.getFieldProtobuf('email')?.fieldNumber).toBe(1);

      // Both outputs work
      const openAPISchema = schema.getOpenAPISchema();
      expect(openAPISchema.properties.email.format).toBe('email');

      const proto = schema.getProtobufSchema();
      expect(proto).toContain('package user;');
    });
  });

  describe('Record/Map types', () => {
    it('handles record types as maps', () => {
      const schema = zm
        .object({
          metadata: z.record(z.string(), z.number()),
        })
        .setProtobuf({ packageName: 'item', messageName: 'Item' });

      const proto = schema.getProtobufSchema();

      expect(proto).toContain('map<string, double> metadata');
    });
  });

  describe('ZodAny and ZodUnknown', () => {
    it('handles ZodAny with protobuf.Any import', () => {
      const schema = zm
        .object({
          payload: z.any(),
        })
        .setProtobuf({ packageName: 'msg', messageName: 'Message' });

      const proto = schema.getProtobufSchema();

      expect(proto).toContain('import "google/protobuf/any.proto"');
      expect(proto).toContain('google.protobuf.Any payload');
    });

    it('handles ZodUnknown with protobuf.Any import', () => {
      const schema = zm
        .object({
          data: z.unknown(),
        })
        .setProtobuf({ packageName: 'msg', messageName: 'Message' });

      const proto = schema.getProtobufSchema();

      expect(proto).toContain('import "google/protobuf/any.proto"');
      expect(proto).toContain('google.protobuf.Any data');
    });
  });

  describe('Field options', () => {
    it('handles jsonName option', () => {
      const schema = zm
        .object({ userName: zm.string() })
        .setProtobuf({ packageName: 'user', messageName: 'User' })
        .setFieldProtobuf('userName', { fieldNumber: 1, jsonName: 'user_name' });

      const proto = schema.getProtobufSchema();

      expect(proto).toContain('json_name = "user_name"');
    });
  });
});
