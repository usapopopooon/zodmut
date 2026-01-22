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

  updateField<K extends keyof T>(
    name: K,
    schema: ZodmSchema<z.infer<T[K]>> | T[K]
  ): MutableZodmObject<T>;

  snapshot(): (keyof T)[];

  freeze(): ZodmObjectSchema<T>;
}
