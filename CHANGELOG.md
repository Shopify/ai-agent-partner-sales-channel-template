# Changelog

All notable changes to this project will be documented in this file.

---

## [Unreleased]

### Changed

- Consolidate dependency and GitHub Actions upgrades, refresh transitive dependencies, and apply targeted security overrides.
- Require Node 22.22+ on the 22.x line, 24.11+ on the 24.x line, or 26+; use Node 24 in Docker and pin pnpm.
- Migrate Shopify authentication and session storage together, preserving legacy session rows and persisting refresh credentials.
- Adopt ESLint flat configuration and run unit, migration, and webhook regression tests in CI.

### Fixed

- Run the application migration script rather than pnpm's built-in `setup` command during installation and startup.
- Include migration assets in the production image and correct the Drizzle schema path.
- Remove stored sessions on authenticated uninstall webhooks even when the refresh token is unusable.

## [1.0.0] - 2026-02-09

### Added

- Initial release of the Shopify Sales Channel template
- React Router 7.x integration with Shopify App Bridge
- Drizzle ORM with SQLite for session storage
- Product publishing functionality via `ProductPublishingCard` component
- Internationalization support (i18next) with English, Spanish, Thai, and Turkish translations
- Webhook handlers for `app/uninstalled` and `app/scopes_update`
- MCP (Model Context Protocol) configuration for Cursor, GitHub Copilot, Claude Code, and Gemini CLI
- Polaris UI components integration
- GraphQL codegen setup for Shopify Admin API (2026-04)
- Docker support with included `Dockerfile`
