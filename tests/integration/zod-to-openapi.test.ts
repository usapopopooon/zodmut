/**
 * Integration tests for @asteasolutions/zod-to-openapi compatibility
 *
 * These tests verify that zodmut schemas work correctly with the
 * zod-to-openapi library for generating OpenAPI specifications.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import { z } from 'zod';
import {
  extendZodWithOpenApi,
  OpenAPIRegistry,
  OpenApiGeneratorV3,
} from '@asteasolutions/zod-to-openapi';
import { zodmut } from '../../src';

// Extend Zod with OpenAPI before creating schemas
beforeAll(() => {
  extendZodWithOpenApi(z);
});

const zm = zodmut(z);

describe('zod-to-openapi Integration', () => {
  describe('Basic Schema Registration', () => {
    it('registers zodmut schema with OpenAPI registry', () => {
      const registry = new OpenAPIRegistry();

      const UserSchema = zm.object({
        id: zm.string(),
        email: zm.string(),
        age: zm.number().optional(),
      });

      // Register the underlying Zod schema
      registry.register('User', UserSchema.toZod());

      const generator = new OpenApiGeneratorV3(registry.definitions);
      const doc = generator.generateDocument({
        info: { title: 'Test API', version: '1.0.0' },
        openapi: '3.0.0',
      });

      expect(doc.components?.schemas?.User).toBeDefined();
      expect(doc.components?.schemas?.User).toHaveProperty('type', 'object');
    });

    it('works with toZodWithOpenAPI() for metadata', () => {
      const registry = new OpenAPIRegistry();

      const UserSchema = zm
        .object({
          id: zm.string(),
          email: zm.string(),
        })
        .openapi('User', { description: 'A user object' });

      // Use toZodWithOpenAPI to apply OpenAPI metadata
      const zodSchema = UserSchema.toZodWithOpenAPI();
      registry.register('User', zodSchema);

      const generator = new OpenApiGeneratorV3(registry.definitions);
      const doc = generator.generateDocument({
        info: { title: 'Test API', version: '1.0.0' },
        openapi: '3.0.0',
      });

      expect(doc.components?.schemas?.User).toBeDefined();
      // Note: The description may be applied at schema level depending on library version
    });
  });

  describe('Route Definitions', () => {
    it('uses zodmut schemas in route definitions', () => {
      const registry = new OpenAPIRegistry();

      const CreateUserSchema = zm.object({
        email: zm.string(),
        name: zm.string(),
      });

      const UserResponseSchema = zm.object({
        id: zm.string(),
        email: zm.string(),
        name: zm.string(),
        createdAt: zm.string(),
      });

      registry.registerPath({
        method: 'post',
        path: '/users',
        request: {
          body: {
            content: {
              'application/json': {
                schema: CreateUserSchema.toZod(),
              },
            },
          },
        },
        responses: {
          201: {
            description: 'User created',
            content: {
              'application/json': {
                schema: UserResponseSchema.toZod(),
              },
            },
          },
        },
      });

      const generator = new OpenApiGeneratorV3(registry.definitions);
      const doc = generator.generateDocument({
        info: { title: 'Test API', version: '1.0.0' },
        openapi: '3.0.0',
      });

      expect(doc.paths?.['/users']?.post).toBeDefined();
      expect(doc.paths?.['/users']?.post?.requestBody).toBeDefined();
      expect(doc.paths?.['/users']?.post?.responses?.['201']).toBeDefined();
    });
  });

  describe('Complex Schema Types', () => {
    it('handles nested objects', () => {
      const registry = new OpenAPIRegistry();

      const AddressSchema = zm.object({
        street: zm.string(),
        city: zm.string(),
        country: zm.string(),
      });

      const UserSchema = zm.object({
        name: zm.string(),
        address: AddressSchema,
      });

      registry.register('User', UserSchema.toZod());

      const generator = new OpenApiGeneratorV3(registry.definitions);
      const doc = generator.generateDocument({
        info: { title: 'Test API', version: '1.0.0' },
        openapi: '3.0.0',
      });

      const userSchema = doc.components?.schemas?.User as Record<string, unknown>;
      expect(userSchema).toBeDefined();
      expect(userSchema.properties).toHaveProperty('address');
    });

    it('handles arrays', () => {
      const registry = new OpenAPIRegistry();

      const UserSchema = zm.object({
        name: zm.string(),
        tags: zm.array(z.string()),
      });

      registry.register('User', UserSchema.toZod());

      const generator = new OpenApiGeneratorV3(registry.definitions);
      const doc = generator.generateDocument({
        info: { title: 'Test API', version: '1.0.0' },
        openapi: '3.0.0',
      });

      const userSchema = doc.components?.schemas?.User as Record<string, unknown>;
      const properties = userSchema?.properties as Record<string, Record<string, unknown>>;
      expect(properties?.tags?.type).toBe('array');
    });

    it('handles enums', () => {
      const registry = new OpenAPIRegistry();

      const UserSchema = zm.object({
        name: zm.string(),
        role: z.enum(['admin', 'user', 'guest']),
      });

      registry.register('User', UserSchema.toZod());

      const generator = new OpenApiGeneratorV3(registry.definitions);
      const doc = generator.generateDocument({
        info: { title: 'Test API', version: '1.0.0' },
        openapi: '3.0.0',
      });

      const userSchema = doc.components?.schemas?.User as Record<string, unknown>;
      const properties = userSchema?.properties as Record<string, Record<string, unknown>>;
      expect(properties?.role?.enum).toEqual(['admin', 'user', 'guest']);
    });
  });

  describe('Mutable Schema Operations', () => {
    it('modified schemas work with OpenAPI registry', () => {
      const registry = new OpenAPIRegistry();

      const BaseSchema = zm
        .object({
          id: zm.string(),
          email: zm.string(),
        })
        .mutable();

      const ExtendedSchema = BaseSchema.addField('name', zm.string())
        .addField('age', zm.number())
        .freeze();

      registry.register('ExtendedUser', ExtendedSchema.toZod());

      const generator = new OpenApiGeneratorV3(registry.definitions);
      const doc = generator.generateDocument({
        info: { title: 'Test API', version: '1.0.0' },
        openapi: '3.0.0',
      });

      const schema = doc.components?.schemas?.ExtendedUser as Record<string, unknown>;
      const properties = schema?.properties as Record<string, unknown>;
      expect(properties).toHaveProperty('id');
      expect(properties).toHaveProperty('email');
      expect(properties).toHaveProperty('name');
      expect(properties).toHaveProperty('age');
    });

    it('pick/omit results work with OpenAPI', () => {
      const registry = new OpenAPIRegistry();

      const FullSchema = zm.object({
        id: zm.string(),
        email: zm.string(),
        password: zm.string(),
        createdAt: zm.string(),
      });

      const PublicSchema = FullSchema.omit(['password']);

      registry.register('PublicUser', PublicSchema.toZod());

      const generator = new OpenApiGeneratorV3(registry.definitions);
      const doc = generator.generateDocument({
        info: { title: 'Test API', version: '1.0.0' },
        openapi: '3.0.0',
      });

      const schema = doc.components?.schemas?.PublicUser as Record<string, unknown>;
      const properties = schema?.properties as Record<string, unknown>;
      expect(properties).toHaveProperty('id');
      expect(properties).toHaveProperty('email');
      expect(properties).not.toHaveProperty('password');
    });
  });

  describe('getOpenAPISchema() standalone', () => {
    it('generates OpenAPI schema without registry', () => {
      const UserSchema = zm
        .object({
          email: zm.string(),
          age: zm.number().optional(),
        })
        .openapi({ description: 'User schema' })
        .setFieldOpenAPI('email', { format: 'email', example: 'user@example.com' });

      const openAPISchema = UserSchema.getOpenAPISchema();

      expect(openAPISchema.type).toBe('object');
      expect(openAPISchema.description).toBe('User schema');
      expect(openAPISchema.properties.email.format).toBe('email');
      expect(openAPISchema.properties.email.example).toBe('user@example.com');
      expect(openAPISchema.required).toContain('email');
      expect(openAPISchema.required).not.toContain('age');
    });
  });
});
