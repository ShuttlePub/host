## Goal

Account・Profile・Metadata・AccountReport・ProfileTransferRequest の **5 集約**のイベントストアと projection について、「revision *r* まで反映済み」が「*r* 以前のイベントを一つも取りこぼしていない」を意味するようにします。成果は、(1) 5 集約に共通する追記契約 (集約別の連番 `stream_revision`)、(2) 状態と連続適用位置 `applied_revision` を原子的に保存する projection と既存行の検査・再構築、(3) projection・差分・head を同じスナップショットで照合し、不足なら拒否する共通の読み手、(4) 既存 4 経路 (post-relay の送信許可 S1、link の登録・解除・移管) の全件再構成をその読み手へ置き換えること、(5) その正しさと性能の証跡、です。これは、後続の署名 API が「非同期 projection + 差分」で認可する前提 (D87) であり、新しい署名 API の中で整合性の不足を補う設計にはしません。

## Why This Slice Exists Now

後続の署名 API は、認可のたびに Account・Profile・link の状態を読みます。全件再構成を毎回通すと SLO (p99 100 ms) を守れない可能性があり、かといって unlink の即時反映を損なうキャッシュは置けません。そこで「非同期 projection を土台に、読み取り時に差分のイベントだけ読み足す」方式が決まりました。

ところが、この方式の前提となる不変条件 (連番性・集約内のコミット順・projection の反映済み保証) を origin/main `439f747` に照らして調べると、成立していませんでした (下の Current Observed State)。前提が崩れたまま差分方式を載せると、停止イベントを取りこぼした projection で認可してしまう (fail open) おそれがあります。署名 API の実装 (後続単位) は、この単位と `key-lifecycle-k2` の両方の後です。この単位と K2 は互いに独立で、並行してよいものとして計画されています。

## Current Observed State

調査基準: Emumet origin/main `439f7470990afbb79f286824fd59bb2b413a943a`。子は実装開始時の `main` の 40 桁 SHA を PR に記録してください。

| 不変条件 | 結果 | 根拠 |
|---|---|---|
| I1 一意性 | 成立 | 5 つのイベントテーブルとも `PRIMARY KEY (id, version)` |
| I2 連番性 | **不成立** | `version` は Rust 側の `kernel::generate_id()` (Snowflake) で採番される。集約別の連番ではない |
| I3 集約内のコミット順 | **不成立** | `ExpectedVersion::At(p)` は `INSERT … WHERE (SELECT MAX(version) …) = p` (5 つの `driver/src/database/postgres/*_event_store.rs`)。READ COMMITTED では 2 つの書き手がともに通過できる |
| I4 追記の集約 | 条件付き | 通常の追記はストアに集約されている。復旧 CLI は別経路だが、ロックと照合がある |
| I5 projection の反映済み保証 | **不成立** | projection の `version` 列はあるが、version-gated upsert は「より新しいか」しか見ない |
| I6 範囲読みのインデックス | 成立 | |

**反例 (コードからの推論であり、実 DB での再現はまだありません)**: 停止 A (期待 version p → L) がコミットされる前に、ゲートなしの Account 詳細更新 B (p → H > L) がコミットされると、`accounts.version = H` となり、停止イベント L が差分にも projection にも現れません。projector の再読でも修復されません。`version` の大小だけでは、集約内のコミット順も projection の完全性も分かりません。

そのほかの観測:

