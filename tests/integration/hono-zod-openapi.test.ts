/**
 * Integration tests for @hono/zod-openapi compatibility
 *
 * These tests verify that zodmut schemas work correctly with Hono's
 * zod-openapi middleware for building type-safe APIs with OpenAPI docs.
 *
 * Note: @hono/zod-openapi requires Zod v4, so we use the zod4 alias.
 */
import { describe, it, expect } from 'vitest';
// @ts-expect-error - zod4 is an npm alias for zod@^4.0.0
import { z as z4 } from 'zod4';
import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { zodmut } from '../../src';

const zm = zodmut(z4);

describe('@hono/zod-openapi Integration', () => {
  describe('Route Definition', () => {
    it('uses zodmut schema in route response', () => {
      const app = new OpenAPIHono();

      const UserSchema = zm.object({
        id: zm.string(),
        email: zm.string(),
        name: zm.string(),
      });

      const route = createRoute({
        method: 'get',
        path: '/users/{id}',
        request: {
          params: z4.object({
            id: z4.string(),
          }),
        },
        responses: {
          200: {
            content: {
              'application/json': {
                schema: UserSchema.toZod(),
              },
            },
            description: 'User found',
          },
        },
      });

      app.openapi(route, (c) => {
        return c.json(
          {
            id: c.req.param('id'),
            email: 'user@example.com',
            name: 'Test User',
          },
          200
        );
      });

      expect(route.responses[200]).toBeDefined();
    });

    it('uses zodmut schema in request body', () => {
      const app = new OpenAPIHono();

      const CreateUserSchema = zm.object({
        email: zm.string(),
        name: zm.string(),
        age: zm.number().optional(),
      });

      const UserResponseSchema = zm.object({
        id: zm.string(),
        email: zm.string(),
        name: zm.string(),
      });

      const route = createRoute({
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
            content: {
              'application/json': {
                schema: UserResponseSchema.toZod(),
              },
            },
            description: 'User created',
          },
        },
      });

      app.openapi(route, async (c) => {
        const body = c.req.valid('json');
        return c.json(
          {
            id: 'new-id',
            email: body.email,
            name: body.name,
          },
          201
        );
      });

      expect(route.request?.body).toBeDefined();
    });
  });

  describe('OpenAPI Document Generation', () => {
    it('generates OpenAPI document with zodmut schemas', () => {
      const app = new OpenAPIHono();

      const UserSchema = zm.object({
        id: zm.string(),
        email: zm.string(),
      });

      const route = createRoute({
        method: 'get',
        path: '/users',
        responses: {
          200: {
            content: {
              'application/json': {
                schema: z4.array(UserSchema.toZod()),
              },
            },
            description: 'List of users',
          },
        },
      });

      app.openapi(route, (c) => {
        return c.json([{ id: '1', email: 'user@example.com' }], 200);
      });

      app.doc('/doc', {
        openapi: '3.0.0',
        info: {
          title: 'Test API',
          version: '1.0.0',
        },
      });

      // The doc endpoint should be registered
      expect(app.routes.some((r) => r.path === '/doc')).toBe(true);
    });
  });

  describe('Modified Schemas in Hono', () => {
    it('works with mutable schema operations', () => {
      const app = new OpenAPIHono();

      const BaseSchema = zm.object({
        id: zm.string(),
        name: zm.string(),
      });

      const ExtendedSchema = BaseSchema.extend({
        email: zm.string(),
        createdAt: zm.string(),
      });

      const route = createRoute({
        method: 'get',
        path: '/extended',
        responses: {
          200: {
            content: {
              'application/json': {
                schema: ExtendedSchema.toZod(),
              },
            },
            description: 'Extended user',
          },
        },
      });

      app.openapi(route, (c) => {
        return c.json(
          {
            id: '1',
            name: 'Test',
            email: 'test@example.com',
            createdAt: new Date().toISOString(),
          },
          200
        );
      });

      expect(route).toBeDefined();
    });

    it('works with picked schema', () => {
      const app = new OpenAPIHono();

      const FullSchema = zm.object({
        id: zm.string(),
        email: zm.string(),
        password: zm.string(),
        name: zm.string(),
      });

      const PublicSchema = FullSchema.pick(['id', 'email', 'name']);

      const route = createRoute({
        method: 'get',
        path: '/public-user',
        responses: {
          200: {
            content: {
              'application/json': {
                schema: PublicSchema.toZod(),
              },
            },
            description: 'Public user info',
          },
        },
      });

      app.openapi(route, (c) => {
        return c.json(
          {
            id: '1',
            email: 'test@example.com',
            name: 'Test',
          },
          200
        );
      });

      expect(route).toBeDefined();
    });

    it('works with addField/removeField', () => {
      const app = new OpenAPIHono();

      const BaseSchema = zm.object({
        id: zm.string(),
      });

      const ModifiedSchema = BaseSchema.mutable()
        .addField('name', zm.string())
        .addField('email', zm.string())
        .freeze();

      const route = createRoute({
        method: 'post',
        path: '/modified',
        request: {
          body: {
            content: {
              'application/json': {
                schema: ModifiedSchema.toZod(),
              },
            },
          },
        },
        responses: {
          200: {
            content: {
              'application/json': {
                schema: ModifiedSchema.toZod(),
              },
            },
            description: 'Modified schema response',
          },
        },
      });

      app.openapi(route, (c) => {
        const body = c.req.valid('json');
        return c.json(body, 200);
      });

      expect(route).toBeDefined();
    });
  });
});
