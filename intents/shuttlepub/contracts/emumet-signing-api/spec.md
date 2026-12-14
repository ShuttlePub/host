# Emumet signing API contract

This document is the only normative text of the contract. The fixtures in [fixtures/](fixtures/README.md) are
evidence and test input for it; where a fixture and this text disagree, this text wins and the fixture is a bug.
Decision references such as `Q26-7` or `Q15` point to the interview record `signing-api` of the host repository
(provenance only; nothing outside this document is needed to implement the contract). Items that the record has
not decided are collected in section 11 and are never given a value in the fixtures.

The key words MUST, MUST NOT, SHOULD and MAY are used as in RFC 2119.

## 1. Scope, authority and release

**1.1 Purpose.** Emumet holds the private keys of its Profiles and is the only party that signs as a Profile.
ShuttlePub holds the content, fans an Activity out to inboxes, retries and keeps the body. Emumet never connects
to a destination; ShuttlePub asks Emumet for the HTTP headers (including the HTTP Signature) that make one POST
to one inbox valid, and then sends the POST itself.

**1.2 Pre-release rules (P1-prerelease, P0-backcompat).** Until the operator publishes a production declaration
(1.3) this contract has no version: no version in the path, in the request, in the response or in any file name.
Incompatible changes are allowed; they are made in this directory and in both implementations at the same time.
No old route, migration period or compatibility shim is kept; in particular the old per-Account signing routes
are removed. Deleted ActivityPub objects keep answering 410/Tombstone: that is protocol behaviour and not a
compatibility measure. The first CalVer tag or container image of Emumet is a development artefact and starts
nothing.

**1.3 Production declaration and compatibility (Q4, Q5).** Versioning and compatibility start when the operator
commits a production declaration to the host repository. The declaration requires all of: the roadmap P4 QA is
done, the federation E2E passes, the production deployment is done, the compatibility rules below are fixed,
the object proxy (`/objects/<link-id>/...` GET and deletion-marker lookup) is complete, and key lifecycle
management (K2) is complete for Profile keys. The test is whether an old peer keeps working unchanged; when in
doubt a change is breaking.

- Breaking: removing a route or member; changing the meaning of a member; changing the signed headers; adding a
  required member; changing a code's retry classification; changing how the body bytes are handled; lowering the
  batch limit.
- Not breaking: adding an optional member; adding an error code that a receiver can already handle by its
  status class (4xx abort, 5xx retry).
- After the declaration the endpoint version is expressed in the path and the shape version in the body; a
  version header is not used. Deprecation runs in three stages (provisional, at least one month each, and old and
  new versions run side by side for at least one month): (1) marked deprecated with the `Deprecation` (RFC 9745),
  `Sunset` (RFC 8594) and `Link: <...>; rel="deprecation"` headers, (2) answered with 410 Gone, (3) removed.
  The `Warning` header is not used. These rules do not describe the current wire.

**1.4 Authority and copies (Q3, Q24, Q26-16).** The canonical text is this directory in the host repository:
`README.md` (Japanese guide), `spec.md` (this file) and `fixtures/`. A child repository that needs conformance
tests copies `spec.md` and `fixtures/` with identical content, keeps `spec.md` and `fixtures/` side by side, and
never edits its copy; changes are made here and then carried over. Until the production declaration no version,
snapshot manifest, source commit or checksum is recorded for a copy. (The `Digest` of section 6 is unrelated.)

**1.5 Language (Q26-18).** `spec.md` is written in English and is the only normative text. The README is
Japanese, explains purpose, copying and the mapping from decisions to sections and fixtures, and is not a second
translation of the contract.

## 2. Endpoint, consent and credentials

**2.1 Endpoint (Q26-1).** `POST /internal/emumet/sign` over TLS. The caller sends `Authorization: Bearer
<access token>` and `Content-Type: application/json`; `Content-Encoding: gzip` is optional (4.3). Neither the path
nor the outer request carries a Profile or link identifier: both come from the token claims (2.4). Do not confuse
this request with the POST that ShuttlePub later sends to an inbox (6.3).

**2.2 Request and response shape.** The request is a JSON object `{"body": <string>, "inboxes": [<string>, ...],
"scheme": <string>}`; `scheme` is optional. A successful answer is HTTP 200 with
`{"results": [<result>, ...]}` (6.4). A request-level failure is an HTTP error with `application/problem+json`
(section 7).

**2.3 Consent and links (Q6a, Q7, Q8, Q9, Q10, Q11, Q22; D83, D102-D111).** One consent creates or re-uses one link and
yields one token pair (access and refresh token). The link is created or re-used by the consent step, never through
the former link creation endpoint (removed). Listing and unlinking links stay as owner API: for an individual Profile
its owner, for an organisation Profile an Owner or Admin of the organisation may change and unlink and a Member may only
view (D107). The consent screen lets the owner choose the Profile (organisation and personal roles follow the existing
ownership rules; only an Owner or Admin of an organisation can choose its Profile). An active link of the same OAuth
client on the chosen Profile is re-used and keeps its link id (D104). The link's origin and client id come from the OAuth
client, never from the request. Consent is not remembered (`remember=false`), because a remembered consent would skip the
consent step and no link would be created.

A link row holds four permissions, which are the only authority for what the link may do: `sign` (`emumet:sign`),
`receive` (`emumet:receive.inbox`), `collection` (`emumet:forward.outbox`) and `receive_private`
(`emumet:receive.inbox.private`, stored as a setting of the link; D103). The scopes in the access token are not that
authority (2.4). The setting `receive_private` is stored at consent (off unless the client requested
`emumet:receive.inbox.private` and the owner chose it) and the scope the client requested is granted as requested,
whatever the setting is. A consent whose Profile and client already hold `sign`, `receive` and `collection` on an active
link needs no confirmation (D104); that is a matter of the consent screen and does not change this contract.

