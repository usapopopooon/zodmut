/**
 * Type definitions for zodmut
 *
 * Compatible with both Zod v3 (^3.23.0) and Zod v4 (^4.0.0)
 *
 * Note: Some features have different behaviors between versions:
 * - `merge()` and `superRefine()` are deprecated in Zod v4 but still work
 * - `strict()` and `passthrough()` methods work in both versions
 */
import type { z } from 'zod';

export type Infer<T extends ZodmSchema<unknown>> = T extends ZodmSchema<infer U> ? U : never;

export interface ZodmSchema<T> {
  readonly _output: T;
  readonly _zod: z.ZodType<T>;

  parse(data: unknown): T;
  safeParse(data: unknown): SafeParseResult<T>;
  parseAsync(data: unknown): Promise<T>;
  safeParseAsync(data: unknown): Promise<SafeParseResult<T>>;

  toZod(): z.ZodType<T>;

  optional(): ZodmSchema<T | undefined>;
  nullable(): ZodmSchema<T | null>;
}

export type SafeParseResult<T> = { success: true; data: T } | { success: false; error: z.ZodError };

export interface ZodmObjectSchema<T extends z.ZodRawShape> extends ZodmSchema<
  z.infer<z.ZodObject<T>>
> {
  readonly shape: T;

  mutable(): MutableZodmObject<T>;

  extend<U extends z.ZodRawShape>(shape: U): ZodmObjectSchema<T & U>;
  merge<U extends z.ZodRawShape>(other: ZodmObjectSchema<U>): ZodmObjectSchema<T & U>;
  pick<K extends keyof T>(keys: K[]): ZodmObjectSchema<Pick<T, K>>;
  omit<K extends keyof T>(keys: K[]): ZodmObjectSchema<Omit<T, K>>;
  partial(): ZodmSchema<Partial<z.infer<z.ZodObject<T>>>>;
}

export interface MutableZodmObject<T extends z.ZodRawShape> extends ZodmObjectSchema<T> {
  addField<K extends string, S extends z.ZodTypeAny>(
    name: K,
    schema: ZodmSchema<z.infer<S>> | S
  ): MutableZodmObject<T & { [P in K]: S }>;

  removeField<K extends keyof T>(name: K): MutableZodmObject<Omit<T, K>>;

  /**
   * Update a field's schema. Can change the field's type.
   * @param name - The field name to update
   * @param schema - The new schema (can be a different type than the original)
   */
  updateField<K extends keyof T, S extends z.ZodTypeAny>(
    name: K,
    schema: ZodmSchema<z.infer<S>> | S
  ): MutableZodmObject<Omit<T, K> & { [P in K]: S }>;

  /**
   * Update a nested field using a path string (e.g., 'user.profile.name')
   * @param path - Dot-separated path to the nested field
   * @param schema - The new schema for the nested field
   */
  updateFieldAt<S extends z.ZodTypeAny>(
    path: string,
    schema: ZodmSchema<z.infer<S>> | S
  ): MutableZodmObject<T>;

  /**
   * Update a nested object field using a callback.
   * The field must be a ZodObject schema.
   * @param name - The field name containing a nested object
   * @param updater - Callback that receives the nested mutable schema and returns updated schema
   */
  updateNested<K extends keyof T, U extends z.ZodRawShape>(
    name: K,
    updater: (nested: MutableZodmObject<U>) => MutableZodmObject<z.ZodRawShape>
  ): MutableZodmObject<T>;

  snapshot(): (keyof T)[];

  freeze(): ZodmObjectSchema<T>;
}

/**
 * Refinement function type for object schemas
 */
export type ObjectRefinement<T> = (data: T, ctx: z.RefinementCtx) => void | Promise<void>;

/**
 * Options for creating a mutable object schema
 */
export interface MutableOptions {
  /**
   * If true, refinements will be preserved when fields are modified.
   * Default: true
   */
  preserveRefinements?: boolean;
}
