# Protocol Buffers Support

zodmut can generate Protocol Buffers definitions from schemas.

## Basic Usage

```typescript
import { z } from 'zod';
import { zodmut } from 'zodmut';

const zm = zodmut(z);

const UserSchema = zm
  .object({
    id: zm.string(),
    email: zm.string(),
    age: zm.number(),
  })
  .setProtobuf({ packageName: 'user', messageName: 'User' })
  .setFieldProtobuf('id', { fieldNumber: 1 })
  .setFieldProtobuf('email', { fieldNumber: 2 })
  .setFieldProtobuf('age', { fieldNumber: 3, type: 'int32' });

const proto = UserSchema.getProtobufSchema();
```

Output:
```protobuf
syntax = "proto3";

package user;

message User {
  string id = 1;
  string email = 2;
  int32 age = 3;
}
```

## Schema-Level Metadata

```typescript
schema.setProtobuf({
  packageName: 'com.example.user',
  messageName: 'UserRequest',
  comment: 'User request message',
  options: {
    java_package: 'com.example.user',
    go_package: 'github.com/example/user',
  },
});

schema.getProtobufMeta(); // { packageName: '...', messageName: '...' }
```

## Field-Level Metadata

```typescript
schema.setFieldProtobuf('fieldName', {
  fieldNumber: 1,           // Required for proto generation
  type: 'int32',            // Override type (int32, int64, float, double, etc.)
  comment: 'Field comment',
  deprecated: true,
});

schema.getFieldProtobuf('fieldName'); // { fieldNumber: 1, ... }
```

## Type Mapping

| Zod Type | Default Proto Type |
|----------|-------------------|
| string   | string            |
| number   | double            |
| boolean  | bool              |
| bigint   | int64             |
| Date     | google.protobuf.Timestamp |
| array    | repeated          |
| object   | nested message    |
| enum     | enum              |
| optional | optional          |

Override with explicit type:
```typescript
.setFieldProtobuf('count', { fieldNumber: 1, type: 'int32' })
.setFieldProtobuf('price', { fieldNumber: 2, type: 'float' })
.setFieldProtobuf('id', { fieldNumber: 3, type: 'fixed64' })
```

## Nested Objects

```typescript
const AddressSchema = zm.object({
  street: zm.string(),
  city: zm.string(),
});

const UserSchema = zm
  .object({
    name: zm.string(),
    address: AddressSchema,
  })
  .setProtobuf({ packageName: 'user', messageName: 'User' });

const proto = UserSchema.getProtobufSchema();
```

Output:
```protobuf
message User {
  string name = 1;
  User_Address address = 2;
}

message User_Address {
  string street = 1;
  string city = 2;
}
```

## Enums

```typescript
const UserSchema = zm
  .object({
    name: zm.string(),
    status: z.enum(['active', 'inactive', 'pending']),
  })
  .setProtobuf({ packageName: 'user', messageName: 'User' });
```

Output:
```protobuf
enum User_Status {
  ACTIVE = 0;
  INACTIVE = 1;
  PENDING = 2;
}

message User {
  string name = 1;
  User_Status status = 2;
}
```

## Comments and Deprecation

```typescript
const schema = zm
  .object({
    id: zm.string(),
    oldField: zm.string(),
  })
  .setProtobuf({ packageName: 'user', messageName: 'User' })
  .setFieldProtobuf('id', { fieldNumber: 1, comment: 'Unique identifier' })
  .setFieldProtobuf('oldField', { fieldNumber: 2, deprecated: true });
```

Output:
```protobuf
message User {
  // Unique identifier
  string id = 1;
  string oldField = 2 [deprecated = true];
}
```

## Integration with @globalart/zod-to-proto

```typescript
import { zodToProtobufService } from '@globalart/zod-to-proto';

const service = zodToProtobufService({
  serviceName: 'UserService',
  methods: {
    getUser: {
      input: UserSchema.toZod(),
      output: UserSchema.toZod(),
    },
  },
});
```
