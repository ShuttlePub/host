# auth-assurance-drop-strong Implementation Packet

## Goal

Remove `strong_satisfied` from the Emumet internal `/api/v1/auth/assurance` response and its OpenAPI definition, with tests proving the response contract.

## Why

Flow C unit A plan v6 §2.5 says not to expose `strong_satisfied` to the BFF, while §2.6 includes it in the version 2 response. The user decision in question-1bc50f8ffda80d52291c8f46e3bfae4e-0 selects option B: remove it from Emumet's response, following §2.5. E5 (`auth-renewal-evaluation`, Emumet#151, PR #153 squash `8b4e1e6`) included it under §2.6.

## Scope

- Remove `strong_satisfied` from the internal API response type/serialization and OpenAPI.
- Add or adjust tests to prove the JSON omits it on every response branch, the OpenAPI omits it, other response fields and values are unchanged, and existing R-s-dependent decisions (including admin `verified_until`) still pass.
- Keep the implementation limited to the response contract and its tests.

## Out of scope

- Change to internal evaluation or any R-s-dependent decision, including admin `verified_until`.
- Any BFF/frontends change; the BFF does not read this value.
- Changes to any other response field or behavior.

## Verification

- Run the focused response/OpenAPI tests and existing R-s-dependent tests, including admin `verified_until`.
- Require all CI checks to succeed.
- Run `git diff --check`.

## Knowledge Maintenance (G461)

- Intent placement: existing flow C decision; no new intent node.
- ADR candidate: none.
- Diagram candidate: none.
- Docs update: none; the OpenAPI contract is in scope.
- Closeout writeback: no.
- Guide reachability (G645): no role-facing surface is added.
