# event-store-revision-integrity Implementation Packet

## Goal

Account・Profile・Metadata・AccountReport・ProfileTransferRequest の 5 集約について、「revision *r* まで反映済み」が「*r* 以前のイベントを一つも取りこぼしていない」を意味するようにする。署名 API が「非同期 projection + 差分」で認可する前提 (D87) を成立させる。新しい署名 API の中で整合性の不足を補う設計にはしない。

## Why

後続の署名 API の認可は、projection と差分のイベントで状態を読む (fail closed)。その不変条件 (連番性・集約内のコミット順・projection の反映済み保証) が origin/main `439f747` で成立していない (S-Q16b の検証)。この単位は署名 API の前提で、`key-lifecycle-k2` と並行してよい (D89、`dependencies: []`)。

`S-Q…` は host の `intents/emumet/interviews/signing-api.json` の回答、`K-Q…` は `key-lifecycle.json` の回答を指す。D 番号の文書は索引であり、細部は JSON の該当回答が正本。記録にない決定は足さず、足す場合は「推奨 (記録にない)」と付ける。

## Scope

データ・処理・エラー契約 (S-Q16b の成立条件 1〜3、S-Q16c)。

1. **追記契約 (成立条件 1)**: 5 集約それぞれに集約別の連番 `stream_revision` を持つ。stream-head 行をロックし、期待値確認・`head+1` の追記・head 更新を同じ transaction で行う。`UNIQUE(id, stream_revision)` を DB で保証する。全書き手 (復旧 CLI、移行を含む) をこの契約に乗せる。
2. **projection (成立条件 2)**: 連続して適用済みの `applied_revision` を状態と原子的に保存し、欠落があれば進めない。`seq` の窓は合図に限り、追いつきは集約ごとの範囲読みで行う。既存の行を検査・再構築する。
3. **照合 (成立条件 3)**: projection・差分・head を同じスナップショットで比較し、欠落があれば拒否する。共通の読み手として実装する。
4. **既存 4 経路の置き換え (S-Q16c)**: post-relay の送信許可 S1、link の登録・解除・移管の全件再構成を、共通の読み手に置き換える。入口と読み口 (439f747):
   - S1: `application/src/service/post_relay/delivery.rs:351-366` の `authorize_send` → `driver/src/database/postgres/post_relay/delivery.rs:117-140` の `authorize` → `post_relay.rs:130-175` の `gate` → `home_link.rs:141-174` の `owner` → `account_repository.rs:17-29` の `load`。
   - 登録・解除: `application/src/service/home_link.rs:16-43` の共通 `authorize` (`register_home_link` :90、`unlink_home_link` :170。`list_home_links` :132 も共有) → `owner` の `load` と、`caller_owns` (`home_link.rs:197-`) → `account_snapshot` (`:176-196`)。
   - 移管: `application/src/service/profile_transfer/respond.rs` の全件再構成。`:102-108` の `owner` (移管元の active 確認)、**`:120-127`** の移管依頼 (`profile_transfer_request_repository.rs:25-27` の `load`。pending でなければ拒否)、**`:149-157`** の Profile (`profile_repository.rs:22-24` の `load`。所有者が移管元でなければ拒否)、`:177` の `transfer_owner` → `home_link.rs:245-260` (移管先 Account の `load`)。`:120-127`・`:149-157` の `load` の結果は書き込みの基底・期待 version (:135・:167-168) にも使われるが、置き換えるのは判定のための再構成で、書き込み用の再構成には広げない (分け方は推奨・記録にない: 実装者が決めて PR の対応表に残す)。
   - `account_snapshot` は S1 の経路ではなく、`caller_owns` を通る別経路 (projector からも使われる)。

   停止・解除・移管のゲートと排他が弱まっていないことを、経路ごとの回帰テストで確かめる。移管の回帰テストには、pending でない依頼の拒否 (`respond.rs:125-128`) と、Profile の所有者が移管元でない場合の拒否 (`:154-157`) を含める。S1 は最終的な送信許可 (`Authorization` の `Permitted`/`Held`/`Expired`/`Stale`/`Busy`。`Busy` は slot の取得失敗、driver `post_relay/delivery.rs:150-152`) の回帰テストで示す。共有の `gate`・`authorize` を変える場合でも、他の呼び出し元の挙動を変える仕様にはしない。新署名経路からの利用は後続の署名 API 単位の担当で、ここでは置き換えない。