A consent is committed in one database commit, which is the point of no return: the link is created or re-used,
`grant_id` (2.4) is switched, the collection holder is moved, the settings are stored and one audit row is written
together. Only after the commit does the service accept the consent at the authorization server, with the content it
stored. After the commit nothing is rolled back, even if the authorization server is unreachable (D111). A retry of a
committed consent never repeats the business change (D105). If the service has not yet stored a redirect for the consent
(state `committed`), the retry accepts the stored content again at the authorization server and returns the client to
the redirect of that answer; if it has stored one (state `verified`), the retry returns the stored answer and does not call
the authorization server. The consent-screen API that carries this is specified in
`link-consent-api` (host repository, `intents/emumet/contracts/link-consent-api/`) and is not part of this contract. A consent
request whose trusted requested scopes include any `emumet:*` scope is a link consent: it is never accepted automatically and never
through the generic consent accept (`link-consent-api`).

The tokens of one consent come with a refresh token only if all three hold (verified against Hydra v2.3.0, V0-H7):
the client's registration allows the `refresh_token` grant type, the request of this consent contains `offline_access`,
and the service grants it when accepting. The service checks the registration and **each request**; a request that does not
satisfy this is rejected as `invalid_scope` before anything is committed, and the existing link, its `grant_id`, the
collection holder and the audit stay unchanged. The service never grants more than was requested: a consent request
that does not ask for the signing audience is rejected as `invalid_request`, because the authorization server would
still let an administrative accept add an audience that was not requested.

