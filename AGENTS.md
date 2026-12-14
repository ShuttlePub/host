# AGENTS.md — host repo working policy

This is an **intent host repository**. It owns durable parent state for the
`emumet` domain under `.intent-cli/` and `intents/emumet/`.
Child implementation repos do NOT own this state.

- Host repo (this repo): `ShuttlePub/host`
- Target repo (child implementation): `ShuttlePub/Emumet`
- Domain: `emumet`
- Bootstrapped by `intent-cli intent init` (G293 / G301).

## Host repo working policy

- Work directly on `main`. Do NOT open a PR for routine host-state updates
  (queue-state, runs.jsonl, packets, intents/) unless the operator explicitly
  asks for one.
- `git pull --ff-only` before edits. Commit and push to `main` after each
  coherent change.
- All workflow label transitions go through installed `intent-cli automation`
  / `intent-cli worker` commands. Never edit GitHub labels by hand.
- Routine collaboration uses `intent-cli guide ...` as the default. Do NOT
  read `intents/rules/**` or copied prompt files for routine operation. Local
  skills may document repo- or evorch-specific procedures (for example,
  `.agents/evorch/skills/**`, including `mock-ui-grill`). The CLI-owned
  `intent-cli` dispatcher skill remains single-sourced from the CLI, installed
  only by `intent-cli skill install`, and checked with `intent-cli skill diff`.
- When an `intent-cli` workflow has an improvable gap, propose an improvement
  rather than silently working around it—for example, a bug report/upstream
  proposal or a documented host-specific procedure/skill. Continue to use the
  established `intent-cli` workflow by default and keep other workflow
  requirements (including label transitions through `intent-cli`) in force
  unless explicitly changed.
- Do NOT call `intent-cli run` (advanced runtime) or `dotnet run` as a
  fallback. Do NOT ask `intent-cli` to launch Claude/Codex.

## Repo topology notes

- `ShuttlePub/RatCap` was renamed to `ShuttlePub/shuttlepub-frontends` on
  2026-08-30 (intents/ratcap/decisions/2026-08-30-monorepo-extraction.md D1).
  GitHub silently redirects API/URL access under the old name to the new repo,
  so e.g. `gh issue view N --repo ShuttlePub/RatCap` returns the NEW repo's
  issue — old-name and new-name queries can make one issue/PR look like
  "duplicates in two repos" (a false duplicate report for issue #10 happened
  on 2026-09-13). Always use the new name and treat old-name results as the
  same object. The local clone is `~/Documents/ShuttlePub/shuttlepub-frontends`.
- Historical records under `intents/**` (decisions / interviews / packets) and
  `.intent-cli/**` legitimately reference the old `ShuttlePub/RatCap` name from
  before the rename — do NOT rewrite them; they are accurate as-of records.

## intent-cli knowledge recovery (post-compression)

- `intent-cli` is **self-describing**: never answer intent-cli command /
  concept questions from conversation memory alone. Resolve them from the CLI
  itself first — `intent-cli --help`, `intent-cli guide commands list`,
  `intent-cli <group> --help` (guide / worker / automation / packet / issue /
  closeout / interview), and per-topic guides such as `intent-cli grill`,
  `intent-cli inspect`, `intent-cli stack`, `intent-cli improve`,
  `intent-cli next`.
- Interview / guide protocols (`grill`, `inspect`, `stack`, `improve`, `next`)
  are durable G-numbered guides owned by the CLI, not by this repo. The CLI is
  the single source of truth; a stale recalled summary is a bug, re-fetching
  from the CLI is the fix.
- When compressing long sessions, keep at most this one pointer in the
  summary; do NOT copy command catalogs into summaries (they go stale).

## intent-cli known drifts & verified interfaces (ledger)

Hard-won operational findings that compression must NOT lose. Each entry is
pinned to the verified binary version + date. Entries are append-only;
remove an entry only after verifying against a newer binary.

- **Dual-check rule** (verified 0.26.0, 2026-08-30): for any unfamiliar
  intent-cli workflow, consult BOTH `intent-cli <cmd> --help` (what the
  binary implements) AND `intent-cli guide <topic>` / `intent-cli grill`
  (the documented protocol). A contradiction between them is a real finding:
  the binary wins for execution, and the drift is a bug-report candidate.
  Neither source alone reveals the contradiction.
