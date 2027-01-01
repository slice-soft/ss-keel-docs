---
title: Comando new
description: Crea un proyecto Keel nuevo con estructura base, scripts, wiring y setup inicial opcional.
---

## Uso

```bash
keel new [project-name]
```

Alias:

```bash
keel n [project-name]
```

## Reglas del argumento `project-name`

- No puede estar vacío.
- No puede contener espacios.
- No puede contener `/` ni `\`.
- Con `--yes` (`-y`) es obligatorio pasar el nombre por argumento.

## Flujo interactivo (sin `--yes`)

El comando hace una sola pregunta: **dónde vivirá el código**. Keel agrega el nombre del proyecto.

| Respondes | Ruta del módulo de `my-app` |
|---|---|
| `github.com/acme` | `github.com/acme/my-app` |
| `gitlab.com/grupo/equipo` | `gitlab.com/grupo/equipo/my-app` |
| `code.example.com` | `code.example.com/my-app` |
| (vacío) | `my-app`, un módulo local |

Keel recuerda la respuesta en `~/.keel/defaults.json` y la sugiere en el próximo proyecto.

Pregunta algo más en dos casos:

- El nombre del proyecto, si no lo pasaste por argumento.
- Si quieres instalar [Air](https://github.com/air-verse/air), cuando no está en tu `PATH`. Si dices que no, `keel run dev` usa `go run`, sin live reload.

## Flags

| Flag | Descripción |
|---|---|
| `--yes`, `-y` | Salta prompts y aplica defaults |
| `--no-air` | No usa Air; `keel run dev` usa `go run` |
| `--no-env` | No crea `.env` ni `.env.example` |
| `--no-git` | No inicializa un repositorio Git |
| `--no-install` | No ejecuta `go mod tidy` |
| `--without-starter-module` | No crea `internal/modules/starter` |
| `--with-folder-structure` | Crea estructura opinada (`middleware`, `guards`, `scheduler`, etc.) |

## Archivos generados

Base:

- `cmd/main.go`
- `go.mod`
- `keel.toml`
- `README.md`
- `.gitignore`

Opcionales:

- `.env`, `.env.example`
- `.air.toml`
- `internal/modules/starter/*`
- carpetas: `internal/middleware`, `internal/guards`, `internal/scheduler`, `internal/checkers`, `internal/events`, `internal/hooks`

## Post-setup que puede ejecutar

Salvo que lo desactives con un flag:

- `git init <appName>`
- `go mod tidy`
- commit inicial con mensaje: `feat: initial commit keel framework`

Si algo falla, el comando continúa y muestra advertencias (`⚠`) en consola.

## Modo automático (`--yes`)

No pregunta nada y usa los mismos defaults: Air, `.env`, Git y `go mod tidy`. Si falta Air, lo instala, salvo que pases `--no-air`.

La ruta del módulo usa la ubicación que Keel recuerda de tu último `keel new` interactivo.

:::caution[Primer proyecto con --yes]
Si no hay una ubicación recordada, el módulo es `github.com/my-github-user/<app>` y se omite el commit inicial. Reemplaza esa ruta en `go.mod` y en los imports antes de publicar el proyecto.
:::

## Ejemplos

Proyecto interactivo:

```bash
keel new payments-api
```

Proyecto automático y estructura completa:

```bash
keel new payments-api --yes --with-folder-structure
```

Proyecto sin módulo starter:

```bash
keel new payments-api --without-starter-module
```

## Errores frecuentes

- `directory '<name>' already exists`
- `project name cannot be empty`
- `project name cannot contain spaces`
- `project name must not contain '/' or '\\'`
- `project name is required when using --yes/-y`

## Recomendación práctica

Si usas `--without-starter-module` y no usas `--with-folder-structure`, crea `internal/` manualmente antes de usar `keel generate`, porque ese comando exige estructura de proyecto Keel válida.