- 非同期 projection (`application/src/projection/`、`server/src/projection_worker.rs`) は `seq` の窓を再読して収束する設計ですが、その保証は I5 のため成立していません。`seq` は通知・走査の順序であって、集約の revision ではありません。
- 認可のための全件再構成の入口と読み口は次のとおりです (439f747 で `git show origin/main:<path>` により確認した行番号)。
  - **S1 の送信許可**: `application/src/service/post_relay/delivery.rs:351-366` の `authorize_send` → `driver/src/database/postgres/post_relay/delivery.rs:117-140` の `authorize` → `driver/src/database/postgres/post_relay.rs:130-175` の `gate` → `driver/src/database/postgres/home_link.rs:141-174` の `owner` → `driver/src/database/postgres/account_repository.rs:17-29` の `PostgresAccountRepository.load` (Account の全件再構成)。
  - **link の登録・解除**: `application/src/service/home_link.rs:16-43` の共通 `authorize` (`register_home_link` が :90、`unlink_home_link` が :170 から呼ぶ。`list_home_links` も :132 で同じ `authorize` を通る)。`authorize` は `owner()` (上と同じ `load`) と、個人の所有者確認 `caller_owns` (`home_link.rs:197-`) を呼び、`caller_owns` は `account_snapshot` (`home_link.rs:176-196`。Account のイベントを `find_by_id` で全件読み、`Rehydrated::from_events` で再構成し、不完全な stream は `None`) を呼ぶ。
  - **link の移管**: 全件再構成は 4 か所です。(i) `application/src/service/profile_transfer/respond.rs:102-108` の `owner()` (移管元の active 確認)。(ii) **`:120-127`**: 移管依頼を `profile_transfer_request_repository().load` (`driver/src/database/postgres/profile_transfer_request_repository.rs:25-27`) で再構成し、pending でなければ `Rejected` で拒否します。(iii) **`:149-157`**: Profile を `profile_repository().load` (`driver/src/database/postgres/profile_repository.rs:22-24`) で再構成し、`profile.account_id()` が移管元でなければ `Rejected` ("profile owner changed") で拒否します。(ii)(iii) の 2 つの `load` は、どちらも `find_by_id(…, None)` で差分を指定せずに全イベントを読みます。(iv) `:177` の `transfer_owner` → `home_link.rs:245-260` が移管先 Account を `PostgresAccountRepository.load` (:252) で全件読みます。
  - (ii)(iii) は「移管の可否の判定」で、同じ `load` の結果が書き込みにも使われています ((ii) の `current_version` は :135 の `accept` へ、(iii) の `profile` は :167-168 の `apply` の基底へ)。この単位が置き換えるのは**判定のための全件再構成**で、書き込み用の再構成 (書き込みの基底状態と期待 version) までは広げません。判定用と書き込み用の読みをどう分けるかは、**推奨 (記録にない)** として、実装者が決めて PR の対応表に残してください。
  - `account_snapshot` は S1 の経路ではなく、`caller_owns` を通る別経路から呼ばれます (projector からも `account_projector.rs:211`・`profile_projector.rs:97` で使われます)。
- `registered_account_version` は、**書き込み**と**比較**で場所と役割が別です (439f747)。書き込み: `home_link.rs:298-300` の `register` が `owner.account_version` (`owner()` が `load` から得た version、:172) を INSERT し、`home_link.rs:257-258` の `transfer_owner` が移管先 Account の `loaded.version()` で UPDATE します。比較: `home_link.rs:340-341` の `deactivate` (:324-345) が `registered_account_version < $2` の active link を unlink します。この比較は **Account deactivation の処理**で、`$2` は `account_event_store.rs:228-232` が `Deactivated` イベントの追記時に `deactivate(…, version)` へ渡す version です。書き込みも比較も `version` の大小に依存するため、`stream_revision` の導入後の扱いを実装開始時に確認してください。
- ADR 0006 には 2026-11-29 の訂正が既にあります。「窓の再読 + version gate で収束する」は保証になっておらず、「同一 transaction」という記述は現行の Account・Profile の projector とは一致しません。Metadata にまで一律には広げません。
- DB を使う試験は `DATABASE_URL` 不在で skip されます。汎用の `check` (共有 workflow `check.yml`) は `cargo test` を DB なしで実行し、DB 付きなのは汎用の `check-driver` (`test-psql.yml`) だけです。application・server の DB 試験は、専用の job で skip 0 件を検査しない限り CI で走りません。既存の専用 job の例は `lint-and-test.yml`、`post-relay-storage.yml`、`home-links.yml:20-38` (application と server の DB 試験を実行し、passed 1 件以上・ignored 0 件を検査している) です。

## Accepted Baseline You May Assume

