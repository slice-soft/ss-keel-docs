---
title: Errores
description: Tipo KError y constructores incluidos para respuestas HTTP de error estructuradas.
---

`KError` es el tipo de error estructurado del framework. Retornar un `*KError` desde un handler produce una respuesta JSON consistente con status code HTTP apropiado.

## Tipo KError

```go
type KError struct {
    Code       string
    StatusCode int
    Message    string
    Cause      error // opcional: se loguea internamente, nunca se expone en respuestas
}
```

`KError` implementa la interfaz `error`:

```go
func (e *KError) Error() string  // e.Message, más ": " + causa si existe
func (e *KError) Unwrap() error  // retorna e.Cause
```

## Formato de respuesta de error

Cuando un handler devuelve `*KError`, el framework lo serializa como JSON:

```json
{
  "status_code": 404,
  "code": "NOT_FOUND",
  "message": "user not found"
}
```

El campo `Cause` **nunca** se incluye en la respuesta: solo se registra internamente.

Un handler que devuelve un `error` simple (no `KError` ni `*fiber.Error`) recibe `500` con `"message": "Internal Server Error"`; el texto del error, que puede llevar SQL o rutas de archivos, va solo al log. Los 5xx se registran en nivel `ERROR` con su causa y el proceso sigue corriendo.

## Constructores incluidos

### `NotFound`

```go
func NotFound(msg string) *KError
```

```go
return core.NotFound("usuario no encontrado")
// → 404 { "code": "NOT_FOUND", "message": "usuario no encontrado" }
```

### `Unauthorized`

```go
func Unauthorized(msg string) *KError
```

```go
return core.Unauthorized("token expirado")
// → 401 { "code": "UNAUTHORIZED", "message": "token expirado" }
```

### `Forbidden`

```go
func Forbidden(msg string) *KError
```

```go
return core.Forbidden("permisos insuficientes")
// → 403 { "code": "FORBIDDEN", "message": "permisos insuficientes" }
```

### `Conflict`

```go
func Conflict(msg string) *KError
```

```go
return core.Conflict("correo en uso")
// → 409 { "code": "CONFLICT", "message": "correo en uso" }
```

### `BadRequest`

```go
func BadRequest(msg string) *KError
```

```go
return core.BadRequest("formato de fecha inválido")
// → 400 { "code": "BAD_REQUEST", "message": "formato de fecha inválido" }
```

### `Internal`

```go
func Internal(msg string, cause error) *KError
```

```go
return core.Internal("falló guardado de usuario", err)
// → 500 { "code": "INTERNAL_ERROR", "message": "falló guardado de usuario" }
// El error original se loguea internamente.
```

## Referencia rápida

| Constructor | Status | Code |
|---|---|---|
| `NotFound(msg)` | 404 | `NOT_FOUND` |
| `Unauthorized(msg)` | 401 | `UNAUTHORIZED` |
| `Forbidden(msg)` | 403 | `FORBIDDEN` |
| `Conflict(msg)` | 409 | `CONFLICT` |
| `BadRequest(msg)` | 400 | `BAD_REQUEST` |
| `Internal(msg, cause)` | 500 | `INTERNAL_ERROR` |

## Propagación

Los valores `KError` se propagan en la cadena de errores de Go. El framework usa `errors.As` para detectarlos en cualquier nivel, así que puedes envolverlos:

```go
if err != nil {
    return fmt.Errorf("creando usuario: %w", core.NotFound("usuario no encontrado"))
}
```

## Errores de validación

`ParseBody` devuelve una respuesta `422` especial con errores por campo (distinta de `KError`):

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

`field` es el nombre JSON que envió el cliente, con la ruta en structs anidados
(`address.city`). Un body que no es JSON válido recibe `400` con
`"code": "BAD_REQUEST", "message": "invalid request body"`. Ambos son valores
`*httpx.RequestError`, que un handler puede inspeccionar con `errors.As`.

Desde ss-keel-core v0.13.0. Las versiones anteriores perdían este cuerpo: el cliente
recibía `{"status_code":422,"message":"Unprocessable Entity"}` y nombres de campo Go.

Ver [Validación](/es/reference/validation) para más detalle.
