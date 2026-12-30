# auth-renewal-frontend-login Review Context

Review against the approved plan, not against a broader interpretation of authentication:

- Plan v6 is the design source of truth. R-F revision 3 is approved, but v6 §9.2 explicitly supersedes its old FB-8/replica/hold/stop-point design. Do not accept those mechanisms as required or added scope.
- F2a and R-F F-0 through F-5 must land in one PR. F2b, F1, Emumet and E6a are out of scope.
- Verify the F2a acceptance matrix and R-F phase evidence independently; do not treat a scaffold or an empty/skip phase as passing evidence.
- Check that the callback keeps state/gen/expiry validation and subject assurance, old-session logout is best-effort, cookie/CSRF remain sealed, and logs do not gain sensitive product data.
- Check that plan §2.10 remains the only SPA transition table and that only `then=passkey|done` is used.
- Confirm E2E baseline SHA, project-scoped cleanup, real Kratos/STARTTLS evidence, phase-specific absolute output paths, and F-5 default-mode CI.
- Flag any widening of scope, altered numeric UX limits, tests weakened/omitted, or undocumented deviation from plan v6.

## Facet context

<!-- BEGIN GENERATED FACET CONTEXT (G530) -->
### vocabulary
- F2a: BFF/SPA code login and OAuth callback/resume, not passkey registration or /admin.
- R-F: the E2E foundation included in the same PR; v6 §9.2 is authoritative for its revision-3 changes.
### invariant
- BFF and SPA do not determine assurance; E5 is the authority.
- The encrypted procedure cookie is the only procedure state; CSRF and flow identifiers stay sealed from the browser.
- Existing failure UX, limits and callback checks remain unchanged from plan v6.
### decider
- Plan v6 and its confirmed A-C constraints decide product behavior.
- Plan v6 §9.2 overrides conflicting R-F revision-3 details.
### acceptance-property
- A2a-U/A2a-M, AE-R/AE-RL/AE-6 and R-F FB-0..FB-7/F-0..F-5 have explicit evidence; final acceptance requires successful default-mode CI with skip 0.
<!-- END GENERATED FACET CONTEXT (G530) -->

## Knowledge Writeback Expectation (G461)

No writeback is required by this packet. The accepted task does not add a new intent node, ADR or diagram.