5. **性質テスト (S-Q20 項目 12 の先行単位の分)**: projection と再構成の結果の一致 (完全なら一致、不足なら拒否)。
6. **計測 (S-Q20 項目 1、「計測の時期と方法 (合意)」第 2 回)**: 実装前に、現行の認可のための全件再構成の経路のベースラインを採り、同じ経路を置き換えた後と、同じ条件で p99 を比較する。対象経路の候補は S1 の `authorize_send`、または `caller_owns` から呼ばれる `account_snapshot` (推奨・記録にない)。全 4 経路の測定と 100 ms の合否線は足さない。

担当境界: 追記経路の一覧は実装開始時に全 5 表の書き手を検索して作る。通常の fixture と、欠落を意図的に作る試験を区別する。4 経路の担当と回帰試験は経路ごとに一度だけ置く (重複させず、欠落させない)。

## Out of scope

- 署名 API の endpoint・鍵管理・CRUD のイベントソーシング化・全システムの ID 採番変更・署名 API の SLO の認定。
- 新署名経路から共通の読み手を使うこと (後続の署名 API 単位)。
- host 状態の編集 (ADR 0006・intent・backlog への書き戻しは親)。
- p99 100 ms を合否線にすること。

## Verification

- R-1 を最初に行う: (a) 反例をテストで再現 (S-Q16b)、(b) 修正に進む前に high-reasoning の独立レビュー (S-Q16b)、(c) 再現できない・別原因なら修正に進まず停止して親へ戻す (合意済みの設計制約 DC-15。S-Q16b の記録ではない)。(a)(b)(c) はいずれも必須。
- 実 PostgreSQL 試験は `DATABASE_URL` を設定し、skip 0 件を示す。汎用の check は DB なし・check-driver だけ DB 付きのため、application・server の DB 試験は `.github/workflows/` に専用 job を置く (例: `home-links.yml:20-38`)。対象テストが実際に走ったことを、名前と件数で示す。
- 計測条件 (集約数・履歴長・差分分布・DB/CPU・並行度・キャッシュ・区間・回数) の固定は推奨 (記録にない)。
- `cargo fmt --check`、`cargo clippy`、`cargo test`、`git diff --check`。

## 未確認・実装時に確認する事項

- 反例は **コードからの推論で、未再現** (S-Q16b)。観測済みと書かない。
- 4 経路の入口と読み口は 439f747 で特定済み (上の Scope 4)。実装開始時に `main` の SHA が変わっていれば、行番号と経路を再確認して PR に対応表を残す。
- `registered_account_version` は書き込みと比較で場所と役割が別: 書き込みは home_link.rs:298-300 の register (owner.account_version を INSERT。owner() の load の version、:172) と :257-258 の transfer_owner (移管先 Account の version で UPDATE)、比較は home_link.rs:340-341 の deactivate (:324-345) の registered_account_version < $2 (Account deactivation の処理。$2 は account_event_store.rs:228-232 が Deactivated 追記時に渡す version)。どちらも version の大小に依存するため、stream_revision 導入後の扱いを実装開始時に確認する。
- 実装順序は記録にない。段階の順序を必須にしない (R-1 を最初に、R-5 のベースラインを実装前に、の 2 点を除く。どちらも S-Q16b・S-Q20 の記録)。

## Knowledge Maintenance (G461)

- Intent placement: ADR 0006 の訂正の実装。新しい intent node は不要。
- ADR candidate: 必要 (ADR 0006 へ実装結果の書き戻し。親が行う)。
- Diagram candidate: なし。
- Docs update: 必要 (`CLAUDE.md` の Optimistic concurrency control・Projection、復旧 CLI 手順)。
- Closeout learning: `write_back_required: true`。反例の再現結果、追記経路の一覧と移行検査、4 経路の置き換えと回帰試験、旧新 p99 を書き戻す。
- Guide reachability (G645): `no_role_facing_surface: true` (intent-cli のロール向けの新しい導線は追加しない)。
