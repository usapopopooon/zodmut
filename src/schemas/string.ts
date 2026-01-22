import type { z as ZodNamespace } from 'zod';
import { wrap } from '../utils/wrap';

export class ZodmString {
  private _zod: ZodNamespace.ZodString;

  constructor(
    private _zodLib: typeof ZodNamespace,
    schema?: ZodNamespace.ZodString
  ) {
    this._zod = schema ?? _zodLib.string();
  }

  private chain(schema: ZodNamespace.ZodString): ZodmString {
    return new ZodmString(this._zodLib, schema);
  }

  min(n: number, message?: string): ZodmString {
    return this.chain(this._zod.min(n, message));
  }

  max(n: number, message?: string): ZodmString {
    return this.chain(this._zod.max(n, message));
  }

  length(n: number, message?: string): ZodmString {
    return this.chain(this._zod.length(n, message));
  }

  email(message?: string): ZodmString {
    return this.chain(this._zod.email(message));
  }

  url(message?: string): ZodmString {
    return this.chain(this._zod.url(message));
  }

  uuid(message?: string): ZodmString {
    return this.chain(this._zod.uuid(message));
  }

  regex(pattern: RegExp, message?: string): ZodmString {
    return this.chain(this._zod.regex(pattern, message));
  }

  startsWith(str: string, message?: string): ZodmString {
    return this.chain(this._zod.startsWith(str, message));
  }

  endsWith(str: string, message?: string): ZodmString {
    return this.chain(this._zod.endsWith(str, message));
  }

  trim(): ZodmString {
    return this.chain(this._zod.trim());
  }

  toLowerCase(): ZodmString {
    return this.chain(this._zod.toLowerCase());
  }

  toUpperCase(): ZodmString {
    return this.chain(this._zod.toUpperCase());
  }

  refine(
    check: (val: string) => boolean | Promise<boolean>,
    options?: { message?: string }
  ): ZodmString {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return new ZodmString(this._zodLib, this._zod.refine(check, options) as any);
  }

  transform<T>(fn: (val: string) => T) {
    return wrap(this._zod.transform(fn));
  }

  parse(data: unknown): string {
    return this._zod.parse(data);
  }

  safeParse(data: unknown) {
    return this._zod.safeParse(data);
  }

  async parseAsync(data: unknown): Promise<string> {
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

  default(value: string) {
    return wrap(this._zod.default(value));
  }
}
