# auth-renewal-frontend-admin-gate Review Context

Review against the approved plan, not against a broader interpretation of authentication:

- Plan v6 is the design source of truth; its "版2のまま" parts refer to plan v2, and v6 wins where they differ. The F1-A / F1-S boundary is plan v8 of unit S part 2.
- F1-S (C-40 actions, C-46, C-47, C-75, C-76, C-55 to C-76), F3a and Emumet changes are out of scope. GA-3 moved to F1-S and is not a missing acceptance item here.
- Check admin data is fetched and rendered only after entry is confirmed, on SSR and SPA, and that late responses are discarded.
- Check BFF and SPA do not evaluate authentication history, and every reauth passkey path rejects missing UP or UV before Kratos.
- Check plan §2.10 remains the only SPA transition table.
- Flag widened scope, changed numeric limits, weakened tests, skipped or empty phases, or undocumented deviation from the plan.

## Facet context

<!-- BEGIN GENERATED FACET CONTEXT (G530) -->
### vocabulary
- F1-A: /admin entry and reauthentication C-42..C-45 of unit A.
- V: recently verified (`now < verified_until`), judged by Emumet only.
### invariant
- BFF and SPA do not determine assurance.
- Admin data is shown only when `admin_entry = enter`; failures fail closed with 404.
- A passkey without UP and UV never reaches Kratos.
### decider
- Plan v6 and its confirmed A-C constraints decide product behavior; plan v8 decides the F1-A / F1-S boundary.
### acceptance-property
- GA-2/4..9, HT-4, AU-8c, RA-M, RA-0..6 and real TOTP (C-44) have explicit evidence; final acceptance requires successful default-mode CI with skip 0.
<!-- END GENERATED FACET CONTEXT (G530) -->

## Knowledge Writeback Expectation (G461)

No writeback is required by this packet.
