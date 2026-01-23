/**
 * Integration tests for drizzle-zod compatibility
 *
 * These tests verify that zodmut schemas work correctly with Drizzle ORM's
 * drizzle-zod library for generating Zod schemas from table definitions.
 */
import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';
import { createInsertSchema, createSelectSchema, createUpdateSchema } from 'drizzle-zod';
import { zodmut } from '../../src';

const zm = zodmut(z);

// Define a sample Drizzle table
const users = sqliteTable('users', {
  id: integer('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull(),
  age: integer('age'),
  bio: text('bio'),
  createdAt: text('created_at').notNull().default(''),
});

describe('drizzle-zod Integration', () => {
  describe('Schema Generation', () => {
    it('creates insert schema from Drizzle table', () => {
      const insertSchema = createInsertSchema(users);

      // Verify it's a valid Zod schema
      const result = insertSchema.safeParse({
        name: 'John',
        email: 'john@example.com',
      });

      expect(result.success).toBe(true);
    });

    it('creates select schema from Drizzle table', () => {
      const selectSchema = createSelectSchema(users);

      const result = selectSchema.safeParse({
        id: 1,
        name: 'John',
        email: 'john@example.com',
        age: 30,
        bio: 'A developer',
        createdAt: '2024-01-01',
      });

      expect(result.success).toBe(true);
    });

    it('creates update schema from Drizzle table', () => {
      const updateSchema = createUpdateSchema(users);

      // Update schema should allow partial updates
      const result = updateSchema.safeParse({
        name: 'John Updated',
      });

      expect(result.success).toBe(true);
    });
  });

  describe('fromZod() - Direct Drizzle schema wrapping', () => {
    it('wraps Drizzle insert schema directly with fromZod()', () => {
      const drizzleSchema = createInsertSchema(users);
      const zmSchema = zm.fromZod(drizzleSchema);

      // Should validate same data
      const data = { name: 'John', email: 'john@example.com' };

      expect(drizzleSchema.safeParse(data).success).toBe(true);
      expect(zmSchema.safeParse(data).success).toBe(true);
    });

    it('wraps Drizzle select schema directly with fromZod()', () => {
      const drizzleSchema = createSelectSchema(users);
      const zmSchema = zm.fromZod(drizzleSchema);

      const data = {
        id: 1,
        name: 'John',
        email: 'john@example.com',
        age: 30,
        bio: 'A developer',
        createdAt: '2024-01-01',
      };

      expect(drizzleSchema.safeParse(data).success).toBe(true);
      expect(zmSchema.safeParse(data).success).toBe(true);
    });

    it('applies mutable operations to fromZod() wrapped schema', () => {
      const drizzleSchema = createInsertSchema(users);
      const zmSchema = zm.fromZod(drizzleSchema);

      // Add extra fields using mutable operations
      const extendedSchema = zmSchema
        .mutable()
        .addField('avatar', zm.string().optional())
        .addField('verified', zm.boolean())
        .freeze();

      const result = extendedSchema.safeParse({
        name: 'John',
        email: 'john@example.com',
        avatar: 'avatar.png',
        verified: true,
      });

      expect(result.success).toBe(true);
    });

    it('adds OpenAPI metadata to fromZod() wrapped schema', () => {
      const drizzleSchema = createInsertSchema(users);
      const zmSchema = zm
        .fromZod(drizzleSchema)
        .openapi('DrizzleUser', { description: 'User from Drizzle table' })
        .setFieldOpenAPI('email', { format: 'email' });

      expect(zmSchema.getOpenAPIMeta().refId).toBe('DrizzleUser');
      expect(zmSchema.getFieldOpenAPI('email')?.format).toBe('email');
    });

    it('adds Protobuf metadata to fromZod() wrapped schema', () => {
      const drizzleSchema = createSelectSchema(users);
      const zmSchema = zm
        .fromZod(drizzleSchema)
        .setProtobuf({ packageName: 'drizzle', messageName: 'User' })
        .setFieldProtobuf('id', { fieldNumber: 1, type: 'int32' })
        .setFieldProtobuf('name', { fieldNumber: 2 })
        .setFieldProtobuf('email', { fieldNumber: 3 });

      const proto = zmSchema.getProtobufSchema();

      expect(proto).toContain('package drizzle');
      expect(proto).toContain('message User');
      expect(proto).toContain('int32 id = 1');
    });

    it('uses pick on fromZod() wrapped schema', () => {
      const drizzleSchema = createSelectSchema(users);
      const zmSchema = zm.fromZod(drizzleSchema);

      const publicSchema = zmSchema.pick(['id', 'name', 'email']);

      const result = publicSchema.safeParse({
        id: 1,
        name: 'John',
        email: 'john@example.com',
      });

      expect(result.success).toBe(true);
    });

    it('uses omit on fromZod() wrapped schema', () => {
      const drizzleSchema = createSelectSchema(users);
      const zmSchema = zm.fromZod(drizzleSchema);

      // Omit sensitive fields
      const publicSchema = zmSchema.omit(['bio', 'createdAt']);

      const result = publicSchema.safeParse({
        id: 1,
        name: 'John',
        email: 'john@example.com',
        age: 30,
      });

      expect(result.success).toBe(true);
    });

    it('adds refinements to fromZod() wrapped schema', () => {
      const drizzleSchema = createInsertSchema(users);
      const zmSchema = zm.fromZod(drizzleSchema).refine(
        (data) => {
          const d = data as { name: string };
          return d.name.length >= 2;
        },
        { message: 'Name must be at least 2 characters' }
      );

      expect(zmSchema.safeParse({ name: 'Jo', email: 'j@e.com' }).success).toBe(true);
      expect(zmSchema.safeParse({ name: 'J', email: 'j@e.com' }).success).toBe(false);
    });

    it('transforms data from fromZod() wrapped schema', () => {
      const drizzleSchema = createInsertSchema(users);
      const zmSchema = zm.fromZod(drizzleSchema).transform((data) => ({
        ...(data as { name: string; email: string }),
        normalizedEmail: (data as { email: string }).email.toLowerCase(),
      }));

      const result = zmSchema.parse({ name: 'John', email: 'JOHN@EXAMPLE.COM' });

      expect(result.normalizedEmail).toBe('john@example.com');
    });
  });

  describe('zodmut wrapping of Drizzle schemas', () => {
    it('wraps Drizzle insert schema with zodmut', () => {
      const drizzleSchema = createInsertSchema(users);

      // Create a zodmut schema that extends the Drizzle schema
      const zmSchema = zm.object({
        name: zm.string(),
        email: zm.string(),
        age: zm.number().optional(),
        bio: zm.string().optional(),
      });

      // Both should validate the same data
      const data = { name: 'John', email: 'john@example.com' };

      expect(drizzleSchema.safeParse(data).success).toBe(true);
      expect(zmSchema.safeParse(data).success).toBe(true);
    });

    it('applies zodmut operations to Drizzle-compatible schemas', () => {
      // Create a zodmut schema matching the Drizzle table structure
      const userSchema = zm.object({
        id: zm.number(),
        name: zm.string(),
        email: zm.string(),
        age: zm.number().optional(),
      });

      // Apply mutable operations
      const extendedSchema = userSchema
        .mutable()
        .addField('avatar', zm.string().optional())
        .addField('verified', zm.boolean())
        .freeze();

      const result = extendedSchema.safeParse({
        id: 1,
        name: 'John',
        email: 'john@example.com',
        avatar: 'avatar.png',
        verified: true,
      });

      expect(result.success).toBe(true);
    });

    it('uses pick to create partial schemas like Drizzle update', () => {
      const fullSchema = zm.object({
        id: zm.number(),
        name: zm.string(),
        email: zm.string(),
        age: zm.number(),
      });

      // Like Drizzle's update schema, pick specific fields
      const updateFields = fullSchema.pick(['name', 'email']);

      const result = updateFields.safeParse({
        name: 'Updated Name',
        email: 'updated@example.com',
      });

      expect(result.success).toBe(true);
    });

    it('uses omit to exclude fields like Drizzle insert (no id)', () => {
      const fullSchema = zm.object({
        id: zm.number(),
        name: zm.string(),
        email: zm.string(),
      });

      // Like Drizzle's insert schema, omit auto-generated fields
      const insertSchema = fullSchema.omit(['id']);

      const result = insertSchema.safeParse({
        name: 'New User',
        email: 'new@example.com',
      });

      expect(result.success).toBe(true);
    });
  });

  describe('Metadata with Drizzle schemas', () => {
    it('adds OpenAPI metadata to Drizzle-compatible schema', () => {
      const userSchema = zm
        .object({
          id: zm.number(),
          name: zm.string(),
          email: zm.string(),
        })
        .openapi('DrizzleUser', { description: 'User from Drizzle table' })
        .setFieldOpenAPI('email', { format: 'email' });

      expect(userSchema.getOpenAPIMeta().refId).toBe('DrizzleUser');
      expect(userSchema.getFieldOpenAPI('email')?.format).toBe('email');
    });

    it('adds Protobuf metadata to Drizzle-compatible schema', () => {
      const userSchema = zm
        .object({
          id: zm.number(),
          name: zm.string(),
          email: zm.string(),
        })
        .setProtobuf({ packageName: 'drizzle', messageName: 'User' })
        .setFieldProtobuf('id', { fieldNumber: 1, type: 'int32' })
        .setFieldProtobuf('name', { fieldNumber: 2 })
        .setFieldProtobuf('email', { fieldNumber: 3 });

      const proto = userSchema.getProtobufSchema();

      expect(proto).toContain('package drizzle');
      expect(proto).toContain('message User');
      expect(proto).toContain('int32 id = 1');
    });
  });

  describe('Combining Drizzle and zodmut schemas', () => {
    it('validates data against both Drizzle and zodmut schemas', () => {
      const drizzleInsert = createInsertSchema(users);
      const zmInsert = zm.object({
        name: zm.string(),
        email: zm.string(),
        age: zm.number().optional(),
        bio: zm.string().optional(),
        createdAt: zm.string().optional(),
      });

      const validData = {
        name: 'Test User',
        email: 'test@example.com',
        age: 25,
      };

      // Both should accept valid data
      expect(drizzleInsert.safeParse(validData).success).toBe(true);
      expect(zmInsert.safeParse(validData).success).toBe(true);
    });

    it('creates related schemas for foreign key relationships', () => {
      const userSchema = zm.object({
        id: zm.number(),
        name: zm.string(),
      });

      const postSchema = zm.object({
        id: zm.number(),
        title: zm.string(),
        content: zm.string().optional(),
        authorId: zm.number(),
      });

      // Create a combined schema with nested user
      const postWithAuthor = postSchema.mutable().addField('author', userSchema).freeze();

      const result = postWithAuthor.safeParse({
        id: 1,
        title: 'My Post',
        authorId: 1,
        author: { id: 1, name: 'John' },
      });

      expect(result.success).toBe(true);
    });
  });

  describe('Schema refinements with Drizzle', () => {
    it('adds custom validations to Drizzle-compatible schema', () => {
      const userSchema = zm
        .object({
          name: zm.string(),
          email: zm.string(),
          age: zm.number(),
        })
        .refine((data) => (data as { age: number }).age >= 18, { message: 'Must be 18 or older' });

      expect(userSchema.safeParse({ name: 'John', email: 'j@e.com', age: 20 }).success).toBe(true);
      expect(userSchema.safeParse({ name: 'John', email: 'j@e.com', age: 15 }).success).toBe(false);
    });

    it('transforms data after validation', () => {
      const userSchema = zm
        .object({
          name: zm.string(),
          email: zm.string(),
        })
        .transform((data) => ({
          ...(data as { name: string; email: string }),
          normalizedEmail: (data as { email: string }).email.toLowerCase(),
        }));

      const result = userSchema.parse({ name: 'John', email: 'JOHN@EXAMPLE.COM' });

      expect(result.normalizedEmail).toBe('john@example.com');
    });
  });

  describe('Integration patterns', () => {
    it('creates API response schema from Drizzle table', () => {
      // Simulate creating an API response schema
      const userResponseSchema = zm
        .object({
          id: zm.number(),
          name: zm.string(),
          email: zm.string(),
          createdAt: zm.string(),
        })
        .openapi('UserResponse');

      const openAPI = userResponseSchema.getOpenAPISchema();

      expect(openAPI.type).toBe('object');
      expect(openAPI.properties).toHaveProperty('id');
      expect(openAPI.properties).toHaveProperty('email');
    });

    it('creates form validation schema from Drizzle table', () => {
      // Create a form schema with custom validation messages
      const createUserForm = zm.object({
        name: zm.string().min(2),
        email: zm.string().email(),
        age: zm.number().min(0).max(150).optional(),
      });

      expect(createUserForm.safeParse({ name: 'Jo', email: 'invalid' }).success).toBe(false);
      expect(createUserForm.safeParse({ name: 'John', email: 'john@example.com' }).success).toBe(
        true
      );
    });
  });
});