- 方式は決定済みです。**非同期 projection と集約ごとの範囲読みを残し**、読み取り時に差分のイベントだけ読み足して追いつきます。同期の認可専用表を新設する案は採りません。
- `seq` は通知・走査の順序で、集約の revision ではありません。
- 置き換えの担当は確定済みです (signing-api Q16c の採択): **共通の読み手と、既存 4 経路の全件再構成の置き換えと、停止・解除・移管のゲートと排他が弱まっていないことの回帰テストは、この単位が担当します。** 新しく作る署名の経路は、後続の署名 API 単位が共通の読み手を使うだけで、既存経路の置き換えは担当しません。
- この単位の完了条件に **p99 100 ms は含めません**。署名 API の SLO (要求あたり p99 100 ms、エラー率 0.1% 未満) は後続単位のものです。
- 「推奨 (記録にない)」と付いた条件・手順は、grill の記録にない親の提案であり、必須の仕様ではありません。実装者・レビュアーへの推奨として扱ってください。

## Target Repo / Path / Part

Repository: `ShuttlePub/Emumet`

- Target paths: `kernel/, application/, driver/, server/, migrations/, .github/workflows/, CLAUDE.md, docs/`

Target part: 5 集約の追記契約・projection・共通の読み手と、既存 4 経路の置き換え。編集・検証面は次のとおりです。

| 面 | 含める接点 |
|---|---|
| 追記・照合 | `kernel/` の event-store と expected version の契約、`driver/src/database/postgres.rs` (モジュール宣言はディレクトリの外)、`driver/src/database/postgres/` 配下の 5 つの `*_event_store.rs`・`projection.rs`・同期更新箇所、`application/src/projection/`、`server/src/projection_worker.rs` |
| 復旧・移行 | `driver/src/bin/profile-cutover-recovery.rs`、`driver/src/profile_cutover_recovery.rs`、`driver/src/profile_cutover_recovery/tests.rs`、`migrations/`。復旧コマンドの入口だけでなく、実際の追記・期待値照合・試験を対象にします |
| イベント表へ直接 INSERT する試験 | `application/src/instance_identity/tests/post_relay_delivery.rs`、`application/src/projection/tests.rs`、`driver/src/database/postgres/profile_graph_reset_tests.rs`、`driver/src/database/postgres/profile_signing_key.rs` のテスト部、復旧 CLI のテスト、`server/src/cutover_dormant_tests.rs`、`server/src/route/profile_link_tests.rs`、`server/tests/e2e_post_relay/{lifecycle,races}.rs`。実装開始時に全 5 表の書き手を検索し、通常の fixture と、欠落を意図的に作る試験を区別してください |
| 既存の 4 経路 | 上の入口・読み口のファイル: `application/src/service/post_relay/delivery.rs`、`driver/src/database/postgres/post_relay.rs` と `post_relay/delivery.rs`、`driver/src/database/postgres/home_link.rs` と `home_link/`、`driver/src/database/postgres/account_repository.rs`、`driver/src/database/postgres/profile_repository.rs`、`driver/src/database/postgres/profile_transfer_request_repository.rs`、`application/src/service/home_link.rs`、`application/src/service/profile_transfer/respond.rs`、`driver/src/database/postgres/account_event_store.rs` (deactivation の呼び出し)、対応する server の経路 |
| CI | DB 試験が既定の CI では skip されるため、専用の job (skip 0 件を検査する) を `.github/workflows/` に追加・更新してよい |
| ドキュメント | `CLAUDE.md` の Optimistic concurrency control と Projection の記述、復旧 CLI の手順を持つ `docs/` |

**宣言外のパスが必要になったら、黙って触らず親に戻してください。** DB 試験が既定の CI で skip されるため、CI 上は通っていても宣言外の変更が検査されないままになる危険があります。

## In Scope

