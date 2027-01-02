# emumet — packet backlog (2026-07-22 stack)

intent interview (../interview/2026-07-22-initial-shaping.md) と実装インベントリに基づく
順序付き backlog。packet 実体は `.intent-cli/issues/<unit>/`。

**2026-08-29 追記**: 下の旧 Ready テーブル (#1-#12) は 2026-08-29 時点で全て
完了済み (各 packet の issue/PR は完了セクションに記録。GitHub open issue なし)。
新規の Ready backlog はこの追記以降のセクションを参照。

## Ready (2026-08-29 stack 追加)

org-accounts (C5 解消、2026-08-29 grill Q1-Q11 確定) の packet 群。
設計の正源: ../features/org-accounts/overview.md「確定設計」、
../interview/2026-08-29-org-accounts-grill.md。

| # | execution unit | 概要 | 依存 |
|---|---|---|---|
| W1 | `org-accounts-foundation` | Account 種別 (personal/organization) + 組織作成 (作成者=最初のオーナー) + メンバーシップ (Owner/Admin/Member) CRUD + 招待/承認 + 所属組織一覧 | — |
| W2 | `org-accounts-auth-context` | スイッチ式認証: 個人 identity のまま組織コンテキスト指定 (仮: ヘッダ)、メンバーロール判定 + コンテキスト付き主体解決、組織コンテキストでの Profile 操作 | W1 |
| W3 | `profile-transfer` | Profile 移管 2段階フロー (申請→承認/却下/取消)、所有移転 (account_id 付け替え) + イベント、参照ファイルコピー要求の port (Booskiff 連携は stub) | W1 |
| W4 | `moderation-warning-event` | AccountEvent::Warning 新設 + 通報 resolve 時の「警告で解決」 (warned resolution) + 警告履歴 admin 参照 | — |

packet 化の未対象スコープ (将来): リモートメンバー加入、移管の戻し、
組織の課金、AP 上の組織 actor 型。

## Ready (2026-11-23 追加)

### `emumet-e2e-basic-flow-reprojection-flaky`

- **問題**: Emumet の既存 E2E `e2e_basic_flow` が、再投影 (reprojection) の競合により、ときどき失敗する。
- **出どころ**: T1 (issue #128 / PR [#130](https://github.com/ShuttlePub/Emumet/pull/130)) の作業中にレーンが発見。T1 とは無関係のため、T1 では修正していない。
- **完了条件**:
  - 失敗の原因 (競合の内容) を突き止め、修正する。
  - E2E を繰り返し実行して、失敗しないことを確かめる。
- **詳細**: 競合の詳細は未記録。PR #130 の本文・コメントを確認したが、問題の具体的な記述は見つからなかった。調査時にもまず PR #130 の本文・コメントを確認し、記載が見つかった場合はその要点をこの項目に反映する。

## Ready (2026-12-19 追加)

### `moderation-report-queue-ui`

- **概要**: moderator の通報キュー画面 (未対応キューと詳細) を `/admin` の外に実装する。
  実装時にパスを決める。通報 API は既存のものを使う。
- **出どころ**: C11 解消 (2026-12-19)。`/admin` は admin 以外に 404 を返す (フロー C D125)。

## Ready(切り出し可能) — 旧テーブル (全て完了済み、2026-08-29 確認)

| # | execution unit | 概要 | 依存 |
|---|---|---|---|
| 1 | `architecture-foundation` | ADR 0006 Stage 1。characterization tests、no-op `Executor::commit` 廃止、`TransactionManager` port + signature spike (AsyncFnOnce vs Box::pin)、event テーブル seq 列追加 | — |
| 2 | `account-aggregate-repository` | ADR 0006 Stage 2。`AccountRepository` port (`Rehydrated<Account>`) + driver 実装、旧 CommandProcessor との同値テストで並走 | 1 |
| 3 | `projection-outbox-projector` | ADR 0006 Stage 3。event + 通知の同一 tx 化 (log tailing)、Account projector を application::projection に新設、直接 Signal emit 停止、applier 冪等化 (version-gated upsert) | 1, 2 |
| 4 | `account-write-usecases` | ADR 0006 Stage 4。CreateAccount / UpdateAccountDetail / moderation を UoW に移行、SigningKey の executor 受け取り化、Keto post-commit provisioning (KetoClient は driver へ移動) | 2, 3 | — issue [#30](https://github.com/ShuttlePub/Emumet/issues/30) / PR [#31](https://github.com/ShuttlePub/Emumet/pull/31) マージ済み |
| 5 | ~~`crud-ap-transactions`~~ → `crud-ap-transactions-reapply` — 完了 (issue #41 / PR #42 merge 2026-08-16) | ADR 0006 Stage 9 (Stage 5 re-apply / recovery)。Stage 5 (issue #32 / PR #33) は draft のまま closeout 記録されコード未マージ。PR #33 は superseded close 済み (2026-08-16)。Stage 5 の intent を現行 main (Stage 6-8 適用後) に再適用 | 1 |
| 6 | `auth-account-crud-migration` | ADR 0006 Stage 6。AuthAccount を ES→CRUD 移行、find-or-create を `ON CONFLICT (host_id, client_id)` 原子化、同期 projection 例外除去、auth_account_events データ移行 | 1 |
| 7 | `es-aggregates-migration` | ADR 0006 Stage 7。Profile / Metadata を ES repository/projector パターンに移行、`AccountProjection` の横展開 (新規 read query はドメイン Entity を返さない) | 2-4 |
| 8 | `di-cleanup-adapter-removal` — 完了 (issue #39 / PR #40 merge 2026-08-15) | ADR 0006 Stage 8 (最終)。adapter crate 解体・削除、kernel `*Query` facade (read_model 配下)、command 調停の use case inline 化 (Param 6型廃止)、crypto の kernel::interfaces::crypto 移動、server/src/api facade 6種 (DependOn* 非実装・FromRef<AppModule>)、`impl_database_delegation!` に5 trait 追加 + AppModule/Handler 二重委譲解消、`transfer`→`dto` rename + `Signal` trait 削除。確定値は ADR 0006 決定7/10 に writeback 済み | 2-7 |
| 9 | `moderation-role-assignment` — 完了 (issue #45 / PR [#48](https://github.com/ShuttlePub/Emumet/pull/48) merge 2026-08-21) | Admin/Moderator ロール割当管理 API。Keto `administrate` permit 新設 (admins のみ)、自己 Admin 剥奪拒否 (decisions.md D1/D2) | — |
| 10 | `moderation-account-report` — 完了 (issue #53 / PR [#54](https://github.com/ShuttlePub/Emumet/pull/54) merge 2026-08-23) | 通報(AccountReport)機能。ローカルアカウントのみ・3状態(open/resolved/dismissed)・ES aggregate・instance_moderate 流用。Ratcap admin-moderation は publish 可能 | 9 |
| 12 | `media-upload` — 完了 (issue #43 / PR [#44](https://github.com/ShuttlePub/Emumet/pull/44) merge 2026-08-19) | 画像アップロード API + S3 互換ストレージ (開発: RustFS) + Actor icon/image 反映 + Update 配送 (2026-08-12 C1 grill でブロッカー解消、packet draft 済み) | — |

1-8 は [../decisions/0006-architecture-realignment-transaction-projection.md](../decisions/0006-architecture-realignment-transaction-projection.md)
(2026-08-13 Accepted) に由来するアーキテクチャ再配置ユニット。
atomicity 欠落が現在進行形のデータ不整合リスクのため先頭に配置。
packet 起こしは `architecture-foundation` から。
命名の正規化 (ADR §10) は各 Stage 冒頭の純粋 rename commit として実施する。

## 完了

- `moderation-account-report` — issue #53 / PR #54 マージ済み(2026-08-23、
  merge commit 48422b0)。通報(AccountReport)機能: 作成 client API
  (ローカルアカウント限定、category [spam|harassment|other] + comment、other 時 comment
  必須) + モデレーターハンドリング admin API (一覧 + resolve/dismiss、close_reason 必須、
  二重クローズは Rejected)。ES aggregate (account_report_created /
  account_report_closed) + tailing projector + ReportProjection。認可は
  instance_moderate 流用。設計: features/moderation/decisions.md D4
  (2026-08-23 横断 grill)
- `block-mute-followups` — issue #51 / PR #52 マージ済み(2026-08-22、
  merge commit ffb87d8)。PR #23 レビュー観測 3 件の消化:
  重複 inbox Block no-op の実 DB 固定 (`inbox_block_duplicate_does_not_re_run_follow_removal`、
  first-delivery ガード `if inserted` の mutation 感度 RED/GREEN 確認済み)・
  inbox Block/Undo(Block) エラーパス単体テスト 4 件 (他人 inbox Rejected /
  object 非 actor id Rejected / Undo 非 Block Rejected / unknown remote actor Ok)・
  Iceshrimp E2E S10 の Undo(Block) 相手側観測 (users/show isBlocked true→false 遷移を
  `wait_for_iceshrimp_block_present/absent` で固定)。本番コード挙動変更なし (テスト強化スライス)。
  CI e2e 含め全緑
- `account-unban-reactivate` — issue #49 / PR #50 マージ済み(2026-08-22、
  merge commit 0eade33)。unban (Banned→Active) admin API + reactivate
  (deactivated 復帰) client API + AccountEvent::Unbanned/Reactivated。
  レビューで受領した設計判断2件: (a) projector の deactivation cascade から
  `unlink_all_auth_accounts` を除去 (packet 前提「紐付けは削除されない」が現行コードと
  矛盾しており、このままでは reactivate が恒常 403 になるため。regression test
  `projected_deactivation_preserves_auth_account_linkage` で固定)、
  (b) Rejected の HTTP mapping は既存共有 ErrorStatus マッピングの 422 を維持
  (packet の 400 記載は「既存 admin ルート準拠」の原則に従い不採用)。
  引き継ぎ事項: 本修正以前に unlink 済みの deactivated account は復帰不可。
  救済が必要なら Created event からの backfill を別途判断 → 本番未稼働で救う対象の実データがないため救済しない ([shuttlepub D60](../../shuttlepub/decisions/2026-11-21-emumet-p1-open-items.md))
- `media-upload` — issue #43 / PR #44 マージ済み(2026-08-19)。画像アップロード API +
  S3 互換ストレージ連携 (開発: RustFS) + Actor icon/image 反映 + Update(Person) 配送。
  knowledge writeback は required:false のため本 backlog への反映のみ

- `mastodon-e2e-undo-coverage` — issue #46 / PR #47 マージ済み(2026-08-20、
  merge commit 91faa72)。Mastodon 実機 E2E (`mastodon_full_federation_scenario`) に
  S10 (双方向 Undo(Follow)) を追加。Emumet→Mastodon (unfollow REST → 相手 followers
  から消失) / Mastodon→Emumet (Mastodon REST unfollow → inbox Undo(Follow) 処理) の
  両方向をポーリングで外部観測アサート。`MastodonClient::unfollow_account` /
  `wait_for_mastodon_followers_absent` / `wait_for_mastodon_following_absent` /
  `wait_for_emumet_collection_count_at_most` ヘルパー整備。本体コード diff なし
  (テストのみのスライス)。2026-08-12 C4 grill の残余ギャップを解消

- `account-aggregate-repository` — issue #26 / PR #27 マージ済み(2026-08-13、
  merge commit d064264)。ADR 0006 Stage 2。AggregateRepository port
  (`save(CommandEnvelope)` 確定) + `Rehydrated<A>` + Postgres 実装 + 新旧同値テスト。
  確定 signature と Stage 3/4 への設計入力 (CAS 原子性・version 連鎖・tailing 順序分離) は
  ADR 0006 決定3/9 に writeback 済み
- `architecture-foundation` — issue #24 / PR #25 マージ済み(2026-08-13)。ADR 0006 Stage 1。
  TransactionManager port (Box::pin closure 版)・no-op commit 廃止・event seq 列追加
- `projection-outbox-projector` — issue #28 / PR #29 マージ済み(2026-08-14)。ADR 0006 Stage 3。
  account_events log tailing (checkpoint + 重複窓再読) + `application::projection::AccountProjector` 新設 +
  直接 Signal emit 停止 + `AccountApplier` / `account_applier` キュー廃止。確定 tailing プロトコルと
  projector 配置は ADR 0006 決定3/4/6/9 に writeback 済み
- `block-mute-federation` — issue #22 / PR #23 マージ済み(2026-08-13)。
  block-mute feature の acceptance 全項目達成。レビュー観測のフォローアップ候補
  (重複 Block 時の follow 再解除・inbox エラーパス単体テスト拡充・S10 の Undo 受信検証) は
  [../features/block-mute/decisions.md](../features/block-mute/decisions.md) に記録
- `unfollow-api` — issue #20 / PR #21 マージ済み(2026-08-12)
- `account-write-usecases` — issue #30 / PR #31 マージ済み(2026-08-14)。ADR 0006 Stage 4。
  CreateAccount / UpdateAccountDetail / moderation (suspend/unsuspend/ban/deactivate) の UoW 化、
  `AggregateRepository<Account>` のユースケース層本採用、SigningKey executor 受け渡し、
  Keto post-commit provisioning (冪等 create/delete)。`unban` / `reactivate` は未実装のまま。
  確定 design (DependOnTransactionManager 注入形状・post-commit provisioning パターン・
  UoW 内 version 連鎈) は ADR 0006 決定2/3/5 に writeback 済み
- `crud-ap-transactions` — **記録訂正 (2026-08-16)**: issue #32 / PR #33 は「マージ済み」ではない。
  PR #33 が draft のまま closeout 記録され (loop notes の既知の落とし穴)、コードは main に
  一度もマージされなかった。PR #33 は Stage 6-8 とのコンフリクトにより superseded close。
  下記の設計内容 (UoW 化・配送 outbox 化・冪等 repo 操作化) は **設計入力として有効** だが、
  実装は `crud-ap-transactions-reapply` (ADR 0006 Stage 9) で現行 main に再適用する。
  ~~issue #32 / PR #33 マージ済み(2026-08-14)。ADR 0006 Stage 5。~~
  Block / Unblock / Inbox Follow / Inbox Block / Undo(Block) の UoW 化、AP 配送 outbox 化
  (`outbox_activities` に `delivered_at` / `attempted_at` / `error` 列追加、commit 後 delivery)、
  Mute / Accept / Undo Follow / Undo Block の冪等 repo 操作化 (`insert_if_absent` /
  `approve_follow_if_pending` / `delete_if_exists`)。確定 design は ADR 0006 決定2/3/4/5 に
   writeback 済み (根拠表記は修正済み — ADR 側の注記を参照)
- `crud-ap-transactions-reapply` — issue #41 / PR #42 マージ済み(2026-08-16, merge 8b21711)。
  ADR 0006 Stage 9 (Stage 5 re-apply / recovery)。Stage 5 の intent を現行 main に再適用:
  Block/Unblock + inbox Follow/Block/Undo(Block) の UoW 化 + post-commit 配送、
  Mute/Accept/Undo Follow/Undo Block の冪等 repo 操作化、
  `outbox_activities` への delivery state カラム追加。確定値は ADR 0006 決定2 に
  Stage 9 確定として writeback 済み
- `auth-account-crud-migration` — issue #34 / PR #35 マージ済み(2026-08-15)。ADR 0006 Stage 6。
  AuthAccount ES→CRUD 移行: `AuthAccountRepository` CRUD port 新設
  (`find_or_create` = `INSERT ... ON CONFLICT (host_id, client_id) DO NOTHING RETURNING` +
  fallback SELECT)、同期 projection 例外と Redis リペア経路 (`UpdateAuthAccount` /
  `auth_account_applier` queue) 除去、ES 基盤削除、`auth_account_events` の backfill +
  drop マイグレーション (version 列は backfill 前に drop)。確定値は ADR 0006 決定8/9/10 に
  writeback 済み。なお Stage 6 作業中に e2e harness の TRUNCATE が projection worker と
  deadlock する既知 flake (Stage 3 由来) が顕在化し、test-support の retry 修正を
  PR #36 として別途マージ済み (operator 承認の単発 PR)
- `mastodon-e2e-completion` — S7-S9 シナリオ完成、CI (e2e.yml → run-ap-e2e.sh) で
  実 Mastodon コンテナ相手に常時実行中。backlog 記述が stale だっただけで実体は達成済み
- `es-aggregates-migration` — issue #37 / PR #38 マージ済み(2026-08-15)。ADR 0006 Stage 7。
  Profile/Metadata を `AggregateRepository` 経由の書き込み + tailing projector
  (ProfileProjector/MetadataProjector) に移行、Redis applier 経路全削除、
  read query の projection DTO 化 (ProfileProjection/MetadataProjection)、
  削除済み Metadata の NotFound 化 (`from_events_allow_deletion`)、cross-projector
  規約 (削除済み親 Account の fresh materialization skip) を確立。seq index 追加 +
  e2e TRUNCATE に projection_checkpoints 追加。確定値は ADR 0006 決定3/6/9 に writeback 済み

## 候補（P1 の後で検討）

### `account-deactivation-grace-and-purge`

- **状態**: 候補（P1 の後で検討）
- **出どころ・提案（ユーザー）**: 退会直後は物理削除せず論理削除にし、約 1 か月の猶予期間後にバッチで物理削除する。
- **現状（Emumet main `1259c731` の調査）**:
  - `DELETE /api/v1/accounts/{account_id}` は `Deactivated` イベントを保存する（`server/src/route/account/client.rs:295-328`、`application/src/service/account/deactivate.rs:35-68`）。
  - Account projector は猶予なしに Profile と Metadata の read model 行を削除する（`application/src/projection/account_projector.rs:154-175`）。Profile 行の削除に伴い `profile_follows` / `profile_blocks` / `profile_mutes` / `profile_delivery_jobs` なども `ON DELETE CASCADE` で消え、reactivate しても戻らない（`docs/profile-federation-cutover.md:26`、`account_projector.rs:176-194`）。
  - 残るものは、イベント履歴、`profile_signing_keys`（FK を外して Profile 行の削除後も保持、`migrations/20261121000001_profile_signing_keys_survive_deactivation.sql:1-14`）、`auth_emumet_accounts` の紐付け（`account_projector.rs:195-196`）、`deleted_at` 付きの Account 行（`account_projector.rs:154-157`）。イベント履歴の保持は `intents/emumet/decisions/profile-federation-in-place-reset.md:86` にも記録されている。
  - `POST /api/v1/accounts/{id}/reactivate` に期限判定はなく、削除済み Account を取得して `deleted_at` の有無だけを検査する（`application/src/service/account/reactivate.rs:33-75`）。Profile はイベント履歴全体から再 materialize される（`application/src/projection/account_projector.rs:202-208,272-300`）。
  - 猶予期限後の purge バッチや恒久削除経路は確認できない（Profile の恒久削除経路には明示的な鍵削除が必要: `intents/emumet/decisions/profile-federation-in-place-reset.md:89,104`、`intents/emumet/decisions/profile-actor-identity.md:50`）。退会中の actor と WebFinger は 404（`server/src/route/activitypub/profile_actor.rs:34-40,60-71`、`intents/emumet/decisions/profile-federation-in-place-reset.md:90`）。Delete(Actor) を連合へ送る経路は、この調査では確認できなかった。
- **問題**: 復元できる Profile・鍵は期限なく残る一方、復元できないフォロー関係などは退会時に即時削除される。
- **検討する論点**: 猶予期間の長さ、猶予中の連合での見え方（404 / 410）と Delete(Actor) の送信時点、猶予中に関係を保持して reactivate 時に戻すか、期限後に完全削除する対象（鍵・イベント・メディア・Kratos identity）、イベントソーシングでの完全削除方法。P1 では退会イベントでホームの link を解除し自動では復活させない方針のため、post-relay の隔離データとの整合も確認する（P1 の link 契約: `intents/shuttlepub/decisions/2026-11-21-emumet-p1-open-items.md:35`、転送 envelope: 同 `:33`）。

### `emumet-drop-backcompat`

- **状態**: 候補（未着手。packet・issue は未作成。記録のみ）
- **方針**: `P0-backcompat`（開発中で利用者がいないので、後方互換は容赦なく切り捨てる。interview session `signing-api`、
  [`../interviews/signing-api.json`](../interviews/signing-api.json)、host commit `5871635`）。
- **調査の基準**: ローカルの Emumet `1259c73` で調べた。ローカルの checkout は `origin/main` (`439f747`) より古いので、
  着手時に `origin/main` で再確認する。
- **互換目的と確認済みの候補**:
  1. `server/src/route/retired.rs`: 旧 Account の AP actor 配下 (`/ap/accounts/...`) の 410。
  2. 同ファイル: 旧 Account の署名 API (`/internal/v1/accounts/{id}/sign`・`.../public-key`) の 410。
     **この単位からは除く**。新しい署名 API の実装と同時に消す (署名 API の grill、`signing-api` の決定)。
  3. 同ファイル: 旧 Account 単位の follow・block・mute などの 410。
  4. `server/src/schema/registration_protection.rs`: `pending_challenge` (常に null)。
  5. 旧単一送信先の Webhook 環境変数 `REGISTRATION_WEBHOOK_URL`・`_SECRET`・`_SECRET_FILE` の読み込みと取り込み。
  6. `kernel/src/entity/profile.rs`: username なしの旧 Profile Created イベントの読み込み。
- **互換目的かは未確認の候補**:
  - 中身を空にしただけで残っている旧テーブル (`follows`、`blocks`、`mutes`、`remote_accounts`、`outbox_activities`、
    `signing_keys`) と、それを読み書きする driver コード。
  - 旧 Webhook 履歴の移行処理。
  - username を nullable にしていること。
- **他 repo への影響**: `ShuttlePub/shuttlepub-frontends` の `apps/emumet-web/openapi/emumet.json` の旧定義、
  `pending_challenge` の生成型と fixture、`environment_import` の変換。
- **未決**: 6 と username の nullable について、既存のイベントをどう扱うか (DB を作り直すか、移行するか)。
- **完了条件**: 未定 (着手時に grill か設計で決める)。
- **追記 (2026-11-29、署名 API の grill)**: 上の 2 (旧 Account の署名 API の 410) は、新しい署名 API の単位 (下の `signing-api`) で消す (D77)。
  grill で、次も互換を持たない方針 (P0) の対象になった。いずれもこの単位ではなく、下の該当の単位に含める:
  `POST /api/v1/profiles/{nanoid}/links` の削除 (`link-consent-flow`)、Emumet の API 全体の RFC 9457 への置き換え (`api-error-problem-json`)。
  決定: [2026-11-29-emumet-signing-api.md](../../shuttlepub/decisions/2026-11-29-emumet-signing-api.md) (D77)。

### `remote-get-signing`

- **状態**: 候補 (未着手。packet・issue は未作成。記録のみ)。単位の名前は変えていない。範囲が広がったので、packet 化のときに名前を見直してよい (仮の名前)。
- **範囲** (key-lifecycle Q14): 受信側で、相手の actor や鍵を取得する経路を、まとめて 1 つの単位にする。
  - リモート GET への署名: 現状は署名していない (`resolver.rs:35,103-107`、`fetch.rs:16-27`)。Mastodon の authorized fetch が有効な相手では、Follow 送信時の宛先解決と、検証用の鍵の取得が失敗する可能性がある。既定値と実機の挙動は未確認。
  - 相手鍵のキャッシュ: keyId ごとにキャッシュする。TTL は長め (暫定 7 日)。現状は、検証のたびに署名なしの GET で actor 文書を取得していて、キャッシュが無い (`driver/src/http_signing/verifier.rs:166-204`)。
  - 検証失敗時の取り直し: 1 回だけ取り直す。keyId ごとに間隔を制限する。
  - Update(Person) の取り込み: 受けたら更新する。
  - 置き場所 (メモリ、Redis/Valkey、DB) は、この単位の中で決める。ユーザーは Redis/Valkey を考えている。Emumet の構成に Redis/Valkey がすでにあるか、無い場合に新しい基盤を足すことの是非を、そのとき確認する (key-lifecycle Q14)。
- **位置づけ**: K2 や revision 整合性とは独立していて、並行して進められる。**連合 E2E より前に完了させる** (authorized fetch の相手と疎通するため)。
- **出どころ**: grill session `key-lifecycle` の Q1 の事前調査と、Q14 ([key-lifecycle.json](../interviews/key-lifecycle.json))。K2 の範囲には含めない。
- **完了条件**: 未定。

### `actor-context-jsonld-check`

- **状態**: 候補 (未着手。packet・issue は未作成。記録のみ)
- **問題**: Iceshrimp .NET は、JSON-LD を展開してから取り込む (`ActivityFetcherService.cs:155-157`)。Emumet の現在の `@context` は、`https://w3id.org/security/v1#publicKey` だけを宣言し、security/v1 の context は含めていない (`kernel/src/activitypub.rs:174-179`)。そのため、鍵を読めない可能性がある (推測)。
  `assertionMethod` に必要な context (cid/v1 など) を加えたときの影響も含めて、連合 E2E で確認する。
- **出どころ**: grill session `key-lifecycle` の Q4 の事前調査 ([key-lifecycle.json](../interviews/key-lifecycle.json))。
- **完了条件**: 未定。

### `profile-delivery-shared-inbox`

- **状態**: 候補 (未着手。packet・issue は未作成。記録のみ)
- **内容**: Profile の配送 (Follow、Accept、Reject、Undo、Block、および K2 の Update(Person)) を、相手の sharedInbox 優先に変える。sharedInbox が無い相手だけ、個別の inbox に送り、inbox URL で重複を除く。
  現状は、actor 文書の個別 inbox に送っている (`remote_actor.rs:134`、`driver/src/profile_delivery/resolver.rs`)。署名 API の宛先選び (ADR 0003 の 2026-11-18 追記: sharedInbox 優先) と揃える。ユーザーの判断で、議論不要の改善とする。
- **出どころ**: grill session `key-lifecycle` の Q6 ([key-lifecycle.json](../interviews/key-lifecycle.json))。
- **完了条件**: 未定。

### `auth-renewal-mfa`

- **状態**: 候補 (未着手。packet・issue は未作成。記録のみ)
- **内容**: 認証刷新 (決定: [フロー C の D127〜D132](../../shuttlepub/decisions/2026-12-19-emumet-key-admin-auth-flow.md))。パスワードを廃止し、新規登録とログインは passkey かメールの一時コードで行う (マジックリンクは使わない)。2 段目は認証アプリ (TOTP) かリカバリーコード。passkey でログインしたときは 2 段目を省く (仕組みは未決: clarifications の C7)。/admin の全画面で 2 段階認証を必須にする (K2 運営画面の前提)。
  設定 (メールの変更、passkey、2 段目の変更) は本人確認の後にだけできる。ログイン通知、リカバリーコード、メール変更 (7 日間の取り消し)、心当たりがないときの操作を含む。本人確認の手段は未決 (C9)。
  製品上の 2 段階認証と NIST の AAL は分けて書く。「メール＋TOTP」を NIST AAL2 と書かない (D132)。
  現状は、Kratos が password と code だけで、AAL・MFA・step-up は未実装 (`ory/kratos/kratos.yml:49-63`、`driver/src/kratos.rs:93-101`、`server/src/auth.rs:56-61`)。
- **追記 (2027-01-02、単位 S 第 2 部の計画 版 5)**: 設定画面の段 F3 を、F3a (認証手段の設定。単位 S) と F3b (通知とメールの行、C-80〜C-84。単位 M・V) に分ける。両方がそろうまで F3 を完了にしない。設定画面の統合の確認 IT-3 と、この単位の完了点は変えない。
  分け方のほかの決定: [改訂 19](../../shuttlepub/decisions/2026-12-19-emumet-key-admin-auth-flow.md)。
- **出どころ**: grill session `key-lifecycle` の Q8 ([key-lifecycle.json](../interviews/key-lifecycle.json))、および 2026-12-19 のフロー C の確定 (D122〜D132)。旧記述の「admin の MFA (AAL2)」は、D125・D132 で読み替える。
- **完了条件**: 未定。

### `profile-owner-key-rotation`

- **状態**: 候補 (未着手。packet・issue は未作成。記録のみ)
- **内容**: Profile 持ち主による鍵ローテーション (key-lifecycle Q7)。判断は運用開始後。
- **出どころ**: grill session `key-lifecycle` の Q7 ([key-lifecycle.json](../interviews/key-lifecycle.json))。
- **完了条件**: 未定。

### `profile-update-person-delivery`

- **状態**: 候補 (未着手。packet・issue は未作成。記録のみ)
- **内容**: Profile の表示情報を変更したとき (表示名・アイコンなど) の Update(Person) 配送。現状、Emumet が配送するのは Follow/Accept/Reject/Undo/Block の 5 種だけで、Profile を編集しても相手に通知されない (`kernel/src/entity/profile_graph/delivery_job.rs:18-26`)。K2 で作る Update(Person) の配送基盤を流用できる。
- **出どころ**: grill session `key-lifecycle` の事前調査 (Q15 の記録)。
- **区別の注記**: grill (key-lifecycle の Q1・Q5・Q15) が裏付けているのは、現在の配送種別 (5 種) と、鍵変更時の Update(Person) まで。表示名・アイコンの変更時の配送は、grill で決めたものではない別の候補 (事前調査で見つけたもの)。
- **完了条件**: 未定。

### `shuttlepub-instance-keyid-refetch` (仮)

- ShuttlePub repo、未決: 置き場所と細則、出典 Q16b ([key-lifecycle.json](../interviews/key-lifecycle.json))。知らない keyId を受けたら instance actor 文書を取り直す処理 (D96)。packet・issue は未作成。

## 候補 (署名 API の grill、2026-11-29)

grill (session `signing-api`、[signing-api.json](../interviews/signing-api.json)、人が読む整理は [2026-11-29-signing-api-grill.md](../interview/2026-11-29-signing-api-grill.md)) で決めた内容から切り出す単位の候補。
決定は [2026-11-29-emumet-signing-api.md](../../shuttlepub/decisions/2026-11-29-emumet-signing-api.md) (D77-D91)。**ここに書くのは記録にある範囲だけで、単位の名前は仮**
(packet 化のときに確定する)。packet・issue は未作成。
各単位の範囲と未決の参照先は signing-api.json の質問 ID で、packet 化のときは該当する回答を読む。

**実装の順序 (D89、Q19)**: 先行単位 `event-store-revision-integrity` と `key-lifecycle-k2` は、互いに独立なので並行してよい。署名 API (`signing-api`) は、この 2 つの後。
`object-proxy`、`link-consent-flow`、`api-error-problem-json`、`post-relay-receive-scope` と、署名 API との前後関係は、記録にない (packet 化のときに決める)。ただし `object-proxy` の完成は、本番公開の宣言の前提条件 (D79)。
→ **解決: Q23**: `signing-api` と `link-consent-flow` は並行して進める。本物の同意フローから署名までの通し試験は `link-consent-flow` の完了条件。

### `event-store-revision-integrity` (先行単位)

- **状態**: 候補 (未着手)
- **出どころ**: Q16b (D87)。ADR 0006 の訂正 ([0006](../decisions/0006-architecture-realignment-transaction-projection.md) の末尾)。
- **問題**: origin/main `439f747` の調査で、イベントストアの連番性・集約内のコミット順・projection の反映済みの保証が成立していない (反例はコードからの推論で、未再現)。
  署名 API の認可の照合 (projection + 差分、fail closed) は、この修正に依存する。
- **範囲**:
  1. 最初に、反例をテストで再現し、独立にレビューする (high-reasoning)。
  2. 集約ごとに連番 `stream_revision` を持つ。stream-head 行をロックして `head+1` で追記し、`UNIQUE(id, stream_revision)` を張る。全書き手 (復旧 CLI、移行を含む) をこの契約に乗せる。
  3. projection は、連続して適用済みの `applied_revision` を状態と原子的に保存し、欠落があれば進めない。seq の窓は合図に限り、追いつきは集約ごとの範囲読みで行う。既存の行を検査・再構築する。
  4. 照合は、projection・差分・head を同じスナップショットで比較し、欠落があれば拒否する。
  5. 性質テストで、projection と再構成の結果の一致を担保する。
  - 対象の集約: Account・Profile・Metadata・AccountReport・ProfileTransferRequest。
- **計測 (Q20、D90)**: この単位で、現行の経路と新しい方式の p99 を比較する (計測の 2 回目)。
- **依存**: なし。`key-lifecycle-k2` と並行してよい。
- **未決**: 署名 API・S1 の送信許可・link の登録/解除/移管の「全件の再構成の経路」を新しい方式に置き換える作業を、この単位に含めるか、別の単位にするか (Q16b は置き換えを決めたが、単位の切り方は記録にない)。
  **解決: Q16c** ([signing-api.json](../interviews/signing-api.json)): この単位 (`event-store-revision-integrity`) が担当する。共通の読み手 (projection・差分・head を同じスナップショットで照合)、既存の 4 経路 (S1 と link の登録・解除・移管) の全件再構成の置き換え、それらの経路で停止・解除・移管のゲートと排他が弱まっていないことを確かめる回帰テスト。`signing-api` は、新しい署名経路から共通の読み手を使うだけ。
- **完了条件**: 未定 (上の範囲と計測。packet 化のときに決める)。

### `key-lifecycle-k2` (先行単位)

- **状態**: E1 (鍵エンジン・運用) は完了。Emumet issue #140、PR #141 (squash `83bb478`、closeout host `594fe1b`)。結果は [フロー C の決定の追記 (2027-01-02)](../../shuttlepub/decisions/2026-12-19-emumet-key-admin-auth-flow.md) と [evidence](../evidence/2026-12-25-key-lifecycle-k2.md)。
  K2 本体の残りは E2 `key-lifecycle-k2-admin-api` (管理 API、確認 token、通知の送信。packet は未作成)。K2 運営画面 (F5) と緊急用 CLI (E7a) も未着手。署名 API は E2 を待たずに着手できるが、#131 `event-store-revision-integrity` への依存は残る (D148)。
- **決定の経緯**: 詳細は grill session `key-lifecycle` ([key-lifecycle.json](../interviews/key-lifecycle.json)) の Q1〜Q15 で決めた (packet 化のときは該当する回答を読む)。
- **出どころ**: signing-api の Q19、Q20b (D89)、key-lifecycle の Q1〜Q15。
- **2 段に分ける** (key-lifecycle Q15): **K2 本体** (鍵の内部処理、相手への伝達、運営向けの管理 API、自動テスト・E2E・計測・インシデント対応の手順書) と、**K2 運営画面** (emumet-web の鍵管理画面と、/admin の全画面の 2 段階認証の必須化 (D125))。K2 運営画面は、`auth-renewal-mfa` の完了後に行う。
- **範囲 (記録にある範囲)**: K2 (鍵の更新・失効) の範囲は、instance 鍵だけでなく **Profile 鍵の更新・失効**にも広げる。
  K2 で決まる鍵のモデルは、複数の鍵、scheme ごとの unique、鍵ごとの keyId、旧鍵の公開を重ねる期間、actor 文書での複数鍵の公開、Profile 鍵の `PreparedSigner` キャッシュ。
- **背景 (Q19 の調査)**: Profile 鍵は DB で 1 Profile あたり active 1 本に制限されている (部分 unique index)。`key_id_uri` は Profile ごとの固定値。
  既存の `sign_as_profile` は毎回 KDF で復号しており、ADR 0003 の方針と矛盾する。
- **決定の参照先**: 決定の索引は [2026-11-29-emumet-key-lifecycle.md](../../shuttlepub/decisions/2026-11-29-emumet-key-lifecycle.md) (D92〜D101)。2026-12-19 のフロー C の確定 ([2026-12-19-emumet-key-admin-auth-flow.md](../../shuttlepub/decisions/2026-12-19-emumet-key-admin-auth-flow.md)、D122〜D132) が、保持期間 (約 1 日)、すぐ失効、本人確認 (直前 15 分)、/admin の 2 段階認証について、この索引の旧記述より優先する。`sign_as_profile` の置き換えの帰属は K2 (key-lifecycle Q1)。暗号実装 (aws-lc-rs) への移行の範囲と鍵長は、key-lifecycle の Q12・Q13。instance 鍵のローテーションは Q16 (post-relay の契約に、知らない keyId を受け取ったら instance actor 文書を取り直す、を加える)。
- **未決**: Q16 の ShuttlePub 側の取り直しの実装を、どの単位に置くか (記録にない)。
  **解決: Q16b** ([key-lifecycle.json](../interviews/key-lifecycle.json)): ShuttlePub repo の別単位で扱う (下の `shuttlepub-instance-keyid-refetch` (仮))。この単位 (K2 本体) の完了条件は Emumet 側の挙動まで (事前公開の間は新しい鍵で署名しない、post-relay を止めない、retired から revoked への遷移、待ち時間と保持期間が設定値、契約の写しと整合)。15 分・7 日の決め直しは、K2 本体の完了に含めない (ShuttlePub の受け口ができた後に、その単位か連合 E2E で行う。本番公開の前に一度、両側がそろった状態で切り替えを確認する)。
- **依存**: K2 本体は、なし (`event-store-revision-integrity` と並行してよい)。K2 運営画面は、`auth-renewal-mfa` の完了後。本番公開の宣言の前提条件 (D79 の 6) は、K2 本体と K2 運営画面の両方の完了と読む (key-lifecycle Q15)。署名 API は、K2 本体が完了すれば着手できる。
- **完了条件**: key-lifecycle の Q15 を参照 (K2 本体: 自動テスト、E2E、計測、インシデント対応の手順書、運営向けの管理 API。K2 運営画面: 鍵管理画面と /admin の 2 段階認証の必須化)。

### `signing-api`

- **状態**: 候補 (未着手)。**依存の 2 単位 (上の 2 つ) の後に着手する** (D89)。
- **出どころ**: grill 全体 (D77-D91)。
- **範囲**: ShuttlePub 向けの代理署名 API。細部の参照先は signing-api.json の次の回答: Q1・Q7・Q9 (認可・認証・トークン)、Q12・Q12b (署名方式と応答の形)、Q13・Q14 (許可する type と宛先の検査)、Q15 (エラーと再試行の分類)、
  Q16・Q16b・Q17 (バッチ・SLO・照合・レート制限)、Q18 (監査と台帳)、Q19 (鍵の契約)、Q21 (unlink・停止の後の Delete と Undo)。
  経路には、本番公開までは版も unstable も付けない (D78)。旧 Account の署名 API の 410 ルートは、この単位で削除する (D77)。
  契約の正本 (本文・schema・fixture・署名ベクトル) は host の `intents/shuttlepub/contracts/` 配下に置く (ディレクトリ名は未決)。
- **完了条件 (Q20)**:
  - 実装に入る前に、現行の経路で p99 と署名 1 件の処理時間を計測する (マイクロベンチは 2026-11-29 に実施済み。参考値は Q20)。
  - 自動テスト: Host の導出ベクトルを入れた fixture、全 type の fixture と type ごとの最小 shape の検証、ShuttlePub のモックと Emumet の実装が同じ fixture を通る適合テスト、
    方式追加に備えた適合テスト (`scheme`・`scheme_not_supported`)、projection と再構成の一致の性質テスト、失効が署名中の鍵を追い越すときと壊れた鍵の行の挙動。
  - 負荷試験で SLO (p99 100ms、エラー率 0.1% 未満) を満たし、暫定値 (バッチの上限 20、共有バケットの持続・バースト、鍵のキャッシュの上限・TTL、台帳の保管 90 日の行数見積もり) を確定して記録に反映する。
    SLO に届かない場合の逃げ道 (バッチの上限を下げる、台帳の書き込みを 1 要求 1 文にまとめる) は、そのときユーザーに確認する。
  - 台帳 (または deletion marker) の同期書き込みが失敗したら、署名を拒否して `signing_unavailable`。
- **本番公開前の QA (D41) に回す**: RFC 9421 の既存の署名処理が本文 digest を束縛していない点の確認 (方式追加の時)、Misskey・Sharkey・Akkoma の受信対応 (Cavage `rsa-sha256`、Ed25519、RFC 9421)。
- **依存**: `event-store-revision-integrity`、`key-lifecycle-k2` (K2 本体の完了で着手できる。key-lifecycle Q15)。link のトークン (`link-consent-flow`) との前後関係は、記録にない。
  **解決: Q23**: `link-consent-flow` とは並行して進める。通し試験は `link-consent-flow` 側の完了条件。
- **順序**: 並行 (Q23)。
- **通し試験**: `link-consent-flow` 側 (Q23)。この単位は Q7・Q8 形式のテスト用 JWT (`link_id` 等の claim を含み、JWKS で検証できるもの) で単体完了とする。テスト用 JWT の単体試験成功を、同意フローや ShuttlePub モックとの適合成功と読み替えない。
- **未決・実装時の確認**: signing-api.json の各回答の「実装時の確認事項」(Q21 の origin の照合と Account の Deactivated を含む)。body の転送表現 (JSON オブジェクトか base64 か) は json に明示がなく、未決 (関連: Q13・Q15・Q20)。→ 解決: Q13b (JSON 文字列、上限 1 MiB)。
  **解決: Q22** ([signing-api.json](../interviews/signing-api.json)): link 作成時に `metadata.origin` と `client_id` を保存し、署名時および client 削除後の Delete・Undo もその値で照合する。ドメイン移転と運営者の一括移行は `link-origin-migration` (仮) の候補とし、実行単位は未決。
  **解決: Q24** ([signing-api.json](../interviews/signing-api.json)): 契約の正本は `intents/shuttlepub/contracts/emumet-signing-api/` とし、`README.md` (目的・写しの扱い・関連 Q/D の索引)、`spec.md` (本文)、`fixtures/` (schema・正例/負例・署名ベクトル) を置く。ファイル名・ディレクトリ名に版を付けず、本番公開の宣言 (Q4) で版を付ける。写しに commit・checksum を記録する手順は Q4 の保留のまま。
  **解決: Q25** ([signing-api.json](../interviews/signing-api.json)): Account の Deactivated 後も D91 の条件で、その link の名前空間内の Delete・Undo を署名する。Q22 の保存済み `client_id`・origin を照合し、レート制限・台帳記録を行う。Delete の場合だけ marker を付け、actor 自体の Delete は拒否し、送信義務は設けない。
- 追加候補 `quote-authorization`（仮）: FEP-044f の QuoteRequest / Accept / Reject / QuoteAuthorization の Delete を署名可能 type に追加し、承認付き引用に対応。根拠 Q26 の 8。

### `link-origin-migration` (仮)

- **状態**: 候補 (未着手。packet・issue は未作成。記録のみ)
- **出どころ**: signing-api の Q22。
- **範囲 (記録にある範囲)**: ShuttlePub が client 資格情報で旧 origin から新 origin への移転を申請し、Emumet は旧・新両方の well-known で `client_id`・新旧 origin・nonce による同意を確認する (旧 origin の同意必須。HTTP リダイレクトだけでは認めない)。暫定の猶予期間中にユーザーと運営者へ通知して取消を受け付け、期間後にその client の全 link の origin を監査付きで一括更新する (link_id は維持)。Hydra の `metadata.origin` も新 origin にそろえる。自動証明できない場合等のため、運営者による client 単位の一括移行も用意し、理由・監査・確認トークン・admin 通知は key-lifecycle Q8 と同水準にする。自動申請が使える場合も運営者判断で実行できる。
- **未決**: 移転申請 API と well-known の形式 (パス・署名の有無)、猶予期間の値、通知手段、Hydra の `metadata.origin` をそろえる手順、移転中の配送の扱い、実行単位 (`signing-api` か別単位か)。
- **完了条件**: 未定。

### `object-proxy`

- **状態**: 候補 (未着手)。本番公開の宣言の前提条件 (D79 の 5)。
- **出どころ**: Q13 (D85)、Q4 (D79)、ADR 0003。
- **範囲 (記録にある範囲)**: `/objects/<link-id>/…` への GET への応答と、deletion marker の読み出し。ADR 0003 の透過リバースプロキシの方針 (document `id` と要求 URL の完全一致、`attributedTo` の正当性、upstream のリダイレクトは拒否) に従う。
  deletion marker (`object_id / profile_id / link_id / deleted_at`) は、`signing-api` が署名した Delete について、署名の前に記録する (期限なし)。削除済み object の URL には Tombstone または 410 を返す (ADR 0003)。
- **依存**: marker の書き込みは `signing-api`。この単位の詳細 (範囲・完了条件) は、grill では決めていない。
- **完了条件**: 未定。
- **完了条件の候補 (2026-12-15、[shuttlepub の D116](../../shuttlepub/decisions/2026-12-15-emumet-link-management-flow.md))**: 404 になった link を連携の一覧から外す (一覧に出す行を決める関数を更新する)。

### `link-consent-flow`

- **状態**: 進行中 (U1・U2・U3・U5・U6・U7A・U8・MX 完了、U4 未完了。U4 は signing-api 待ち (signing-api は event-store-revision-integrity (#131) と `key-lifecycle-k2` (#140) の後に着手))。U1: Emumet PR #134 (squash `71c54c3`、closeout host `122991d`)。U2: shuttlepub-frontends PR #60 (squash `00b0caa`、issue #58、closeout host `f6cc589`)。U3: shuttlepub-frontends PR #63 (squash `35c356d`、issue #62、closeout host `3dca7cb`)。
- **出どころ**: Q10、Q11、Q7、Q9 (D82・D83)。
- **範囲**: link は同意フロー (authorization code) でのみ作る。`POST /api/v1/profiles/{nanoid}/links` を削除し、`GET` と `DELETE` は残す。承認時に同じ transaction で link を作り、claim (`link_id`、Profile の actor URL、scope) を付ける。
  origin は client の `metadata.origin` から決め、同意画面で Profile を選ぶ。link の同意は remember=false。最初は `trust_mode=3` の束を付与する。すでに active なホームを持つ Profile は、選択できないか、エラー。
  E2E は、Hydra 上のテスト client (運営者登録と同じ方式) に書き換える。
  **FE の作業を含める**: shuttlepub-frontends の `apps/emumet-web` の同意画面に、Profile 選択を足す (変更の範囲は実装時の確認事項)。
  運営者による client 登録は、暫定では Hydra の管理 API で行う。署名用の client の要件は、運営者だけが登録する、scope は固定、`skip_consent=false`、grant は authorization_code と refresh_token の 2 つだけ、`metadata.origin` は必須。
  既存の `register-hydra-client.ts` は `skip_consent: true` なので、参考にするのは管理 API の呼び方だけで、設定の値は同じにしない。
  **`POST_RELAY_ALLOWED_ORIGINS` を link 登録の許可に使わない** (その用途は廃止する。link の origin は client の `metadata.origin` から決まる)。転送の許可の置き換えは `post-relay-receive-scope` で行う。
- **実装時の確認事項**: 承認後にコードが交換されないときに残る link の扱い、同意画面の変更範囲、remembered consent、並行 refresh の競合、JWKS の初回取得。
- **依存**: 記録にない (packet 化のときに決める)。
  **解決: Q23**: `signing-api` との前後関係は並行。本物の同意フローから署名までの通し試験はこの単位の完了条件とする。
- **順序**: 並行 (Q23)。
- **通し試験**: `link-consent-flow` 側 (Q23)。本物の同意フローから署名までを完了条件に含め、本番公開前の QA と連合 E2E (D79) で必ず通す。
- **完了条件**: 未定。
- **分割 (2026-12-15、[shuttlepub の D102〜D111](../../shuttlepub/decisions/2026-12-15-emumet-link-consent-flow.md))**: この単位は次の 4 つの実行単位に分ける。
  上の「範囲」「順序」「通し試験」「完了条件: 未定」は、この分割で置き換える。範囲と受入は、D102〜D111 と、同意 API の契約
  (`intents/emumet/contracts/link-consent-api/`。H-b で新設) を正とする。画面の文言とモックは host に置かない。
  - `link-consent-server` (U1、Emumet): 同意 API (GET・POST)、link の行の列 (client_id、origin、`connect_url`、client の表示名、公式の印、`private_requested`、4 つの許可、`grant_*`)、
    `trust_mode` の廃止と旧 link の移行 (D103)、`grant_id` の claim と切り替え (D110)、確定の方式 (D111)、受付の後の配送での非公開 (D103)、
    フロー B と共有する基盤 (監査の表、非公開の変更の port、組織の権限の helper、problem+json の helper、同意で link を作る試験の helper)。
    `POST /api/v1/profiles/{nanoid}/links` の削除。依存: H-b、V0 (Hydra の実機確認)。`signing-api` の着手を待たずに進める。
    - **状態 (U1)**: 完了。Emumet PR #134 (squash `71c54c3`、issue #132、closeout host `122991d`)。フロー B (`link-management-server`) の着手条件 (U1 のマージ後) を満たす。
  - `link-consent-web` (U2、shuttlepub-frontends): 同意の BFF と画面、emumet-web の `return_to`、mock と visual。依存: H-b の契約の例。U1 とは並行で公開してよい。
    - **状態 (U2)**: 完了。shuttlepub-frontends PR #60 (squash `00b0caa`、issue #58、closeout host `f6cc589`)。
    - **状態 (MX、link-consent-mock-v9-web)**: 完了。shuttlepub-frontends PR #70 (issue #69、head `99242654b3bae9267151cf65d51ef7b0a65ed5a7`、squash `e8e2bd3c09db09b6d0fad5c56879f0cd19e06661`、closeout host `9efcb5ccfd322e7ca464bb63f4d31583bcbaadcb`)。R3 合格、CI 8 checks pass、実 Kratos E2E phase 1 が 34 passed・phase 2 が 3 passed・skip 0。D104・D109 B に沿う挙動と E-1 の障害時再送を確認。詳細は [MX closeout evidence](../evidence/2026-12-24-link-consent-mock-v9-web.md)。
  - `link-consent-real-e2e` (U3、shuttlepub-frontends): 本物の BFF・Emumet・Hydra・Kratos を通した往復、競合と障害、Profile を作って戻る動き。依存: U1、U2。
    - **状態 (U3)**: 完了。shuttlepub-frontends PR #63 (squash `35c356d`、issue #62、closeout host `3dca7cb`)。同じタブの往復と 20 秒 TTL の実測は [決定の追記](../../shuttlepub/decisions/2026-12-15-emumet-link-consent-flow.md) と [証拠](../evidence/2026-12-18-link-consent-real-e2e.md) に記録。
  - **RE-04「別のアカウントで続ける」 (2026-12-19、[shuttlepub の D121](../../shuttlepub/decisions/2026-12-15-emumet-link-consent-flow.md)、契約 `link-consent-api` の E11)**: U3 が未達とした「別のアカウントでログイン」の導線 (U3 の記録の「別アカウント」) を、次の 2 つの単位に分けて引き継ぐ。
    実機の事前実測 (P0) は [evidence](../evidence/2026-12-19-switch-account-checks.md) (P0-1〜P0-4 は成立、SPA の `prompt` は採用 2)。P0-5 は、今の BFF の `/auth/logout` が Kratos の session を失効させないと分かった (clarifications の C6。Kratos の logout はユーザーの決定で「通常のログアウトもあわせて直す」、U8 で 1 つの実装を切替と通常の `/auth/logout` の両方で使う)。
    - `link-consent-switch-account-server` (U7A、Emumet): 引換券の発行・引換、確定との排他 (同じ advisory lock)、GET の G2 と選択 POST の 5′、再開の URL の導出、4 列の migration、契約の写し、順序付きの競合試験 (DR-1〜10)。
      依存: D121・契約 E11 (H-A)。U8 の前にマージする。
      - **状態 (U7A)**: 完了。Emumet PR #139 (issue #138、head `fd541095377406b53e58ca27db7f3dc496109fa3`、squash `8a3e4dd55439c0848751bd880ff6f42e1d93b507`、host closeout `d47e475a0607a4ffd127e5536b9ec59d5ab5b0d6`)。R2 を通過し、CI 22 checks はすべて success。受入と非ブロッキングの観察は [U7A closeout evidence](../evidence/2026-12-19-link-consent-switch-account-server.md)。**U7A の closeout 時点では** U8 は未完了だった (U8 は次項に別記)。
    - `link-consent-switch-account-web` (U8、shuttlepub-frontends): BFF の切替の経路・引換券の cookie・認証世代・実 E2E (SW-1〜)。依存: U7A のマージ、`link-management-web` (U6、`b8e296d`。済) のマージ後の main、Kratos の logout は決定済み (C6、packet に反映済み)。**U7A のマージの後に packet を公開する** (packet は draft まで済み)。
      - **状態 (U8)**: 完了。shuttlepub-frontends PR #67 (issue #66、head `821fa98da9289bb79959bd8ddb5228e131a94eb7`、squash `209281b2469917e1d0237656b0452ea2bd8093b8`、host closeout `1ddb184651b4c6a245f94dbe16518f1cb35e1535`)。R2 合格 (R1 の must 3 件を解消、新しい must なし)、CI 7 job pass。実 Kratos E2E は phase 1 が 33 passed、expiry phase 2 が 3 passed、skipped 0。受入と残る観察は [U8 closeout evidence](../evidence/2026-12-19-link-consent-switch-account-web.md)。これで RE-04 は完了。U4 が未完了のためフロー A 全体は進行中。
    - **順序**: P0 → H-A → U7A → U8。`link-management-org-name-web` (U9) は U8 と並行して進められる。
  - `link-consent-signing-e2e` (U4、shuttlepub-frontends。U3 の環境を使う): 同意から署名までの通し。依存: `signing-api` (#131 と `key-lifecycle-k2` の後)、U1、U2、U3。
  - **通しの完了 (L-5)**: U1 だけが通っても、通しで完了とは数えない。Q23 の「通し試験は `link-consent-flow` の完了条件」は、**U4 の完了条件**に読み替える
    (`signing-api` の単体の完了がテスト用 JWT でよい点は変えない)。
  - **順序**: (H-a ‖ V0) → H-b → H5 → U1 ‖ U2 → U3。U4 は `signing-api`、U1、U2、U3 の後。U1 と U2 の並行の公開は、WIP の上限を超える承認済みの例外 (`--allow-wip-cap-override`)。
  - フロー B (連携の管理) は別の記録 ([shuttlepub の D112〜D116](../../shuttlepub/decisions/2026-12-15-emumet-link-management-flow.md)。下の `link-management-server`、`link-management-web`)。U1 の共有基盤を使うので、その単位は U1 のマージ後。

### `link-management-server` (U5)

- **状態**: 完了。Emumet PR #135 (squash `7467e9a`、issue #133、closeout host `9118c6a`)。U6 (`link-management-web`) の U5 マージ依存を満たす。
- **出どころ**: 連携管理フロー (フロー B)。決定: [shuttlepub の D112〜D116](../../shuttlepub/decisions/2026-12-15-emumet-link-management-flow.md)。
- **範囲** (Emumet): link 管理のサーバー側。
  - 一覧 GET の拡張 (閲覧者の権限と組織での role、コレクションの保持者、各行の許可と snapshot、再連携の可否。一覧で Hydra を呼ばない)、
    非公開を切り替える PATCH (新設。D113)、DELETE の意味の変更 (解除済みは 409。D114)。
  - 権限 (組織は Owner/Admin、Member は閲覧のみ、停止・BAN 中も操作可。D115)、監査の記録、一覧に出す行を決める 1 つの関数 (D116)、
    解除時の Hydra の失効 (最後の 1 本を 0 本にした解除だけ。並行や再連携と重なっても、後の付与を巻き込まない。D114)、openapi と `docs/home-links.md` の更新。
  - `unlink_reason='operator'` は読み取りと表示だけ (書き込む経路は下の「運営向け link 切断」)。
- **依存**: `link-consent-server` (U1) のマージ、D112〜D116。署名 API 本体 (`signing-api`)・K2 には依存しない。
  U1、`signing-api` と同じファイル (link の kernel・driver・service・route・schema、`openapi.json`) を触るので、後からマージする方が rebase する。
- **完了条件**: packet 化のときに決める (権限の組み合わせ、組織の role の競合、解除の並行、非公開の取り消しと配送、失効の順序付き試験、一覧の状態、既存の回帰を skip 0 件で通す)。

### `link-management-web` (U6)

- **状態**: 完了。shuttlepub-frontends PR #61 (issue #59、squash `b8e296d6285641462f2f906b6c8adef06de265fc`)。[実装・受入 evidence](../evidence/2026-12-19-link-management-web.md)。
- **出どころ**: 連携管理フロー (フロー B)。決定: [shuttlepub の D112〜D116](../../shuttlepub/decisions/2026-12-15-emumet-link-management-flow.md)。
- **範囲** (shuttlepub-frontends): Profile 詳細の連携の管理 (一覧、連携先の詳細、解除の確認)。BFF の GraphQL (一覧・非公開の切り替え・解除) と、
  Emumet のエラーを `extensions.code` に写すこと、状態を持つ mock と mock 専用の scenario、visual の登録と照合、producer の pin の更新。
  画面の文言とモックは host に置かない。組織コンテキストの切り替えの導線は作らない (D115)。`Route.purs` に管理画面用の URL を足さない。
- **依存**: `link-management-server` (U5) のマージ (pin)、`link-consent-web` (U2) のマージ、D112〜D116。
- **完了条件**: packet 化のときに決める (結果ごとの表示、取り直し、visual の登録と状態×結果×幅の照合、操作の照合)。

### `link-management-org-name-server` (U7B)

- **状態**: 完了。Emumet PR #137 (issue #136、squash `765d7320afe789ab9f4c153941108870f08205b8`)。[実装・受入 evidence](../evidence/2026-12-19-link-management-org-name-server.md)。
- **出どころ**: 連携管理フロー (フロー B)。[shuttlepub の決定](../../shuttlepub/decisions/2026-12-15-emumet-link-management-flow.md)の「モック B v3 との照合からの追記」 (U6 のモック照合の差異 D3、ユーザー判断)。
- **範囲** (Emumet): 一覧 GET の `viewer` に `org_name` を足す (組織の Profile は組織 Account の name、個人は null。`org_role` と同じ transaction・条件)。`openapi.json` と `docs/home-links.md` の更新。PATCH・DELETE・権限・エラーは変えない。
- **依存**: `link-management-server` (U5) のマージ (済)。
- **完了条件**: packet 化のときに決める (組織の Owner・Admin・Member と個人の値、同意 API の `org_name` との一致、既存の挙動の回帰、openapi の更新)。

### `link-management-org-name-web` (U9)

- **状態**: 完了。shuttlepub-frontends PR #65 (issue #64、squash `4efa0fd5d672ac70ed3dbc0dc66430c9a3ee1aff`)。[実装・受入 evidence](../evidence/2026-12-19-link-management-org-name-web.md)。
- **出どころ**: 同上 (差異 D3)。
- **範囲** (shuttlepub-frontends): 組織の Profile の連携の一覧と詳細に組織名を表示する (個人には出さない)。producer の pin 更新、BFF・GraphQL・SSR fixture・mock・visual の更新と、モック B v3 との照合表。
- **依存**: `link-management-web` (U6、frontends PR #61 で完了) と `link-management-org-name-server` (U7B、Emumet PR #137 で完了) のマージ (充足)。
- **完了結果**: OW-1〜OW-6 を受入。差異 D3 は解消し、確定制約 C-B9 によりこの U9 closeout 時点でフロー B 全体の受入が完了した。

### 運営向け link 切断 (仮)

- **状態**: 候補 (未着手。詳細は未決)。
- **出どころ**: [shuttlepub の D116](../../shuttlepub/decisions/2026-12-15-emumet-link-management-flow.md)。
- **範囲 (記録にある範囲)**: 運営による切断 (`unlink_reason='operator'` を書くこと)、client の削除と object の 404 化をあわせて行うこと。
  `link-consent-server` が値を予約し、`link-management-server`・`link-management-web` が読み取りと表示だけを実装する。書き込む経路はこの候補が作る。
- **依存**: 記録にない。`object-proxy` (即時遮断の実装) との前後関係も未決。
- **完了条件**: 未定。

### `api-error-problem-json`

- **状態**: 候補 (未着手)
- **出どころ**: Q15 (D86)。
- **範囲**: Emumet の API 全体 (`/api/v1` を含む) のエラーを RFC 9457 (`application/problem+json`、拡張メンバー `code`) にそろえる。互換は持たない (P0)。shuttlepub-frontends の BFF のエラー処理の修正を含める。
  作業単位を分けるときに、現行の `/api/v1` のエラーの形を確認する (Q15)。
- **依存**: 記録にない。署名 API の単位とこの単位は、どちらも Q15 を参照する。
- **完了条件**: 未定。

### `post-relay-receive-scope`

- **状態**: 候補 (未着手。詳細は未決)
- **出どころ**: Q10 (D83)。
- **範囲 (記録にある範囲)**: 転送の許可 (現行は `POST_RELAY_ALLOWED_ORIGINS`) を、`emumet:receive.inbox` (scope) に置き換える作業を残す。
  `POST_RELAY_ALLOWED_ORIGINS` の「link 登録の許可」という用途は、`link-consent-flow` で使わなくなる (署名 API の grill で決定)。
  **転送先の SSRF・DNS の適格性の検証は維持する**。この単位の設計 (置き換えの方法・移行) は、grill では決めていない。
- **依存**: 記録にない。
- **完了条件**: 未定。

### 他のドメインへの引き継ぎ (Emumet の単位ではない)

- **Stellar の open registration** (D83 の最終形): 受付口と対応表は Stellar が持つ。引き継ぐリスク 5 点 (似た origin による同意フィッシング、大量登録と使われない client の掃除、`redirect_uris` の正規化の検証漏れ、
  悪意ある client への対処が事後になること、対策案) は、[決定](../../shuttlepub/decisions/2026-11-29-emumet-signing-api.md) の D83 に記録した。
- **ShuttlePub 側の導入手順と時期は、この grill の対象外** (P1-prerelease・Q3・Q6a・Q8)。ShuttlePub のモックが、署名 API の契約の fixture を通ること (D78) は、この grill で決めた。
- **運営者の作業 (単位ではない)**: 本番公開の宣言 (D79。前提条件 6 つ) は、運営者が host に決定記録として commit する。

## 初回リリース (publish 対象外の運用作業)

### `emumet-first-release`

- **状態**: 未着手。`emumet-release-container` (#110、完了) が作ったリリース機構を使い、初めて `v*` タグを push する作業。
  タグの push と GHCR の公開範囲の変更は、それぞれユーザーの明示許可が要る ([operations/release.md](../operations/release.md) の「Not done / pending」)。
  packet は作らない (Emumet のコード変更を伴わない運用作業のため)。コード変更が必要になったら別の packet にする。
- **範囲**: 初回の `v*` タグ (CalVer) の push と GHCR への公開、GHCR パッケージの公開範囲の変更と匿名 pull の確認、
  D53 の `dev` ブランチ新設と dev イメージ公開の開始 (初回リリースと同時)。
- **完了条件 (D68 を含む)**:
  - 上の範囲の作業が、ユーザーの明示許可のもとで行われ、結果が [operations/release.md](../operations/release.md) に記録されている。
  - **`POST_RELAY_INBOX_ENABLED` の扱い (D68、[決定](../../shuttlepub/decisions/2026-11-21-emumet-p1-open-items.md))**:
    リリースの時点で ShuttlePub の転送の受け口がそろっていれば、`POST_RELAY_INBOX_ENABLED=true` にする
    (オンにする条件: 受け口の実装とデプロイ、`PUBLIC_BASE_URL`・サーバー鍵・許可 origin・承認済みのホームの link・容量の確認、
    連合 E2E が通っていること)。そろっていなければ、`POST_RELAY_INBOX_ENABLED` がオフのままであることと、その理由
    (ShuttlePub の受け口がまだなく、オンにしても送信が失敗して隔離に溜まるだけになる) を、リリースノート
    (GitHub Release の本文) に書く。どちらの場合も、この項目の完了時にどちらだったかを記録する。
    オフのまま出した場合は、受け口の完了時にオンにする作業が roadmap の「転送の受け口」の完了条件に残る。
  - **追記 (2026-11-29、署名 API の grill。Q4・P1-prerelease、D78・D79)**: 上の D68 のオン・オフに関係なく、GitHub Release の本文に「本番公開前の版は互換性を保証しない」と書く。
    Emumet の初回リリース (CalVer タグ・GHCR 公開) は開発用の配布物で、互換性維持の起点ではない。
- **依存**: `emumet-release-container` (完了)。D68 の判断には、ShuttlePub の転送の受け口 (roadmap P1) の状況の確認が要る。

## Deferred(open question 解消が先)

| feature | ブロッカー |
|---|---|
| post-relay | **P1 Emumet 側の実装・受入完了**: C0/K1/L1/Q1/S1/I1 はマージ済み (Emumet PR #115 `f8fe0b4`、#119 `24a65ae`、#120 `a625d59`、#122 `7efe25c`、#125 `e26fced`、#126 `b054788`)。B1 (issue #127) は PR #129・squash `5b0b7b5`、T1 (issue #128、モック受け手を使う E2E) は PR #130・squash `439f747` でマージ済み。転送契約などの基本方針は D61–D67 で確定。**残件**: K2 (鍵の更新・失効。→ 2026-11-29 の訂正を参照: 範囲を Profile 鍵にも広げた。D89、上の `key-lifecycle-k2`)、ShuttlePub 側の受け口、連合 E2E、署名 API と sharedInbox (P2/P3)。`POST_RELAY_INBOX_ENABLED` は既定オフとし、ShuttlePub の受け口・必要な運用準備・連合 E2E がそろったら有効化する (D68、host commit `da15c2e`)。**作業基盤の残件**: team-mode の `stalled-work` 診断が `shuttlepub` domain に設定された `solo-conductor` を unknown mode として拒否する既知の intent-cli / host team-mode 設定の問題。Emumet の製品不具合ではなく、未修正。 |
| shuttlepub-link | 連携先との認証方式、ShuttlePub 本体側の実装状況。**再開条件: 同上 (C2 と同時)** (2026-08-12 grill) (→ 2026-11-29 の訂正を参照: 認証方式は Hydra の OAuth で確定 (D82・D83)。link の作り方は上の `link-consent-flow`) |

## Host-only(publish 対象外)

- docs 同期: ShuttlePub/document の data-structure.md が実装より古い
  (Moderation「未実装」記載、StellarAccount の再解釈)。Emumet issue ではなく
  document リポジトリ側で対応する。

## フロー C の実装結果と残課題 (2026-12-25 記録)

決定は [フロー C の追記 (2026-12-25)](../../shuttlepub/decisions/2026-12-19-emumet-key-admin-auth-flow.md) にある。この節は、実装の結果と残課題だけを置く。

### 実装結果

- **E4 認証メールの配信** (Emumet PR #143、issue #142、unit `auth-mailer`): マージ済み。squash `4f7f1383bfc02c16c800c19d6a2af93ba97481c8`。承認は R2 Reviewer run-01map29t608zedzy4frrsskbh3。host の closeout 記録は fbd28ba。
  - 順序の逸脱: `automation pr-transition --transition approved` をマージの後に実行した。影響はない。
  - closeout はユーザー本人が実行した。実行審査が自動の closeout を 2 回拒否したため。

- **E1 鍵エンジン・運用** (Emumet PR #141、issue #140、unit `key-lifecycle-k2`): マージ済み。squash `83bb4781f16f2e89f799d7ebc9cd81af322ae96c`。承認は R3 Reviewer run-01map6dkvfyhw19n38b9w89mya。host の closeout 記録は 594fe1b。計測 (M-a・M-b) と連合 E2E の結果は [evidence](../evidence/2026-12-25-key-lifecycle-k2.md)。

### 残課題

- M-a の測り直し: 同時処理数 c=2 が 6 回中 3 回不合格で、上限を U=1 にした (c=1 と c=4 は合格、c=8 は不合格)。環境の揺らぎを疑っているが、原因は不明。U を上げるなら c=2 と c=4 を同じ条件で測り直す (question-1fdfd77bf48743c56883fcf1387a491f-0)。
- Misskey と GoToSocial が RSA-3072 の鍵を受け入れるかは未確認 (key-lifecycle の Q13)。E1 の連合 E2E の相手は Mastodon と Iceshrimp だけ。
- R の決定: D150 は候補で未採番。Q-R1〜6、10 分、v12、R 要件 3 点 (question-a178b6b8…-0/-1/-2)、M4 (question-48ade593…-0)、U1 = 専用設定 (question-80fa1b8f…-0)。
- 段 0 の evidence と P1〜P6。
- E1 の段割当の lane 判断。
- L-5 案 A。
- E3 U1: 本番 identity がない。
- N9 (改訂 1 で撤回した部分を除く)。
- flaky: `a_worker_that_lost_its_lease_while_signing_does_not_send` が不安定。
  **解決: Emumet PR #141** (squash `83bb478`): 各 worker が 1 回に 1 件だけ job を取るよう試験を直した。
- E4-OBS (lane 判断)。
- Mastodon の挙動: 即時ローテーションの直後、キャッシュしたアクターを最長約 1 日取り直さず、新鍵署名の配送が 401 になり得る (E1 K2-09)。製品対策は未追加。
- (2027-01-02 追記、**推測**) 鍵ローテーション直後、Mastodon の RefollowWorker (再フォローの Follow→Accept) が完了する前に届いた投稿は、フォロー関係なしとして捨てられうる (E1 K2-09 の近く)。CI lane の手元再現 (Key rotation 試験の失敗: 受信は 202、401 なし、180 秒後も DB に投稿なし) からの見立てで、捨てた記録は確認していない。実際の運用の投稿にも起き得るかは推測。
- Post-relay E2E の 401 (`no JWKS key found for kid`) が JWKS の warm-up で直ったかは未確定。
- Post-relay E2E `leak::case30` が待機の競合で不安定。PR #141 の CI で 1 回失敗し、再実行で成功。見立ては Reviewer run-01map6dkvfyhw19n38b9w89mya。
  **解決: Emumet PR #154** (squash `7f04653`): 再試行の結果が記録されるのを待ってから前倒しするよう試験を直した。
- E1 の状態表示: W が足りない準備が残る間は、別の段が進んでも `interrupted(version_missing)` のまま表示する。後続の状態表示の仕様で扱う。
- reencrypt runner の acquire: W を失った lease 保持者で早期に return し、満了まで待つ可能性。Advisor run-01many991jmsr72w0hejdzfqb9 の指摘。再現は未確認。
- intent-cli 改善候補: closeout の実行審査で証拠を求められる件。
- テスト用の TRUNCATE 一覧 (Emumet `server/src/route/test_mode.rs:104`、`server/tests/support/db.rs:21`) に、E4 の `auth_mail_outbox`・`auth_mail_permits` と、E1 の鍵の表 (`master_key_*`、`key_operations` など) が入っていない。test-mode の reset 後に行が残る。本番には影響しない。出どころ: PR #141 の取り込み確認 Reviewer run-01mapq2rd78hhdz3xmvj3rqnzb (任意の指摘)。
- **Emumet CI で鍵関連の非公開 job の試験出力が公開ログに出る経路** (フロー C で受領、lead 指示。修正単位は未定)。調査対象: Emumet main `83bb4781f16f2e89f799d7ebc9cd81af322ae96c`、ShuttlePub/workflows `5be8e4cb`、調査 run `run-01maxjfadbm38h8ntqd4shmvm8`。資料: `.ci-audit-emumet/inventory-k141.md:505-525,581-585`。
  - coverage (main push / PR) は Key lifecycle DB の required 207 件中 205 件を `cargo llvm-cov` で実行し、失敗時出力が公開される。実例 run `51704870726` では MP2 の失敗に panic 位置・localhost URL・timeout が含まれる。通常の check も一部を重複実行する。
  - Key conformance 5b は非公開方針のコメントに反し、失敗時に `key-lifecycle.yml:130-134` でログ末尾 40 行を公開する。`server/tests/key_ops_multiprocess.rs:140-158` の assertion は試験サーバーの `self.logs()` 全文を含む。PostgreSQL service の `docker logs` から SQL の `STATEMENT` / `DETAIL` も公開され、cutover・post-relay-storage はログを artifact 化する。Codecov は LCOV のみで、失敗時は upload が skip。
  - 本物の秘密鍵・資格情報・個人情報の漏出証拠はない。漏れうるのは試験値と診断情報。
  - 修正候補 (優先順): 1) 5b の tail 削除 (小)、2) MP2 の `self.logs()` 全文を固定分類・HTTP status に限定 (小)、3) coverage を ShuttlePub/workflows の非公開境界に通す (小〜中)、4) check・DB job・ログ artifact に拡張 (中)、5) PostgreSQL service logs の見直し (中)。いずれも E3 の変更ファイルとは重ならない。未決: 非公開要件を試験値まで適用するか、生出力全体に適用するか。

### 後続課題 (2027-01-02 追記、フロー C の単位 A・S の実装から)

- Emumet `docs/key-operations-runbook.md:140` と `docs/instance-identity.md:34`: 通常の切替で旧鍵の暗号文を消す時期が「約 1 日後、revoked のとき」と読める。実装と D148 は、切替で retired になるとき (`application/src/key_ops/rotation/switch.rs` の `swap_keys`)。
- Emumet `docs/auth-assurance.md:69`: `GET /api/v1/auth/assurance` の 200 の項目一覧に `strong_satisfied` が残っている (応答からは PR #156 で削除済み)。
- Emumet の route の試験 `auth_assurance` は `DATABASE_URL` が必要で、CI のどの workflow でも実行されていない (既存の試験も同じ扱い。PR #156 の Reviewer run-01mb7pqwyjc46y7yhfv5wxrv1z の任意指摘)。
- shuttlepub-frontends の visual-publish (`Attach frontend visual diff`、PR の check ではない) が、画像数の上限 250 枚を超えて失敗する。2026-12-23 から続く (PR #75 では 392 枚)。
- shuttlepub-frontends の `apps/ui-catalog/visual/screens/emumet-verify.ts:452` (連携の一覧の `aria-expanded`) の検査が不安定。PR #75 で 1 回失敗し、再実行で通った。
- Emumet の試験の共通 `peer_psql` (`server/tests/support/key_rotation.rs:385–392`、main `7dd3db1`) にタイムアウトがなく、Docker が止まると 120 秒の上限が効かない。以前からの挙動。出どころ: CI lane の PR-D R1 の範囲外の任意指摘。
- Emumet の post-relay: オペレーターの手動再送には間隔の制限がなく、同じ 1 秒に 2 回送ると外側の署名 (`Date` が秒単位) がまったく同じになる。自動再試行は最短 15 秒間隔なので起きない。同じ秒で同じ署名は仕様どおり。受け取り側での害 (再送攻撃としての拒否・重複の破棄など) は未確認。CI lane の指摘: `Date` と署名が同じ request になり、契約 post-relay-v1.md §5・§6 の字面 (試行ごとに新しい `Date` と署名) と合わない。扱いはユーザー回答で「backlog に記録するだけ」(question-48f03f5c35ac067991ec3bc0d01e621f-0)。出どころ: CI lane の case28 試験修正の調査。
  関連: Emumet PR #170 (squash `8b78b1f`、試験コードだけを、1 回目の送信の `Date` の秒が過ぎてから再送するように変えた)、issue #172 (case28 の CI の失敗の記録、closed)。この CI の失敗の原因が同じ秒の重なりであることは **推測** (手元では同じ失敗が起きたが、失敗回の `Date` は未確認)。

## 運用メモ

- 一度に publish するのは先頭 1 件のみ(stack のデフォルト境界)。
- 各 packet 完了時に対応する features/*/packets.md へ issue リンクを追記する
  (各 packet の knowledge_updates.intent_tree 参照)。

## SNS grill 由来の Emumet 改訂・設計 backlog (2027-01-02)

**この節は記録・蓄積用であり、Emumet の決定・契約・コードは今は変更しない。フロー C の区切り後に、Emumet に残る grill とまとめて改訂する。** grill 3 は回答待ちなので、同 grill で確定した内容を受けて本節を更新する。

出どころは lead 経由のユーザー回答 `question-80363347f15d8bbd765e5182dcc1f90b-0`「(1) 記録して貯め、フロー C 後にまとめて」と `question-80363347f15d8bbd765e5182dcc1f90b-1`「(1) 採用の方向で grill 3 の後に設計」。SNS 側の確定事項・承認根拠は [SNS grill 2 D151-D159](../../shuttlepub/decisions/2027-01-02-sns-frontend-grill.md)、[承認版 v8 の 2.1（改訂案）・3.1（Emumet 追加実装）](../../shuttlepub/features/sns-community/mocks/approved-v8-decisions.md) を参照する。以下は Emumet 側の変更要求・調査候補の記録であり、Emumet 側の決定を先取りしない。

### 承認版 v8 に由来する改訂依頼（2.1）

| 対象 | ためておく内容 | 根拠 |
|---|---|---|
| D69（host 側） | Global TL にローカルの公開投稿も含める改訂は SNS D158 で記録済み。Emumet 側の改訂はなし | v8 §2.1 D69。SNS D158 |
| D102 | Owner/Admin だけが組織 Profile の参加に同意できる規則は維持。参加後はメンバー全員が SNS で使え、投稿者を SNS が記録することを補足 | v8 §2.1 D102。SNS D154 |
| D103 | 署名・受け取り・コレクションを独立して追加・解除する。参加は署名＋受け取り、ホーム無効化は受け取りを外し、既定コミュニティ設定はコレクションを足す | v8 §2.1 D103。SNS D153、D157 |
| D104 | 今回要求した許可だけで確認要否を判定し、不足する許可だけを表示する。コレクションを求めない参加では移行表示をしない | v8 §2.1 D104。SNS D153、D157 |
| D109 A | SNS から選択 Profile を渡し、Emumet で選べるならその Profile を初期選択する | v8 §2.1 D109 A。SNS D153 |
| D112 | Emumet に参加先一覧を設ける。変更・解除は Profile 詳細に残し、「再連携」と「変更」の行き先を分ける。Emumet から連携を始める入口は作らない | v8 §2.1 D112。SNS D151 |
| D106 | SNS が「再連携」「変更」「移る」を区別でき、Profile と Emumet アドレスを渡せる形にする | v8 §2.1 D106。SNS D151、D153、D157 |
| D113 | 非公開受け取りの変更に加え、受け取り許可そのものを外す操作を追加する。未送信分は既存の非公開受け取りをオフにする規則に揃える | v8 §2.1 D113。SNS D157 |
| `link-consent-api` | 署名＋受け取り、受け取りのみ、コレクションのみの部分許可を受け付ける。`requested`、`mode`、発行条件、例 E1-E11、Profile 初期選択を改訂し、frontends 側の契約写しも同期する | v8 §2.1 `link-consent-api`。SNS D153、D157 |
| service-concept 柱 5 | 公式コミュニティのログイン画面で自前の Emumet アドレスを入力して参加する例を補足 | v8 §2.1 service-concept 柱 5。SNS D152 |
| service-concept 柱 4 / D71 | 「ホームは 1 つ」を、ホームはコミュニティごとに有効にでき、Profile ごとに 1 つなのは既定コミュニティ、と整理する。D71 の「ホーム」はホーム TL の固有名詞として残す | v8 §2.1 service-concept 柱 4・D71 注記。SNS D153、D157 |

### 承認版 v8 に由来する Emumet 追加実装（3.1、12 件）

| # | 内容 | ためておく実装・状態 | 根拠 |
|---|---|---|---|
| 1 | 署名＋受け取りだけを求める同意 | 現行は 3 許可すべて必須。部分許可を実装する | v8 §3.1 #1。SNS D153 |
| 2 | 許可の表示名 | 全画面で署名を「投稿」、受け取りを「ホームを有効化」（連携詳細の状態名は「ホーム」）、コレクションを「既定のコミュニティ」と表示する。既定コミュニティの説明は「（コミュニティ）で投稿した内容がプロフィールに公開されます」 | v8 §1.8 Q39、§3.1 #2。SNS D153、D157 |
| 3 | SNS 選択 Profile の初期選択 | 選択 Profile を受け取り、選択可能なら初期選択する | v8 §3.1 #3。SNS D153 |
| 4 | 参加同意で既定コミュニティを出さない | 参加時の要求にコレクションを含めず、既定コミュニティ選択・移行を表示しない | v8 §3.1 #4。SNS D153、D157 |
| 5 | 追加許可だけの同意 | 受け取りだけ、またはコレクションだけを追加する同意を扱う | v8 §3.1 #5。SNS D157 |
| 6 | 登録画面 | 画面は実装済みとの記録。登録受付停止の専用案内は未実装 | v8 §3.1 #6。SNS D152 |
| 7 | 登録後に SNS へ戻す | 登録完了後に SNS へ復帰する導線を追加する | v8 §3.1 #7。SNS D152 |
| 8 | 組織 Profile 一覧 API | 組織の Profile 一覧を返す API を追加する | v8 §3.1 #8。SNS D154 |
| 9 | 参加先一覧ページ | Emumet に専用の参加先一覧を追加する | v8 §3.1 #9。SNS D151 |
| 10 | Emumet アドレスを付けた SNS 起動 | 参加先へ移る時に自分のアドレスを SNS に渡す | v8 §3.1 #10。SNS D151 |
| 11 | ホームだけを無効化する API | コレクションや署名を外さず、受け取りだけ無効化できるようにする | v8 §3.1 #11。SNS D157 |
| 12 | 「変更」と「再連携」の行き先分離 | 両操作が同じ `connect_url` に行く状態を分ける | v8 §3.1 #12。SNS D151、D157 |

### grill 3 由来の追加論点と設計候補（確定後に更新）

1. **転送先と許可の不整合。** lead 調査では、現行 Emumet は「コレクションを持つ link」1 つを転送先としている（`ShuttlePub/Emumet` `driver/src/database/postgres/post_relay/admission.rs:14,38`、`origin/main` `13f1711`）。これは D71 の「受け取り許可を持つ全 link に転送」と食い違う。v8 の参加は署名＋受け取り、コレクションなし（SNS D153）なので、この実装条件のままでは参加しても投稿が届かない。転送先選定の正本・条件を grill 3 後に設計する。
2. **公開範囲の段階提供。** Emumet [ap-federation overview](../features/ap-federation/overview.md) は投稿系の初期公開範囲を Public / Unlisted に限り、followers-only 等の限定公開と dereference 認証は別 ADR 後としている。一方、SNS は D28 で公開・未収載・フォロワー・ダイレクト・コミュニティ内の 5 種を決定済み（承認 v8 §1.5 にも Global TL の公開投稿の扱い）。この差を実装済み範囲と将来の設計に分け、限定公開を実装する前に ADR と認可付き dereference を設計する。
3. **追加調査候補（grill 3 確定後に採否・優先度を更新）。**
   - 外向き投稿の署名 API 経路: `kernel/src/link_consent.rs:17` には許可名がある一方、`server/src/route` に経路が見当たらないという調査メモ。
   - フォロワー向け送り先一覧: D58 と `server/src/schema/profile_policy.rs:70` を起点に確認。
   - `/objects/` 経路: 公開でない投稿を、見てよい相手にだけ返す認可条件を確認・設計。
   - 連携詳細を直接開く URL: `apps/emumet-web/src/App/Route.purs:47` を起点に、参加先一覧から Profile 詳細へ進む導線と合わせて確認。
4. **既定コミュニティの投稿を Emumet Profile 画面に表示する案。** grill 3 で公開範囲が決まった後に設計する方向で記録する（`question-80363347f15d8bbd765e5182dcc1f90b-1`）。Emumet は outbox を透過プロキシする方針（[ADR 0003 delegated signing](../decisions/0003-delegated-signing.md)、v8 §4 にも後続案）だが、本番 route に Profile outbox GET はない（`docs/profile-federation-cutover.md:199-211`）、object proxy は後続、Emumet Web の Profile 詳細クエリに投稿はない（`apps/emumet-web/src/App/Api/GraphQL.purs:251-299`）。ShuttlePub 側の一覧 API も未特定。非公開範囲を漏らさないため、少なくとも公開分だけのプレビューにする設計が要る。現時点では実装単位・API・画面仕様を確定しない。

この節のコード上の現状・行番号は grill 3 の調査メモに基づく。実装着手時には対象 branch と現行ファイルを再確認し、回答待ちの候補は確定事項として扱わない。

### grill 3 v2: Emumet 表示文言

- **P37**: Emumet の連携詳細にある「非公開も受け取る」スイッチを「DMを有効化」に変更する（`question-c10ffd079bc0484a93b89c107d3d741d-2`、現行文言: `emumet-web/src/App/Links/Text.purs:138-141`）。以前の候補「下に DM・フォロワー限定を足す」は、この名称変更案に置き換える。
