import type { z as ZodNamespace } from 'zod';
import { ZodmString } from './schemas/string';
import { ZodmNumber } from './schemas/number';
import { ZodmBoolean } from './schemas/boolean';
import { ZodmArray } from './schemas/array';
import { ZodmObject } from './schemas/object';
import { ZodmDiscriminatedUnion } from './schemas/discriminatedUnion';
import { wrap } from './utils/wrap';

export function zodmut<Z extends typeof ZodNamespace>(zod: Z) {
  return {
    zod,

    string: () => new ZodmString(zod),
    number: () => new ZodmNumber(zod),
    boolean: () => new ZodmBoolean(zod),
    date: () => wrap(zod.date()),
    bigint: () => wrap(zod.bigint()),
    undefined: () => wrap(zod.undefined()),
    null: () => wrap(zod.null()),
    any: () => wrap(zod.any()),
    unknown: () => wrap(zod.unknown()),

    object: <T extends ZodNamespace.ZodRawShape>(shape: T) => new ZodmObject(zod, shape),
    array: <T extends ZodNamespace.ZodTypeAny>(schema: T) => new ZodmArray(zod, schema),
    enum: <T extends [string, ...string[]]>(values: T) => wrap(zod.enum(values)),
    union: <
      T extends readonly [
        ZodNamespace.ZodTypeAny,
        ZodNamespace.ZodTypeAny,
        ...ZodNamespace.ZodTypeAny[],
      ],
    >(
      schemas: T
    ) => wrap(zod.union(schemas)),

    discriminatedUnion: <D extends string>(
      discriminator: D,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      schemas: ZodNamespace.ZodObject<any>[]
    ) => new ZodmDiscriminatedUnion(zod, discriminator, schemas),
    literal: <T extends string | number | boolean>(value: T) => wrap(zod.literal(value)),
    tuple: <
      T extends [ZodNamespace.ZodTypeAny, ZodNamespace.ZodTypeAny, ...ZodNamespace.ZodTypeAny[]],
    >(
      schemas: T
    ) => wrap(zod.tuple(schemas)),
    record: <K extends ZodNamespace.ZodTypeAny, V extends ZodNamespace.ZodTypeAny>(
      key: K,
      value: V
    ) => wrap(zod.record(key, value)),

    /**
     * Convert an existing Zod object schema to a zodmut schema.
     * This allows wrapping schemas from external libraries like drizzle-zod.
     *
     * @example
     * ```ts
     * import { createInsertSchema } from 'drizzle-zod';
     * const drizzleSchema = createInsertSchema(usersTable);
     * const zmSchema = zm.fromZod(drizzleSchema);
     * // Now you can use zodmut features
     * zmSchema.mutable().addField('extra', zm.string());
     * ```
     */
    fromZod: <T extends ZodNamespace.ZodRawShape>(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      zodObjectSchema: ZodNamespace.ZodObject<T, any, any>
    ) => {
      return ZodmObject.fromZodObject(zod, zodObjectSchema);
    },
  };
}
