# auth-renewal-evaluation Review Context

Review against the approved flow C unit A detailed plan v6, E5 section and the reviewer-confirmed constraints. The plan source is run `run-01many999vhc0kshfb14bv6wjw`, message `#1152.1`; the confirmed constraints are in run `run-01map6kcws1d9hz2xvjrnhng6f`, message `#92.6`, section 4.

## Scope boundary

This packet is Emumet E5 only: evaluation function, port, driver, assurance routes, guard, OAuth consent step ⑤, registration-source counting, registered-identity lookup/C-68 outbox, X-A3, T5, post-relay, and docs.

Out of scope: BFF, frontend/UI, cookie or procedure state, screens/banners, F2a/F2b/F1, changes to E4's existing rules, unrelated route guards, or any guarantee not present in plan v6.

## Review constraints

Flag findings if the implementation:

- widens scope beyond the issue contract;
- evaluates authentication history anywhere except the §2.5 pure function;
- makes JWT required for ⑤, changes Hydra skip behavior, or attaches the E5 guard to existing routes;
- treats unknown/incomplete history or port errors as satisfied;
- changes the 900-second chain boundary, 15-minute freshness boundary, or product limits;
- holds a database lock during the Kratos admin credentials lookup;
- changes E4 permit/courier/worker/retry/retention/logging behavior beyond the explicit C-68 exception;
- adds a registration outbox row without consuming the matching eligible permit in the same transaction;
- logs a recipient, code, WebAuthn response, Kratos cookie/CSRF, internal secret, or procedure cookie;
- edits `bff/logout.ts`, `packages/auth-bun/**`, the consent UI, or adds a new listener;
- weakens or skips EA-1 through EA-9, X-A3, T5, post-relay, or the existing `oauth2/login.rs` controls.

## Plan-derived confirmed constraints

- **A-C1**: only §2.5's pure function evaluates authentication history; first-step absence is indeterminate; code + second-step gap is at most 900 seconds; BFF/SPA do not evaluate history.
- **A-C2**: JWT assurance/guard checks the JWT subject against the Kratos identity; mismatch or indeterminate is not satisfied.
- **A-C3**: ⑤ uses challenge + Kratos session and does not require JWT; skip/consent remain unchanged; do not add guard to existing management APIs.
- **A-C8**: registration-source check and record are one transaction with the lock; `sourceChecked` is independent of permit/Kratos outcome.
- **A-C14**: E5 owns satisfaction conditions; BFF has no procedure state; second-step is allowed only when plan §2.3 preconditions and a usable method match; freshness is `now < verified_until`.
- **A-C15**: do not implement deferred SC-6; keep the product limits and flow lifespan unchanged.
- **A-C16**: do not add UI states beyond the approved mock; unanswered decisions or required tests do not count as complete.
- **A-C17**: do not log codes, WebAuthn responses, Kratos cookie/CSRF, internal secrets, procedure cookies, or recipients.
- **A-C18**: do not edit `bff/logout.ts`, `packages/auth-bun/**`, or consent UI.
- **A-C19**: registered and abandoned registration uses proposal C; no UI/cookie/common-limit change; no DB lock during lookup; consume an unused matching permit under 600 seconds and enqueue code-free C-68 in the same transaction; link has no token.
- **A-C21**: admin entry has four 200-valued outcomes; `setup`, code-login with passkey-only → `reauth`, and no usable method → `unavailable`; callback issues a session after any 200.

## Facet context

<!-- BEGIN GENERATED FACET CONTEXT (G530) -->
### vocabulary
- (none overlapping this packet's intent_references)
### invariant
- (none overlapping this packet's intent_references)
### decider
- (none overlapping this packet's intent_references)
### acceptance-property
- (none overlapping this packet's intent_references)
<!-- END GENERATED FACET CONTEXT (G530) -->

## Knowledge Writeback Expectation (G461)

If the packet's `closeout_learning.write_back_required` is `true`, confirm the
expected intent-tree / ADR / diagram / docs writeback landed in this PR or was
captured as a follow-up packet. If the packet declined all knowledge maintenance,
that is acceptable — note it rather than blocking.