- **interview record-answer** (verified 0.26.0, 2026-08-30): the binary
  rejects the guide-documented `--question-id <id> --answer "..."` form.
  Implemented form: `record-answer --session <id> --question <q> --from-file
  <path> --write` (new questions additionally need `--prompt <text>`;
  re-answering an existing id does not). `next-question` requires
  `--session` (the guide-documented `--domain`-only form errors).
  `interview answer --domain <d> [--from-file <path>]` answers the next
  pending question.
- **grill protocol** (verified 0.26.0, 2026-08-30): `intent-cli grill` is
  persistent interview mode — the agent owns semantic questioning; one
  focused question per turn (never batch); dependency-ordered backlog;
  record every answer durably before proceeding; stop only at a structured
  stop condition (backlog empty + rediscovery finds nothing →
  `今のところ追加質問はありません`).
- **record-answer domain default hazard** (verified 0.26.0, 2026-08-30):
  `interview record-answer --session <id>` WITHOUT `--domain <d>` silently
  resolves the session under the host's default domain (here: emumet),
  creating a stray `<default-domain>/interviews/<id>.json` with no warning
  even when the session name matches another domain. Fix: ALWAYS pass
  `--domain <d>` explicitly on multi-domain hosts; check the printed
  `session path` in the output; delete any stray file under the wrong
  domain immediately.
- **packet revision after publish** (verified 0.26.0, 2026-08-30): no
  intent-cli command revises an already-published packet/issue (`packet
  draft` never overwrites existing files; no retitle/update command exists
  in the binary's `packet`/`intent`/`issue` groups). Verified path: hand-edit
  the packet files under `.intent-cli/issues/<unit>/`, hand-edit
  `queue-state.json` (jq), then sync the GitHub issue with `gh issue edit
  --title --body`. Record a revision-history note in the packet so the
  divergence from the originally published body is auditable.
- **issue publish-flow title fallback** (verified 0.26.0, 2026-08-30):
  `issue publish-flow` created the issue with `title_source:
  "fallback-untitled"` ("drive-web-ui (untitled)") even though packet.yaml
  carried a valid `issue_title` — the identical structure resolved correctly
  for drive-foundation#1 earlier. Root cause not isolated (candidate: strict
  YAML schema silently falling back on unknown keys such as
  `revision_history`). Fix: after publish-flow, check the `title-fallback`
  warning in the JSON output and retitle with `gh issue edit` BEFORE
   `automation issue-publish` (pre-boundary hand-fix, same precedent as the
   packet-revision entry). Also: pass `--repo` owner-qualified
   (`ShuttlePub/shuttlepub-frontends`); a bare repo name resolves against the
   operator's personal account.
- **notify supervise install PATH hazard** (verified 0.27.1, 2026-08-31): the
  generated systemd unit uses `ExecStart=/usr/bin/env intent-cli ...`, but the
  systemd user environment PATH does not include the direnv-provided intent-cli,
  so the unit crash-loops with exit 127 (`status=217`/`203`-adjacent env lookup
  failure). Fix: create a drop-in overriding ExecStart to
  `/run/current-system/sw/bin/nix develop <host-root> --command intent-cli
  notify supervise ...` (same args as the generated unit), e.g. under
  `~/.config/systemd/user/<unit>.service.d/override.conf`; a copy of the
  override is kept at
  `.intent-cli/supervision/<domain>/<team>/install/service.d/override.conf`
  for review. `/nix/var/nix/profiles/default/bin/nix` did not exist on this
  host — use the path verified with `command -v nix` in a login shell.
- **supervise install first-cycle-proof failure + ExecStart drift** (verified
  0.27.1, 2026-09-02): on 0.27.1 the generated unit's ExecStart pins the
  nix-store absolute path of the installing binary plus an embedded
  `--bash-executable <nix-store bash>` (no longer `/usr/bin/env intent-cli`),
  so the drop-in override from the previous entry remains necessary — keep
  overriding ExecStart with `nix develop <host-root> --command ...`. Also,
  `notify supervise install --write` fails its first-cycle proof
  (`first-cycle-proof-failed`: the managed supervisor proc never writes a
  first cycle within the 30s `--startup-bound`, and no child log is even
  created — suspected CLI/Linux bug, report candidate upstream), yet ALL
  artifacts (install/<unit>.service, bound.json, emission-policy.json) are
  still produced and a manual one-shot supervision run succeeds and appends
  to cycles.jsonl. Procedure that works: run install, IGNORE the proof
  failure, write the drop-in override, register via systemd (the long-run
  unit cycles fine when systemd owns the process). Verified on both
  booskiff-main and booskiff-frontends teams (2026-09-02).
