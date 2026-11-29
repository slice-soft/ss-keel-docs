---
title: Validación
description: "Validación de structs con go-playground/validator: errores por campo y tags soportados."
---

El paquete `validation` envuelve [go-playground/validator](https://github.com/go-playground/validator) y genera mensajes de error por campo amigables.

## Importación

```go
import "github.com/slice-soft/ss-keel-core/validation"
```

## Validar

```go
func Validate(s any) []FieldError
```

Valida un struct usando tags `validate`. Retorna `nil` si el struct es válido.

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
    Field   string `json:"field"`   // nombre JSON, con la ruta si es anidado: "address.city"
    Message string `json:"message"`
}
```

`Field` usa el tag `json` del struct (el nombre Go si no tiene), así que el
cliente ve los nombres que envió. Desde ss-keel-core v0.13.0; antes se
reportaban nombres Go (`Email`).

## Tags soportados y mensajes

| Tag | Mensaje |
|---|---|
| `required` | `this field is required` |
| `email` | `must be a valid email` |
| `min=N` / `gte=N` | strings: `minimum N characters` · números: `must be at least N` · slices/maps: `minimum N items` |
| `max=N` / `lte=N` | strings: `maximum N characters` · números: `must be at most N` · slices/maps: `maximum N items` |
| `oneof=A B` | `must be one of: A, B` |
| `uuid` / `uuid4` | `must be a valid UUID` |
| `numeric` | `must be a numeric value` |
| `url` | `must be a valid URL` |

Cualquier otro tag responde `validation failed: <tag>`.

## Reglas propias

Registra el tag una vez al arrancar, antes de la primera petición:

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
    }, "solo minúsculas, dígitos y -")
    // ...
}

type CreateTenantDTO struct {
    Slug string `json:"slug" validate:"required,slug"`
}
```

El mensaje puede llevar un `%s`, que se reemplaza por el parámetro del tag.

## Integración con ParseBody

`Ctx.ParseBody` llama a `Validate` internamente. No necesitas invocarlo manualmente si usas `ParseBody`:

```go
func (c *UserController) create(ctx *httpx.Ctx) error {
    var dto CreateUserDTO
    if err := ctx.ParseBody(&dto); err != nil {
        // 400 Bad Request: JSON mal formado
        // 422 Unprocessable Entity: errores de validación
        return err
    }
    // dto ya está validado
}
```

Body de respuesta `422`:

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

## Uso standalone

También puedes llamar `Validate` fuera de `ParseBody`:

```go
type UpdateProfileDTO struct {
    Bio  string `validate:"max=500"`
    URL  string `validate:"omitempty,url"`
}

dto := UpdateProfileDTO{Bio: strings.Repeat("x", 600), URL: "not-a-url"}
if errs := validation.Validate(&dto); errs != nil {
    // maneja errs
}
```

## Referencia de tags

Para listado completo de tags disponibles, revisa la [documentación de go-playground/validator](https://pkg.go.dev/github.com/go-playground/validator/v10).
