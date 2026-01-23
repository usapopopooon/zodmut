import type { z as ZodNamespace } from 'zod';
import { wrap } from '../utils/wrap';

interface ArrayConstraints {
  min?: { value: number; message?: string };
  max?: { value: number; message?: string };
  length?: { value: number; message?: string };
}

export class ZodmArray<T extends ZodNamespace.ZodTypeAny> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private _zod: ZodNamespace.ZodArray<T, any>;
  private _element: T;
  private _constraints: ArrayConstraints;

  constructor(
    private _zodLib: typeof ZodNamespace,
    itemSchema: T,
    constraints: ArrayConstraints = {}
  ) {
    this._element = itemSchema;
    this._constraints = { ...constraints };
    this._zod = this.buildZod();
  }

  private buildZod() {
    let schema = this._zodLib.array(this._element);

    if (this._constraints.min) {
      schema = schema.min(this._constraints.min.value, this._constraints.min.message);
    }
    if (this._constraints.max) {
      schema = schema.max(this._constraints.max.value, this._constraints.max.message);
    }
    if (this._constraints.length) {
      schema = schema.length(this._constraints.length.value, this._constraints.length.message);
    }

    return schema;
  }

  /**
   * Update the element schema.
   * Returns a NEW instance - the original is not modified.
   */
  updateElement<U extends ZodNamespace.ZodTypeAny>(schema: U | { toZod(): U }): ZodmArray<U> {
    const zodSchema = ('toZod' in schema ? schema.toZod() : schema) as U;
    return new ZodmArray(this._zodLib, zodSchema, { ...this._constraints });
  }

  /**
   * Get the current element schema.
   */
  get element(): T {
    return this._element;
  }

  min(n: number, message?: string): ZodmArray<T> {
    return new ZodmArray(this._zodLib, this._element, {
      ...this._constraints,
      min: { value: n, message },
    });
  }

  max(n: number, message?: string): ZodmArray<T> {
    return new ZodmArray(this._zodLib, this._element, {
      ...this._constraints,
      max: { value: n, message },
    });
  }

  length(n: number, message?: string): ZodmArray<T> {
    return new ZodmArray(this._zodLib, this._element, {
      ...this._constraints,
      length: { value: n, message },
    });
  }

  nonempty(message?: string): ZodmArray<T> {
    return new ZodmArray(this._zodLib, this._element, {
      ...this._constraints,
      min: { value: 1, message },
    });
  }

  /**
   * Get the current constraints.
   */
  getConstraints(): ArrayConstraints {
    return { ...this._constraints };
  }

  parse(data: unknown): ZodNamespace.infer<ZodNamespace.ZodArray<T>> {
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

  optional() {
    return wrap(this._zod.optional());
  }

  nullable() {
    return wrap(this._zod.nullable());
  }
}