Provisionally (until Stellar opens registration) the operator registers each client with the Hydra admin API:
fixed scope (including `offline_access`), `skip_consent=false`, grant types `authorization_code` and `refresh_token`
only, `metadata.origin` and, optionally, `metadata.connect_url` (the service's entry point for starting a link; D106). The client's
`metadata.origin` is the source of the origin. `connect_url` is copied to the link only if it is an HTTPS URL of the registered origin
and is otherwise stored as null. Open registration, its abuse
controls and the end-state correspondence table belong to Stellar and are not part of this contract.

The former allow-list for relay destinations (`POST_RELAY_ALLOWED_ORIGINS`) is no longer a permission to register a
link: the owner's consent and an operator-registered client are enough. The safety checks of a relay destination
(SSRF, DNS) stay as they are, and replacing the relay permission by a scope is a separate unit.

**2.4 Token (Q7, Q26-7).** The access token is a JWT with these properties:

- `iss`: exactly equal, as a string, to the configured Hydra public issuer (a trailing `/` counts).
- `aud`: for signing only; the Emumet public origin followed by `/internal/emumet/sign`. A single string or an
  array containing it is accepted. It is not shared with the owner API.
- `scp`: an array of strings; an element exactly equal to `emumet:sign` is required. Other scopes may be present;
  a partial match (`emumet:signing`) is not a match. `scp` is not the authority for what a link may do: that is the
  permissions of the link row (2.3, 3.1). The check of `emumet:sign` here stays as a separate requirement, and both the
  scope and the link's `sign` permission must be present.
- `client_id`: the Hydra client.
- `ext.link_id`: an opaque string. `ext.profile_actor`: the absolute actor URL of the Profile. `ext.grant_id`: an opaque
  string that identifies the consent that issued the token (D110); it is compared with the value stored in the link
  row (3.1 step 2). `sub` is the
  user and MUST NOT be used instead of the actor. A token whose `scp` is not an array of strings, or whose `ext` lacks a string `link_id`, `profile_actor` or `grant_id`, cannot be used to sign: it is refused with 401 `invalid_token` and nothing is signed (Q43); the sender acts as for any `invalid_token` (7.1). The audit stays as in 8.4: `invalid_token` is only counted and no reason is recorded.
- No origin claim exists. Reason: the stored origin is checked against the database on every request, so a claim
  adds nothing, and after a domain transfer (3.4) an old token would disagree with the database.
- `exp`: must lie in the future.

The service verifies the signature (against the JWKS), `exp`, `iss` and `aud`, and then continues with the
database checks of section 3; Hydra is not asked on every request. The JWT signature algorithm is not specified
by this contract (the test tokens in the fixtures use RS256 only because a test needs a choice).

The consent flow MUST allow, require and grant the same audience, set `session.access_token = {link_id,
profile_actor, grant_id}` (not wrapped in a second `ext`) and let Hydra build `scp` from the grant. `grant_id` is a new
value for every committed consent and is stored in the link row at the same commit (2.3). An access token obtained by
refresh carries the same `ext.grant_id` as the token pair it came from (verified, V0-H8). A JWT built by a test
and a JWT obtained by consent and refresh MUST have the same shape: the signing unit proves the first, the
consent unit's E2E proves the second.

**2.5 Token lifetime and replacement (Q9, D110).** Access tokens are short (the development setting is 1 hour). Refresh tokens slide
and have no absolute lifetime.

A token pair is **replaced** when a later consent for the same link commits: the link's `grant_id` is switched to a new
value. From then on an access token that is still within its lifetime, and an access token obtained by refresh from the
replaced pair, carry the old `grant_id` and are answered with 401 `invalid_token` for every type, Delete and Undo
included (3.1 step 2), even if the old token was issued later than the new one or the refresh succeeds at the
authorization server. Re-consent does **not** revoke anything at the authorization server: Hydra v2.3.0 can revoke only
per `(subject, client)` or per subject and cannot target the old consent alone (V0-H6), and such a revocation would also
stop the sibling links of the same subject and client and the other links of an organisation's earlier grantor. Those
links are not affected by a re-consent: their `grant_id` and their authorization-server state do not change, so refresh
and signing continue. The commit that switches `grant_id` happens before the new pair can be obtained, because the pair
is issued only after the commit has been followed by the accept at the authorization server.

Revocation at the authorization server remains, best effort, only for an unlink (D114): when an unlink takes the number of active
links of a `(grant_subject, client)` pair from one to zero, where `grant_subject` is the subject stored in that link row for the consent
that granted it (because Hydra revocation cannot be scoped to a link). Only that unlink revokes: an unlink that leaves another
active link of the pair, or an unlink of an already unlinked row, does not, and parallel unlinks of the last links of a pair revoke once
in total. A grant created after that unlink (a re-link of the same pair) is never revoked by it. The call is made after the
commit, outside the business transaction, and a failure does not undo the unlink; all
other stops come from the per-request database check. While Hydra is down a valid access token keeps working and
refresh fails. No replay protection beyond the bearer token and TLS is added: no signature on the call, no date
window, no rejection of repeated requests (Q6b). This is different from section 4.5, which rejects the same inbox
twice within one request.

## 3. Authorization

**3.1 Order.** Every request is judged in the following steps. All request-level checks (token, scope, origin,
link and Profile state, structure, sizes, Activity, inbox count and duplicates) precede bucket consumption
(8.1). The relative order of request-level checks that fail at the same time is not specified; fixtures that test
a failure therefore contain exactly one violation.

1. Verify the token (2.4). Failure: 401 `invalid_token`. Missing scope: 403 `insufficient_scope`.
2. Find the link row by `ext.link_id`. If the authorization state is established (3.3) and no row exists, the
   answer is 403 `link_inactive` for every type, Delete and Undo included, and nothing is signed (Q30, 3.2). If the row
   exists, compare `ext.grant_id` with the `grant_id` stored in it: a different value (the token's consent has been
   replaced by a later one, 2.5) is 401 `invalid_token` for every type, Delete and Undo included, and nothing is signed.
   A token without a string `ext.grant_id` never gets here (2.4).
3. Compare the JWT `client_id` with the `client_id` stored with the link (the client and its validated
   `metadata.origin` are stored together when consent is accepted). Different: 403 `origin_mismatch`. A stored
   pair that is missing or damaged cannot be judged: 503 `signing_unavailable` with `Retry-After` (Q26-14).
   The HTTP `Origin` header, the inbox host and the actor host are never used to identify the caller.
4. For a normal type (3.2) the link MUST hold the `sign` permission (Q1, 2.3). On a link without it nothing is
   signed and the answer is 403 `link_inactive` (Q33); no new code exists for it, and the sender's action is the
   one of `link_inactive`: abort the job and obtain a new consent that gives the link `sign`. This step does not
   apply to Delete and Undo, which are signed whatever permissions the link holds (Q34, 3.2).
5. Apply the state rules of 3.2.

**3.2 State rules (Q1, Q9, Q15, Q21, Q25).** "Normal" means Create, Update, Like, EmojiReact and Announce. The "Normal types" column assumes a link that holds `sign`: on a link without it a normal type is 403 `link_inactive` (3.1 step 4, Q33). The "Delete and Undo" column holds for a link with any permissions (Q34).

| Link / Profile state | Normal types | Delete and Undo |
|---|---|---|
| link active, Profile and owner active | signed | signed |
| link unlinked | 403 `link_inactive` | signed |
| Account deactivated (link invalidated, not restored by re-enabling) | 403 `link_inactive` | signed |
| Profile suspended or owner banned (link held, not changed) | 403 `profile_unavailable` | signed |

Delete and Undo are signed in every row if the token verifies, the link row exists, `link_id` matches, `ext.grant_id`
matches the stored `grant_id` (3.1 step 2) and the stored `client_id` matches; the link need not be active and its
permissions are not looked at (Q34), so that a post made on a link that once held `sign`, or on an old link, can still
be withdrawn. The decision rests on these
conditions (Q21) and on the namespace rule below (5.4) only. They are still subject to the rate limit (8.1), the
ledger (8.2) and URL grammar (6.1); only the Profile's domain block is waived for them. The target of a Delete and
the original Activity of an Undo MUST lie inside the link's namespace (5.4); otherwise the answer is 422
`activity_invalid` whatever the link's state, deleting the actor itself is refused the same way, and no ledger
history is required for the target. The public code for a suspension or ban is always `profile_unavailable`; the
reason is not revealed. A post refused with `profile_unavailable` is not delivered after the suspension ends. If the authorization state is
established and no link row exists for the `ext.link_id` of the token, a Delete or Undo is refused with 403
`link_inactive`, like a normal type, and nothing is signed (Q30); the sender aborts the job for that link and
accepts that a deletion cannot be delivered when the link is gone. If the state cannot be established the answer
is 503 (3.3). Whether to send a Delete or Undo at all is
ShuttlePub's decision; nothing here obliges it, and after an operator disconnects a client (Hydra client
removed) no refresh is possible and the remaining access token (about one hour) is the limit.

