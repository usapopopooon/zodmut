import type { z as ZodNamespace } from 'zod';
import type { ZodmObjectSchema, MutableZodmObject } from '../types';
import { wrap } from '../utils/wrap';

export class ZodmObject<T extends ZodNamespace.ZodRawShape> {
  private _zod: ZodNamespace.ZodObject<ZodNamespace.ZodRawShape>;
  private _shape: T;
  private _isMutable: boolean;

  constructor(
    private _zodLib: typeof ZodNamespace,
    shape: T,
    isMutable: boolean = false
  ) {
    this._shape = { ...shape };
    this._zod = _zodLib.object(this.resolveShape(shape));
    this._isMutable = isMutable;
  }

  private resolveShape(shape: T): ZodNamespace.ZodRawShape {
    const resolved: ZodNamespace.ZodRawShape = {};
    for (const [key, value] of Object.entries(shape)) {
      resolved[key] =
        'toZod' in value ? (value as { toZod(): ZodNamespace.ZodTypeAny }).toZod() : value;
    }
    return resolved;
  }

  parse(data: unknown) {
    return this._zod.parse(data);
  }

  safeParse(data: unknown) {
    return this._zod.safeParse(data);
  }

  async parseAsync(data: unknown) {
    return this._zod.parseAsync(data);
  }

  async safeParseAsync(data: unknown) {
    return this._zod.safeParseAsync(data);
  }

  toZod() {
    return this._zod;
  }

  get shape() {
    return this._shape;
  }

  mutable(): MutableZodmObject<T> {
    return new ZodmObject(
      this._zodLib,
      { ...this._shape },
      true
    ) as unknown as MutableZodmObject<T>;
  }

  addField<K extends string, S extends ZodNamespace.ZodTypeAny>(
    name: K,
    schema: S | { toZod(): S }
  ): MutableZodmObject<T & { [P in K]: S }> {
    this.ensureMutable('addField');

    const zodSchema = 'toZod' in schema ? schema.toZod() : schema;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    this._shape = { ...this._shape, [name]: zodSchema } as any;
    this.rebuildZod();

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return this as any;
  }

  removeField<K extends keyof T>(name: K): MutableZodmObject<Omit<T, K>> {
    this.ensureMutable('removeField');

    const { [name]: _, ...rest } = this._shape;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    this._shape = rest as any;
    this.rebuildZod();

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return this as any;
  }

  updateField<K extends keyof T>(name: K, schema: T[K] | { toZod(): T[K] }): MutableZodmObject<T> {
    this.ensureMutable('updateField');

    if (!(name in this._shape)) {
      throw new Error(`Field "${String(name)}" does not exist`);
    }

    const zodSchema = 'toZod' in schema ? schema.toZod() : schema;
    this._shape = { ...this._shape, [name]: zodSchema };
    this.rebuildZod();

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return this as any;
  }

  snapshot(): (keyof T)[] {
    return Object.keys(this._shape) as (keyof T)[];
  }

  freeze(): ZodmObjectSchema<T> {
    return new ZodmObject(
      this._zodLib,
      { ...this._shape },
      false
    ) as unknown as ZodmObjectSchema<T>;
  }

  extend<U extends ZodNamespace.ZodRawShape>(shape: U): ZodmObjectSchema<T & U> {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const resolvedShape = this.resolveShape(shape as any);
    return new ZodmObject(
      this._zodLib,
      { ...this._shape, ...resolvedShape } as T & U,
      false
    ) as unknown as ZodmObjectSchema<T & U>;
  }

  merge<U extends ZodNamespace.ZodRawShape>(other: ZodmObject<U>): ZodmObjectSchema<T & U> {
    return new ZodmObject(
      this._zodLib,
      { ...this._shape, ...other._shape } as T & U,
      false
    ) as unknown as ZodmObjectSchema<T & U>;
  }

  pick<K extends keyof T>(keys: K[]): ZodmObjectSchema<Pick<T, K>> {
    const picked = Object.fromEntries(keys.map((k) => [k, this._shape[k]])) as Pick<T, K>;
    return new ZodmObject(this._zodLib, picked, false) as unknown as ZodmObjectSchema<Pick<T, K>>;
  }

  omit<K extends keyof T>(keys: K[]): ZodmObjectSchema<Omit<T, K>> {
    const omitted = Object.fromEntries(
      Object.entries(this._shape).filter(([k]) => !keys.includes(k as K))
    ) as Omit<T, K>;
    return new ZodmObject(this._zodLib, omitted, false) as unknown as ZodmObjectSchema<Omit<T, K>>;
  }

  partial() {
    return wrap(this._zod.partial());
  }

  required() {
    return wrap(this._zod.required());
  }

  passthrough() {
    this._zod = this._zod.passthrough();
    return this;
  }

  strict() {
    this._zod = this._zod.strict();
    return this;
  }

  strip() {
    this._zod = this._zod.strip();
    return this;
  }

  optional() {
    return wrap(this._zod.optional());
  }

  nullable() {
    return wrap(this._zod.nullable());
  }

  private ensureMutable(operation: string): void {
    if (!this._isMutable) {
      throw new Error(
        `Cannot ${operation}() on immutable schema. ` +
          `Call .mutable() first to create a mutable copy.`
      );
    }
  }

  private rebuildZod(): void {
    this._zod = this._zodLib.object(this.resolveShape(this._shape));
  }
}