- 5 集約の追記契約: 集約別の連番 `stream_revision`、stream-head 行のロック、`head+1` での追記、`UNIQUE(id, stream_revision)`。復旧 CLI・移行を含む全書き手をこの契約に乗せます。
- projection の改修: 状態と `applied_revision` の原子的な保存、欠落があれば進めない、`seq` の窓は合図に限り追いつきは集約ごとの範囲読み、既存行の検査・再構築。
- 共通の読み手: projection・未反映の差分・head を同じスナップショットで比較し、欠落があれば拒否する (fail closed)。
- 既存 4 経路 (post-relay の送信許可 S1、link の登録・解除・移管) の全件再構成を、共通の読み手へ置き換えること。停止・解除・移管のゲートと排他が弱まっていないことの回帰テスト。
- 反例の再現と独立レビュー (最初の作業)。性質テスト。置換前後の p99 の比較。
- `CLAUDE.md`・`docs/`・`.github/workflows/` のうち、上の変更に必要な更新。

## Out Of Scope

- 新しい署名 API の endpoint、鍵管理 (Profile 鍵・instance 鍵の更新・失効。`key-lifecycle-k2` の担当)、署名 API の SLO の認定。
- CRUD のイベントソーシング化。全システムの ID 採番方式の変更。
- 新しい署名経路から共通の読み手を使うこと (後続の署名 API 単位)。
- 親の host 状態 (packet・queue・runs・intent・ADR) の編集。ADR 0006 と intent への書き戻しは親が行います。
- 独立して merge すべき変更が見つかった場合の分割実装。途中の merge を完了と扱わず、親に単位の切り直しを戻してください (1 単位は 1 issue・1 完了 PR です)。

## Standalone Child Issue Contract

この issue の子 PR は、Emumet の 5 集約 (Account・Profile・Metadata・AccountReport・ProfileTransferRequest) について、集約別の連番 `stream_revision` (stream-head 行をロックして `head+1` で追記、`UNIQUE(id, stream_revision)`、復旧 CLI・移行を含む全書き手が従う)、状態と `applied_revision` を原子的に保存し欠落を飛ばさない projection、既存行の検査・再構築、projection・差分・head を同じスナップショットで照合して欠落があれば拒否する共通の読み手、およびその読み手による既存 4 経路 (post-relay の送信許可 S1、link の登録・解除・移管) の全件再構成の置き換えと、停止・解除・移管のゲートと排他が弱まっていないことの回帰テストを提供します。最初に、「停止がコミットされる前にゲートなしの更新がコミットされ、停止が projection にも差分にも現れない」という反例を実 PostgreSQL のテストで再現し、修正に進む前に high-reasoning の独立レビューを通します (再現できない・別原因なら修正に進まず停止して親へ戻します)。置換前後の p99 を、同じ経路・同じ条件で比較して PR に残します。DB 試験は skip を合格に数えず、必要な CI の job を追加します。この issue を読むだけで実装・検証・closeout 判断ができるよう、前提・範囲・証跡をこの本文に含めています。

## Acceptance Criteria

AC の ID は `packet.yaml` と同じです。PR 本文では各 AC に、対応する証跡 (テスト名・出力・SHA) を載せてください。

- **R-1 反例の根拠を確立する。** (a) 最初に、反例 (停止 A がコミットされる前に、ゲートなしの Account 詳細更新 B がコミットされ、停止イベントが差分にも projection にも現れない) をテストで再現し、(b) 修正に進む前に、high-reasoning の独立レビューを通す (以上は signing-api Q16b の記録)。基準版・期待した不変条件・実際の観測・レビュアーの結論を PR に残す。actual output pasted。
  - (c) 再現できない、または別の原因しか観測できない場合は、修正に進まず停止して親へ戻す。これは Q16b の記録ではなく、W11 の計画レビューで合意済みの設計制約 DC-15 です。(a)(b)(c) はいずれも必須条件です。推論を観測済みと書き換えないでください。
- **R-2 成功した追記に集約別の連番を与える。** 5 集約すべてに `stream_revision` を持たせる。stream-head 行をロックし、期待値確認・`head+1` の追記・head 更新を同じ transaction で行い、`UNIQUE(id, stream_revision)` を DB で保証する。復旧 CLI・移行を含む全書き手をこの契約に乗せる。実 PostgreSQL で、成功履歴に重複・欠番・コミット順の逆転がないことを確認する。
  - 検証の場面 (**推奨・記録にない**): 初回追記の競合、同じ期待値からの競合、rollback、復旧・移行経路。
