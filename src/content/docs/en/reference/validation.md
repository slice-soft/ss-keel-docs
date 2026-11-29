---
title: Validation
description: "Struct validation with go-playground/validator: per-field errors and supported tags."
---

The `validation` package wraps [go-playground/validator](https://github.com/go-playground/validator) and generates friendly per-field error messages.

## Import

```go
import "github.com/slice-soft/ss-keel-core/validation"
```

## Validate

```go
func Validate(s any) []FieldError
```

Validates a struct using `validate` tags. Returns `nil` if the struct is valid.

```go
type CreateUserDTO struct {
    Name  string `json:"name"  validate:"required"`
    Email string `json:"email" validate:"required,email"`
    Age   int    `json:"age"   validate:"min=18"`
}

dto := CreateUserDTO{Name: "", Email: "invalid", Age: 15}
errors := validation.Validate(&dto)

// errors:
// [
//   { "field": "name",  "message": "this field is required" },
//   { "field": "email", "message": "must be a valid email" },
//   { "field": "age",   "message": "minimum 18 characters" },
// ]
```

## FieldError

```go
type FieldError struct {
    Field   string `json:"field"`   // JSON name, with the path when nested: "address.city"
    Message string `json:"message"`
}
```

`Field` uses the struct's `json` tag (the Go field name when there is none), so
the client sees the names it sent. Since ss-keel-core v0.13.0; earlier versions
reported Go names (`Email`).

## Supported tags and messages

| Tag | Message |
|---|---|
| `required` | `this field is required` |
| `email` | `must be a valid email` |
| `min=N` / `gte=N` | strings: `minimum N characters` · numbers: `must be at least N` · slices/maps: `minimum N items` |
| `max=N` / `lte=N` | strings: `maximum N characters` · numbers: `must be at most N` · slices/maps: `maximum N items` |
| `oneof=A B` | `must be one of: A, B` |
| `uuid` / `uuid4` | `must be a valid UUID` |
| `numeric` | `must be a numeric value` |
| `url` | `must be a valid URL` |

Any other tag answers `validation failed: <tag>`.

## Custom rules

Register a tag once at startup, before the first request:

```go
import (
    "regexp"

    "github.com/go-playground/validator/v10"
    "github.com/slice-soft/ss-keel-core/validation"
)

var slug = regexp.MustCompile(`^[a-z0-9-]+$`)

func main() {
    err := validation.RegisterValidation("slug", func(fl validator.FieldLevel) bool {
        return slug.MatchString(fl.Field().String())
    }, "only lowercase letters, digits and -")
    // ...
}

type CreateTenantDTO struct {
    Slug string `json:"slug" validate:"required,slug"`
}
```

The message may contain one `%s`, replaced by the tag parameter.

## Integration with ParseBody

`Ctx.ParseBody` calls `Validate` internally. You don't need to invoke it manually if you use `ParseBody`:

```go
func (c *UserController) create(ctx *httpx.Ctx) error {
    var dto CreateUserDTO
    if err := ctx.ParseBody(&dto); err != nil {
        // 400 Bad Request: malformed JSON
        // 422 Unprocessable Entity: validation errors
        return err
    }
    // dto is already validated
}
```

`422` response body:

```json
{
  "status_code": 422,
  "code": "VALIDATION_ERROR",
  "message": "validation error",
  "errors": [
    { "field": "email", "message": "must be a valid email" },
    { "field": "name",  "message": "this field is required" }
  ]
}
```

## Standalone usage

You can also call `Validate` outside of `ParseBody`:

```go
type UpdateProfileDTO struct {
    Bio  string `validate:"max=500"`
    URL  string `validate:"omitempty,url"`
}

dto := UpdateProfileDTO{Bio: strings.Repeat("x", 600), URL: "not-a-url"}
if errs := validation.Validate(&dto); errs != nil {
    // handle errs
}
```

## Tags reference

For the full list of available tags, see the [go-playground/validator documentation](https://pkg.go.dev/github.com/go-playground/validator/v10).
