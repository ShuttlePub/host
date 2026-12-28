## Goal

Close two paths that expose raw test output in public logs from Emumet's private Key lifecycle CI job.

## Why This Slice Exists Now

The host backlog records these two small, identified disclosure paths. Fixing only these paths avoids widening the work into the other CI/logging concerns listed separately in that backlog.

## Current Observed State

At Emumet main `83bb4781f16f2e89f799d7ebc9cd81af322ae96c`, Key conformance 5b prints up to 40 lines from `result.log` on failure, and the HTTP assertion in `server/tests/key_ops_multiprocess.rs` includes the test server's full `self.logs()` output in its failure message.

## Accepted Baseline You May Assume

- Emumet main `83bb4781f16f2e89f799d7ebc9cd81af322ae96c`.
- Host backlog `intents/emumet/packets/backlog.md:541-545` at host commit `d3e76b5`.
- Investigation run `run-01maxjfadbm38h8ntqd4shmvm8`.

## Target Repo / Path / Part

Repository: `ShuttlePub/Emumet`

- Target paths: `.github/workflows/key-lifecycle.yml`, `server/tests/key_ops_multiprocess.rs`

Target part: the Key lifecycle private CI job's 5b failure output and the HTTP failure assertion's message.

## In Scope

- In `.github/workflows/key-lifecycle.yml`, remove the Key conformance 5b failure path that publishes `tail -n 40 "$private/t1/result.log" | cut -c1-600`. Keep the existing `failed_check` and aggregate output.
- In `server/tests/key_ops_multiprocess.rs` (around lines 140-158), stop putting the full test server log (`self.logs()`) in the assertion message when HTTP does not succeed. Limit the message to a fixed classification and HTTP status, etc.

## Out Of Scope

- Coverage, ordinary checks, DB jobs, PostgreSQL service logs, and artifacts (backlog candidates 3-5).
- E3 (`auth-renewal-kratos`, Emumet#144).
- Adding, removing, or renaming tests.

## Standalone Child Issue Contract

In Emumet, prevent the Key lifecycle private CI job from publicly printing the 5b `result.log` tail on failure, while preserving `failed_check` and aggregate output. Also remove the full test-server `self.logs()` text from the HTTP failure assertion message in `server/tests/key_ops_multiprocess.rs`, retaining only a fixed classification and HTTP status or similarly bounded information. Do not change the required test list or count, add/remove/rename tests, or expand into coverage, ordinary checks, DB jobs, PostgreSQL service logs, artifacts, or E3.

## Acceptance Criteria

- If Key conformance 5b fails, the content of `result.log` is absent from public logs; `failed_check` and aggregate output remain.
- The failure message in `server/tests/key_ops_multiprocess.rs` does not contain the full test-server log and is limited to a fixed classification and HTTP status, etc.
- `server/tests/key_ops_required.txt` has the same required test list and count, and CI succeeds.

## Verification

Verify the required test list and count are unchanged, run the relevant Key lifecycle CI successfully, review the scoped diff, and run `git diff --check`.

## Related Links

- Host backlog: `intents/emumet/packets/backlog.md:541-545` (host commit `d3e76b5`).
- Investigation: run `run-01maxjfadbm38h8ntqd4shmvm8`.
- Emumet baseline: `83bb4781f16f2e89f799d7ebc9cd81af322ae96c`.

## Knowledge Maintenance

- Intent placement: existing backlog item; no intent-tree change or new node.
- ADR candidate: none.
- Diagram candidate: none.
- Docs update: none.
- Closeout writeback expected: no.

## Guide Reachability (G645)

No role-facing surface is added.

## Coordination

The CI optimization lane measures Key lifecycle duration. Coordinate PR opening and merge timing with the lead.

## Base Branch Policy

Policy: `direct-main`
Expected PR base branch: `main`

Open all child PRs against `main` directly.
