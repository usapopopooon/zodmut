import type { z as ZodNamespace } from 'zod';
import type { ZodmObjectSchema, MutableZodmObject, ObjectRefinement } from '../types';
import type { OpenAPISchemaMetadata, OpenAPIFieldMetadata } from '../utils/openapi';
import type { ProtobufSchemaMetadata, ProtobufFieldMetadata } from '../utils/protobuf';
import { toOpenAPISchema, applyOpenAPIToZod } from '../utils/openapi';
import { toProtobufSchema } from '../utils/protobuf';
import { wrap } from '../utils/wrap';

type RefinementEntry = {
  type: 'refine';
  fn: (data: unknown) => boolean | Promise<boolean>;
  params?: { message?: string; path?: (string | number)[] };
};

type SuperRefinementEntry = {
  type: 'superRefine';
  fn: (data: unknown, ctx: ZodNamespace.RefinementCtx) => void | Promise<void>;
};

type TransformEntry = {
  type: 'transform';
  fn: (data: unknown) => unknown;
};

type StoredEffect = RefinementEntry | SuperRefinementEntry | TransformEntry;

type UnknownKeysMode = 'strip' | 'passthrough' | 'strict';

/**
 * Field metadata for documentation and form builders
 */
export interface FieldMeta {
  description?: string;
  label?: string;
  placeholder?: string;
  [key: string]: unknown;
}

