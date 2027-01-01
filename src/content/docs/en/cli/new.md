---
title: new command
description: Create a new Keel project with base structure, scripts, wiring, and optional initial setup.
---

## Usage

```bash
keel new [project-name]
```

Alias:

```bash
keel n [project-name]
```

## `project-name` argument rules

- Cannot be empty.
- Cannot contain spaces.
- Cannot contain `/` or `\`.
- With `--yes` (`-y`) the name must be passed as an argument.

## Interactive flow (without `--yes`)

The command asks one question: **where the code will live**. Keel adds the project name.

| You answer | Module path of `my-app` |
|---|---|
| `github.com/acme` | `github.com/acme/my-app` |
| `gitlab.com/group/team` | `gitlab.com/group/team/my-app` |
| `code.example.com` | `code.example.com/my-app` |
| (empty) | `my-app`, a local module |

Keel remembers the answer in `~/.keel/defaults.json` and suggests it for the next project.

It asks something else in two cases:

- The project name, if you did not pass it as an argument.
- Whether to install [Air](https://github.com/air-verse/air), if it is not in your `PATH`. If you decline, `keel run dev` uses `go run`, without live reload.

## Flags

| Flag | Description |
|---|---|
| `--yes`, `-y` | Skips prompts and applies defaults |
| `--no-air` | Does not use Air; `keel run dev` uses `go run` |
| `--no-env` | Does not create `.env` and `.env.example` |
| `--no-git` | Does not initialize a Git repository |
| `--no-install` | Does not run `go mod tidy` |
| `--without-starter-module` | Does not create `internal/modules/starter` |
| `--with-folder-structure` | Creates an opinionated structure (`middleware`, `guards`, `scheduler`, etc.) |

## Generated files

Base:

- `cmd/main.go`
- `go.mod`
- `keel.toml`
- `README.md`
- `.gitignore`

Optional:

- `.env`, `.env.example`
- `.air.toml`
- `internal/modules/starter/*`
- folders: `internal/middleware`, `internal/guards`, `internal/scheduler`, `internal/checkers`, `internal/events`, `internal/hooks`

## Post-setup it may run

Unless you turn it off with a flag:

- `git init <appName>`
- `go mod tidy`
- initial commit with message: `feat: initial commit keel framework`

If something fails, the command continues and shows warnings (`⚠`) in the console.

## Automatic mode (`--yes`)

It asks nothing and uses the same defaults: Air, `.env`, Git and `go mod tidy`. If Air is missing, it installs it, unless you pass `--no-air`.

The module path uses the location Keel remembers from your last interactive `keel new`.

:::caution[First project with --yes]
If there is no remembered location, the module is `github.com/my-github-user/<app>` and the initial commit is skipped. Replace that path in `go.mod` and in the imports before publishing the project.
:::

## Examples

Interactive project:

```bash
keel new payments-api
```

Automatic project with full structure:

```bash
keel new payments-api --yes --with-folder-structure
```

Project without starter module:

```bash
keel new payments-api --without-starter-module
```

## Common errors

- `directory '<name>' already exists`
- `project name cannot be empty`
- `project name cannot contain spaces`
- `project name must not contain '/' or '\\'`
- `project name is required when using --yes/-y`

## Practical recommendation

If you use `--without-starter-module` and don't use `--with-folder-structure`, create `internal/` manually before using `keel generate`, because that command requires a valid Keel project structure.
