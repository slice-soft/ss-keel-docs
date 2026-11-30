---
title: ss-keel-oauth
description: Addon de autenticación OAuth2 para Keel — proveedores Google, GitHub y GitLab con emisión de JWT en el callback.
---

`ss-keel-oauth` agrega autenticación OAuth2 a cualquier aplicación Keel.
Tras un flujo exitoso con el proveedor, el addon firma un JWT y lo devuelve al cliente —
como JSON o como redirect con el token en el query string.

**Proveedores soportados:** Google · GitHub · GitLab
**Release estable actual:** `v1.11.1` (2026-11-28)

## Navega este addon

- [Resumen](/es/addons/ss-keel-oauth/overview/)
- [Instalacion](/es/addons/ss-keel-oauth/installation/)
- [Configuracion](/es/addons/ss-keel-oauth/configuration/)
- [Ejemplos](/es/addons/ss-keel-oauth/examples/)

## Instalación

```bash
keel add oauth
```

Si `jwt` todavía no está instalado, el CLI ofrece instalarlo primero:

```text
Install "jwt" now? [Y/n]
```

Presionar Enter acepta el default e instala la dependencia automáticamente antes de `oauth`.

Para instalaciones automatizadas, usa `keel add oauth --yes` para auto-aceptar el prompt de dependencia, o `keel add oauth --no-input` para ejecutar sin bloquear por stdin mientras mantienes la respuesta por defecto de la dependencia.

O de forma manual:

```bash
go get github.com/slice-soft/ss-keel-oauth
```

## Bootstrap

Cuando ejecutas `keel add oauth`, el CLI crea `cmd/setup_oauth.go`, conserva el binding `jwtProvider := setupJWT(app, appLogger)` del addon JWT e inyecta `setupOAuth(app, jwtProvider, appLogger)` en `cmd/main.go`.

El archivo generado usa configuración tipada cargada desde `application.properties`:

```go
package main

import (
	"strings"

	"github.com/slice-soft/ss-keel-core/config"
	"github.com/slice-soft/ss-keel-core/contracts"
	"github.com/slice-soft/ss-keel-core/core"
	"github.com/slice-soft/ss-keel-jwt/jwt"
	"github.com/slice-soft/ss-keel-oauth/oauth"
)

type oauthSetupConfig struct {
	// GitHub OAuth2 — create an OAuth App at github.com/settings/developers
	// Callback URL: <OAUTH_REDIRECT_BASE_URL>/auth/github/callback
	GitHubClientID     string `keel:"oauth.github.client-id"`
	GitHubClientSecret string `keel:"oauth.github.client-secret"`

	// Google — console.cloud.google.com/apis/credentials
	GoogleClientID     string `keel:"oauth.google.client-id"`
	GoogleClientSecret string `keel:"oauth.google.client-secret"`

	// GitLab — gitlab.com/-/user_settings/applications (or your instance)
	GitLabClientID     string `keel:"oauth.gitlab.client-id"`
	GitLabClientSecret string `keel:"oauth.gitlab.client-secret"`
	GitLabBaseURL      string `keel:"oauth.gitlab.base-url"`

	RedirectBaseURL    string `keel:"oauth.redirect-base-url,required"`
	RoutePrefix        string `keel:"oauth.route-prefix,required"`
	RedirectOnSuccess  string `keel:"oauth.redirect-on-success"`
	RedirectTokenParam string `keel:"oauth.redirect-token-param,required"`
}

// setupOAuth registers the OAuth2 controller for the configured providers.
// jwtProvider is used to sign the JWT returned after a successful OAuth flow.
// The returned *oauth.OAuth implements contracts.Debuggable and can be passed
// to panel.RegisterAddon when DevPanel is installed.
func setupOAuth(app *core.App, jwtProvider *jwt.JWT, log contracts.Logger) *oauth.OAuth {
	oauthConfig := config.MustLoadConfig[oauthSetupConfig]()
	routePrefix := normalizeOAuthRoutePrefix(oauthConfig.RoutePrefix)
	redirectBase := normalizeOAuthRedirectBase(oauthConfig.RedirectBaseURL)

	oauthManager := oauth.New(oauth.Config{
		GitHub: buildOAuthProviderCfg(
			redirectBase, routePrefix, string(oauth.ProviderGitHub),
			oauthConfig.GitHubClientID, oauthConfig.GitHubClientSecret,
		),
		Google: buildOAuthProviderCfg(
			redirectBase, routePrefix, string(oauth.ProviderGoogle),
			oauthConfig.GoogleClientID, oauthConfig.GoogleClientSecret,
		),
		GitLab: withBaseURL(buildOAuthProviderCfg(
			redirectBase, routePrefix, string(oauth.ProviderGitLab),
			oauthConfig.GitLabClientID, oauthConfig.GitLabClientSecret,
		), oauthConfig.GitLabBaseURL),
		// OnLogin maps the provider identity to your own user, or refuses it.
		// Link accounts only by a verified email (info.EmailVerified).
		// OnLogin: func(c *httpx.Ctx, info oauth.UserInfo) (string, map[string]any, error) { ... },
		Signer:             jwtProvider,
		Logger:             log,
		RedirectOnSuccess:  strings.TrimSpace(oauthConfig.RedirectOnSuccess),
		RedirectTokenParam: normalizeOAuthRedirectTokenParam(oauthConfig.RedirectTokenParam),
	})
	app.RegisterController(oauth.NewController(oauthManager, routePrefix))
	return oauthManager
}

func buildOAuthProviderCfg(redirectBase, routePrefix, provider, clientID, clientSecret string) *oauth.ProviderConfig {
	clientID = strings.TrimSpace(clientID)
	clientSecret = strings.TrimSpace(clientSecret)
	if clientID == "" || clientSecret == "" {
		return nil
	}
	return &oauth.ProviderConfig{
		ClientID:     clientID,
		ClientSecret: clientSecret,
		RedirectURL:  redirectBase + routePrefix + "/" + provider + "/callback",
	}
}

func withBaseURL(pc *oauth.ProviderConfig, baseURL string) *oauth.ProviderConfig {
	if pc != nil {
		pc.BaseURL = strings.TrimSpace(baseURL)
	}
	return pc
}

func normalizeOAuthRoutePrefix(raw string) string {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" || trimmed == "/" {
		return "/auth"
	}
	if !strings.HasPrefix(trimmed, "/") {
		trimmed = "/" + trimmed
	}
	trimmed = strings.TrimRight(trimmed, "/")
	if trimmed == "" {
		return "/auth"
	}
	return trimmed
}

// normalizeOAuthRedirectBase returns the scheme and host of the callback URLs.
// Empty keeps them relative: each login uses the host it arrived on, which
// serves one subdomain per tenant with a single configuration.
func normalizeOAuthRedirectBase(raw string) string {
	return strings.TrimRight(strings.TrimSpace(raw), "/")
}

func normalizeOAuthRedirectTokenParam(raw string) string {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return "token"
	}
	return trimmed
}
```