/**
 * Get the shape from a ZodObject, compatible with both Zod v3 and v4.
 * - Zod v3: zodSchema._def.shape()
 * - Zod v4: zodSchema._zod.def.shape()
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function getZodObjectShape(zodSchema: any): ZodNamespace.ZodRawShape {
  // Zod v4: _zod.def.shape()
  if (zodSchema._zod?.def?.shape) {
    const shape = zodSchema._zod.def.shape;
    return typeof shape === 'function' ? shape() : shape;
  }
  // Zod v3: _def.shape()
  if (zodSchema._def?.shape) {
    const shape = zodSchema._def.shape;
    return typeof shape === 'function' ? shape() : shape;
  }
  throw new Error('Unable to extract shape from ZodObject');
}

export class ZodmObject<T extends ZodNamespace.ZodRawShape> {
  private _zod: ZodNamespace.ZodType<unknown>;
  private _shape: T;
  private _isMutable: boolean;
  private _effects: StoredEffect[];
  private _unknownKeys: UnknownKeysMode;
  private _meta: Map<string, FieldMeta>;
  private _defaultValues: Map<string, unknown>;
  private _catchValues: Map<string, unknown>;
  private _openAPIMeta: OpenAPISchemaMetadata;
  private _fieldOpenAPI: Map<string, OpenAPIFieldMetadata>;
  private _protobufMeta: ProtobufSchemaMetadata;
  private _fieldProtobuf: Map<string, ProtobufFieldMetadata>;
  // When true, the shape contains external schemas that can't be rebuilt with z.object()
  private _isExternalShape: boolean;

  constructor(
    private _zodLib: typeof ZodNamespace,
    shape: T,
    isMutable: boolean = false,
    effects: StoredEffect[] = [],
    unknownKeys: UnknownKeysMode = 'strip',
    meta: Map<string, FieldMeta> = new Map(),
    defaultValues: Map<string, unknown> = new Map(),
    catchValues: Map<string, unknown> = new Map(),
    openAPIMeta: OpenAPISchemaMetadata = {},
    fieldOpenAPI: Map<string, OpenAPIFieldMetadata> = new Map(),
    protobufMeta: ProtobufSchemaMetadata = {},
    fieldProtobuf: Map<string, ProtobufFieldMetadata> = new Map(),
    existingZod?: ZodNamespace.ZodType<unknown>
  ) {
    this._shape = { ...shape };
    this._effects = [...effects];
    this._isMutable = isMutable;
    this._unknownKeys = unknownKeys;
    this._meta = new Map(meta);
    this._defaultValues = new Map(defaultValues);
    this._catchValues = new Map(catchValues);
    this._openAPIMeta = { ...openAPIMeta };
    this._fieldOpenAPI = new Map(fieldOpenAPI);
    this._protobufMeta = { ...protobufMeta };
    this._fieldProtobuf = new Map(fieldProtobuf);
    this._isExternalShape = existingZod !== undefined;
    this._zod = existingZod ?? this.buildZod();
  }

  /**
   * Create a ZodmObject from an existing Zod object schema.
   * Useful for wrapping schemas from external libraries like drizzle-zod.
   * Note: Mutable operations (addField, removeField, etc.) are not supported
   * on schemas created with fromZodObject() as the shape contains external validators.
   */
  static fromZodObject<Z extends typeof ZodNamespace, T extends ZodNamespace.ZodRawShape>(
    zodLib: Z,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    zodObjectSchema: ZodNamespace.ZodObject<T, any, any>
  ): ZodmObject<T> {
    const shape = getZodObjectShape(zodObjectSchema) as T;
    return new ZodmObject(
      zodLib,
      shape,
      false,
      [],
      'strip',
      new Map(),
      new Map(),
      new Map(),
      {},
      new Map(),
      {},
      new Map(),
      zodObjectSchema
    );
  }

  /**
   * Check if a validator is a standard Zod type that can be used with z.object().
   * External validators (like drizzle-zod's) may come from a different Zod instance
   * and may not have the _parse method expected by Zod v3.
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private isStandardZodType(validator: any): boolean {
    // Check if it's a zodmut type (has toZod)
    if ('toZod' in validator) return true;

    // Determine if the main zod library is v3 or v4
    const isZodV3 = typeof this._zodLib.string()._parse === 'function';

    if (isZodV3) {
      // For Zod v3, we need _parse method
      return typeof validator?._parse === 'function';
    } else {
      // For Zod v4, we need _zod.run method
      return typeof validator?._zod?.run === 'function';
    }
  }

  /**
   * Wrap an external validator to be compatible with z.object().
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private wrapExternalValidator(validator: any): ZodNamespace.ZodTypeAny {
    return this._zodLib
      .any()
      .superRefine((val, ctx) => {
        const result = validator.safeParse(val);
        if (!result.success) {
          for (const issue of result.error.issues) {
            ctx.addIssue(issue);
          }
        }
      })
      .transform((val) => validator.parse(val));
  }

  private resolveShape(shape: T): ZodNamespace.ZodRawShape {
    const resolved: ZodNamespace.ZodRawShape = {};
    for (const [key, value] of Object.entries(shape)) {
      if ('toZod' in value) {
        // zodmut type - use toZod()
        resolved[key] = (value as { toZod(): ZodNamespace.ZodTypeAny }).toZod();
      } else if (this.isStandardZodType(value)) {
        // Standard Zod type - use directly
        resolved[key] = value as ZodNamespace.ZodTypeAny;
      } else {
        // External validator - wrap it
        resolved[key] = this.wrapExternalValidator(value);
      }
    }
    return resolved;
  }

  private buildZod(): ZodNamespace.ZodType<unknown> {
    const rawObject = this._zodLib.object(this.resolveShape(this._shape));

    // Apply unknown keys mode
    let baseObject: ZodNamespace.ZodType<unknown>;
    if (this._unknownKeys === 'passthrough') {
      baseObject = rawObject.passthrough();
    } else if (this._unknownKeys === 'strict') {
      baseObject = rawObject.strict();
    } else {
      baseObject = rawObject;
    }

    let schema: ZodNamespace.ZodType<unknown> = baseObject;

    // Apply all effects (refinements and transforms)
    for (const effect of this._effects) {
      if (effect.type === 'refine') {
        schema = schema.refine(effect.fn, effect.params);
      } else if (effect.type === 'superRefine') {
        schema = schema.superRefine(effect.fn);
      } else if (effect.type === 'transform') {
        schema = schema.transform(effect.fn);
      }
    }

    return schema;
  }

  private cloneState() {
    return {
      effects: [...this._effects],
      unknownKeys: this._unknownKeys,
      meta: new Map(this._meta),
      defaultValues: new Map(this._defaultValues),
      catchValues: new Map(this._catchValues),
      openAPIMeta: { ...this._openAPIMeta },
      fieldOpenAPI: new Map(this._fieldOpenAPI),
      protobufMeta: { ...this._protobufMeta },
      fieldProtobuf: new Map(this._fieldProtobuf),
    };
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

  /**
   * Normalize external shape to use standard Zod validators.
   * This wraps each field's validator in a custom schema that delegates parsing.
   */
  private normalizeShape(shape: T): T {
    const normalized: ZodNamespace.ZodRawShape = {};
    for (const [key, validator] of Object.entries(shape)) {
      // If it's already a zodmut schema, use toZod()
      if ('toZod' in validator) {
        normalized[key] = (validator as { toZod(): ZodNamespace.ZodTypeAny }).toZod();
      } else {
        // For external validators (like drizzle-zod), use z.any() with a refine
        // that delegates to the original validator
        const originalValidator = validator as ZodNamespace.ZodTypeAny;
        normalized[key] = this._zodLib
          .any()
          .superRefine((val, ctx) => {
            const result = originalValidator.safeParse(val);
            if (!result.success) {
              for (const issue of result.error.issues) {
                ctx.addIssue(issue);
              }
            }
          })
          .transform((val) => originalValidator.parse(val));
      }
    }
    return normalized as T;
  }

  /**
   * Create a mutable copy of this schema.
   * The original schema is not affected by mutations on the returned copy.
   */
  mutable(): MutableZodmObject<T> {
    const state = this.cloneState();
    // Normalize external shapes so they can be used with z.object()
    const normalizedShape = this._isExternalShape ? this.normalizeShape(this._shape) : this._shape;
    return new ZodmObject(
      this._zodLib,
      { ...normalizedShape },
      true,
      state.effects,
      state.unknownKeys,
      state.meta,
      state.defaultValues,
      state.catchValues,
      state.openAPIMeta,
      state.fieldOpenAPI,
      state.protobufMeta,
      state.fieldProtobuf
    ) as unknown as MutableZodmObject<T>;
  }

  /**
   * Add a new field to the schema.
   * Returns a NEW instance - the original is not modified.
   */
  addField<K extends string, S extends ZodNamespace.ZodTypeAny>(
    name: K,
    schema: S | { toZod(): S }
  ): MutableZodmObject<T & { [P in K]: S }> {
    this.ensureMutable('addField');

    const zodSchema = 'toZod' in schema ? schema.toZod() : schema;
    const newShape = { ...this._shape, [name]: zodSchema };
    const state = this.cloneState();

    return new ZodmObject(
      this._zodLib,
      newShape,
      true,
      state.effects,
      state.unknownKeys,
      state.meta,
      state.defaultValues,
      state.catchValues,
      state.openAPIMeta,
      state.fieldOpenAPI,
      state.protobufMeta,
      state.fieldProtobuf
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ) as any;
  }

  /**
   * Remove a field from the schema.
   * Returns a NEW instance - the original is not modified.
   */
  removeField<K extends keyof T>(name: K): MutableZodmObject<Omit<T, K>> {
    this.ensureMutable('removeField');

    const { [name]: _, ...rest } = this._shape;
    const state = this.cloneState();

    // Remove metadata for the removed field
    state.meta.delete(String(name));
    state.defaultValues.delete(String(name));
    state.catchValues.delete(String(name));
    state.fieldOpenAPI.delete(String(name));
    state.fieldProtobuf.delete(String(name));

    return new ZodmObject(
      this._zodLib,
      rest as Omit<T, K>,
      true,
      state.effects,
      state.unknownKeys,
      state.meta,
      state.defaultValues,
      state.catchValues,
      state.openAPIMeta,
      state.fieldOpenAPI,
      state.protobufMeta,
      state.fieldProtobuf
    ) as unknown as MutableZodmObject<Omit<T, K>>;
  }

  /**
   * Update a field's schema. Can change the field's type.
   * Returns a NEW instance - the original is not modified.
   */
  updateField<K extends keyof T, S extends ZodNamespace.ZodTypeAny>(
    name: K,
    schema: S | { toZod(): S }
  ): MutableZodmObject<Omit<T, K> & { [P in K]: S }> {
    this.ensureMutable('updateField');

    if (!(name in this._shape)) {
      throw new Error(`Field "${String(name)}" does not exist`);
    }

    const zodSchema = 'toZod' in schema ? schema.toZod() : schema;
    const newShape = { ...this._shape, [name]: zodSchema };
    const state = this.cloneState();

    return new ZodmObject(
      this._zodLib,
      newShape,
      true,
      state.effects,
      state.unknownKeys,
      state.meta,
      state.defaultValues,
      state.catchValues,
      state.openAPIMeta,
      state.fieldOpenAPI,
      state.protobufMeta,
      state.fieldProtobuf
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ) as any;
  }

  /**
   * Update a nested field using a dot-separated path (e.g., 'user.profile.name').
   * Returns a NEW instance - the original is not modified.
   */
  updateFieldAt<S extends ZodNamespace.ZodTypeAny>(
    path: string,
    schema: S | { toZod(): S }
  ): MutableZodmObject<T> {
    this.ensureMutable('updateFieldAt');

    const parts = path.split('.');
    if (parts.length === 0) {
      throw new Error('Path cannot be empty');
    }

    if (parts.length === 1) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return this.updateField(parts[0] as keyof T, schema as any) as any;
    }

    const [fieldName, ...restPath] = parts;

    if (!(fieldName in this._shape)) {
      throw new Error(`Field "${fieldName}" does not exist`);
    }

    const fieldSchema = this._shape[fieldName] as
      | ZodNamespace.ZodTypeAny
      | { toZod(): ZodNamespace.ZodTypeAny };
    const zodSchema = 'toZod' in fieldSchema ? fieldSchema.toZod() : fieldSchema;

    if (!(zodSchema instanceof this._zodLib.ZodObject)) {
      throw new Error(`Field "${fieldName}" is not an object schema`);
    }

    const nestedShape = getZodObjectShape(zodSchema);
    const nestedMutable = new ZodmObject(this._zodLib, nestedShape, true, []);
    const updatedNested = nestedMutable.updateFieldAt(restPath.join('.'), schema);
    const newShape = { ...this._shape, [fieldName]: updatedNested.toZod() };
    const state = this.cloneState();

    return new ZodmObject(
      this._zodLib,
      newShape,
      true,
      state.effects,
      state.unknownKeys,
      state.meta,
      state.defaultValues,
      state.catchValues,
      state.openAPIMeta,
      state.fieldOpenAPI,
      state.protobufMeta,
      state.fieldProtobuf
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ) as any;
  }

  /**
   * Update a nested object field using a callback.
   */
  updateNested<K extends keyof T, U extends ZodNamespace.ZodRawShape>(
    name: K,
    updater: (nested: MutableZodmObject<U>) => MutableZodmObject<ZodNamespace.ZodRawShape>
  ): MutableZodmObject<T> {
    this.ensureMutable('updateNested');

    if (!(name in this._shape)) {
      throw new Error(`Field "${String(name)}" does not exist`);
    }

    const fieldSchema = this._shape[name] as
      | ZodNamespace.ZodTypeAny
      | { toZod(): ZodNamespace.ZodTypeAny };
    const zodSchema = 'toZod' in fieldSchema ? fieldSchema.toZod() : fieldSchema;

    if (!(zodSchema instanceof this._zodLib.ZodObject)) {
      throw new Error(`Field "${String(name)}" is not an object schema`);
    }

    const nestedShape = getZodObjectShape(zodSchema) as U;
    const nestedMutable = new ZodmObject(
      this._zodLib,
      nestedShape,
      true
    ) as unknown as MutableZodmObject<U>;

    const updatedNested = updater(nestedMutable);
    const newShape = { ...this._shape, [name]: updatedNested.toZod() };
    const state = this.cloneState();

    return new ZodmObject(
      this._zodLib,
      newShape,
      true,
      state.effects,
      state.unknownKeys,
      state.meta,
      state.defaultValues,
      state.catchValues,
      state.openAPIMeta,
      state.fieldOpenAPI,
      state.protobufMeta,
      state.fieldProtobuf
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ) as any;
  }

  snapshot(): (keyof T)[] {
    return Object.keys(this._shape) as (keyof T)[];
  }

  /**
   * Freeze the mutable schema, returning an immutable copy.
   */
  freeze(): ZodmObjectSchema<T> {
    const state = this.cloneState();
    return new ZodmObject(
      this._zodLib,
      { ...this._shape },
      false,
      state.effects,
      state.unknownKeys,
      state.meta,
      state.defaultValues,
      state.catchValues,
      state.openAPIMeta,
      state.fieldOpenAPI,
      state.protobufMeta,
      state.fieldProtobuf
    ) as unknown as ZodmObjectSchema<T>;
  }

  extend<U extends ZodNamespace.ZodRawShape>(shape: U): ZodmObjectSchema<T & U> {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const resolvedShape = this.resolveShape(shape as any);
    const state = this.cloneState();
    return new ZodmObject(
      this._zodLib,
      { ...this._shape, ...resolvedShape } as T & U,
      false,
      state.effects,
      state.unknownKeys,
      state.meta,
      state.defaultValues,
      state.catchValues,
      state.openAPIMeta,
      state.fieldOpenAPI,
      state.protobufMeta,
      state.fieldProtobuf
    ) as unknown as ZodmObjectSchema<T & U>;
  }

  merge<U extends ZodNamespace.ZodRawShape>(other: ZodmObject<U>): ZodmObjectSchema<T & U> {
    const state = this.cloneState();
    const otherState = other.cloneState();

    // Merge metadata
    for (const [key, value] of otherState.meta) {
      state.meta.set(key, value);
    }
    for (const [key, value] of otherState.defaultValues) {
      state.defaultValues.set(key, value);
    }
    for (const [key, value] of otherState.catchValues) {
      state.catchValues.set(key, value);
    }
    for (const [key, value] of otherState.fieldOpenAPI) {
      state.fieldOpenAPI.set(key, value);
    }
    for (const [key, value] of otherState.fieldProtobuf) {
      state.fieldProtobuf.set(key, value);
    }

    return new ZodmObject(
      this._zodLib,
      { ...this._shape, ...other._shape } as T & U,
      false,
      [...state.effects, ...otherState.effects],
      state.unknownKeys,
      state.meta,
      state.defaultValues,
      state.catchValues,
      { ...state.openAPIMeta, ...otherState.openAPIMeta },
      state.fieldOpenAPI,
      { ...state.protobufMeta, ...otherState.protobufMeta },
      state.fieldProtobuf
    ) as unknown as ZodmObjectSchema<T & U>;
  }

  pick<K extends keyof T>(keys: K[]): ZodmObjectSchema<Pick<T, K>> {
    const picked = Object.fromEntries(keys.map((k) => [k, this._shape[k]])) as Pick<T, K>;
    const state = this.cloneState();

    // Filter metadata to only picked fields
    const newMeta = new Map<string, FieldMeta>();
    const newDefaults = new Map<string, unknown>();
    const newCatch = new Map<string, unknown>();
    const newFieldOpenAPI = new Map<string, OpenAPIFieldMetadata>();
    const newFieldProtobuf = new Map<string, ProtobufFieldMetadata>();
    for (const key of keys) {
      const k = String(key);
      if (state.meta.has(k)) newMeta.set(k, state.meta.get(k)!);
      if (state.defaultValues.has(k)) newDefaults.set(k, state.defaultValues.get(k));
      if (state.catchValues.has(k)) newCatch.set(k, state.catchValues.get(k));
      if (state.fieldOpenAPI.has(k)) newFieldOpenAPI.set(k, state.fieldOpenAPI.get(k)!);
      if (state.fieldProtobuf.has(k)) newFieldProtobuf.set(k, state.fieldProtobuf.get(k)!);
    }

    return new ZodmObject(
      this._zodLib,
      picked,
      false,
      state.effects,
      state.unknownKeys,
      newMeta,
      newDefaults,
      newCatch,
      state.openAPIMeta,
      newFieldOpenAPI,
      state.protobufMeta,
      newFieldProtobuf
    ) as unknown as ZodmObjectSchema<Pick<T, K>>;
  }

  omit<K extends keyof T>(keys: K[]): ZodmObjectSchema<Omit<T, K>> {
    const omitted = Object.fromEntries(
      Object.entries(this._shape).filter(([k]) => !keys.includes(k as K))
    ) as Omit<T, K>;
    const state = this.cloneState();

    // Remove metadata for omitted fields
    for (const key of keys) {
      const k = String(key);
      state.meta.delete(k);
      state.defaultValues.delete(k);
      state.catchValues.delete(k);
      state.fieldOpenAPI.delete(k);
      state.fieldProtobuf.delete(k);
    }

    return new ZodmObject(
      this._zodLib,
      omitted,
      false,
      state.effects,
      state.unknownKeys,
      state.meta,
      state.defaultValues,
      state.catchValues,
      state.openAPIMeta,
      state.fieldOpenAPI,
      state.protobufMeta,
      state.fieldProtobuf
    ) as unknown as ZodmObjectSchema<Omit<T, K>>;
  }

  partial() {
    const baseZod = this._zodLib.object(this.resolveShape(this._shape));
    return wrap(baseZod.partial());
  }

  required() {
    const baseZod = this._zodLib.object(this.resolveShape(this._shape));
    return wrap(baseZod.required());
  }

  passthrough() {
    const state = this.cloneState();
    return new ZodmObject(
      this._zodLib,
      { ...this._shape },
      this._isMutable,
      state.effects,
      'passthrough',
      state.meta,
      state.defaultValues,
      state.catchValues,
      state.openAPIMeta,
      state.fieldOpenAPI,
      state.protobufMeta,
      state.fieldProtobuf
    );
  }

  strict() {
    const state = this.cloneState();
    return new ZodmObject(
      this._zodLib,
      { ...this._shape },
      this._isMutable,
      state.effects,
      'strict',
      state.meta,
      state.defaultValues,
      state.catchValues,
      state.openAPIMeta,
      state.fieldOpenAPI,
      state.protobufMeta,
      state.fieldProtobuf
    );
  }

  strip() {
    const state = this.cloneState();
    return new ZodmObject(
      this._zodLib,
      { ...this._shape },
      this._isMutable,
      state.effects,
      'strip',
      state.meta,
      state.defaultValues,
      state.catchValues,
      state.openAPIMeta,
      state.fieldOpenAPI,
      state.protobufMeta,
      state.fieldProtobuf
    );
  }

  optional() {
    return wrap(this._zod.optional());
  }

  nullable() {
    return wrap(this._zod.nullable());
  }

  /**
   * Add a refinement to the schema.
   * Refinements are preserved when fields are modified.
   */
  refine<Output = unknown>(
    check: (data: unknown) => data is Output,
    params?: { message?: string; path?: (string | number)[] }
  ): ZodmObject<T>;
  refine(
    check: (data: unknown) => boolean | Promise<boolean>,
    params?: { message?: string; path?: (string | number)[] }
  ): ZodmObject<T>;
  refine(
    check: (data: unknown) => boolean | Promise<boolean>,
    params?: { message?: string; path?: (string | number)[] }
  ): ZodmObject<T> {
    const state = this.cloneState();
    state.effects.push({ type: 'refine', fn: check, params });

    return new ZodmObject(
      this._zodLib,
      { ...this._shape },
      this._isMutable,
      state.effects,
      state.unknownKeys,
      state.meta,
      state.defaultValues,
      state.catchValues,
      state.openAPIMeta,
      state.fieldOpenAPI,
      state.protobufMeta,
      state.fieldProtobuf
    );
  }

  /**
   * Add a super refinement to the schema.
   * Super refinements are preserved when fields are modified.
   */
  superRefine(refinement: ObjectRefinement<unknown>): ZodmObject<T> {
    const state = this.cloneState();
    state.effects.push({ type: 'superRefine', fn: refinement });

    return new ZodmObject(
      this._zodLib,
      { ...this._shape },
      this._isMutable,
      state.effects,
      state.unknownKeys,
      state.meta,
      state.defaultValues,
      state.catchValues,
      state.openAPIMeta,
      state.fieldOpenAPI,
      state.protobufMeta,
      state.fieldProtobuf
    );
  }

  /**
   * Add a transform to the schema.
   * Transforms are preserved when fields are modified.
   */
  transform<U>(fn: (data: unknown) => U): ZodmObject<T> {
    const state = this.cloneState();
    state.effects.push({ type: 'transform', fn });

    return new ZodmObject(
      this._zodLib,
      { ...this._shape },
      this._isMutable,
      state.effects,
      state.unknownKeys,
      state.meta,
      state.defaultValues,
      state.catchValues,
      state.openAPIMeta,
      state.fieldOpenAPI,
      state.protobufMeta,
      state.fieldProtobuf
    );
  }

  // ============ Metadata API ============

  /**
   * Set metadata for a field.
   */
  setFieldMeta<K extends keyof T>(name: K, meta: FieldMeta): ZodmObject<T> {
    const state = this.cloneState();
    state.meta.set(String(name), meta);

    return new ZodmObject(
      this._zodLib,
      { ...this._shape },
      this._isMutable,
      state.effects,
      state.unknownKeys,
      state.meta,
      state.defaultValues,
      state.catchValues,
      state.openAPIMeta,
      state.fieldOpenAPI,
      state.protobufMeta,
      state.fieldProtobuf
    );
  }

  /**
   * Get metadata for a field.
   */
  getFieldMeta<K extends keyof T>(name: K): FieldMeta | undefined {
    return this._meta.get(String(name));
  }

  /**
   * Get all field metadata.
   */
  getAllMeta(): Record<string, FieldMeta> {
    return Object.fromEntries(this._meta);
  }

  // ============ Default/Catch API ============

  /**
   * Set a default value for a field.
   */
  setFieldDefault<K extends keyof T>(name: K, value: unknown): ZodmObject<T> {
    const state = this.cloneState();
    state.defaultValues.set(String(name), value);

    return new ZodmObject(
      this._zodLib,
      { ...this._shape },
      this._isMutable,
      state.effects,
      state.unknownKeys,
      state.meta,
      state.defaultValues,
      state.catchValues,
      state.openAPIMeta,
      state.fieldOpenAPI,
      state.protobufMeta,
      state.fieldProtobuf
    );
  }

  /**
   * Get the default value for a field.
   */
  getFieldDefault<K extends keyof T>(name: K): unknown {
    return this._defaultValues.get(String(name));
  }

  /**
   * Get all default values.
   */
  getAllDefaults(): Record<string, unknown> {
    return Object.fromEntries(this._defaultValues);
  }

  /**
   * Set a catch value for a field (used when parsing fails).
   */
  setFieldCatch<K extends keyof T>(name: K, value: unknown): ZodmObject<T> {
    const state = this.cloneState();
    state.catchValues.set(String(name), value);

    return new ZodmObject(
      this._zodLib,
      { ...this._shape },
      this._isMutable,
      state.effects,
      state.unknownKeys,
      state.meta,
      state.defaultValues,
      state.catchValues,
      state.openAPIMeta,
      state.fieldOpenAPI,
      state.protobufMeta,
      state.fieldProtobuf
    );
  }

  /**
   * Get the catch value for a field.
   */
  getFieldCatch<K extends keyof T>(name: K): unknown {
    return this._catchValues.get(String(name));
  }

  // ============ OpenAPI API ============

  /**
   * Set OpenAPI metadata for the schema.
   * Compatible with @asteasolutions/zod-to-openapi.
   *
   * @param refIdOrMeta - Either a reference ID string or OpenAPI metadata object
   * @param meta - Optional metadata when refId is provided as first argument
   */
  openapi(refId: string, meta?: OpenAPISchemaMetadata): ZodmObject<T>;
  openapi(meta: OpenAPISchemaMetadata): ZodmObject<T>;
  openapi(
    refIdOrMeta: string | OpenAPISchemaMetadata,
    meta?: OpenAPISchemaMetadata
  ): ZodmObject<T> {
    const state = this.cloneState();

    if (typeof refIdOrMeta === 'string') {
      state.openAPIMeta = { ...state.openAPIMeta, refId: refIdOrMeta, ...meta };
    } else {
      state.openAPIMeta = { ...state.openAPIMeta, ...refIdOrMeta };
    }

    return new ZodmObject(
      this._zodLib,
      { ...this._shape },
      this._isMutable,
      state.effects,
      state.unknownKeys,
      state.meta,
      state.defaultValues,
      state.catchValues,
      state.openAPIMeta,
      state.fieldOpenAPI,
      state.protobufMeta,
      state.fieldProtobuf
    );
  }

  /**
   * Set OpenAPI metadata for a specific field.
   */
  setFieldOpenAPI<K extends keyof T>(name: K, meta: OpenAPIFieldMetadata): ZodmObject<T> {
    const state = this.cloneState();
    state.fieldOpenAPI.set(String(name), meta);

    return new ZodmObject(
      this._zodLib,
      { ...this._shape },
      this._isMutable,
      state.effects,
      state.unknownKeys,
      state.meta,
      state.defaultValues,
      state.catchValues,
      state.openAPIMeta,
      state.fieldOpenAPI,
      state.protobufMeta,
      state.fieldProtobuf
    );
  }

  /**
   * Get OpenAPI metadata for a specific field.
   */
  getFieldOpenAPI<K extends keyof T>(name: K): OpenAPIFieldMetadata | undefined {
    return this._fieldOpenAPI.get(String(name));
  }

  /**
   * Get the schema-level OpenAPI metadata.
   */
  getOpenAPIMeta(): OpenAPISchemaMetadata {
    return { ...this._openAPIMeta };
  }

  /**
   * Get all field-level OpenAPI metadata.
   */
  getAllFieldOpenAPI(): Record<string, OpenAPIFieldMetadata> {
    return Object.fromEntries(this._fieldOpenAPI);
  }

  /**
   * Generate an OpenAPI JSON Schema representation of this schema.
   * This can be used standalone without zod-to-openapi.
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  getOpenAPISchema(): Record<string, any> {
    return toOpenAPISchema(this, this._fieldOpenAPI, this._openAPIMeta);
  }

  /**
   * Apply OpenAPI metadata to the underlying Zod schema.
   * Requires zod-to-openapi's extendZodWithOpenApi() to have been called.
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  toZodWithOpenAPI(): any {
    const zodSchema = this.toZod();
    return applyOpenAPIToZod(zodSchema, this._openAPIMeta);
  }

  // ============ Protobuf API ============

  /**
   * Set Protobuf metadata for the schema.
   * Compatible with zod-to-protobuf and @globalart/zod-to-proto.
   */
  setProtobuf(meta: ProtobufSchemaMetadata): ZodmObject<T> {
    const state = this.cloneState();
    state.protobufMeta = { ...state.protobufMeta, ...meta };

    return new ZodmObject(
      this._zodLib,
      { ...this._shape },
      this._isMutable,
      state.effects,
      state.unknownKeys,
      state.meta,
      state.defaultValues,
      state.catchValues,
      state.openAPIMeta,
      state.fieldOpenAPI,
      state.protobufMeta,
      state.fieldProtobuf
    );
  }

  /**
   * Set Protobuf metadata for a specific field.
   */
  setFieldProtobuf<K extends keyof T>(name: K, meta: ProtobufFieldMetadata): ZodmObject<T> {
    const state = this.cloneState();
    state.fieldProtobuf.set(String(name), meta);

    return new ZodmObject(
      this._zodLib,
      { ...this._shape },
      this._isMutable,
      state.effects,
      state.unknownKeys,
      state.meta,
      state.defaultValues,
      state.catchValues,
      state.openAPIMeta,
      state.fieldOpenAPI,
      state.protobufMeta,
      state.fieldProtobuf
    );
  }

  /**
   * Get Protobuf metadata for a specific field.
   */
  getFieldProtobuf<K extends keyof T>(name: K): ProtobufFieldMetadata | undefined {
    return this._fieldProtobuf.get(String(name));
  }

  /**
   * Get the schema-level Protobuf metadata.
   */
  getProtobufMeta(): ProtobufSchemaMetadata {
    return { ...this._protobufMeta };
  }

  /**
   * Get all field-level Protobuf metadata.
   */
  getAllFieldProtobuf(): Record<string, ProtobufFieldMetadata> {
    return Object.fromEntries(this._fieldProtobuf);
  }

  /**
   * Generate a Protocol Buffers definition from this schema.
   * This can be used standalone without external protobuf libraries.
   */
  getProtobufSchema(): string {
    return toProtobufSchema(this, this._fieldProtobuf, this._protobufMeta);
  }

  private ensureMutable(operation: string): void {
    if (!this._isMutable) {
      throw new Error(
        `Cannot ${operation}() on immutable schema. ` +
          `Call .mutable() first to create a mutable copy.`
      );
    }
  }
}
