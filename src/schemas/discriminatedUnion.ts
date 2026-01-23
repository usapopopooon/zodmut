import type { z as ZodNamespace } from 'zod';
import { wrap } from '../utils/wrap';

/**
 * Get the shape from a ZodObject, compatible with both Zod v3 and v4.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function getZodObjectShape(zodSchema: any): ZodNamespace.ZodRawShape {
  if (zodSchema._zod?.def?.shape) {
    const shape = zodSchema._zod.def.shape;
    return typeof shape === 'function' ? shape() : shape;
  }
  if (zodSchema._def?.shape) {
    const shape = zodSchema._def.shape;
    return typeof shape === 'function' ? shape() : shape;
  }
  throw new Error('Unable to extract shape from ZodObject');
}

/**
 * Extract discriminator value from a ZodObject.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function getDiscriminatorValue(zodSchema: any, discriminator: string): string {
  const shape = getZodObjectShape(zodSchema);
  const field = shape[discriminator];
  if (!field) {
    throw new Error(`Discriminator field "${discriminator}" not found in schema`);
  }

  // Handle ZodLiteral - v3
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const def = (field as any)._def;
  if (def?.value !== undefined) {
    return String(def.value);
  }

  // Zod v4
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const zod = (field as any)._zod;
  if (zod?.def?.value !== undefined) {
    return String(zod.def.value);
  }

  throw new Error(`Discriminator field "${discriminator}" must be a literal type`);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ZodObjectLike = ZodNamespace.ZodObject<any>;

export class ZodmDiscriminatedUnion<D extends string> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private _zod: any;
  private _variants: Map<string, ZodObjectLike>;

  constructor(
    private _zodLib: typeof ZodNamespace,
    private _discriminator: D,

    variants: ZodObjectLike[]
  ) {
    this._variants = new Map();
    for (const variant of variants) {
      const value = getDiscriminatorValue(variant, _discriminator);
      this._variants.set(value, variant);
    }
    this._zod = this.buildZod();
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private buildZod(): any {
    const variants = Array.from(this._variants.values());
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return this._zodLib.discriminatedUnion(this._discriminator, variants as any);
  }

  get discriminator(): D {
    return this._discriminator;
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

  /**
   * Add a new variant to the discriminated union.
   * The variant must have the discriminator field as a literal.
   * Returns a NEW instance - the original is not modified.
   */
  addVariant(variant: ZodObjectLike | { toZod(): ZodObjectLike }): ZodmDiscriminatedUnion<D> {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const zodSchema = ('toZod' in variant ? variant.toZod() : variant) as any;
    const value = getDiscriminatorValue(zodSchema, this._discriminator);

    if (this._variants.has(value)) {
      throw new Error(`Variant with discriminator value "${value}" already exists`);
    }

    const newVariants = [...this._variants.values(), zodSchema];
    return new ZodmDiscriminatedUnion(this._zodLib, this._discriminator, newVariants);
  }

  /**
   * Remove a variant by its discriminator value.
   * Returns a NEW instance - the original is not modified.
   */
  removeVariant(discriminatorValue: string): ZodmDiscriminatedUnion<D> {
    if (!this._variants.has(discriminatorValue)) {
      throw new Error(`Variant with discriminator value "${discriminatorValue}" not found`);
    }

    if (this._variants.size <= 1) {
      throw new Error('Cannot remove the last variant from discriminated union');
    }

    const newVariants = Array.from(this._variants.entries())
      .filter(([key]) => key !== discriminatorValue)
      .map(([, value]) => value);

    return new ZodmDiscriminatedUnion(this._zodLib, this._discriminator, newVariants);
  }

  /**
   * Update an existing variant.
   * The variant must have the same discriminator value as an existing variant.
   * Returns a NEW instance - the original is not modified.
   */
  updateVariant(
    discriminatorValue: string,

    variant: ZodObjectLike | { toZod(): ZodObjectLike }
  ): ZodmDiscriminatedUnion<D> {
    if (!this._variants.has(discriminatorValue)) {
      throw new Error(`Variant with discriminator value "${discriminatorValue}" not found`);
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const zodSchema = ('toZod' in variant ? variant.toZod() : variant) as any;
    const newValue = getDiscriminatorValue(zodSchema, this._discriminator);

    if (newValue !== discriminatorValue) {
      throw new Error(
        `Variant discriminator value "${newValue}" does not match expected "${discriminatorValue}"`
      );
    }

    const newVariants = Array.from(this._variants.entries()).map(([key, value]) =>
      key === discriminatorValue ? zodSchema : value
    );

    return new ZodmDiscriminatedUnion(this._zodLib, this._discriminator, newVariants);
  }

  /**
   * Get all variants as a Map from discriminator value to schema.
   */
  getVariants(): Map<string, ZodObjectLike> {
    return new Map(this._variants);
  }

  /**
   * Check if a variant with the given discriminator value exists.
   */
  hasVariant(discriminatorValue: string): boolean {
    return this._variants.has(discriminatorValue);
  }

  /**
   * Get the list of discriminator values.
   */
  getDiscriminatorValues(): string[] {
    return Array.from(this._variants.keys());
  }

  optional() {
    return wrap(this._zod.optional());
  }

  nullable() {
    return wrap(this._zod.nullable());
  }
}