**3.3 Authorization state is read, not rebuilt (Q16b, Q16c).** The state comes from an asynchronous projection,
plus the events after the projection's applied revision, compared with the stream head in one snapshot. If the
state cannot be established (a gap, a disagreement), the request fails closed: 503 `signing_unavailable` with
`Retry-After` and no signature at all (Q26-6). This differs from a state that was established as inactive, which
is 403 (3.2). The common reader and its revision-integrity guarantees are a prerequisite unit, not part of this
contract's fixtures.

**3.4 Link identity across transfers (Q22).** A link id never changes, so past object URLs stay valid. The client
id and the verified origin are stored with the link when it is created (2.3) and are the values used on every
request (3.1) and for the Delete/Undo exception (3.2), also after the client has been removed. The stored origin is
also the relay destination and the upstream of the object proxy.

A transfer of a ShuttlePub client from an old origin to a new origin is decided as follows.

- **Self-request.** ShuttlePub applies with its own client credentials. Emumet verifies that the old domain and
  the new domain both publish, at their well-known locations, their consent to the transfer (client id, old and new
  origin, a nonce). The old domain's consent is mandatory; following an HTTP redirect alone is not accepted.
- **Grace period.** A grace period (24 hours as an example, provisional) separates the request from the change.
  During it Emumet notifies the affected users and the operator of Emumet and accepts a cancellation.
- **Change.** After the grace period the origin of every link of that client is rewritten in one operation and
  recorded in the audit log. Link ids do not change. The `metadata.origin` of the Hydra client is brought to the
  new origin as well (how is decided at implementation time).
- **Operator migration.** For cases where no automatic proof is possible (for example a lost domain) an operator
  can migrate a client's origin in bulk as an administrative operation, with the safeguards of the key operations
  of K2 (reason, audit, confirmation token, notification to admins). The operator may use it also while the
  self-request route is available.

Not decided, and no API or schema is defined by this contract: the request path and the format of the well-known
documents (including whether they are signed), the grace period value, the notification channel, which unit owns
the request and the bulk migration, the handling of deliveries during a transfer, and the procedure that
synchronises Hydra.

## 4. Request representation, limits and body bytes

**4.1 Body bytes (Q13b).** `body` holds the Activity as a JSON text carried as a JSON string. Emumet decodes the
outer JSON string once and encodes the result as UTF-8. These bytes ("body bytes") are what is measured, parsed
as the Activity, hashed for `Digest` and delivered. They are never produced by serialising a parsed value again.
Consequences: two outer spellings (different JSON escapes, member order, whitespace) that decode to the same text
give the same `Digest` and signature; two inner texts that are equal as JSON but differ in member order,
whitespace or character escapes give different `Digest` values. A body that cannot be encoded (a lone surrogate
escape such as `\ud800`) is answered with HTTP 400 `invalid_request` (Q28); no replacement character is ever
substituted and no code of its own exists for this case.

**4.2 Structure.** The outer JSON object requires `body` (a string) and `inboxes` (a non-empty array of strings);
`scheme`, if present, is a string. A violation is 400 `invalid_request` (not JSON, member missing or of the wrong
type, empty `inboxes`). The body bytes must be a JSON object. Body bytes that are not JSON, or that are JSON but
not an object (an array, string, number, `true`, `false` or `null`), are 400 `invalid_request` as well (Q27), as
is a body that cannot be encoded as UTF-8 (4.1). 422 `activity_invalid` is used only for a JSON object that was
read and violates section 5.

The outer object may carry members that this contract does not define: they are ignored (Q46). The exceptions are
`link_id` and `profile_actor`, the names of the identifiers that a request never carries (2.1, Q26-1): a request
with a member of either name, whatever its value, is 400 `invalid_request`. Only the top-level members of the outer
object are looked at. In the body bytes, an object that has the same member name twice, at any depth, cannot be
read uniquely: 400 `invalid_request` (Q42). Names are compared after JSON escapes are decoded (`"id"` and
`"\u0069d"` are the same name). The same name in different objects is not a duplicate.

**4.3 Compression and limits (Q13b, Q26-12).** `Content-Encoding: gzip` is optional. Two limits apply and an
amount equal to the limit is accepted while one byte more is refused:

- the body bytes are at most 1,048,576 bytes (the size Emumet itself accepts for an inbound Activity): 413
  `body_too_large`;
- the outer request is at most 8,388,608 bytes. For a gzip request this applies to the received stream and,
  separately, to the expanded request: 413 `request_too_large`.

Both limits count bytes, not characters. Three further cases make the request unreadable and are 400
`invalid_request` (Q41), with no code of their own: a `Content-Encoding` other than `gzip`; a corrupt gzip
stream (truncated, wrong CRC-32 or not gzip data at all); a `Content-Type` other than `application/json`. A gzip
request that expands beyond the limit stays 413 `request_too_large`. The outer request can be larger than the body bytes because the outer string may be escaped
(`\uXXXX`) and may carry insignificant JSON whitespace.

**4.4 Scheme (Q12, Q12b).** `scheme` applies to the whole request and may be omitted (default
`cavage-rsa-sha256`). The only supported value is `cavage-rsa-sha256`. Any other string makes every destination
fail with `scheme_not_supported` (7.2); the sender may repeat the request without `scheme`. The contract is
designed so that further schemes (for example RFC 9421, which needs its own digest and signature-input
handling) can be added by Emumet alone: ShuttlePub treats `headers` as opaque and does not give `scheme` or
`key_id` a meaning.

**4.5 Batch (Q16, Q26-5).** At most the configured number of inboxes (provisionally 20) per request: more is 422
`too_many_inboxes` and the sender splits the request. The limit is a server setting and is not written into any
schema. Two identical strings in `inboxes` are 422 `duplicate_inbox` for the whole request (a duplicate is a
sender bug and would cause double delivery). Duplicates are judged on the exact strings: spellings that would
become equal after normalisation are not merged, and inboxes that differ only by a non-empty query are
different. The results answer in the input order (6.4).

