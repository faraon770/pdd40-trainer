# Deployment

## Current branch

Run `npm test` and `node browser-check.cjs`. The static application can be served from any HTTPS static host. GitHub Pages is suitable for the public client-only build.

## Commercial backend prerequisite

Do not deploy Premium or payment buttons as active until the backend exposes an authenticated entitlement endpoint and a verified payment webhook. Configure `commercial.js` only after those endpoints are live. Keep secrets in the server environment, never in this repository.

## Pull request

The `commercial-v2` branch is intended for review. Merge and production deployment require owner approval.
