# Commercial v2 roadmap

## Delivered in this branch

- Product audit and release documentation.
- Commercial landing page with transparent Free/Premium boundaries.
- Editable tariff configuration with KZT prices.
- 50 procedural 3D situations and 219 illustrated archive cards retained from the existing release.
- CI validation for question data, JavaScript syntax, and browser smoke tests.

## Next implementation stages

1. Create a backend service with Supabase or a small Flask API. Add email/OAuth identity, server sessions, password reset, and row-level security.
2. Store entitlements server-side. The client receives a short-lived signed entitlement and the API checks it for every Premium bank, analytics, and sync request.
3. Add a payment provider adapter with signed callbacks, idempotency keys, refunds, subscription history, and a sandbox-only test mode.
4. Add the protected admin API for question review, complaints, users, plans, promo codes, and audit logs.
5. Expand the verified bank in batches. The current release has 775 cards. Reaching 2,000 requires source review for each added card and must not be achieved by duplicates.

## Current limitations

The current GitHub Pages build is a client-only static app. It cannot securely provide registration, password recovery, server-side Premium enforcement, cloud sync, payment processing, or a protected admin panel. Those features remain intentionally unimplemented until a backend and credentials are supplied.
