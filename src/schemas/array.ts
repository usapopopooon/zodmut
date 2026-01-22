import type { z as ZodNamespace } from 'zod';
import { wrap } from '../utils/wrap';

export class ZodmArray<T extends ZodNamespace.ZodTypeAny> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private _zod: ZodNamespace.ZodArray<T, any>;

  constructor(
    private _zodLib: typeof ZodNamespace,
    itemSchema: T
  ) {
    this._zod = _zodLib.array(itemSchema);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private chain(schema: ZodNamespace.ZodArray<T, any>): ZodmArray<T> {
    const arr = new ZodmArray(this._zodLib, this._zod.element);
    arr._zod = schema;
    return arr;
  }

  min(n: number, message?: string): ZodmArray<T> {
    return this.chain(this._zod.min(n, message));
  }

  max(n: number, message?: string): ZodmArray<T> {
    return this.chain(this._zod.max(n, message));
  }

  length(n: number, message?: string): ZodmArray<T> {
    return this.chain(this._zod.length(n, message));
  }

  nonempty(message?: string): ZodmArray<T> {
    return this.chain(this._zod.nonempty(message));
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
