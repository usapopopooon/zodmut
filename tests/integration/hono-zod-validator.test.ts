/**
 * Integration tests for @hono/zod-validator compatibility
 *
 * These tests verify that zodmut schemas work correctly with Hono's
 * zod-validator middleware for request validation.
 */
import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { zodmut } from '../../src';

const zm = zodmut(z);

describe('@hono/zod-validator Integration', () => {
  describe('Request Body Validation', () => {
    it('validates request body with zodmut schema', async () => {
      const app = new Hono();

      const CreateUserSchema = zm.object({
        name: zm.string(),
        email: zm.string(),
      });

      app.post('/users', zValidator('json', CreateUserSchema.toZod()), (c) => {
        const body = c.req.valid('json');
        return c.json({ success: true, data: body });
      });

      // Valid request
      const validRes = await app.request('/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'John', email: 'john@example.com' }),
      });

      expect(validRes.status).toBe(200);
      const validData = await validRes.json();
      expect(validData.success).toBe(true);

      // Invalid request
      const invalidRes = await app.request('/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'John' }), // missing email
      });

      expect(invalidRes.status).toBe(400);
    });

    it('validates with modified zodmut schema', async () => {
      const app = new Hono();

      const BaseSchema = zm.object({
        id: zm.string(),
      });

      const ExtendedSchema = BaseSchema.mutable()
        .addField('name', zm.string())
        .addField('email', zm.string())
        .freeze();

      app.post('/extended', zValidator('json', ExtendedSchema.toZod()), (c) => {
        const body = c.req.valid('json');
        return c.json({ success: true, data: body });
      });

      const res = await app.request('/extended', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: '1', name: 'John', email: 'john@example.com' }),
      });

      expect(res.status).toBe(200);
    });

    it('validates with picked schema', async () => {
      const app = new Hono();

      const FullSchema = zm.object({
        id: zm.string(),
        name: zm.string(),
        email: zm.string(),
        password: zm.string(),
      });

      const PublicSchema = FullSchema.pick(['id', 'name', 'email']);

      app.post('/public', zValidator('json', PublicSchema.toZod()), (c) => {
        const body = c.req.valid('json');
        return c.json({ success: true, data: body });
      });

      const res = await app.request('/public', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: '1', name: 'John', email: 'john@example.com' }),
      });

      expect(res.status).toBe(200);
    });
  });

  describe('Query Parameter Validation', () => {
    it('validates query parameters with zodmut schema', async () => {
      const app = new Hono();

      const QuerySchema = zm.object({
        page: zm.string(),
        limit: zm.string(),
      });

      app.get('/items', zValidator('query', QuerySchema.toZod()), (c) => {
        const query = c.req.valid('query');
        return c.json({ success: true, query });
      });

      const res = await app.request('/items?page=1&limit=10');

      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.query.page).toBe('1');
      expect(data.query.limit).toBe('10');
    });
  });

  describe('Path Parameter Validation', () => {
    it('validates path parameters with zodmut schema', async () => {
      const app = new Hono();

      const ParamSchema = zm.object({
        id: zm.string(),
      });

      app.get('/users/:id', zValidator('param', ParamSchema.toZod()), (c) => {
        const param = c.req.valid('param');
        return c.json({ success: true, id: param.id });
      });

      const res = await app.request('/users/123');

      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.id).toBe('123');
    });
  });

  describe('Header Validation', () => {
    it('validates headers with zodmut schema', async () => {
      const app = new Hono();

      const HeaderSchema = zm.object({
        'x-api-key': zm.string(),
      });

      app.get('/secure', zValidator('header', HeaderSchema.toZod()), (c) => {
        const headers = c.req.valid('header');
        return c.json({ success: true, apiKey: headers['x-api-key'] });
      });

      // With header
      const res = await app.request('/secure', {
        headers: { 'X-API-Key': 'secret-key' },
      });

      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.apiKey).toBe('secret-key');

      // Without header
      const invalidRes = await app.request('/secure');
      expect(invalidRes.status).toBe(400);
    });
  });

  describe('Complex Schema Validation', () => {
    it('validates nested objects', async () => {
      const app = new Hono();

      const AddressSchema = zm.object({
        street: zm.string(),
        city: zm.string(),
      });

      const UserSchema = zm.object({
        name: zm.string(),
        address: AddressSchema,
      });

      app.post('/user-with-address', zValidator('json', UserSchema.toZod()), (c) => {
        const body = c.req.valid('json');
        return c.json({ success: true, data: body });
      });

      const res = await app.request('/user-with-address', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'John',
          address: { street: '123 Main St', city: 'New York' },
        }),
      });

      expect(res.status).toBe(200);
    });

    it('validates with refinements', async () => {
      const app = new Hono();

      const PasswordSchema = zm
        .object({
          password: zm.string(),
          confirmPassword: zm.string(),
        })
        .refine(
          (data) => {
            const d = data as { password: string; confirmPassword: string };
            return d.password === d.confirmPassword;
          },
          { message: 'Passwords must match' }
        );

      app.post('/password', zValidator('json', PasswordSchema.toZod()), (c) => {
        return c.json({ success: true });
      });

      // Matching passwords
      const validRes = await app.request('/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: 'secret', confirmPassword: 'secret' }),
      });

      expect(validRes.status).toBe(200);

      // Non-matching passwords
      const invalidRes = await app.request('/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: 'secret', confirmPassword: 'different' }),
      });

      expect(invalidRes.status).toBe(400);
    });
  });

  describe('fromZod with zValidator', () => {
    it('works with drizzle-zod wrapped schemas', async () => {
      const app = new Hono();

      // Simulate a schema that could come from drizzle-zod
      const UserSchema = zm.object({
        name: zm.string(),
        email: zm.string(),
      });

      app.post('/drizzle-user', zValidator('json', UserSchema.toZod()), (c) => {
        const body = c.req.valid('json');
        return c.json({ success: true, data: body });
      });

      const res = await app.request('/drizzle-user', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'John', email: 'john@example.com' }),
      });

      expect(res.status).toBe(200);
    });
  });
});