- **R-3 projection は連続部分だけを反映済みとする。** 状態と `applied_revision` を原子的に保存し、欠落を飛ばさない。`seq` の窓は合図に限り、追いつきは集約ごとの範囲読みで行う。既存の行を検査・再構築し、結果を残す。通知の欠落・重複、再起動・再読後にも、状態と適用位置が一致する。
  - **推奨 (記録にない)**: 旧履歴の順序を確定できない場合は、自動補完せず、対象と根拠を親に戻す。
- **R-4 完全性を証明できない読み取りでは認可しない。** projection・未反映の差分・head を同じスナップショットで比較し、欠落があれば拒否する (fail closed)。5 集約の生成履歴で、完全なら差分適用結果が全件再構成と一致し、不足なら拒否することを性質テストで示す。**既存 4 経路 (post-relay の送信許可 S1、link の登録・解除・移管) の全件再構成をこの読み手に置き換える。** 入口と読み口は Current Observed State のとおり (S1: `authorize_send` → `authorize` → `gate` → `owner` → `load`、登録・解除: 共通の `authorize` (`owner` と `caller_owns`→`account_snapshot`)、移管: 判定のための全件再構成 (`respond.rs:120-127` の移管依頼、`:149-157` の Profile)・移管元の `owner` (:102-108)・`transfer_owner` (:177))。書き込み用の再構成 (書き込みの基底・期待 version) には広げません。4 経路それぞれの入口と読み口を、置き換え後の PR で対応表にして示す。置き換えで、停止・解除・移管のゲートと排他が弱まっていないことを経路ごとの回帰テストで示す。移管の回帰テストには、pending でない依頼の拒否 (`respond.rs:125-128`) と、Profile の所有者が移管元でない場合の拒否 (`:154-157`) を含める。S1 は、最終的な送信許可 (`authorize` が返す `Authorization` の `Permitted`・`Held`・`Expired`・`Stale`・`Busy` (`kernel/src/post_relay.rs:132-138`) のそれぞれを返す条件。`Busy` は slot の取得失敗 (`driver/src/database/postgres/post_relay/delivery.rs:150-152`)) の回帰テストで示す。共有の `gate`・`authorize` を変える場合でも、他の呼び出し元 (`list_home_links` など) の挙動を変える仕様にはしない。
- **R-5 置換前後の p99 を比較する。** 比較対象は「現行の認可のための全件再構成の経路と、**同じ経路**を置き換えた後」。実装前に現行経路のベースラインを採り、同じ経路・同じ条件で projection + 差分の p99 を測る。旧新の SHA・対象経路・条件・結果を PR に残す。actual output pasted。署名マイクロベンチで代用しない。全 4 経路を測ることや、100 ms の合否線は、この単位の条件に足さない。
  - **対象経路の候補は推奨 (記録にない)**: S1 の `authorize_send`、または `caller_owns` から呼ばれる `account_snapshot` (`driver/src/database/postgres/home_link.rs`)。実装者が選び、PR に明記する。
  - **計測条件の固定は推奨 (記録にない)**: 旧経路を測る前に、集約数・履歴長・未反映差分の分布、DB と CPU の構成、並行度、キャッシュ状態、計測区間・回数を記録する。旧新で条件が異なる測定は分けて報告する。

## Verification

