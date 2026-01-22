import type { z } from 'zod';
import type { ZodmSchema } from '../types';

export function wrap<T extends z.ZodTypeAny>(schema: T): ZodmSchema<z.infer<T>> {
  return {
    _zod: schema,
    _output: null as z.infer<T>,

    parse: (data) => schema.parse(data),
    safeParse: (data) => schema.safeParse(data),
    parseAsync: (data) => schema.parseAsync(data),
    safeParseAsync: (data) => schema.safeParseAsync(data),

    toZod: () => schema,

    optional: () => wrap(schema.optional()),
    nullable: () => wrap(schema.nullable()),
  };
}