- **worker claim G779 title-token gate blocks packet-published issues**
  (verified 0.27.1, 2026-09-13): on a claims-enabled host, `worker claim` (and
  anything gated behind it, e.g. `worker complete` requiring
  `intent-issue-in-progress`) parses the issue title with
  `^(?:[A-Z][A-Z0-9]*-G?[0-9]+|G[0-9]+)(?![A-Za-z0-9])` (WorkerClaimCommand.cs,
  J-Tech-Japan/intent-system) — i.e. it only accepts a leading G-number-style
  token, NOT the EU slug. Packet-published issues titled `<eu-slug>: ...`
  (the publish-flow convention) are refused with `claim.registry.refused:
  could not resolve a leading execution-unit token from the issue title` even
  when the execution-unit claim is held. Upstream bug-report candidate.
  Workaround that works end-to-end without worker claim/complete: lead runs
  the herdr-skill closeout path directly —
  `automation pr-transition --transition approved --write` (no claim gate),
  `closeout pr --repo <r> --pr <n> --issue <m> --domain <d> --write`, then
  `gh pr merge --squash` YOURSELF and verify merge (closeout only records;
  it does not merge). Side findings: (a) `claim acquire/release --write`
  commits and pushes but leaves the local checkout one commit behind origin —
  `git pull --ff-only` afterwards before further claim-registry commands read
  the store; (b) `worker complete` on an unclaimed issue refuses with
  `complete.stale.not-claimed`; (c) `automation host-queue-item-recovery`
  unsafe-stops with `missing-published-issue-labels` when the issue lacks
  `intent-pr-created` (which only worker complete applies) — so that recovery
  path cannot substitute for worker complete either.
- **closeout pr does not merge on GitHub (re-confirmed)** (verified 0.27.1,
  2026-09-13): extends the draft-PR pitfall — even for a ready-for-review PR
  with `intent-pr-approved`, `closeout pr --write` records `pr-merged` and
  flips queue to completed but leaves the GitHub PR OPEN. Always run
  `gh pr merge --squash` (or have the worker merge) after closeout, then run
  the squash-merge verification (state=MERGED, origin/main head = squash
  commit, `git diff <base>..origin/main --stat`).
- **closeout must follow a verified merge (supersedes the closeout-first order above)** (verified 0.27.1, 2026-11-14): the installed
  `intent-cli guide workflow task review-next-slice-loop --domain emumet
  --target-repo ShuttlePub/Emumet --agent codex --frequency 20m --format
  markdown` Host-loop continuation contract (G454/G678) / G297 says: “Only
  when IS_MERGED == true, run `intent-cli closeout pr ... --pr-merged
  $IS_MERGED --write`”; “closeout refuses `--pr-merged false`, so a blocked
  merge can never record closeout.” `intent-cli guide closeout run --repo
  ShuttlePub/Emumet --domain emumet --format markdown` Stage 1 #3 likewise
  says to confirm the PR is merged (state: MERGED), and if not, stop and
  report `not-yet-merged`. These installed guides take precedence over the
  closeout-before-merge order in the G779 workaround and the “closeout pr does
  not merge” entry above. Correct verified order:
  `automation pr-transition --transition approved --write` →
  `gh pr merge --squash` → verify state=MERGED and `origin/main` head equals
  the squash commit → `closeout pr --repo <r> --pr <n> --issue <m> --domain
  <d> --pr-merged true --write` → if needed,
  `review closeout-plan --write-recovered-linkage` to confirm `linked_pr` →
  claim release → `git pull --ff-only`. Demonstrated on Emumet PR #105
  (squash `c2da7f6`, host closeout `6fdc3c0`, claim release `490cac1`). On
  this PR, `review closeout-plan --write-recovered-linkage` uniquely resolved
  `linked_pr` correctly; the earlier incorrect resolution on FE PR #42 was
  in a different repo and is a separate known case.