- 実 PostgreSQL を使う試験 (R-1〜R-4) は、`DATABASE_URL` を設定して実行し、passed の件数・failed 0・**ignored (skip) 0** を示してください。`DATABASE_URL` 不在で skip された結果は、R-2〜R-4 の証拠になりません。actual counts pasted。
- 既定の CI は application・server の DB 試験を実行しません。新しい DB 試験は `.github/workflows/` の専用 job (既存例: `lint-and-test.yml` の DB 付き job、`post-relay-storage.yml`、`home-links.yml:20-38`) で実行し、skip 0 件を検査してください。**対象のテストが実際に走ったことを、テスト名と件数で PR に示してください** (job が緑というだけでは足りません)。
- 性質テスト (R-4): 5 集約それぞれについて、生成した履歴に対し「差分適用結果 = 全件再構成」を確認し、欠落を入れた履歴では拒否されることを確認します。
- 4 経路の回帰テスト (R-4): 停止・解除・移管のゲートと排他について、置き換え前と同じ拒否・許可が保たれることを経路ごとに示します (S1 は最終的な送信許可の回帰テスト)。担当と回帰試験は経路ごとに一度だけ置き、重複・欠落を作らないでください。共有の `gate`・`authorize` の他の呼び出し元の挙動が変わっていないことも確認してください。
- 計測 (R-5) は、旧新の SHA・経路・条件・結果を PR に載せます。実測のない値を推定で書かないでください。
- 全体: `cargo fmt --check`、`cargo clippy`、`cargo test` (ワークスペース全体)、`git diff --check`。
- 実装開始時に、全 5 表の書き手を検索した一覧 (追記経路の一覧) と、移行検査の結果を PR に残します。

## Related Links

この本文だけで実装できるよう要点を再掲しています。次は由来の追跡用で、host の記録は子が読む必要はありません。

- signing-api Q16b (不変条件の検証結果、反例、先行単位の成立条件 1〜3、対象 5 集約)、Q16c (置き換えの担当)、Q20 項目 1・12 と「計測の時期と方法 (合意)」第 2 回 (host `intents/emumet/interviews/signing-api.json`)。
- D87 (認可の照合の方式)、D89 (実装の順序)、D90 (検証と計測) (host `intents/shuttlepub/decisions/2026-11-29-emumet-signing-api.md`)。
- ADR 0006 の 2026-11-29 の訂正 (host `intents/emumet/decisions/0006-architecture-realignment-transaction-projection.md`)。
- 並行してよい単位: `key-lifecycle-k2` (鍵の更新・失効。互いに依存しない)。後続: `signing-api` (この単位と K2 の後)。

## Knowledge Maintenance

- Intent placement: ADR 0006 (transaction と projection の再編) の訂正の実装。新しい intent node は不要。
- ADR candidate: 必要。ADR 0006 に実装結果 (`stream_revision`、`applied_revision`、同一スナップショットの照合) を書き戻す。**親が**行います。
- Diagram candidate: なし。
- Docs update: 必要。`CLAUDE.md` の Optimistic concurrency control と Projection の記述、復旧 CLI の手順 (`docs/profile-federation-cutover.md` など) を、この PR で実装に合わせて更新してください。
- Closeout writeback expected: yes。反例の再現結果、追記経路の一覧と移行検査、4 経路の置き換えと回帰テスト、旧新 p99 の条件と結果を、親が ADR 0006・backlog・D87/D89/D90 に書き戻します。

## Guide Reachability (G645)

この slice は、intent-cli のロール向けの新しい導線を追加しません (no role-facing surface)。

## Base Branch Policy

Policy: `direct-main`
Expected PR base branch: `main`

子 PR は Emumet の `main` に向けて開きます。PR 本文には `Closes #<この issue の番号>` を含め、実装開始時の `main` の 40 桁 SHA を記録してください。

## Additional Required Guidance

- 実装は `ShuttlePub/Emumet` だけで行い、host の packet・intent・queue・runs・ADR を子リポジトリから編集しないでください。
- 宣言外のパスが必要になった場合は、黙って触らず、親に戻してください。
- 新署名 API・鍵管理・CRUD のイベントソーシング化に広げないでください。この PR の範囲を超える独立した変更が必要と分かったら、途中で merge せず、単位の切り直しを親に戻してください。
- 推論 (コードを読んだだけの結論) を観測済みの事実として書かないでください。反例の再現と独立レビューは修正の前に行い、反例が再現できない・別の原因だった場合は、修正に進まず停止して親に戻してください。
- intent-cli から AI プロバイダを起動しないでください。ワークフローのラベル遷移は intent-cli で行い、手でラベルを編集しないでください。
