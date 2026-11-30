---
title: OAuth Configuration
description: Generated config keys, callback behavior, and setup helpers for ss-keel-oauth.
---

The generated `cmd/setup_oauth.go` enables GitHub when both credentials are set. To add Google or GitLab, extend the generated setup and configure the corresponding fields in `oauth.Config`.

## Generated keys

| application.properties | .env | Purpose |
|---|---|---|
| `oauth.github.client-id` | `OAUTH_GITHUB_CLIENT_ID` | GitHub client ID |
| `oauth.github.client-secret` | `OAUTH_GITHUB_CLIENT_SECRET` | GitHub client secret |
| `oauth.redirect-base-url` | `OAUTH_REDIRECT_BASE_URL` | Scheme and host of the callback URLs; empty uses each request host (one subdomain per tenant) |
| `oauth.route-prefix` | `OAUTH_ROUTE_PREFIX` | Route prefix for generated handlers |
| `oauth.redirect-on-success` | `OAUTH_REDIRECT_ON_SUCCESS` | Optional frontend redirect URL |
| `oauth.redirect-token-param` | `OAUTH_REDIRECT_TOKEN_PARAM` | Token parameter name in the redirect fragment |
| `oauth.google.client-id` / `oauth.google.client-secret` | `OAUTH_GOOGLE_CLIENT_ID` / `OAUTH_GOOGLE_CLIENT_SECRET` | Google credentials; empty disables Google |
| `oauth.gitlab.client-id` / `oauth.gitlab.client-secret` | `OAUTH_GITLAB_CLIENT_ID` / `OAUTH_GITLAB_CLIENT_SECRET` | GitLab credentials; empty disables GitLab |
| `oauth.gitlab.base-url` | `OAUTH_GITLAB_BASE_URL` | GitLab instance (default `https://gitlab.com`) |

## Callback modes

- JSON mode returns `{ "token": "<jwt>" }`.
- Redirect mode appends the token to the configured frontend URL.
