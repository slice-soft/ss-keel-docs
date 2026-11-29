---
title: Errors
description: KError type and built-in constructors for structured HTTP error responses.
---

`KError` is the framework's structured error type. Returning a `*KError` from a handler produces a consistent JSON response with the appropriate HTTP status code.

## KError type

```go
type KError struct {
    Code       string
    StatusCode int
    Message    string
    Cause      error // optional: logged internally, never exposed in responses
}
```

`KError` implements the `error` interface:

```go
func (e *KError) Error() string  // e.Message, plus ": " + cause when set
func (e *KError) Unwrap() error  // returns e.Cause
```

## Error response format

When a handler returns `*KError`, the framework serializes it as JSON:

```json
{
  "status_code": 404,
  "code": "NOT_FOUND",
  "message": "user not found"
}
```

The `Cause` field is **never** included in the response: it is only logged internally.

A handler that returns a plain `error` (not a `KError` or `*fiber.Error`) gets `500` with `"message": "Internal Server Error"`; the error text, which can hold SQL or file paths, goes only to the log. 5xx responses are logged at `ERROR` level with their cause, and the process keeps running.

## Built-in constructors

### `NotFound`

```go
func NotFound(msg string) *KError
```

```go
return core.NotFound("user not found")
// → 404 { "code": "NOT_FOUND", "message": "user not found" }
```

### `Unauthorized`

```go
func Unauthorized(msg string) *KError
```

```go
return core.Unauthorized("token expired")
// → 401 { "code": "UNAUTHORIZED", "message": "token expired" }
```

### `Forbidden`

```go
func Forbidden(msg string) *KError
```

```go
return core.Forbidden("insufficient permissions")
// → 403 { "code": "FORBIDDEN", "message": "insufficient permissions" }
```

### `Conflict`

```go
func Conflict(msg string) *KError
```

```go
return core.Conflict("email in use")
// → 409 { "code": "CONFLICT", "message": "email in use" }
```

### `BadRequest`

```go
func BadRequest(msg string) *KError
```

```go
return core.BadRequest("invalid date format")
// → 400 { "code": "BAD_REQUEST", "message": "invalid date format" }
```

### `Internal`

```go
func Internal(msg string, cause error) *KError
```

```go
return core.Internal("user save failed", err)
// → 500 { "code": "INTERNAL_ERROR", "message": "user save failed" }
// The original error is logged internally.
```

## Quick reference

| Constructor | Status | Code |
|---|---|---|
| `NotFound(msg)` | 404 | `NOT_FOUND` |
| `Unauthorized(msg)` | 401 | `UNAUTHORIZED` |
| `Forbidden(msg)` | 403 | `FORBIDDEN` |
| `Conflict(msg)` | 409 | `CONFLICT` |
| `BadRequest(msg)` | 400 | `BAD_REQUEST` |
| `Internal(msg, cause)` | 500 | `INTERNAL_ERROR` |

## Propagation

`KError` values propagate through Go's error chain. The framework uses `errors.As` to detect them at any level, so you can wrap them:

```go
if err != nil {
    return fmt.Errorf("creating user: %w", core.NotFound("user not found"))
}
```

## Validation errors

`ParseBody` returns a special `422` response with per-field errors (distinct from `KError`):

```json
{
  "status_code": 422,
  "code": "VALIDATION_ERROR",
  "message": "validation error",
  "errors": [
    { "field": "email", "message": "must be a valid email" },
    { "field": "address.city", "message": "this field is required" }
  ]
}
```

`field` is the JSON name the client sent, with the path for nested structs
(`address.city`). A body that is not valid JSON gets `400` with
`"code": "BAD_REQUEST", "message": "invalid request body"`. Both errors are
`*httpx.RequestError` values, so a handler can inspect them with `errors.As`.

Since ss-keel-core v0.13.0. Earlier versions lost this body: the client received
`{"status_code":422,"message":"Unprocessable Entity"}` and Go field names.

See [Validation](/en/reference/validation) for more detail.