El mismo archivo generado también incluye `buildOAuthProviderCfg`, `normalizeOAuthRoutePrefix`, `normalizeOAuthRedirectBase` y `normalizeOAuthRedirectTokenParam`. La base de redirect usa `http://127.0.0.1:7331` por defecto cuando queda vacía.

`NewController` sigue aceptando un prefijo opcional si cableas el addon manualmente:

```go
app.RegisterController(oauth.NewController(oauthManager, "/sign-in"))
// → GET /sign-in/google, GET /sign-in/google/callback, ...
```

Si necesitas rutas personalizadas para proveedores individuales, usa los handlers directamente:

```go
httpx.GET("/login/google",          oauthManager.LoginHandler(oauth.ProviderGoogle))
httpx.GET("/login/google/callback", oauthManager.CallbackHandler(oauth.ProviderGoogle))
```

## Proveedores

Configura solo los proveedores que necesitas — un proveedor se omite cuando su `ProviderConfig` es `nil` o está incompleto.

### Google

```go
Google: &oauth.ProviderConfig{
    ClientID:     os.Getenv("OAUTH_GOOGLE_CLIENT_ID"),
    ClientSecret: os.Getenv("OAUTH_GOOGLE_CLIENT_SECRET"),
    RedirectURL:  "https://miapp.com/auth/google/callback",
    // Scopes por defecto: ["openid", "email", "profile"]
},
```

