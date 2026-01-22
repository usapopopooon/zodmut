import type { z as ZodNamespace } from 'zod';
import { wrap } from '../utils/wrap';

export class ZodmNumber {
  private _zod: ZodNamespace.ZodNumber;

  constructor(
    private _zodLib: typeof ZodNamespace,
    schema?: ZodNamespace.ZodNumber
  ) {
    this._zod = schema ?? _zodLib.number();
  }

  private chain(schema: ZodNamespace.ZodNumber): ZodmNumber {
    return new ZodmNumber(this._zodLib, schema);
  }

  min(n: number, message?: string): ZodmNumber {
    return this.chain(this._zod.min(n, message));
  }

  max(n: number, message?: string): ZodmNumber {
    return this.chain(this._zod.max(n, message));
  }

  int(message?: string): ZodmNumber {
    return this.chain(this._zod.int(message));
  }

  positive(message?: string): ZodmNumber {
    return this.chain(this._zod.positive(message));
  }

  negative(message?: string): ZodmNumber {
    return this.chain(this._zod.negative(message));
  }

  nonnegative(message?: string): ZodmNumber {
    return this.chain(this._zod.nonnegative(message));
  }

  nonpositive(message?: string): ZodmNumber {
    return this.chain(this._zod.nonpositive(message));
  }

  finite(message?: string): ZodmNumber {
    return this.chain(this._zod.finite(message));
  }

  multipleOf(n: number, message?: string): ZodmNumber {
    return this.chain(this._zod.multipleOf(n, message));
  }

  refine(
    check: (val: number) => boolean | Promise<boolean>,
    options?: { message?: string }
  ): ZodmNumber {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return new ZodmNumber(this._zodLib, this._zod.refine(check, options) as any);
  }

  transform<T>(fn: (val: number) => T) {
    return wrap(this._zod.transform(fn));
  }

  parse(data: unknown): number {
    return this._zod.parse(data);
  }

  safeParse(data: unknown) {
    return this._zod.safeParse(data);
  }

  async parseAsync(data: unknown): Promise<number> {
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

  default(value: number) {
    return wrap(this._zod.default(value));
  }
}
