# auth-renewal-frontend-passkey Review Context

Review against the approved plan, not against a broader interpretation of authentication:

- Plan v6 is the design source of truth; its "版2のまま" parts refer to plan v2, and v6 wins where they differ. The settings passkey contract is E6a-1 plan v4 §3 and Emumet `docs/auth-settings.md`.
- F1, the second part of unit S, and Emumet changes are out of scope.
- Check every passkey path rejects missing UP or UV before Kratos and before the named authorize, and that the name is entered before the WebAuthn ceremony starts.
- Check registered and unregistered addresses are indistinguishable in screens, responses, cookie length and limits.
- Check the AU-4 counting listener exists only in the observation configuration, without hold/drop/replica.
- Check plan §2.10 remains the only SPA transition table and only `then=passkey|done` is used.
- Flag widened scope, changed numeric limits, weakened tests, skipped or empty phases, or undocumented deviation from the plan.

## Facet context

<!-- BEGIN GENERATED FACET CONTEXT (G530) -->
### vocabulary
- F2b: BFF/SPA passkey login and registration, not /admin or reauthentication.
- V: recently verified (`now < verified_until`), judged by Emumet only.
- REG-DUP: registration with an already registered address (option C).
### invariant
- BFF and SPA do not determine assurance.
- The encrypted procedure cookie is the only procedure state; CSRF and flow identifiers stay sealed from the browser.
- A passkey without UP and UV never reaches Kratos.
### decider
- Plan v6 and its confirmed A-C constraints decide product behavior; S1-C constraints decide the E6a contract.
### acceptance-property
- AU-3..AU-6, B-M, A-G7, RD-1/2, PK-1, A-4, Turnstile and C-55 have explicit evidence; final acceptance requires successful default-mode CI with skip 0.
<!-- END GENERATED FACET CONTEXT (G530) -->

## Knowledge Writeback Expectation (G461)

No writeback is required by this packet.
