---
title: ss-keel-oauth
description: OAuth2 authentication addon for Keel — Google, GitHub, and GitLab providers with JWT issuance on callback.
---

`ss-keel-oauth` adds OAuth2 authentication to any Keel application.
After a successful provider flow the addon signs a JWT and returns it to the client —
either as JSON or as a redirect with the token in the query string.

**Supported providers:** Google · GitHub · GitLab
**Current stable release:** `v1.15.1` (2026-12-05)

## Browse this addon

- [Overview](/en/addons/ss-keel-oauth/overview/)
- [Installation](/en/addons/ss-keel-oauth/installation/)
- [Configuration](/en/addons/ss-keel-oauth/configuration/)
- [Examples](/en/addons/ss-keel-oauth/examples/)

## Installation

```bash
keel add oauth
```

If `jwt` is not installed yet, the CLI prompts to install it first:

```text
Install "jwt" now? [Y/n]
```

Pressing Enter accepts the default and installs the dependency automatically before `oauth`.

For scripted installs, use `keel add oauth --yes` to auto-accept the dependency prompt, or `keel add oauth --no-input` to run without blocking on stdin while still accepting the default dependency answer.

Or manually:

```bash
go get github.com/slice-soft/ss-keel-oauth
```

## Bootstrap

When you run `keel add oauth`, the CLI creates `cmd/setup_oauth.go`, keeps the `jwtProvider := setupJWT(app, appLogger)` binding from the JWT addon, and injects `setupOAuth(app, jwtProvider, appLogger)` into `cmd/main.go`.

The generated provider file uses typed config loaded from `application.properties`:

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

The same generated file also includes `buildOAuthProviderCfg`, `normalizeOAuthRoutePrefix`, `normalizeOAuthRedirectBase`, and `normalizeOAuthRedirectTokenParam`. The redirect base defaults to `http://127.0.0.1:7331` when left empty.

`NewController` still accepts an optional prefix if you wire the addon manually:

```go
app.RegisterController(oauth.NewController(oauthManager, "/sign-in"))
// → GET /sign-in/google, GET /sign-in/google/callback, ...
```

If you need custom paths for individual providers, use the handlers directly:

```go
httpx.GET("/login/google",          oauthManager.LoginHandler(oauth.ProviderGoogle))
httpx.GET("/login/google/callback", oauthManager.CallbackHandler(oauth.ProviderGoogle))
```

## Providers

Configure only the providers you need — a provider is skipped when its `ProviderConfig` is `nil` or incomplete.

### Google

```go
Google: &oauth.ProviderConfig{
    ClientID:     os.Getenv("OAUTH_GOOGLE_CLIENT_ID"),
    ClientSecret: os.Getenv("OAUTH_GOOGLE_CLIENT_SECRET"),
    RedirectURL:  "https://myapp.com/auth/google/callback",
    // Scopes defaults to: ["openid", "email", "profile"]
},
```

