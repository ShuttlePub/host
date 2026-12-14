# emumet-signing-api fixtures

Test input and consistency checks for [`../spec.md`](../spec.md). The specification is the only normative text;
these files are evidence for it. They check that requests, results, error classification, limits and signing
vectors agree with the specification and with each other. They do not run a signing service, a database or an
authorization server, so a pass here does not prove the behaviour of an implementation (spec section 10).

`spec.md` and this directory form the unit that a child repository copies unchanged. Keep `spec.md` next to
`fixtures/`; nothing in here refers to files outside the unit.

## Run

```sh
fixtures/tools/run.sh                # pinned toolchain through nix shell, or the tools found on PATH
fixtures/tools/run.sh --mutations    # additionally prove that changed fixtures are detected
fixtures/tools/run.sh --only vectors # one group (see `node verify.mjs --list`)
```

`run.sh` uses `nix shell` with nixpkgs revision `619c39f6eac5d1ed6b8f073a9414baf7034b2356` (openssl,
check-jsonschema, nodejs_24, cargo, rustc, gcc) when `nix` exists. `run-nonix.sh` needs the same tools on `PATH`
and prints `MISSING: <tool>` with exit status 2 when one is absent; no check is skipped silently. The first run
needs the network (Nix packages, crates.io); later runs only need what is cached. The Rust helper
`tools/aws-lc-check` (non-FIPS aws-lc-rs, pinned in `Cargo.lock`) is built in a temporary copy, so no `target/`
directory appears here; set `FIXTURE_BUILD_CACHE=<dir>` to keep the build between runs.

Two modes, chosen automatically:

- **standalone**: only `spec.md` and `fixtures/` exist. Everything in this README is checked.
- **host acceptance**: the unit sits in the host repository with its `README.md` and the interview record; the
  mapping from every recorded decision to a section and a fixture is checked as well.

Verification never rewrites a stored file. Keys made while it runs live in a private temporary directory that is
removed on every exit path.

## Layout

| Path | Content |
|---|---|
| `schemas/` | JSON Schema 2020-12 with local `$ref` only. `request.schema.json` checks the structure of the outer request, `activity.schema.json` the minimal shape of the decoded Activity (a separate stage), `response.schema.json` the HTTP 200 body, `problem.schema.json` a whole-request problem, `case.schema.json` the test container below. The request schema does not classify errors: no scheme enum, inbox format, uniqueness, count or byte limit; response and problem schemas stay open. |
| `cases/` | Test cases, one JSON file per topic: `wire`, `activities`, `authorization`, `accounting`, `problems`, `contract`; `presets.json` holds the named starting states. |
| `vectors/` | `signature-vectors.json` (signed headers) and `body-bytes.json` (Digest of exact bytes). |
| `keys/` | Public keys (SPKI PEM) of the signature vectors. Nothing else. |
| `jwt/` | Test access tokens, their public JWKS and the verdict of each. A different key pair from the Profile keys. |
| `tools/` | `run.sh`, `run-nonix.sh`, `verify.mjs`, `lib.mjs`, `mutation-check.mjs`, issue-time tools, `aws-lc-check/`. |

## Case format

```
{ "cases": [ { id, sources[], title, checks[], preconditions, request, expect } ] }
```

