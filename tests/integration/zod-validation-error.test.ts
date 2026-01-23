/**
 * Integration tests for zod-validation-error compatibility
 *
 * These tests verify that zodmut schemas work correctly with
 * zod-validation-error for better error message formatting.
 */
import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { fromZodError, fromError, ValidationError } from 'zod-validation-error';
import { zodmut } from '../../src';

const zm = zodmut(z);

describe('zod-validation-error Integration', () => {
  describe('fromZodError', () => {
    it('formats validation errors from zodmut schema', () => {
      const UserSchema = zm.object({
        name: zm.string(),
        email: zm.string().email(),
        age: zm.number().min(0),
      });

      const result = UserSchema.safeParse({
        name: 123, // wrong type
        email: 'not-an-email', // invalid email
        age: -5, // negative
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        const validationError = fromZodError(result.error);
        expect(validationError).toBeInstanceOf(ValidationError);
        expect(validationError.message).toContain('Validation error');
      }
    });

    it('formats single field error', () => {
      const Schema = zm.object({
        email: zm.string().email(),
      });

      const result = Schema.safeParse({ email: 'invalid' });

      expect(result.success).toBe(false);
      if (!result.success) {
        const validationError = fromZodError(result.error);
        expect(validationError.message).toContain('email');
      }
    });

    it('formats nested object errors', () => {
      const AddressSchema = zm.object({
        street: zm.string(),
        city: zm.string(),
      });

      const UserSchema = zm.object({
        name: zm.string(),
        address: AddressSchema,
      });

      const result = UserSchema.safeParse({
        name: 'John',
        address: {
          street: 123, // wrong type
          city: 456, // wrong type
        },
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        const validationError = fromZodError(result.error);
        expect(validationError.message).toContain('address');
      }
    });
  });

  describe('fromError', () => {
    it('handles thrown validation errors', () => {
      const Schema = zm.object({
        name: zm.string(),
      });

      try {
        Schema.parse({ name: 123 });
        expect.fail('Should have thrown');
      } catch (error) {
        const validationError = fromError(error);
        expect(validationError).toBeInstanceOf(ValidationError);
      }
    });
  });

  describe('with modified schemas', () => {
    it('formats errors from mutable schema operations', () => {
      const BaseSchema = zm.object({
        id: zm.string(),
      });

      const ExtendedSchema = BaseSchema.mutable()
        .addField('email', zm.string().email())
        .addField('age', zm.number().positive())
        .freeze();

      const result = ExtendedSchema.safeParse({
        id: '1',
        email: 'not-valid',
        age: -10,
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        const validationError = fromZodError(result.error);
        expect(validationError.message).toContain('email');
        expect(validationError.message).toContain('age');
      }
    });

    it('formats errors from picked schema', () => {
      const FullSchema = zm.object({
        id: zm.string(),
        email: zm.string().email(),
        name: zm.string().min(2),
      });

      const PickedSchema = FullSchema.pick(['email', 'name']);

      const result = PickedSchema.safeParse({
        email: 'bad',
        name: 'x',
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        const validationError = fromZodError(result.error);
        expect(validationError).toBeInstanceOf(ValidationError);
      }
    });
  });

  describe('with refinements', () => {
    it('formats refinement errors', () => {
      const PasswordSchema = zm
        .object({
          password: zm.string().min(8),
          confirmPassword: zm.string(),
        })
        .refine(
          (data) => {
            const d = data as { password: string; confirmPassword: string };
            return d.password === d.confirmPassword;
          },
          { message: 'Passwords must match' }
        );

      const result = PasswordSchema.safeParse({
        password: 'password123',
        confirmPassword: 'different',
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        const validationError = fromZodError(result.error);
        expect(validationError.message).toContain('Passwords must match');
      }
    });
  });

  describe('with arrays', () => {
    it('formats array validation errors', () => {
      const Schema = zm.object({
        tags: zm.array(z.string().min(1)),
      });

      const result = Schema.safeParse({
        tags: ['valid', '', 'also-valid'],
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        const validationError = fromZodError(result.error);
        expect(validationError.message).toContain('tags');
      }
    });
  });

  describe('ValidationError properties', () => {
    it('provides access to original ZodError', () => {
      const Schema = zm.object({
        name: zm.string(),
      });

      const result = Schema.safeParse({ name: 123 });

      expect(result.success).toBe(false);
      if (!result.success) {
        const validationError = fromZodError(result.error);
        expect(validationError.details).toBeDefined();
        expect(Array.isArray(validationError.details)).toBe(true);
      }
    });

    it('provides flattened error details', () => {
      const Schema = zm.object({
        email: zm.string().email(),
        age: zm.number().positive(),
      });

      const result = Schema.safeParse({
        email: 'bad',
        age: -1,
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        const validationError = fromZodError(result.error);
        expect(validationError.details.length).toBeGreaterThan(0);
      }
    });
  });
});