## 5. Activities and identifiers

**5.1 Types (Q13).** Create, Update, Delete, Like, EmojiReact, Announce and Undo. Any other `type` is 422
`type_not_allowed`. A quote post is a Create of a Note that carries quote properties. Content is not reviewed:
text, addressing, `inReplyTo` and other properties are not checked.

**5.2 Minimum shape (Q26-8).** All Activities need string members `type`, `id` and `actor`. A violation of one
of the following is 422 `activity_invalid`.

| Type | Requirement |
|---|---|
| Create, Update | `object` is `{type: "Note", id, attributedTo}` with `id` in the namespace (5.4) and `attributedTo` equal to `actor`. Only Note is accepted for now. |
| quote | Any number of `quote`, `quoteUrl`, `quoteUri`, `_misskey_quote` on the Note; each is an absolute HTTPS URL. Which one is used is the sender's choice. The Note (the `object` of a Create or Update) is the only place where these properties are inspected (Q32); the same names on the Activity itself are not inspected and pass like any other property. |
| Like, Announce | `object` is a URL. |
| EmojiReact | `object` is a URL and the Activity has a non-empty string `content`. |
| Delete | `object` is an id, or `{type: "Tombstone", id}`; that id is the deletion marker target. |
| Undo | `object` is an id, or the original Activity with an `id` in the namespace, the same `actor` and an allowed `type`. |

Approval-based quoting (FEP-044f: QuoteRequest, Accept/Reject, deletion of a QuoteAuthorization) is not among the
seven types and is out of scope; it is a separate candidate unit.

**5.3 Namespace and identifiers (Q13, Q26-8, Q26-9, Q26-10, Q35).** `actor` MUST equal `ext.profile_actor`. The
Activity `id` MUST be `https://{emumet-origin}/objects/{link_id}/{local-id}` where `link_id` equals
`ext.link_id`. The namespace of a link is the prefix `https://{emumet-origin}/objects/{link_id}/`. `local-id` is a
single segment and its raw text, before any decoding, MUST match `[A-Za-z0-9._~-]+` (case sensitive); `.` and
`..` are not allowed; empty, `/`, `\` (U+005C), `%` (including a percent-encoded unreserved character) and any
non-ASCII character are refused. No URL library may normalise or decode the text first.

The same rule applies to every other id that this contract reads (Q35): the `object.id` of a Create or Update, the
target of a Delete (an id, or the `id` of a Tombstone) and the `id` of the original Activity of an Undo (an id, or an
embedded Activity) MUST each be exactly `https://{emumet-origin}/objects/{link_id}/{local-id}` with a `local-id` as
above. A violation is 422 `activity_invalid`. ShuttlePub builds the ids of Notes and the like as one segment as
well.

**5.4 Namespace membership of referenced ids (Q26-9, Q35).** Membership in the namespace of a link is decided by a plain
string prefix match on the raw text of the id against `https://{emumet-origin}/objects/{link_id}/`. Nothing is
decoded, resolved or normalised, so `%2F`, `%2e%2e`, a backslash or a dot-segment never change the answer: an id
that does not start with the prefix is outside the namespace, and an id that does but whose rest is not a
`local-id` (5.3) is refused for that reason. Both are 422 `activity_invalid`, whatever the state of the link.

## 6. Destinations, signing and results