- **team-mode.json `solo-conductor` blocks 0.27.1 and earlier; fixed by the 0.32.1 flake update** (verified 0.32.1, 2026-11-29): `.intent-cli/team-mode.json` records
  domains `shuttlepub` (fd5830e, 2026-11-15) and `stellar` (2e5f580, 2026-11-29) with `mode: "solo-conductor"`. intent-cli 0.26.0 and 0.27.1 do not know that mode
  (`team-mode set` accepts only `delivery|authoring-only`), so `team-mode show` and **`issue publish-flow` (even without `--write`) stop with
  `team-mode-unreadable: ... unknown mode 'solo-conductor' for domain 'shuttlepub'`**, for every domain on this host. 0.32.x reads the mode
  (`team-mode set --mode delivery|authoring-only|solo-conductor`; `team-mode show --domain emumet` → default `delivery`; shuttlepub/stellar → recorded `solo-conductor`).
  Fix applied: `nix flake update intent-system-flake` (only `intent-system-flake` and its nested `intent-system` moved: intent-system rev 9a66fea2f81b1eb4ebd67111706995451b68e6e7,
  intent-system-flake rev 15994674941e347f1cd09745c64af976ea555166; the top-level `nixpkgs`/`flake-utils` locks are unchanged). Do NOT hand-edit team-mode.json.
- **0.32.1 via the flake reports `0.32.2`; PATH may still hold an old binary** (verified 0.32.1, 2026-11-29): the flake derives the package version from upstream's `nextVersion`,
  so `nix develop --command intent-cli --version` prints `intent-cli 0.32.2` although the source is the 0.32.1 release commit 9a66fea (the release tarball prints
  `0.32.1-9a66fea-G865`). A shell that did not load direnv (for example an evorch-spawned shell) keeps the older store path in PATH (it was 0.26.0, not even the flake's 0.27.1):
  check `command -v intent-cli` and run `direnv exec . intent-cli ...` or `nix develop --command intent-cli ...` when in doubt.
- **0.32.1 interface differences that matter for packet/issue work** (verified 0.32.1, 2026-11-29, read-only checks against emumet; `--write` paths not re-verified):
  `interview record-answer` is unchanged (`--session <id> --question <q> --from-file <path> [--domain <name>] [--prompt <text>] [--write]`; `--question-id`/`--answer` are still rejected;
  without `--write` it is a dry-run; `next-question` still requires `--session`). `packet draft --help`, `issue publish-flow --help` and `automation issue-publish --help` are identical to 0.27.1;
  a dry-run of `packet draft` / `issue publish-flow` for an unclaimed unit still stops at `status: unheld` (claim first; the claim check fetches GitHub, so run it outside the sandbox).
  New: (1) G845-G847 body-size checks: bodies over 65,536 bytes are refused and a 58,000-byte warning band applies (intent-cli's own limits, not a verified GitHub boundary);
  `issue validate-body --from-file <path> --format json` now reports `body_bytes`, `body_too_large`, `body_size_warning`; `packet draft` and `issue publish-flow` report the size before any GitHub write.
  Existing host bodies are at most 29,743 bytes. (2) `intent-cli issue sync-body <unit> --repo <owner/repo>` (dry-run) then `--expected-remote-sha256 <hex> --write` republishes a changed
  `github-body.md` to the existing issue and changes only the body; it relates to the "packet revision after publish" entry above, which says no such command exists (0.26.0). Title changes are not covered by it
  (not verified). (3) Optional `packet validate-sources` / `packet validate-verification`, root `scope_sources` in packet.yaml, `claim stranded`, `automation progress-supervision` / `pr-created-stale-recovery`.
  Not re-verified on 0.32.1: the `title-fallback` hazard, the G779 title-token gate of `worker claim`, and the closeout/merge order.

## Wrong-host detection (G301)

`.intent-cli/host-binding.toml` records the canonical host repo for this
domain. If you operate this domain from a different host repo, expect
`intent-cli` to surface a structured wrong-host warning with remediation
steps; do not silently proceed with parent-state mutation.