- `id`: unique, letters and digits separated by hyphens. `sources`: decision ids the case answers (provenance only).
- `checks`: which checks run on the case (below). `host_only`: only meaningful in host acceptance mode.
- `preconditions`: `{preset, override}`; the named preset in `presets.json` is deep-merged with `override`
  (objects merge, arrays and scalars are replaced). It states what the service is assumed to know: clock, link
  row (`exists: false` means that no row exists for the token's link; state, `permissions` (`sign`, `receive`, `receive_private`, `collection`), the stored `grant_id` and `grant_switched_at`, stored client id and origin), Profile and owner state, key rows, buckets, ledger, injected faults,
  the configured batch limit and byte limits, blocked domains. These are test inputs, not wire values. The
  batch limit 20 and the byte limits are therefore configuration of the test, not constants of any schema.
- `request`: `http` (`authorization` is `none` or `token:<name from jwt/tokens.json>`; a case may set `content_type`, `content_encoding` (`gzip`, `deflate` or `br`; the body is encoded for real) and `gzip_corruption` (`truncated`, `bad-crc` or `not-gzip`) to test spec 4.3), then one of `outer`
  (JSON; a member `{"$activity": {...}}` becomes the JSON text of that Activity, `{"$generate": {count,
  template}}` becomes a list of strings), `outer_text` (the exact raw outer text) or `recipe` (a large input).
  Other forms: `dispatch`, `schedule`, `operation`, `trigger_case`, `issue`. Test-only members are never sent
  over the wire.
- `expect`: what must come out. Only the members that are written are checked; anything not written is not
  checked (for example a case without `effects` makes no statement about buckets).

`expect` members: `http` (`status`, `status_class`, `headers`, `content_type`); `problem` (`code`, and for
Activity errors `violation`, a harness label); `results[]` (`outcome` `signed` or `problem`, optional `inbox`,
`scheme`, `key_id`, `host`, `request_target`, `vector`, `problem`); `signatures_returned`; `effects`
(`link_bucket_delta`, `global_bucket_delta`, `ledger {row, signed_destinations_after}`, `delete_marker` (`written` or `none`),
`retry_after`); `measure` (size relations `limit`, `limit+1`, `below`); `sender.action`; `body` (a complete
problem example); `dispatch`; `valid_until`; `delays_s`.

A `Retry-After` value of `"positive-integer"` means: the header must be there and hold a decimal integer of at least 1 (spec 7.1, Q38); the value itself is not fixed. A literal value must be such an integer.
The spec has no open item (section 11), so no case states only a status class: every refusal expects its status and code.

### Checks

| Check | What it does |
|---|---|
| `api` | Runs independent slices on the case input: outer structure, token, Activity, batch, sizes, link and Profile state, stored client, injected faults, buckets, and per destination: inbox syntax and domain block, scheme, key choice. Each slice may predict one error. At most one request-level slice may predict an error (one violation per case) and the expectation must agree with it, including the status, the required `WWW-Authenticate` and `Retry-After`. It also checks result order, the echoed inbox and vector references. Bucket and ledger arithmetic is in `accounting`. A body that is not JSON, not an object, or not encodable as UTF-8 predicts 400 `invalid_request`; a JSON object that violates the Activity shape predicts 422. This is a consistency check of the fixtures, not a reference implementation of the service. |
| `accounting` | Bucket deltas (also for a request that fails with 503 after the ledger or marker write failed: the buckets stay consumed, Q31), `Retry-After` rounding `max(1, ceil(seconds))`, ledger row created, updated or not written, deletion marker for Delete only. |
| `dispatch` | `valid_until` = Date + 60 s: Emumet's own value (`expect.valid_until`) is compared as a string and must end in `Z` (Q29); each spelling in `request.dispatch.received_valid_until` (`Z` and `+00:00`) must read as the same instant; `request.dispatch.received_headers` (names in other letter case) must be found case-insensitively while `expect.header_names` is exactly `Content-Type`, `Date`, `Digest`, `Signature` (Q37); every dispatch case must state `expect.valid_until`; start of sending at or after it means ask again. |
| `sender` | The sender action implied by status, code and layer, including unknown codes (also 401 and 429, Q40) and timeouts. `response.problem` gives a problem object; `without_title_detail` asserts that it has neither title nor detail (Q36). |
| `schedule` | Retry delays: 30 s, doubling, 1 h cap, `Retry-After` as lower bound. |
| `problem-body` | Complete problem examples against the schemas, the type URI with its anchor, the status table, and that the named trigger case really produces that code. |
| `contract` | Index entries for document-level checks (anchors, copy unit, vectors, secrets, schemas, versions). |

## Recipes for large inputs

Nothing large is stored. The verifier builds the bytes, measures their real length and compares it with
`expect.measure`.

- `recipe.kind = "padded"`: a Create of a Note with `inner_bytes` UTF-8 bytes of body text (`fill: "mixed"` uses
  3-byte characters plus ASCII so characters and bytes differ). `outer_bytes` pads the outer JSON with trailing
  spaces (insignificant JSON whitespace) to an exact length.
- `gzip: {mode: "run"}`: gzip written by the tool itself, independent of any compressor: one stored deflate
  block with the JSON, then one fixed-Huffman block that repeats the pad byte with matches of length 258 and
  distance 1. A request of 8 MiB expands from about 50 KB, so only the *expanded* size reaches the limit.
- `gzip: {mode: "stored", received_bytes: N}`: only stored blocks, so the stream is 18 + n + 5 x ceil(n / 65535)
  bytes for n expanded bytes. The tool chooses n so that the *received* stream is exactly N while the expanded
  request stays smaller than the limit. Every gzip stream is gunzipped again and compared with its source.

## Vectors, keys and tokens

`vectors/signature-vectors.json`: each entry has hand-written `input` (inbox, Date, key id, outer request
spellings that decode to the same bytes) and generated `expected` (Digest, Host, request target, signing string,
signature, `valid_until`, the complete result object). The verifier re-derives bytes, Digest, Host, request target
and the four-line signing string from the input and compares; the stored signature is verified against the SPKI
key with OpenSSL and with aws-lc-rs. The expected signing string is never the thing that is verified. Then
eleven mutations of the signing string (body byte, target, query order, Host port, Date, CRLF, trailing LF, upper
case method, digest label and encoding, header order) and one signature byte flip must be rejected by both.
A second test creates a fresh RSA-3072 key in a temporary directory, signs with OpenSSL and with aws-lc-rs,
requires identical bytes and cross-verification, and deletes the key. Private keys are never stored; the
tools in `tools/` that issue material (`make-vectors.mjs`, `make-jwts.mjs`) keep keys in memory or in a private
temporary directory and never overwrite existing signed entries.

`jwt/tokens.json`: RS256 tokens made with a test key (RS256 is a test choice, not a contract requirement). Valid
tokens expire in 2100 and the expired one in 2000, so the verdict is the same with the fixed clock and with the
real clock. Each entry repeats the decoded header and claims; the verifier checks that they match the token. The
negative tokens differ from the valid one in one claim only, apart from the bad-signature token (one signature
byte) and the unknown-key token. Five tokens (`ext-missing`, `ext-link-id-not-string`, `scp-string`, `scp-mixed-types`, `ext-grant-id-missing`) carry malformed claims; their verdict is `invalid_token`, like any unusable token (spec 2.4, Q43); their `reason` names the defect. Every token carries `ext.grant_id` (the consent that issued it; the base link row stores the same value). Two valid tokens carry a replaced grant: `grant-superseded` and `grant-superseded-refreshed`, the latter issued after the grant switch by refreshing the replaced pair. Their verdict here is `valid` because only the token is judged; the link row decides (spec 3.1 step 2, cases `state-superseded-grant-*`). Neither this key nor the Profile keys belong in any production trust setting.

## Adding to the fixtures

- A case: add it to a file under `cases/`, one violation per negative case, with the decision ids in `sources`.
- A signature vector: add the hand-written `input`, then run `node tools/make-vectors.mjs --key-name <new name>
  --aws-lc-check <built helper>`. It signs only entries without a signature, with a new key, and requires the two
  implementations to agree. Existing entries are never re-signed.
- A token: add it to `make-jwts.mjs` and re-issue the whole set (the tool refuses to run while `jwks.json`
  exists; remove the old files deliberately).
- Where the specification does not decide something, do not invent an expectation: list it in section 11 of
  `spec.md` and make the case omit the member or compare in a way that fits every answer.