Credentials: [console.cloud.google.com → APIs & Services → Credentials](https://console.cloud.google.com/apis/credentials)

### GitHub

```go
GitHub: &oauth.ProviderConfig{
    ClientID:     os.Getenv("OAUTH_GITHUB_CLIENT_ID"),
    ClientSecret: os.Getenv("OAUTH_GITHUB_CLIENT_SECRET"),
    RedirectURL:  "https://myapp.com/auth/github/callback",
    // Scopes defaults to: ["read:user", "user:email"]
},
```

Credentials: [github.com/settings/developers → OAuth Apps](https://github.com/settings/developers)

When the user's email is set to private on GitHub, the addon automatically
calls `/user/emails` to retrieve the verified primary address.

### GitLab

```go
GitLab: &oauth.ProviderConfig{
    ClientID:     os.Getenv("OAUTH_GITLAB_CLIENT_ID"),
    ClientSecret: os.Getenv("OAUTH_GITLAB_CLIENT_SECRET"),
    RedirectURL:  "https://myapp.com/auth/gitlab/callback",
    // Scopes defaults to: ["read_user"]
},
```

Credentials: [gitlab.com/-/user_settings/applications](https://gitlab.com/-/user_settings/applications)

> Self-hosted GitLab instances are not supported in the default provider.
> Override the endpoint by implementing the `TokenSigner` interface with a custom provider.

## Environment variables

| Variable | Description |
|---|---|
| `OAUTH_GITHUB_CLIENT_ID` | GitHub client ID |
| `OAUTH_GITHUB_CLIENT_SECRET` | GitHub client secret |
| `OAUTH_REDIRECT_BASE_URL` | Base URL for building callback URLs (default dev value: `http://127.0.0.1:7331`) |
| `OAUTH_ROUTE_PREFIX` | Route prefix used for the generated OAuth controller (default: `/auth`) |
| `OAUTH_REDIRECT_ON_SUCCESS` | Optional frontend URL used for browser redirect mode after the JWT is signed |
| `OAUTH_REDIRECT_TOKEN_PARAM` | Query parameter name used when `OAUTH_REDIRECT_ON_SUCCESS` is enabled (default: `token`) |

These are the variables `keel add oauth` writes into `.env` and
`application.properties`. Google and GitLab are supported by the library but
not scaffolded, so their credentials have no conventional variable name — pick
your own and read it in `setup_oauth.go` alongside the commented lines the
generator leaves for exactly that.

The `cmd/setup_oauth.go` generated by `keel add oauth` wires **GitHub only**. It
builds the callback URL from `OAUTH_REDIRECT_BASE_URL`, supports redirect
delivery mode through environment variables, and skips the provider when its
credentials are incomplete. Google and GitLab are left as commented lines in the
generated file: uncomment them, add the two credential fields, and extend
`oauth.Config` — the library supports all three, only the scaffold is narrower.

The generated project enables GitHub through its credentials. Example 12 has custom setup code that reads `OAUTH_ENABLED_PROVIDERS`.

When `jwt` was installed standalone first, the CLI also replaces the placeholder `_ = jwtProvider` line with `setupOAuth(app, jwtProvider, appLogger)` and prints a follow-up snippet for a protected `/api/me` route that consumes JWT claims.

## TokenSigner interface

`ss-keel-oauth` does **not** import `ss-keel-jwt` directly.
It depends on the `contracts.TokenSigner` interface defined in `ss-keel-core`:

```go
// contracts.TokenSigner
type TokenSigner interface {
    Sign(subject string, data map[string]any) (string, error)
}
```

`ss-keel-jwt` satisfies this interface — pass `jwtProvider` directly:

```go
oauth.New(oauth.Config{
    Signer: jwtProvider, // *jwt.JWT implements contracts.TokenSigner
    ...
})
```

The `subject` is formatted as `"<provider>:<user-id>"` (e.g. `"google:1234567890"`).
The `data` map passed by the callback handler includes:

| Key | Value |
|---|---|
| `email` | Verified primary email |
| `name` | Display name |
| `avatar_url` | Profile picture URL |
| `provider` | Provider name: `"google"`, `"github"`, or `"gitlab"` |

You can also provide a custom implementation:

```go
type myJwtSigner struct{}

func (s *myJwtSigner) Sign(subject string, data map[string]any) (string, error) {
    // your JWT signing logic
}
```

## UserInfo struct

After a successful OAuth callback the provider returns a normalized `UserInfo`:

```go
type UserInfo struct {
    Provider      oauth.ProviderName // "google", "github", "gitlab"
    ID            string             // provider-specific user ID
    Email         string             // email address, or empty
    EmailVerified bool               // the provider verified Email
    Name          string             // display name
    AvatarURL     string             // profile picture URL, or empty
}
```

`EmailVerified` comes from Google's `email_verified`, GitLab's `confirmed_at` and
GitHub's `/user/emails`. **Never link an account by an unverified email**: anyone
can type one into a provider profile. The default JWT carries it as the
`email_verified` claim.

## Map the login to your own user

By default the callback signs a JWT with subject `<provider>:<id>`. To sign in
your application's users instead, set `OnLogin`. It receives the provider
profile and returns the subject and claims to sign, or an error that refuses the
login (a `*core.KError` keeps its status):

```go
oauth.New(oauth.Config{
    GitLab: &oauth.ProviderConfig{...},
    Signer: jwtProvider,
    OnLogin: func(c *httpx.Ctx, info oauth.UserInfo) (string, map[string]any, error) {
        if !info.EmailVerified {
            return "", nil, core.Forbidden("verify your email with the provider first")
        }
        user, err := users.FindByEmail(c.UserContext(), info.Email)
        if err != nil {
            return "", nil, core.Forbidden("no account for this email")
        }
        return user.ID, map[string]any{"role": user.Role}, nil
    },
})
```

## One subdomain per tenant

A `RedirectURL` that is a path (`/auth/gitlab/callback`) is resolved against
each request's scheme and host, so one configuration serves
`cabildo-a.example.com`, `cabildo-b.example.com`… and the callback returns to the
host the login started on (your `OnLogin` can read the tenant from it). In the
generated setup, leave `OAUTH_REDIRECT_BASE_URL` empty. Register every callback
URL with the provider, and behind a proxy set
[`server.trusted-proxies`](/en/guides/configuration/#server-timeouts-and-reverse-proxies)
so the scheme comes from `X-Forwarded-Proto`. Since v1.13.0.

## Flow security

- **State (CSRF).** The login route sets a 10-minute `HttpOnly`, `SameSite=Lax`
  cookie (`Secure` when the callback URL is HTTPS), scoped to the callback path.
  The callback accepts only the state that cookie holds and clears it: a state
  works once, and only in the browser that started the login.
- **PKCE (S256).** The authorization code is bound to a verifier kept in that
  cookie; a stolen code cannot be exchanged.
- Provider calls use the request context and a 10s timeout (`HTTPTimeout`).
- Token responses send `Cache-Control: no-store`.

Since v1.12.0. Earlier versions generated a state but never checked it — see the
[migration guide](/en/migrations/ss-keel-core-0-13/#ss-keel-oauth-v1120).

## Callback response

The addon supports two delivery modes.

### Mode 1 — JSON (recommended for APIs and mobile)

`RedirectOnSuccess` is empty (default). The callback handler returns:

```json
{ "token": "<signed-jwt>" }
```

### Mode 2 — Backend-to-frontend redirect (browser OAuth flow)

Set `RedirectOnSuccess` to your frontend URL. After signing the JWT, the backend
redirects the browser there with the token in the URL **fragment**, which
browsers never send to a server — it stays out of access logs and `Referer`
headers.

When you use the generated `cmd/setup_oauth.go`, this maps to
`OAUTH_REDIRECT_ON_SUCCESS` and `OAUTH_REDIRECT_TOKEN_PARAM`.

```
Browser → GET /auth/google                              (login; sets the state cookie)
       → Google → GET /auth/google/callback?code=…&state=…
       → Backend checks state, exchanges code + PKCE verifier, signs JWT
       → 302 → https://myapp.com/auth/done#token=<jwt>
```

```js
// https://myapp.com/auth/done
const token = new URLSearchParams(location.hash.slice(1)).get("token");
history.replaceState(null, "", location.pathname);
```

`RedirectTokenParam` renames the parameter (`#access_token=<jwt>`).
`RedirectTokenInQuery: true` restores the query string (`?token=<jwt>`) for a
client that cannot read the fragment.

## Routes

`NewController` registers the following routes automatically for every enabled provider:

| Route | Description |
|---|---|
| `GET /auth/google` | Redirects to Google's authorization page |
| `GET /auth/google/callback` | Exchanges code, signs JWT, returns token or redirects to the frontend |
| `GET /auth/github` | Redirects to GitHub's authorization page |
| `GET /auth/github/callback` | Exchanges code, signs JWT, returns token or redirects to the frontend |
| `GET /auth/gitlab` | Redirects to GitLab's authorization page |
| `GET /auth/gitlab/callback` | Exchanges code, signs JWT, returns token or redirects to the frontend |

Providers with incomplete credentials are silently skipped — only routes for enabled providers with complete config are registered.

## Generated wiring

`keel add oauth` injects exactly these two lines into `cmd/main.go`:

```go
jwtProvider := setupJWT(app, appLogger)
setupOAuth(app, jwtProvider, appLogger)
```

The `protected` group below is **not generated** — add it yourself where you register the modules that require authentication:

```go
// Add this after setupOAuth, before or alongside your module registrations:
protected := app.Group("/api", jwtProvider.Middleware())
protected.Use(users.NewModule(appLogger, db))
```
