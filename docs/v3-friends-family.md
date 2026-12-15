# V3.0 Friends & Family

Status: planning; not deployed. Branch starts from unaccepted V2.2; reconcile with accepted V2.2 before release.

## Scope
Invite-only registration, private trips by default, shared trips, owner/editor/viewer roles, revocable expiring invitation links, QR sharing, day navigation, mobile and dark mode.

## Security
Separate staging database and credentials. Enforce membership and roles server-side with row-level security; never rely on UI checks. Invitation redemption must require authenticated identity, atomic single-use token consumption, expiry and revocation checks. Store token hashes, not raw tokens. No service-role credentials in clients. Private trips inaccessible to nonmembers. Do not copy production personal data to staging.

## Acceptance gates
V2.2 acceptance and reconciliation; two independent test accounts; invitation expiry/revocation/replay tests; unauthorized read/write/delete tests; role changes and removal; simultaneous edits and offline reconciliation; mobile dark/light mode; regression tests. No production deployment or merge before explicit approval.

## Later releases
V3.1 expenses, settlement and voting. V3.2 albums, checklists and notifications. Free/no ads is a product goal, subject to hosting quotas and costs.
