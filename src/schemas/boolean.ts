import type { z as ZodNamespace } from 'zod';
import { wrap } from '../utils/wrap';

export class ZodmBoolean {
  private _zod: ZodNamespace.ZodBoolean;

  constructor(zodLib: typeof ZodNamespace) {
    this._zod = zodLib.boolean();
  }

  parse(data: unknown): boolean {
    return this._zod.parse(data);
  }

  safeParse(data: unknown) {
    return this._zod.safeParse(data);
  }

  async parseAsync(data: unknown): Promise<boolean> {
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

  default(value: boolean) {
    return wrap(this._zod.default(value));
  }
}
