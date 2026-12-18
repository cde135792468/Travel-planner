# V2.3 integration gate

Baseline: accepted V2.2 commit b109c0c6a9cc675e8f14480390ea758b892939c9. V2.3 currently diverges by three commits and is two commits behind this baseline. Reconcile in an isolated integration branch before connecting prototype UI to real data. Do not merge main or deploy production.

## Required regression checks
- First login cloud pull; cross-browser focus/online pull; reload; offline edits and reconnect; concurrent CAS conflict; account isolation; no duplicates or data loss; logout/login.
- Preserve local guest data and per-account namespaces. Never substitute prototype sample trips for real records. Preserve backup/restore, print, day filters and map navigation.
- Verify staging CAS denies direct authenticated writes and cross-owner RPC; production migration requires separate approval. Do not change production SMTP or database.
- Sharing is a separate feature gate: per-trip authorization, explicit owner/editor/viewer roles, revocable expiring invitations, no account-wide workspace exposure. No public sharing endpoint before adversarial access tests.
- Verify mobile Safari and desktop, keyboard access, dark/light mode, reduced motion and safe areas.
- Backup schedule first-run verification is independent of UI development. No paid services or mainland Chinese map providers.

## Release blockers
Production CAS direct-write hardening, external email delivery configuration, final integration regression, and explicit production approval. This document is a plan, not evidence of completed implementation.
