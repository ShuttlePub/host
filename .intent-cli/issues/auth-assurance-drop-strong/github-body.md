## Goal

Remove `strong_satisfied` from the Emumet internal API `/api/v1/auth/assurance` response and its OpenAPI definition, and verify the contract with tests.

## Why This Slice Exists Now

Flow C unit A plan v6 §2.5 says `strong_satisfied` must not be exposed to the BFF, but §2.6 includes it among the version 2 response fields. The user decision question-1bc50f8ffda80d52291c8f46e3bfae4e-0 resolves this in favor of option B: remove the field from Emumet's response, following §2.5. E5 (`auth-renewal-evaluation`, Emumet#151, PR #153 squash `8b4e1e6`) included the field according to §2.6.

## Current Observed State

The E5 response currently includes `strong_satisfied`, following plan v6 §2.6. This conflicts with §2.5 and the user's option B decision. The BFF does not read this value.

## Accepted Baseline You May Assume

- Plan v6 §2.5 and §2.6 have the stated `strong_satisfied` discrepancy; resolve it only by the user decision above.
- The E5 internal evaluation and R-s-dependent decisions remain unchanged.
- No BFF/frontends change is needed.

## Target Repo / Path / Part

Repository: `ShuttlePub/Emumet`

- Target paths: internal `/api/v1/auth/assurance` response type/serialization, its OpenAPI schema, and tests for those contracts and existing R-s-dependent decisions.

Target part: response contract only; do not change internal evaluation.

## In Scope

- Remove `strong_satisfied` from the internal API response type/serialization.
- Remove `strong_satisfied` from OpenAPI.
- Add or adjust tests to verify the JSON omits the field on every branch, the OpenAPI omits it, other response items and values remain unchanged, and existing R-s-dependent decisions (including admin `verified_until`) still pass.

## Out Of Scope

- Changing internal evaluation or any R-s-dependent decision (including admin `verified_until`).
- Changing BFF/frontends; the BFF does not read the value.
- Changing other response items or values.

## Standalone Child Issue Contract

Remove `strong_satisfied` from Emumet's internal `/api/v1/auth/assurance` response and OpenAPI, following plan v6 §2.5 as selected by user decision question-1bc50f8ffda80d52291c8f46e3bfae4e-0. Verify that no response branch emits the field, OpenAPI does not define it, other response items and values stay unchanged, and existing R-s-dependent decisions (including admin `verified_until`) continue to pass. Do not change the internal evaluation or the BFF/frontends. All CI checks must succeed.

## Acceptance Criteria

- The `/api/v1/auth/assurance` response JSON has no `strong_satisfied` field on every branch.
- OpenAPI has no `strong_satisfied` field.
- All other response items and values are unchanged.
- Existing tests for R-s-dependent decisions, including admin `verified_until`, pass.
- All CI checks succeed.

## Verification

- Run focused response JSON and OpenAPI tests, plus existing R-s-dependent decision tests (including admin `verified_until`).
- Run `git diff --check`.
- Confirm all CI checks succeed.

## Related Links

- Approved plan v6: [run-01many999vhc0kshfb14bv6wjw](evorch://run/run-01many999vhc0kshfb14bv6wjw), message `#1152.1`, thread [lane-thread-run-01many2mr10w8dnjvy00nk4t2b](evorch://thread/lane-thread-run-01many2mr10w8dnjvy00nk4t2b).
- Decision: question-1bc50f8ffda80d52291c8f46e3bfae4e-0 (option B).
- E5 implementation: [Emumet#151](https://github.com/ShuttlePub/Emumet/issues/151), PR #153 squash `8b4e1e6`.
- Implementation scope permission: question-d48634ac43b07006ce9083a37fd6ab2f-1 and lead-mediated user answer question-8510e86b64b4559a0210e72ae626d16e-0.

## Knowledge Maintenance

- Intent placement: existing flow C decision; no new intent node.
- ADR candidate: none.
- Diagram candidate: none.
- Docs update: none.
- Closeout writeback expected: no.

## Guide Reachability (G645)

No role-facing surface is added.

## Base Branch Policy

Policy: `direct-main`
Expected PR base branch: `main`

Open all child PRs against `main` directly.
