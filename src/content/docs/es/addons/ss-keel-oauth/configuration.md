---
title: Configuracion de OAuth
description: Claves generadas, comportamiento del callback y helpers de setup para ss-keel-oauth.
---

El archivo generado `cmd/setup_oauth.go` habilita GitHub cuando se configuran ambas credenciales. Para añadir Google o GitLab, amplía ese archivo y configura los campos correspondientes en `oauth.Config`.

## Claves generadas

| application.properties | .env | Proposito |
|---|---|---|
| `oauth.github.client-id` | `OAUTH_GITHUB_CLIENT_ID` | Client ID de GitHub |
| `oauth.github.client-secret` | `OAUTH_GITHUB_CLIENT_SECRET` | Client secret de GitHub |
| `oauth.redirect-base-url` | `OAUTH_REDIRECT_BASE_URL` | Esquema y host de las URLs de callback; vacío usa el host de cada petición (un subdominio por tenant) |
| `oauth.route-prefix` | `OAUTH_ROUTE_PREFIX` | Prefijo de rutas del controller generado |
| `oauth.redirect-on-success` | `OAUTH_REDIRECT_ON_SUCCESS` | URL opcional del frontend |
| `oauth.redirect-token-param` | `OAUTH_REDIRECT_TOKEN_PARAM` | Nombre del parámetro del token en el fragmento de la redirección |
| `oauth.google.client-id` / `oauth.google.client-secret` | `OAUTH_GOOGLE_CLIENT_ID` / `OAUTH_GOOGLE_CLIENT_SECRET` | Credenciales de Google; vacías desactivan Google |
| `oauth.gitlab.client-id` / `oauth.gitlab.client-secret` | `OAUTH_GITLAB_CLIENT_ID` / `OAUTH_GITLAB_CLIENT_SECRET` | Credenciales de GitLab; vacías desactivan GitLab |
| `oauth.gitlab.base-url` | `OAUTH_GITLAB_BASE_URL` | Instancia de GitLab (por defecto `https://gitlab.com`) |

## Modos de callback

- El modo JSON devuelve `{ "token": "<jwt>" }`.
- El modo redirect agrega el token a la URL del frontend configurada.
