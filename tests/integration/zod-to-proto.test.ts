/**
 * Integration tests for Protocol Buffers generation compatibility
 *
 * These tests verify that zodmut schemas work correctly with
 * external protobuf libraries and zodmut's built-in getProtobufSchema().
 *
 * Note: @globalart/zod-to-proto generates service definitions.
 * zodmut's getProtobufSchema() generates message definitions.
 */
import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { zodToProtobufService } from '@globalart/zod-to-proto';
import { zodmut } from '../../src';

const zm = zodmut(z);

describe('Protocol Buffers Integration', () => {
  describe('@globalart/zod-to-proto compatibility', () => {
    it('zodmut toZod() output is compatible with zodToProtobufService', () => {
      const UserSchema = zm.object({
        id: zm.string(),
        email: zm.string(),
        age: zm.number(),
      });

      // Should not throw when passing zodmut schema
      expect(() => {
        zodToProtobufService({
          serviceName: 'UserService',
          methods: {
            getUser: {
              input: UserSchema.toZod(),
              output: UserSchema.toZod(),
            },
          },
        });
      }).not.toThrow();
    });

    it('modified schemas are compatible', () => {
      const BaseSchema = zm.object({
        id: zm.string(),
      });

      const ExtendedSchema = BaseSchema.mutable()
        .addField('name', zm.string())
        .addField('email', zm.string())
        .freeze();

      expect(() => {
        zodToProtobufService({
          serviceName: 'ExtendedUserService',
          methods: {
            getData: {
              input: ExtendedSchema.toZod(),
              output: ExtendedSchema.toZod(),
            },
          },
        });
      }).not.toThrow();
    });

    it('picked/omitted schemas are compatible', () => {
      const FullSchema = zm.object({
        id: zm.string(),
        email: zm.string(),
        password: zm.string(),
        name: zm.string(),
      });

      const PublicSchema = FullSchema.pick(['id', 'email', 'name']);
      const SafeSchema = FullSchema.omit(['password']);

      expect(() => {
        zodToProtobufService({
          serviceName: 'UserService',
          methods: {
            getPublic: {
              input: z.object({ id: z.string() }),
              output: PublicSchema.toZod(),
            },
            getSafe: {
              input: z.object({ id: z.string() }),
              output: SafeSchema.toZod(),
            },
          },
        });
      }).not.toThrow();
    });

    it('complex types are compatible', () => {
      const AddressSchema = zm.object({
        street: zm.string(),
        city: zm.string(),
      });

      const UserSchema = zm.object({
        name: zm.string(),
        address: AddressSchema,
        tags: zm.array(z.string()),
        isActive: zm.boolean(),
        status: z.enum(['active', 'inactive']),
      });

      expect(() => {
        zodToProtobufService({
          serviceName: 'ComplexService',
          methods: {
            getData: {
              input: UserSchema.toZod(),
              output: UserSchema.toZod(),
            },
          },
        });
      }).not.toThrow();
    });
  });

  describe('zodmut getProtobufSchema()', () => {
    it('generates proto without external library', () => {
      const UserSchema = zm
        .object({
          id: zm.string(),
          email: zm.string(),
          age: zm.number(),
        })
        .setProtobuf({ packageName: 'user', messageName: 'User' })
        .setFieldProtobuf('id', { fieldNumber: 1 })
        .setFieldProtobuf('email', { fieldNumber: 2 })
        .setFieldProtobuf('age', { fieldNumber: 3, type: 'int32' });

      const proto = UserSchema.getProtobufSchema();

      expect(proto).toContain('syntax = "proto3"');
      expect(proto).toContain('package user');
      expect(proto).toContain('message User');
      expect(proto).toContain('string id = 1');
      expect(proto).toContain('string email = 2');
      expect(proto).toContain('int32 age = 3');
    });

    it('handles optional fields', () => {
      const UserSchema = zm
        .object({
          id: zm.string(),
          nickname: zm.string().optional(),
        })
        .setProtobuf({ packageName: 'user', messageName: 'User' });

      const proto = UserSchema.getProtobufSchema();

      expect(proto).toContain('string id');
      expect(proto).toContain('optional string nickname');
    });

    it('handles arrays as repeated', () => {
      const UserSchema = zm
        .object({
          name: zm.string(),
          tags: zm.array(z.string()),
        })
        .setProtobuf({ packageName: 'user', messageName: 'User' });

      const proto = UserSchema.getProtobufSchema();

      expect(proto).toContain('repeated string tags');
    });

    it('handles nested objects', () => {
      const UserSchema = zm
        .object({
          name: zm.string(),
          address: zm.object({
            street: zm.string(),
            city: zm.string(),
          }),
        })
        .setProtobuf({ packageName: 'user', messageName: 'User' });

      const proto = UserSchema.getProtobufSchema();

      expect(proto).toContain('message User');
      expect(proto).toContain('User_Address address');
    });

    it('handles enums', () => {
      const UserSchema = zm
        .object({
          name: zm.string(),
          status: z.enum(['active', 'inactive', 'pending']),
        })
        .setProtobuf({ packageName: 'user', messageName: 'User' });

      const proto = UserSchema.getProtobufSchema();

      expect(proto).toContain('enum User_Status');
      expect(proto).toContain('ACTIVE');
      expect(proto).toContain('INACTIVE');
      expect(proto).toContain('PENDING');
    });

    it('handles field comments and deprecation', () => {
      const UserSchema = zm
        .object({
          id: zm.string(),
          oldField: zm.string(),
        })
        .setProtobuf({ packageName: 'user', messageName: 'User' })
        .setFieldProtobuf('id', { fieldNumber: 1, comment: 'Unique identifier' })
        .setFieldProtobuf('oldField', { fieldNumber: 2, deprecated: true });

      const proto = UserSchema.getProtobufSchema();

      expect(proto).toContain('// Unique identifier');
      expect(proto).toContain('[deprecated = true]');
    });

    it('modified schemas generate correct proto', () => {
      const BaseSchema = zm.object({
        id: zm.string(),
      });

      const ExtendedSchema = BaseSchema.mutable()
        .addField('name', zm.string())
        .addField('email', zm.string())
        .freeze()
        .setProtobuf({ packageName: 'user', messageName: 'ExtendedUser' });

      const proto = ExtendedSchema.getProtobufSchema();

      expect(proto).toContain('message ExtendedUser');
      expect(proto).toContain('string id');
      expect(proto).toContain('string name');
      expect(proto).toContain('string email');
    });

    it('picked schemas generate correct proto', () => {
      const FullSchema = zm
        .object({
          id: zm.string(),
          email: zm.string(),
          password: zm.string(),
          name: zm.string(),
        })
        .setFieldProtobuf('id', { fieldNumber: 1 })
        .setFieldProtobuf('email', { fieldNumber: 2 })
        .setFieldProtobuf('password', { fieldNumber: 3 })
        .setFieldProtobuf('name', { fieldNumber: 4 });

      const PublicSchema = FullSchema.pick(['id', 'email', 'name']).setProtobuf({
        packageName: 'user',
        messageName: 'PublicUser',
      });

      const proto = PublicSchema.getProtobufSchema();

      expect(proto).toContain('message PublicUser');
      expect(proto).toContain('string id');
      expect(proto).toContain('string email');
      expect(proto).toContain('string name');
      expect(proto).not.toContain('password');

      // Field numbers should be preserved
      expect(proto).toContain('id = 1');
      expect(proto).toContain('email = 2');
      expect(proto).toContain('name = 4');
    });
  });

  describe('Metadata control comparison', () => {
    it('zodmut provides fine-grained control over proto generation', () => {
      const UserSchema = zm
        .object({
          id: zm.string(),
          age: zm.number(),
        })
        .setProtobuf({
          packageName: 'user.service.v1',
          messageName: 'UserRequest',
          comment: 'User request message',
          options: { java_package: 'com.example.user.v1' },
        })
        .setFieldProtobuf('id', {
          fieldNumber: 1,
          comment: 'Unique identifier',
        })
        .setFieldProtobuf('age', {
          fieldNumber: 2,
          type: 'int32',
          comment: 'User age in years',
        });

      const proto = UserSchema.getProtobufSchema();

      // Package name with nested namespaces
      expect(proto).toContain('package user.service.v1');

      // Custom message name
      expect(proto).toContain('message UserRequest');

      // Message comment
      expect(proto).toContain('// User request message');

      // Field comments
      expect(proto).toContain('// Unique identifier');
      expect(proto).toContain('// User age in years');

      // Explicit field numbers
      expect(proto).toContain('id = 1');
      expect(proto).toContain('age = 2');

      // Type override
      expect(proto).toContain('int32 age');

      // Options
      expect(proto).toContain('option java_package = "com.example.user.v1"');
    });
  });
});