Credenciales: [console.cloud.google.com → APIs y Servicios → Credenciales](https://console.cloud.google.com/apis/credentials)

### GitHub

```go
GitHub: &oauth.ProviderConfig{
    ClientID:     os.Getenv("OAUTH_GITHUB_CLIENT_ID"),
    ClientSecret: os.Getenv("OAUTH_GITHUB_CLIENT_SECRET"),
    RedirectURL:  "https://miapp.com/auth/github/callback",
    // Scopes por defecto: ["read:user", "user:email"]
},
```

Credenciales: [github.com/settings/developers → OAuth Apps](https://github.com/settings/developers)

Cuando el email del usuario está configurado como privado en GitHub, el addon llama
automáticamente a `/user/emails` para obtener la dirección primaria verificada.

### GitLab

```go
GitLab: &oauth.ProviderConfig{
    ClientID:     os.Getenv("OAUTH_GITLAB_CLIENT_ID"),
    ClientSecret: os.Getenv("OAUTH_GITLAB_CLIENT_SECRET"),
    RedirectURL:  "https://miapp.com/auth/gitlab/callback",
    // Scopes por defecto: ["read_user"]
},
```

Credenciales: [gitlab.com/-/user_settings/applications](https://gitlab.com/-/user_settings/applications)

> Las instancias de GitLab auto-alojadas no están soportadas en el proveedor por defecto.

## Variables de entorno

| Variable | Descripción |
|---|---|
| `OAUTH_GITHUB_CLIENT_ID` | Client ID de GitHub |
| `OAUTH_GITHUB_CLIENT_SECRET` | Client secret de GitHub |
| `OAUTH_REDIRECT_BASE_URL` | URL base para construir las callback URLs (valor dev por defecto: `http://127.0.0.1:7331`) |
| `OAUTH_ROUTE_PREFIX` | Prefijo de ruta usado por el controller OAuth generado (default: `/auth`) |
| `OAUTH_REDIRECT_ON_SUCCESS` | URL opcional del frontend usada para el modo redirect después de firmar el JWT |
| `OAUTH_REDIRECT_TOKEN_PARAM` | Nombre del query parameter usado cuando `OAUTH_REDIRECT_ON_SUCCESS` está activo (default: `token`) |

Estas son las variables que `keel add oauth` escribe en `.env` y en
`application.properties`. Google y GitLab los soporta la librería pero no los
genera el andamiaje, así que sus credenciales no tienen un nombre de variable
convencional: elige el tuyo y léelo en `setup_oauth.go`, junto a las líneas
comentadas que el generador deja precisamente para eso.

El `cmd/setup_oauth.go` generado por `keel add oauth` cablea **solo GitHub**.
Construye la callback URL desde `OAUTH_REDIRECT_BASE_URL`, soporta el modo
redirect vía variables de entorno y omite el proveedor si sus credenciales están
incompletas. Google y GitLab quedan como líneas comentadas en el fichero
generado: descoméntalas, añade los dos campos de credenciales y extiende
`oauth.Config` — la librería soporta los tres, lo estrecho es el andamiaje.

El proyecto generado habilita GitHub mediante sus credenciales. El ejemplo 12 tiene una configuración propia que lee `OAUTH_ENABLED_PROVIDERS`.

Cuando `jwt` se instaló antes de forma standalone, el CLI también reemplaza la línea placeholder `_ = jwtProvider` por `setupOAuth(app, jwtProvider, appLogger)` e imprime un snippet de seguimiento para una ruta protegida `/api/me` que consume claims JWT.

## Interfaz TokenSigner

`ss-keel-oauth` **no** importa `ss-keel-jwt` directamente.
Depende de la interfaz `contracts.TokenSigner` definida en `ss-keel-core`:

```go
// contracts.TokenSigner
type TokenSigner interface {
    Sign(subject string, data map[string]any) (string, error)
}
```

`ss-keel-jwt` satisface esta interfaz — pasa `jwtProvider` directamente:

```go
oauth.New(oauth.Config{
    Signer: jwtProvider, // *jwt.JWT implementa contracts.TokenSigner
    ...
})
```

El `subject` tiene el formato `"<proveedor>:<user-id>"` (p.ej. `"google:1234567890"`).
El mapa `data` que envía el callback incluye:

| Clave | Valor |
|---|---|
| `email` | Email primario verificado |
| `name` | Nombre de visualización |
| `avatar_url` | URL de la foto de perfil |
| `provider` | Nombre del proveedor: `"google"`, `"github"` o `"gitlab"` |

También puedes proveer una implementación personalizada:

```go
type miJwtSigner struct{}

func (s *miJwtSigner) Sign(subject string, data map[string]any) (string, error) {
    // tu lógica de firma JWT
}
```

## Struct UserInfo

Tras un callback exitoso el proveedor devuelve un `UserInfo` normalizado:

```go
type UserInfo struct {
    Provider      oauth.ProviderName // "google", "github", "gitlab"
    ID            string             // ID del usuario en el proveedor
    Email         string             // email, o vacío
    EmailVerified bool               // el proveedor verificó Email
    Name          string             // nombre visible
    AvatarURL     string             // URL del avatar, o vacío
}
```

`EmailVerified` sale de `email_verified` de Google, `confirmed_at` de GitLab y
`/user/emails` de GitHub. **Nunca vincules una cuenta por un email sin
verificar**: cualquiera puede escribir uno en su perfil del proveedor. El JWT por
defecto lo lleva en el claim `email_verified`.

## Mapear el login a tu propio usuario

Por defecto el callback firma un JWT con subject `<proveedor>:<id>`. Para iniciar
sesión con los usuarios de tu aplicación, define `OnLogin`. Recibe el perfil del
proveedor y devuelve el subject y los claims a firmar, o un error que rechaza el
login (un `*core.KError` conserva su status):

```go
oauth.New(oauth.Config{
    GitLab: &oauth.ProviderConfig{...},
    Signer: jwtProvider,
    OnLogin: func(c *httpx.Ctx, info oauth.UserInfo) (string, map[string]any, error) {
        if !info.EmailVerified {
            return "", nil, core.Forbidden("verifica tu email con el proveedor primero")
        }
        user, err := users.FindByEmail(c.UserContext(), info.Email)
        if err != nil {
            return "", nil, core.Forbidden("no hay cuenta con este email")
        }
        return user.ID, map[string]any{"role": user.Role}, nil
    },
})
```

## Un subdominio por tenant

Una `RedirectURL` que es una ruta (`/auth/gitlab/callback`) se resuelve con el
esquema y host de cada petición, así que una sola configuración sirve
`cabildo-a.example.com`, `cabildo-b.example.com`… y el callback vuelve al host
donde empezó el login (tu `OnLogin` puede leer el tenant de ahí). En el setup
generado, deja `OAUTH_REDIRECT_BASE_URL` vacío. Registra cada URL de callback en
el proveedor y, detrás de un proxy, define
[`server.trusted-proxies`](/es/guides/configuration/#timeouts-del-servidor-y-proxies-inversos)
para que el esquema salga de `X-Forwarded-Proto`. Desde v1.13.0.

## Seguridad del flujo

- **State (CSRF).** La ruta de login define una cookie de 10 minutos `HttpOnly`,
  `SameSite=Lax` (`Secure` si la URL del callback es HTTPS), limitada a la ruta
  del callback. El callback solo acepta el state de esa cookie y la borra: un
  state sirve una vez, y solo en el navegador que inició el login.
- **PKCE (S256).** El código de autorización queda atado a un verifier guardado
  en esa cookie; un código robado no se puede canjear.
- Las llamadas al proveedor usan el contexto de la petición y un timeout de 10s (`HTTPTimeout`).
- Las respuestas con token envían `Cache-Control: no-store`.

Desde v1.12.0. Las versiones anteriores generaban un state pero nunca lo
verificaban — ver la [guía de migración](/es/migrations/ss-keel-core-0-13/#ss-keel-oauth-v1120).

## Respuesta del callback

El addon admite dos modos de entrega.

### Modo 1 — JSON (recomendado para APIs y móviles)

`RedirectOnSuccess` vacío (por defecto). El callback devuelve:

```json
{ "token": "<jwt-firmado>" }
```

### Modo 2 — Redirección del backend al frontend (flujo en navegador)

Define `RedirectOnSuccess` con la URL de tu frontend. Tras firmar el JWT, el
backend redirige el navegador allí con el token en el **fragmento** de la URL,
que los navegadores nunca envían a un servidor: queda fuera de los logs de acceso
y del header `Referer`.

Con el `cmd/setup_oauth.go` generado esto corresponde a
`OAUTH_REDIRECT_ON_SUCCESS` y `OAUTH_REDIRECT_TOKEN_PARAM`.

```
Navegador → GET /auth/google                              (login; define la cookie de state)
          → Google → GET /auth/google/callback?code=…&state=…
          → Backend verifica el state, canjea code + verifier PKCE, firma el JWT
          → 302 → https://myapp.com/auth/done#token=<jwt>
```

```js
// https://myapp.com/auth/done
const token = new URLSearchParams(location.hash.slice(1)).get("token");
history.replaceState(null, "", location.pathname);
```

`RedirectTokenParam` cambia el nombre del parámetro (`#access_token=<jwt>`).
`RedirectTokenInQuery: true` vuelve al query string (`?token=<jwt>`) para un
cliente que no puede leer el fragmento.

## Rutas

`NewController` registra automáticamente las siguientes rutas para cada proveedor habilitado:

| Ruta | Descripción |
|---|---|
| `GET /auth/google` | Redirige a la página de autorización de Google |
| `GET /auth/google/callback` | Intercambia código, firma JWT y devuelve token o redirige al frontend |
| `GET /auth/github` | Redirige a la página de autorización de GitHub |
| `GET /auth/github/callback` | Intercambia código, firma JWT y devuelve token o redirige al frontend |
| `GET /auth/gitlab` | Redirige a la página de autorización de GitLab |
| `GET /auth/gitlab/callback` | Intercambia código, firma JWT y devuelve token o redirige al frontend |

Los proveedores con credenciales incompletas se omiten silenciosamente — solo se registran rutas para los providers habilitados con configuración completa.

## Wiring generado

```go
// cmd/main.go
jwtProvider := setupJWT(app, appLogger)
setupOAuth(app, jwtProvider, appLogger)

protected := app.Group("/api", jwtProvider.Middleware())
// registra aquí tus rutas protegidas
```
