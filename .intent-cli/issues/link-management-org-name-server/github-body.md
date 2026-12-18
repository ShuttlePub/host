## Goal

Emumet の連携の一覧 API (`GET /api/v1/profiles/{profile_nanoid}/links`) の `viewer` に、**組織名 `org_name`** を足します。組織の Profile のときは Profile を持つ組織 Account の name、個人の Profile のときは `null` です。`org_role` と同じ transaction・同じ条件で読みます。画面は後続の `link-management-org-name-web` (U9) が担い、この単位はサーバー側 (kernel・driver・server・`openapi.json`・`docs/home-links.md`) だけです。

決定は host の `intents/shuttlepub/decisions/2026-12-15-emumet-link-management-flow.md` の「モック B v3 との照合からの追記 (D112・D115 の補足)」が正です。契約の正本は、U5 と同じく実装後の Emumet の `openapi.json` と `docs/home-links.md` です。

## Why This Slice Exists Now

- 連携の管理画面 (`link-management-web`、frontends PR #61) のモック B v3 との照合で、組織の Profile に組織名が出ていない差異 (D3) が見つかり、ユーザーが「組織名の表示は実施する」と判断しました。D112 の「サーバーが返す値だけで描き分ける」の値に組織名が加わります。
- 画面は、この API の値を producer の pin で取り込んでから表示します (`link-management-org-name-web`)。そのため、サーバー側を先に出します。
- この単位は U6・フロー A (U7A・U8・P0・D121・link-consent-api 契約の改訂) のどちらにも依存せず、すぐ着手できます。

## Current Observed State

調査基準: Emumet origin/main `7467e9ab9c07c73e70f1421168f32c8472c7c0c6` (U5 のマージ後)。子は実装開始時の `main` の 40 桁 SHA を PR に記録し、下の観察を確かめてください (違えば親に戻す)。

- **viewer の値** (`driver/src/database/postgres/link_management.rs`): 一覧は `viewer {can_manage, org_role}` を返す。role は `open` の Organization 分岐で決まり、その時点で Account の gate・`account_snapshot` (event から復元した Account 集約)・membership の `FOR SHARE` を取得済み (30–37・73–98・150–170 行付近)。
- **kernel の型** (`kernel/src/link_management.rs`): `LinkViewer` は `#[derive(Debug, Clone, Copy, PartialEq, Eq)]` (75–82 行付近)。`Option<String>` を足すと `Copy` を付けられない。
- **HTTP 表現** (`server/src/schema/profile_link.rs`、`server/src/openapi.rs`): `ProfileLinkViewer {can_manage, org_role}` (68–95 行付近)。変換は同じファイル。
- **組織名の出どころ**: 同意 API の組織グループの `org_name` は `accounts.name` (組織 Account の name) (`driver/.../link_consent.rs`)。`/api/v1/me/organizations` の `OrganizationResponse.name` も同じ Account の name (`server/src/schema/organization.rs`)。
- **組織名に空白が入りうる**: 組織作成 (`application/src/service/organization/create.rs`) では `AccountName` の空白禁止検査 (`validate()`) が呼ばれない。例「ShuttlePub Team」。
- **viewer を検査している既存の試験**: driver の `post_relay/tests/link_management.rs`、server の `route/profile_link_management_tests.rs`・`route/profile_link_tests.rs`。

## Accepted Baseline You May Assume

- 決定 D112〜D116 と、決定 B の追記は確定済みです。open item はありません。
- U5 の API の形 (権限・エラー・ロック順・problem+json) は、そのまま維持します。
- 足りないものに気づいたら、黙って migration を足さず、親に戻してください (この単位は migration を持ちません)。

## Target Repo / Path / Part

Repository: `ShuttlePub/Emumet`

- Target paths: `kernel/src/link_management.rs`, `driver/src/database/postgres/link_management.rs`, `driver/src/database/postgres/post_relay/tests/link_management.rs`, `server/src/schema/profile_link.rs`, `server/src/route/`, `openapi.json`, `docs/home-links.md` (「Link management (U5)」節)。必要な場合だけ `application/src/service/link_management.rs` (型を通すだけ)。

Target part: 一覧 API の `viewer.org_name` (nullable string) の追加と、`openapi.json`・`docs/home-links.md` の更新。

## In Scope

- **kernel**: `LinkViewer` に `pub org_name: Option<String>` を足す (doc コメント: Profile を持つ組織の name、個人は None、`org_role` と同じ条件)。`Copy` を derive から外し、利用箇所と既存の試験の比較は参照か clone に直す。
- **driver**: `Gate` に `org_name: Option<String>` を足す。`open` で `account_snapshot` の結果から kind と name を一緒に取り出す (Personal 分岐は `None`、Organization 分岐は `Some(name)`)。読み取りは既存の gate・membership の `FOR SHARE` と同じ transaction で行い、ロック順を変えず、クエリを増やさない。`view_of` で `LinkViewer.org_name` に値を入れる。
- **server**: `ProfileLinkViewer` に `pub org_name: Option<String>` を足す (doc コメント: 組織の Profile のとき組織名、個人は null。`org_role` が null のときちょうど null)。変換にも足す。`openapi.json` は `cargo test -p server write_openapi_spec_to_file -- --ignored` で作り直す。
- **docs**: `docs/home-links.md` の U5 節の GET の表を `200 {viewer:{can_manage,org_role,org_name}, ...}` にし、Items に「`org_name` は Profile を持つ組織 Account の name (同意 API の `org_name` と同じ値)。個人は null」を 1 文足す。
- 既存の試験の期待値に `org_name` を足す。新しい試験 (ON-1・ON-2) を足す。

## Out Of Scope

- 画面、BFF、GraphQL、producer の pin、mock、visual (`link-management-org-name-web`)。
- フロー A (U7A・U8・P0・D121・link-consent-api 契約の改訂)、`link-management-web` (U6) の範囲、署名 API。
- PATCH・DELETE の応答、権限判定、エラー、ロック順、書き込み回数の変更。
- 組織名を変える API、組織コンテキストの切り替え (D115)、同意画面の組織名 (既存)、組織名の検査規則 (空白禁止など) の見直し。
- 範囲外で見つけた問題は直さず、PR 本文と報告に書いてください。

## Standalone Child Issue Contract

この issue の子 PR は、Emumet で、連携の一覧 API の `viewer` に `org_name` (組織の Profile は Profile を持つ組織 Account の name、個人の Profile は null。`org_role` と同じ transaction・同じ gate で `account_snapshot` から読み、クエリ追加・ロック順の変更をしない。null になる条件は `org_role` と一致する) を足し、`LinkViewer` から `Copy` を外し、`openapi.json` と `docs/home-links.md` を更新すること、同意 API の組織グループの `org_name` と同じ値であること (空白入りの名前を含む)、PATCH・DELETE・権限・エラー・既存の試験の挙動を変えないことを、DB を使う試験を skip 0 件で通して示すこと、だけを届けます。

## Acceptance Criteria

- **ON-1 viewer の値**: 個人 Profile の所有者が GET すると、200 で `viewer: {can_manage: true, org_role: null, org_name: null}`。組織 Profile を Owner・Admin・Member が GET すると、`org_role` は役割どおりで、`org_name` は組織 Account の name。すべての行で「`org_name` が null ⇔ `org_role` が null」が成り立つ。`org_name` は `org_role` と同じ transaction・同じ gate で、すでに読んでいる `account_snapshot` から取り、クエリの追加・ロック順の変更をしない。
- **ON-2 同意 API との一致**: 空白を含む名前 (例 `Example Org`) の組織について、同じ subject で、同意 API の `list_choices` の組織グループ `org_name` と一覧の `viewer.org_name` が一致する (driver の DB 試験)。
- **ON-3 既存の挙動の維持**: 403 (非メンバー、別 issuer の同じ `sub` = lm09)、404、503、PATCH・DELETE の応答と書き込み回数は変わらない。既存の lm02〜lm09、HTTP の表、viewer を検査している既存の試験が、期待値に `org_name` を足すだけで通る。
- **ON-4 契約**: `openapi.json` で `ProfileLinkViewer.org_name` が nullable string になり、CI の「Check openapi.json is up-to-date」で差分が出ない。`docs/home-links.md` が更新されている。
- **ON-5 回帰**: Home links lifecycle DB など DB を使う job が skip 0 で通り、`cargo fmt`・`clippy`・`cargo test --workspace` も通る。
- **ON-6 `Copy` の除去**: `LinkViewer` から `Copy` を外した状態で、警告なしでビルドできる。

## Verification

- ローカルと CI で `cargo test --workspace` (DB 試験は `DATABASE_URL` を付ける。skip 0 件)、`cargo fmt --check`、`cargo clippy`。
- `cargo test -p server write_openapi_spec_to_file -- --ignored && git diff --exit-code openapi.json` (再生成の後に差分がない)。
- CI の lint-and-test・home-links (Home links lifecycle DB)・post-relay-storage の各 job。
- PR 本文に、着手時の `main` の 40 桁 SHA、ON-1〜ON-6 ごとの結果、実行した検証と実際の結果、範囲外で見つけた問題を書く。`git diff --check`。

## Related Links

- 決定 (host): `intents/shuttlepub/decisions/2026-12-15-emumet-link-management-flow.md` の「モック B v3 との照合からの追記」と D112・D115・D116。
- backlog (host): `intents/emumet/packets/backlog.md` の `link-management-org-name-server` (U7B)・`link-management-org-name-web` (U9)。
- 先行: Emumet PR #135 (U5 `link-management-server`、issue #133)。
- 後続: `link-management-org-name-web` (U9。U6 (frontends PR #61) とこの単位のマージ後に着手)。

## Knowledge Maintenance

Optional (G461). Tells the implementer/reviewer whether intent / ADR / diagram / docs
writeback is expected for this slice. Answer or explicitly decline:

- Intent placement: `intents/emumet/features/shuttlepub-link/overview.md`。新しい node は不要。
- ADR candidate: none
- Diagram candidate: none
- Docs update: `docs/home-links.md`、`openapi.json` (この PR に含める)
- Closeout writeback expected: yes (決定 B の追記と backlog に、API と契約の改訂の完了とマージ SHA を書き戻す。フロー B の受入には U9 が残る)

## Guide Reachability (G645)

No role-facing surface is added (API の値の追加だけ。画面は `link-management-org-name-web`)。`guide_reachability: no_role_facing_surface: true`。

## Base Branch Policy

Policy: `direct-main`
Expected PR base branch: `main`

Open all child PRs against `main` directly.
