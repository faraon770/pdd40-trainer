# PDD40 commercial development rules

- Keep the current offline PWA and IndexedDB profile compatible with previous releases.
- Every verified question has exactly four distinct options and one `correct` index.
- Use official Kazakhstan sources for new verified questions. Mark uncertain archive material as review-only.
- Premium access must be enforced by a server-issued entitlement. LocalStorage and the service worker are not authorization boundaries.
- Never add real payment credentials or claim a successful payment without a configured provider and webhook verification.
- Run `npm.cmd test` and `node browser-check.cjs` before a release candidate.
- Keep changes on a feature branch until the owner approves a merge and deployment.
