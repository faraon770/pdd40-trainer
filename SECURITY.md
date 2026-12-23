# Security notes

The GitHub Pages build is public and client-only. Do not put secrets, private question banks, user records, payment keys, or personal progress exports into this repository.

The current Premium configuration is presentation-only. A future backend must authorize every Premium request server-side, hash passwords with a modern password KDF, use secure cookies or short-lived tokens, validate payment webhooks, apply rate limits, and record admin actions. Offline caches must contain only public/free material unless the backend provides a revocable entitlement design.

Report a security issue privately to the project owner before publishing details.