**6.1 Inbox syntax (Q14, Q26-11).** Emumet checks syntax and policy only; it performs no DNS or other I/O (SSRF
protection at connection time is ShuttlePub's job). An inbox string is accepted only if all of the following
hold; each violation is a destination-level `inbox_invalid` and nothing is signed for it.

- The scheme is `https`. There is no userinfo and no fragment.
- The host is lower case, in IDNA ASCII (punycode) form, has no trailing dot (it is not removed silently), and is
  not an IP literal or `localhost`.
- The default port is omitted: an explicit `:443` is refused. Another port is kept and is a decimal number from 1 to
  65535 written without a leading zero (Q45): `:0`, a number above 65535, a leading zero (`:08443`, `:0443`) and an
  empty port (a lone `:`) are refused.
- The inbox string is at most 2,048 bytes in UTF-8 (Q44); 2,049 bytes or more is refused.
- The path is non-empty and has no dot-segment (`.` or `..`).
- A query, if present, is non-empty; a lone `?` is refused. A non-empty query is kept exactly as sent: no
  reordering and no re-encoding.
- Emumet's own host is allowed (delivery to local followers).

The host and request target are taken from the string as written: `Host` is the host plus `:port` for a
non-default port, and the request target is the path followed by `?query` when a query exists.

**6.2 Domain block (Q14).** An inbox whose host is blocked by the Profile is `inbox_not_allowed` for Create,
Update, Like, EmojiReact and Announce (the destination is not signed and the sender stops sending there, not
counting it as a failure). Delete and Undo are signed regardless, as clean-up. A host is blocked when it
equals a blocked domain or ends with a dot followed by that domain, so subdomains are covered (Q39); a host that
merely ends with the same letters (`notexample.com` for `example.com`) is another domain and is not blocked. The port
is not part of the host.

**6.3 Signing (Q12, Q12b, Q26-2, Q26-15).** For scheme `cavage-rsa-sha256` Emumet signs, for each destination,
the POST that ShuttlePub will make to the inbox (not the call to this API). `digest` is
`SHA-256=` followed by the standard base64 of the SHA-256 of the body bytes. The signing string is these four
lines in UTF-8, joined by one LF, with no trailing LF:

```text
(request-target): post <path-and-optional-?query>
host: <host[:non-default-port]>
date: <IMF-fixdate>
digest: SHA-256=<base64>
```

The signature is RSASSA-PKCS1-v1_5 with SHA-256 over that string using the Profile's RSA-3072 key, encoded in
standard base64. The `Signature` header is
`keyId="<key_id>",algorithm="rsa-sha256",headers="(request-target) host date digest",signature="<base64>"`.
`Date` is the Emumet time at signing, separately for each destination. Emumet's clock is kept in sync (NTP) as an
operational requirement.

**6.4 Results (Q12b, Q26-2, Q26-3, Q26-5, Q26-17).** `results.length` equals `inboxes.length` and
`results[i].inbox` is the input string `inboxes[i]` unchanged, whether destinations succeed or fail. A result is
either a signed result or `{inbox, problem}`.

A signed result has:

- `inbox`, `scheme` (`cavage-rsa-sha256`), `key_id` (the identifier of the active key row that signed; never a
  fixed `#main-key`), and `valid_until`;
- `valid_until`: the `Date` time plus 60 seconds, written in UTC as RFC 3339 with whole seconds and always
  with the suffix `Z`, never `+00:00` (for example `2026-12-01T00:01:00Z`, Q29). A receiver MUST read both `Z`
  and `+00:00` as the same instant; tests of Emumet's output compare the string exactly;
- `headers`: a JSON object from header names to strings, with exactly the names `Content-Type` (value `application/activity+json`,
  no parameter), `Date`, `Digest` and `Signature`, always spelled so (Q37). `Host` is not returned: the HTTP client derives it from the
  inbox URL, which yields the signed value. A receiver compares header names case-insensitively;
  tests of Emumet's output compare the four names exactly.

**6.5 Sender duties.** ShuttlePub POSTs the body bytes to the `inbox` string exactly as returned, with the
returned `headers` added without interpretation or change. It does not store a returned signature for use in
another attempt: each attempt, including a retry or a redelivery, asks for new headers. If the time at which it
starts sending is not earlier than `valid_until` (now >= `valid_until`), it discards the signature and asks again.
`valid_until` is the deadline for starting to send; it is not the verification window of the receiving server
(which that server decides), and it is unrelated to the JWT `exp`. A signature obtained before a key is revoked is
not recalled; it expires by itself.

## 7. Problems and sender actions

Failures use RFC 9457. A request-level failure is an HTTP error response with media type
`application/problem+json`. A destination-level failure is an element `{inbox, problem}` of `results` inside an
HTTP 200 answer, even when every destination fails. The `problem` has `type`, `title`, `status`, `detail` and the
extension member `code`; `status` equals the HTTP status of a request-level problem and is the stated status for a
destination problem. Emumet always sends `title` and `detail` (Q36); their text is not a constant and `detail` never carries anything
that must stay secret. A receiver works without them and never branches on their content: what it does follows from
`status` and `code` only. Receivers MUST accept additional members.

`type` is the URI `https://github.com/ShuttlePub/host/blob/main/intents/shuttlepub/contracts/emumet-signing-api/spec.md#problem-<code>`
(Q26-4) for both layers (7.5 provides the anchors); a client never fetches it in normal operation.

### 7.1 Request-level problems

The answer carries no `results` and no signature. `Retry-After` is a server duty for every 429 and 503; 401
carries `WWW-Authenticate: Bearer error="invalid_token"`. The value of `Retry-After` is a decimal integer of at least 1, in
seconds (Q38); an HTTP-date is not used.

| Status | Code | Condition | Sender action |
|---|---|---|---|
| 400 | `invalid_request` | Not JSON, member missing or mistyped, `inboxes` empty, `link_id` or `profile_actor` present (4.2); body bytes not JSON or not a JSON object, or with a duplicate member name (4.2); body that cannot be encoded as UTF-8 (4.1); unsupported `Content-Encoding`, corrupt gzip or `Content-Type` other than `application/json` (4.3). | Abort. |
| 401 | `invalid_token` | Token missing, expired, bad signature, `iss` or `aud` mismatch; a verified token whose `scp` is not an array of strings or whose `ext` lacks a string `link_id`, `profile_actor` or `grant_id` (2.4); a verified token whose `ext.grant_id` differs from the link's stored `grant_id` because a later consent replaced it (3.1 step 2, 2.5), for every type. | Refresh the token and retry once; if 401 again, abort. A token pair of a replaced consent never becomes valid again; the sender uses the pair that the later consent issued. |
| 403 | `insufficient_scope` | No exact `emumet:sign` in `scp`. | Abort. |
| 403 | `origin_mismatch` | The JWT `client_id` differs from the stored one (a setup problem). | Abort. |
| 403 | `link_inactive` | A normal post on an unlinked or invalidated link, or on a link without the `sign` permission (3.1 step 4); any type, Delete and Undo included, when no link row exists (3.1 step 2, 3.2). | Abort the job for that link and require a new consent. |
| 403 | `profile_unavailable` | A normal post while the Profile or owner is suspended or banned; no detail revealed. | Abort the job (it is not delivered after the suspension ends). |
| 413 | `body_too_large` | Body bytes exceed 1,048,576 bytes. | Abort. |
| 413 | `request_too_large` | The outer request exceeds 8,388,608 bytes as received or after expansion. | Abort. |
| 422 | `activity_invalid` | Actor mismatch, id outside the namespace, bad local-id (also in `object.id`, a Delete target and an Undo original, 5.3), shape violation, target outside the namespace. | Abort. |
| 422 | `type_not_allowed` | Type outside the seven. | Abort. |
| 422 | `too_many_inboxes` | More inboxes than the limit. | Abort and send again split into smaller requests. |
| 422 | `duplicate_inbox` | An identical inbox string appears twice. | Abort (sender bug). |
| 429 | `rate_limited` | A bucket lacks capacity (8.1). | Retry, with `Retry-After` as the lower bound and one hour as the upper bound. |
| 503 | `signing_unavailable` | Keys locked, key rotation in progress, database failure, ledger or marker write failure, authorization state not established, stored origin unusable. | Retry; use `Retry-After` as a lower bound when present. |

A body that cannot be encoded as UTF-8 (4.1) is the `invalid_request` of the first row (Q28); it has no code of its own.

Other statuses (500, 502, 504, timeouts) carry no invented code: retry.

### 7.2 Destination-level problems

All four sit inside HTTP 200; `problem.status` is the status stated here.

| Status | Code | Condition | Sender action |
|---|---|---|---|
| 422 | `inbox_invalid` | The inbox violates 6.1. | Abort that destination and record a format error (a sender defect). |
| 403 | `inbox_not_allowed` | The Profile blocks the host (6.2). | Abort that destination; not counted as a failure. |
| 422 | `scheme_not_supported` | The requested `scheme` is not supported. | Abort that destination; the request may be sent again without `scheme`. |
| 503 | `signing_unavailable` | The scheme is supported but no active key exists or the key cannot be decrypted. | Retry that destination. |

The outer status never changes because of a destination problem: it stays 200 and `signing_unavailable` here does
not become an outer 503. The same code `signing_unavailable` exists on both layers with different meaning.

### 7.3 Receiver rules

An unknown `code` is handled by its status class (Q15): 4xx abort, 5xx retry. A response that is not a problem document
(500, 502, 504, a timeout) is retried without inventing a code. An unknown code with status 401 is handled as
`invalid_token` (refresh the token, retry once, abort on a second 401) and one with status 429 as `rate_limited`
(retry, with `Retry-After` as the lower bound and one hour as the upper bound) (Q40), so that a code added later
still reaches an old receiver correctly (1.3).

### 7.4 Retry schedule (D30)

Retries start after 30 seconds, double each time up to a cap of 1 hour, carry jitter, and stop after 72 hours.
For 429, `Retry-After` replaces any shorter computed wait and the wait never exceeds 1 hour. For 503, a present
`Retry-After` is a lower bound.

### 7.5 Problem types

Each code has one anchor so that its `type` URI resolves to this text.

<a id="problem-invalid_request"></a>**invalid_request** - the request is malformed (4.2).

<a id="problem-invalid_token"></a>**invalid_token** - the access token is not valid (2.4), or its consent has been replaced by a later one (3.1 step 2, 2.5).

<a id="problem-insufficient_scope"></a>**insufficient_scope** - the token lacks `emumet:sign`.

<a id="problem-origin_mismatch"></a>**origin_mismatch** - the client is not the one stored with the link (3.1).

<a id="problem-link_inactive"></a>**link_inactive** - the link cannot sign. For normal posts: the link is unlinked, invalidated or has no `sign` permission (3.1 step 4, 3.2). For every type, Delete and Undo included: no link row exists (3.1 step 2, 3.2).

<a id="problem-profile_unavailable"></a>**profile_unavailable** - the Profile or its owner cannot sign now (3.2).

<a id="problem-body_too_large"></a>**body_too_large** - the body bytes exceed the limit (4.3).

<a id="problem-request_too_large"></a>**request_too_large** - the outer request exceeds the limit (4.3).

<a id="problem-activity_invalid"></a>**activity_invalid** - the Activity violates section 5.

<a id="problem-type_not_allowed"></a>**type_not_allowed** - the Activity type is not allowed (5.1).

<a id="problem-too_many_inboxes"></a>**too_many_inboxes** - more inboxes than the limit (4.5).

<a id="problem-duplicate_inbox"></a>**duplicate_inbox** - an inbox appears twice (4.5).

<a id="problem-rate_limited"></a>**rate_limited** - not enough capacity (8.1).

<a id="problem-signing_unavailable"></a>**signing_unavailable** - signing cannot be done now; as a request-level problem (7.1) retry the request, as a destination-level problem (7.2) retry that destination.

<a id="problem-inbox_invalid"></a>**inbox_invalid** - the inbox violates 6.1.

<a id="problem-inbox_not_allowed"></a>**inbox_not_allowed** - the inbox host is blocked by the Profile (6.2).

<a id="problem-scheme_not_supported"></a>**scheme_not_supported** - the scheme is not supported (4.4).

## 8. Admission, ledger, audit and keys

**8.1 Shared buckets (Q17, Q26-13).** Each signature (one destination) is one unit, counted in two PostgreSQL
token buckets that all instances share: one per link and one global. A request that passed authentication and
all request-level checks consumes `inboxes.length` units from both buckets in one update (one database update
per request); destinations that end in a problem are not refunded, and neither are the units of a request that is later answered
with 503 `signing_unavailable` because the ledger write (8.2) or the marker write (8.3) failed (Q31): a consumed
bucket is not returned, and time restores it. If either bucket is short, nothing is taken
from either one, the whole request is 429 `rate_limited`, nothing is signed, and `Retry-After` is
`max(1, ceil(seconds until the missing tokens exist))` as a decimal integer (0.2 s gives `1`, 1.2 s gives `2`).
When both buckets are short, `Retry-After` is the longer of the two waits, so that waiting once makes both sufficient. Delete and Undo are limited too.

**8.2 Ledger (Q18, Q20, Q21, Q26-13).** For every Activity that has at least one signed destination, one row is
written synchronously and idempotently (upsert): `activity_id`, `type`, `link_id`, `profile_id`, SHA-256 of the
body bytes, time of first signature and the cumulative count of signed destinations. No body is stored. A request
whose destinations are all problems creates no row. A repeated request for the same Activity adds only its new
successes to the one existing row. A failed ledger write makes the request 503 `signing_unavailable` and nothing
is returned. Retention is provisionally 90 days; a row referenced by an open report is kept until the report is
closed; deleting the account or the post does not remove it inside the period (stated in the privacy notice).

**8.3 Deletion marker (Q13, Q18, Q21).** A Delete leaves a marker `{object_id, profile_id, link_id, deleted_at}`, kept without expiry and written idempotently (a repeated Delete is not an error). Three rules apply.

- The marker is written synchronously, and the signatures are computed only after that write (Q18).
- If the write fails, the whole request is 503 `signing_unavailable` and no signature is returned (Q15).
- If no destination of the Delete ends signed, this request leaves no marker and no ledger change; existing records are not deleted (Q21, Q26-13). The buckets stay charged (8.1).

Undo writes no marker.

The buckets of a Delete whose marker write fails stay consumed as well (8.1, Q31).

**8.4 Audit (Q18).** Aggregates per link, hour and type (counts of signatures and requests, and of rejections by
code) are collected in process and written every few seconds on a best-effort basis (a crash may lose the last
seconds); signing itself does not wait for them. For security-relevant refusals (`origin_mismatch`,
`insufficient_scope`, `link_inactive`, `profile_unavailable`, actor mismatch in `activity_invalid`) a bounded
event row without body is kept per link (time, link, code, internal reason). `invalid_token` and 429 are only
counted. Aggregates and event rows are kept 30 days (fixed, aligned with D64; unlike the ledger retention of 8.2) and contain no body, Activity id or digest. Logs contain no
token and no body.

**8.5 Keys (Q19, K2 Q1-Q13).** Key management belongs to K2. The signing API only relies on this: for each
request the active key row for `(owner, scheme)` is read from the database and its `key_id` is returned; there is
at most one active key per owner and scheme; retired and revoked keys are not used for new signatures; the
decrypted key is cached (bounded, TTL provisionally 15 minutes) and the key derivation runs outside the signing
path; a missing active key or an undecryptable row is a destination `signing_unavailable` and the undecryptable
case is recorded internally and warned to admins but is never regenerated automatically; a key rotation locks
signing and answers 503 with `Retry-After`; a revocation may complete while a signing that has already started finishes, and that signature stays usable until its `valid_until` (6.5). The race itself is tested by the signing service (Q20 item 13), not by these fixtures. Missing keys of a Profile are repaired by K2 at start-up and by
periodic checks. Profile keys are RSA-3072; RSA operations use a non-FIPS aws-lc-rs (1.18.1 or later).

## 9. Constants and provisional values

| Value | Setting | Status |
|---|---|---|
| Inner body limit | 1,048,576 bytes | fixed |
| Outer request limit | 8,388,608 bytes (received stream and expanded) | fixed |
| Inbox URL length | 2,048 bytes in UTF-8 | fixed |
| Inbox port | 1 to 65535 without a leading zero (not 443) | fixed |
| Signature validity (`valid_until` - `Date`) | 60 seconds | fixed |
| Retry schedule | 30 s initial, factor 2, cap 1 h, jitter, give up after 72 h | fixed (D30) |
| Batch limit | 20 inboxes | provisional; set by load test |
| Link bucket | 100 signatures/s sustained, burst 1,000 signatures | provisional |
| Global bucket | 1,000 signatures/s per core | provisional |
| Key cache TTL | 15 minutes | provisional |
| Ledger retention | 90 days | provisional |
| Aggregate and event retention | 30 days | fixed (aligned with D64) |
| Transfer grace period | 24 hours | example |
| Deprecation periods after declaration | at least 1 month each | provisional |

The shared bucket row serialises roughly 1,200 to 2,000 transactions per second; this is an estimate from the
measured lock hold time (0.5 to 0.8 ms), not a measured signing capacity. It is revisited with load tests, the
429 rate and lock waits; nothing is done now. The service level target is a p99 of 100 ms and an error rate below
0.1% per request with at most the batch limit of inboxes, measured on the server from receipt to the end of the
response. The denominator is processed signing requests; the numerator is 5xx answers and requests with a
destination-level `signing_unavailable`; 4xx and 429 are not counted.

## 10. Verification scope and deferred work

This contract is verified by its fixtures: the structure of requests and results, error classification, limits,
signing-string construction and stored signatures. The fixtures check consistency against inputs and fixed
vectors; they do not prove the behaviour of any service or database. They do not replace: unit tests of the
signing service with test tokens, the consent flow E2E with a real authorization server, conformance of the
ShuttlePub mock against these fixtures, load tests that fix the provisional values, the pre-release federation
QA, or the revision-integrity and K2 units on which the signing service depends. A test token that passes in a
unit test is not evidence of a successful consent flow.

## 11. Open items

There are no open items. Every item that the interview record once left undecided has been decided and folded into
the sections above; their numbers (O-01 to O-15) are not reused. The fixtures give each decision a fixed expectation,
and a future undecided point is listed here again and MUST NOT be guessed or given a value in the fixtures before it
is decided.
