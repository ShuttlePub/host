## Goal

Implement the Emumet portion of flow C unit A, stage E5: evaluate Kratos authentication history in one pure function, expose the two assurance routes and guards, enforce the existing OAuth consent check ⑤, count registration sources, and send the approved C-68 notice for a registered address. BFF procedure state, cookies, screens, and UI are not part of this issue.

## Why This Slice Exists Now

The approved flow C unit A plan v6 places E5 after the Kratos probe and E4/E3. The probe evidence at host commit `7f2f956` passed all five items. It established that whoami `authentication_methods` is the session authentication history, credential kinds come from the Kratos admin API, and `aal2` remains after code refresh. E3 (Emumet#144) and E4 (Emumet#143) are merged; E5 is the next Emumet implementation stage before the BFF/UI stages.

## Current Observed State

The E5 acceptance contract is not yet implemented in Emumet: there is no single §2.5 evaluator for the observed authentication history, the E5 assurance/guard/⑤ path does not enforce that evaluator, and the E5 registration-source counting and registered-identity C-68 outbox behavior are absent. The approved probe is recorded in `intents/emumet/evidence/2026-12-29-auth-probe/` at host commit `7f2f956`; it is context for the implementation, not a substitute for the tests below.

## Accepted Baseline You May Assume

- Follow the approved flow C unit A detailed plan v6, specifically §2.5–2.8, §2.13, §3 E5, §4 E5, and §6.1. The E5 stage order is: evaluation function/port/driver → two routes/guard/⑤/openapi → registration-source counting → C-68 → X-A3/T5/post-relay/docs.
- Implement only the Emumet E5 ownership boundary: evaluation function, subject matching, assurance routes, guard, ⑤, source counting, registered-identity lookup, and C-68. Do not implement BFF procedure state, cookies, or presentation.
- E4's existing permit/courier/worker/retry/retention/log rules stay unchanged except for the explicitly approved C-68 permit-consumption exception.
- Authentication history is read only by the §2.5 pure function. Unknown/incomplete history and port errors are not satisfied. A code-to-second-step chain is at most 900 seconds.
- ⑤ receives Hydra `login_challenge` and the Kratos session cookie; it runs before token exchange and does not require JWT. Keep the existing `skip` branch and do not attach the E5 guard to existing management routes.
- Admin entry results are `enter`, `setup`, `reauth`, or `unavailable`, all returned as 200. The unavailable presentation is a later boundary; this issue returns the E5 result.
- Keep current product limits, flow lifespan, and approved C-68 proposal. Do not add stronger locking, recovery, listener, or UI behavior that the plan does not specify.

## Target Repo / Path / Part

Repository: `ShuttlePub/Emumet`

- Target paths: `kernel/src/auth_assurance.rs`, `application/src/service/auth_assurance.rs`, `driver/src/kratos_admin.rs`, `driver/src/kratos.rs`, `server/src/route/auth_assurance.rs`, `server/src/auth_assurance_guard.rs`, `server/src/route/oauth2/login.rs`, `server/src/auth_mail/registration_sources.rs`, `server/src/auth_mail/registration_notices.rs`, migrations, `server/src/{root_router,handler,main}.rs`, `openapi.rs`, `openapi.json`, `server/tests/e2e_post_relay/`, `server/src/route/oauth2/login.rs` tests, `server/src/ory_tests.rs`, `server/src/kratos_e2e.rs`, `server/e2e/expected-tests.json`, `docs/auth-assurance.md`, `docs/auth-mail.md`

Target part: Emumet's E5 authentication assurance, registration-source accounting, and registered-identity C-68 notice path only.

## In Scope

- Add the §2.5 pure evaluator, the necessary kernel port/types, and Kratos whoami/admin drivers. The evaluator alone reads `authentication_methods`; the port supplies permit record and `totp_change` (`None`/`InProgress`) and returns an error if unavailable.
- Implement `GET /auth/login-assurance`, `GET /api/v1/auth/assurance`, and `AdminAssurance::{Entry, Fresh}` using the §2.6 contract, including JWT/Kratos subject matching where the route requires JWT.
- Implement OAuth login consent step ⑤ using the existing Hydra challenge and Kratos session cookie; preserve `skip`, reject the usual branch according to the E5 result, and do not require JWT at this pre-exchange point.
- Add the internal `POST /auth-mail/registration-sources` endpoint and transaction-backed one-hour/20-source counting exactly as specified.
- Add registration-notice lookup/outbox behavior for C-68. Look up `credentials_identifier` through Kratos admin without a DB lock; when registered, validate and consume the matching permit and enqueue the code-free notice in one transaction. Preserve E4 worker/retry/retention/log rules and C-52.
- Add the two migrations after E3 migration `20261225000001`, update the E5 OpenAPI schemas and `docs/auth-assurance.md` / `docs/auth-mail.md`.
- Add/adjust the E5 acceptance coverage in §6.1, including X-A3, T5, and post-relay; migrate the existing `server/src/route/oauth2/login.rs:100-153` success control without weakening its redirect or rejection controls.

## Out Of Scope

- BFF, `shuttlepub-frontends`, PureScript/UI, cookie/procedure state, screens, banners, and F2a/F2b/F1.
- Changes to E4's established permit/courier/worker/retry/retention/log behavior, except the planned C-68 case.
- Editing `bff/logout.ts`, `packages/auth-bun/**`, the consent screen, or existing management routes to add an E5 guard.
- `auth_procedure` from plan v2; listener/replica/hold/drop/stop-point infrastructure; extra reliability, serialization, or recovery guarantees; any new UI state or product limit.

## Standalone Child Issue Contract

Implement flow C unit A stage E5 in ShuttlePub/Emumet only. Add the §2.5 pure authentication-history evaluator and its port/driver, the two §2.6 assurance routes and subject-check guard, OAuth consent step ⑤ without JWT and with the existing skip behavior, one-transaction registration-source counting, and the approved registered-identity C-68 lookup/outbox path. Keep E4 behavior unchanged outside the stated C-68 permit exception; keep 900-second, 15-minute, flow, and product boundaries unchanged. Add the §6.1 EA-1–EA-9 coverage and the X-A3/T5/post-relay tests, migrate the existing OAuth success fixture with valid probe-shaped history and credential response, and update the specified OpenAPI and docs. Do not change BFF/UI, cookies, screens, or other out-of-scope surfaces.

## Acceptance Criteria

- **EA-1 — history/evaluator:** Use fixed-time whoami fixtures matching X-P1; do not assign expectations different from the observed input. Preserve v2 cases (a)–(k), except `chain_started_at`, and add: (g) totp with no first-step history is indeterminate and ⑤ is `login_required`; (l) code T0 → totp T0+900 satisfies `{code, 2 段目}`, T0+901 does not (`second_step_required`, pending false); (m) after code T0/totp T0+60, reauth code T1=T0+2,000 followed by totp T1+901 does not satisfy and T1+900 does; (n) admin unset → `setup` with empty `reauth_methods`; passkey-only admin who entered with code → `reauth` and `[passkey]`; after lookup is exhausted with no TOTP/passkey, the last lookup immediately after `{code, lookup}` is `enter` and `{code}` alone is `unavailable` (200). For a general user with lookup exhausted, no TOTP, R-a true, and current `{code}` only, return `second_step_unavailable` / `unavailable`; when R-a is false, `{code}` is `authorize`; (o) `totp_change=InProgress` makes R-a true and Err becomes 503.
- **EA-2, EA-4, EA-6:** Keep the existing version-2 acceptance unchanged; do not weaken, remove, or reinterpret those tests.
- **EA-3 — ⑤:** With Hydra challenge and Kratos session cookie, no JWT/Authorization: code alone when TOTP is configured rejects with `second_step_required`; after aal2 it accepts; whoami failure is `login_required`; `skip` remains unchanged. All are evaluated without JWT.
- **EA-5 and EA-7 — source API/OpenAPI:** With two concurrent requests among the latest 19 rows, exactly one is allowed. Other behavior follows §2.6. OpenAPI changes only the two routes and their schemas.
- **EA-8 — post-relay:** With Hydra and the X-P4 recovery-code-only identity, code login reaches ⑤ rejection and client receives `error=second_step_required` plus `state`; after aal2 it accepts. ⑤ still has no JWT.
- **EA-9 — registration-notices:** With fake Kratos admin and DB: (i) registered → `true`, one code-free row, permit consumed; (ii) unregistered → `false`, no write, permit remains usable by courier; (iii) unknown/mismatched/wrong-purpose/used permit → 409; 599.999 seconds passes and 600.000 seconds is 409; (iv) admin timeout → 503; (v) wrong Bearer/peer is rejected; (vi) the C-68 snapshot is exactly subject `このアドレスは登録済みです`, body `このアドレスはすでに登録されています。`, link `ログインはこちら`, ending `新規登録の操作があったため送信 · 心当たりがなければ無視してください`; link is HTTPS (`localhost` uses HTTP), and C-52 is unchanged; (vii) worker sends the notice and recipient does not remain in completed rows or logs.
- **Existing OAuth test migration:** Update `server/src/route/oauth2/login.rs:100-153` success control with valid X-P1-shaped authentication history and fake-admin credential response. Keep redirect expectations and rejection control unchanged; do not relax the evaluator.

## Verification

Run the plan-v6 §6.1 tests with `DATABASE_URL` available (`cargo test`), including EA-1/3/5/7/8/9 and the existing OAuth success-control migration. Run X-A3, T5, and the post-relay stack tests; verify OpenAPI and the two docs; run `git diff --check`. Do not call EA-2/4/6 or any test not run a pass; these IDs remain unchanged from plan v2.

## Related Links

- Approved plan v6: run `run-01many999vhc0kshfb14bv6wjw`, message `#1152.1`, thread `lane-thread-run-01many2mr10w8dnjvy00nk4t2b`.
- Confirmed constraints (reviewer section 4): run `run-01map6kcws1d9hz2xvjrnhng6f`, message `#92.6`.
- E3: ShuttlePub/Emumet#144 (`auth-renewal-kratos`, merged); E4: ShuttlePub/Emumet#143 (merged).
- Stage P evidence: host commit `7f2f956`, `intents/emumet/evidence/2026-12-29-auth-probe/README.md`.
- Approved C-68 text: proposal C in plan v6 §2.13; E4 source contract is Emumet `auth_mail.rs:373-394`.
- Decisions: `intents/shuttlepub/decisions/2026-12-19-emumet-key-admin-auth-flow.md` (D125, D127–D128, D137, D143–D144).

## Additional Required Guidance

- Keep the implementation PR based directly on `main`. Follow the repository's child implementation workflow and issue contract; use the issue body as the standalone scope.
- Do not mutate host metadata, workflow labels, or parent state from the child implementation loop. Do not launch AI providers through `intent-cli`.
- Do not log codes, WebAuthn responses, Kratos cookies/CSRF, internal secrets, procedure cookies, or recipients. Do not add secrets treatment for test-only temporary values beyond the approved plan.
- A required acceptance test that has not run is not complete. Do not add requirements or guarantees beyond the approved scope.

## Knowledge Maintenance

Intent placement: existing flow C decisions; no new intent node. No ADR or diagram change. `docs/auth-assurance.md` and `docs/auth-mail.md` are in scope. No extra closeout writeback is required.

## Guide Reachability (G645)

No role-facing surface is added by this Emumet backend slice.

## Base Branch Policy

Policy: `direct-main`
Expected PR base branch: `main`

Open all child PRs against `main` directly.
