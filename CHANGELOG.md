# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.0.1] - 2025-01-23

### Added

- Initial release
- `zodmut()` factory function to wrap zod instance
- Schema types: `string`, `number`, `boolean`, `date`, `bigint`, `array`, `object`, `enum`, `union`, `literal`, `tuple`, `record`, `any`, `unknown`, `null`, `undefined`
- Mutable object operations:
  - `mutable()` - Create a mutable clone of an object schema
  - `addField()` - Add a new field to the schema
  - `removeField()` - Remove a field from the schema
  - `updateField()` - Update an existing field's schema
  - `snapshot()` - Get current field names
  - `freeze()` - Convert back to immutable schema
- Object operations: `extend()`, `merge()`, `pick()`, `omit()`, `partial()`, `required()`, `passthrough()`, `strict()`, `strip()`
- Validation methods: `parse()`, `safeParse()`, `parseAsync()`, `safeParseAsync()`
- `toZod()` method to get underlying zod schema for ecosystem compatibility
- Full TypeScript support with type inference
