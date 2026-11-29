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
4. **既存 4 経路の置き換え (S-Q16c)**: post-relay の送信許可 S1、link の登録・解除・移管の全件再構成を、共通の読み手に置き換える。停止・解除・移管のゲートと排他が弱まっていないことを回帰テストで確かめる。新署名経路からの利用は後続の署名 API 単位の担当で、ここでは置き換えない。
5. **性質テスト (S-Q20 項目 12 の先行単位の分)**: projection と再構成の結果の一致 (完全なら一致、不足なら拒否)。
6. **計測 (S-Q20 項目 1、「計測の時期と方法 (合意)」第 2 回)**: 実装前に現行の認可のための全件再構成 (`home_link.rs` の `account_snapshot`) のベースラインを採り、置換後と p99 を比較する。

担当境界: 追記経路の一覧は実装開始時に全 5 表の書き手を検索して作る。通常の fixture と、欠落を意図的に作る試験を区別する。4 経路の担当と回帰試験は経路ごとに一度だけ置く (重複させず、欠落させない)。

## Out of scope

- 署名 API の endpoint・鍵管理・CRUD のイベントソーシング化・全システムの ID 採番変更・署名 API の SLO の認定。
- 新署名経路から共通の読み手を使うこと (後続の署名 API 単位)。
- host 状態の編集 (ADR 0006・intent・backlog への書き戻しは親)。
- p99 100 ms を合否線にすること。

## Verification

- R-1 を最初に行う。再現できない・別原因の場合は修正に進まず親へ戻す (推奨・記録にない)。
- 実 PostgreSQL 試験は `DATABASE_URL` を設定し、skip 0 件を示す。既定の CI は application・server の DB 試験を走らせないため、`.github/workflows/` に専用 job を置く。
- 計測条件 (集約数・履歴長・差分分布・DB/CPU・並行度・キャッシュ・区間・回数) の固定は推奨 (記録にない)。
- `cargo fmt --check`、`cargo clippy`、`cargo test`、`git diff --check`。

## 未確認・実装時に確認する事項

- 反例は **コードからの推論で、未再現** (S-Q16b)。観測済みと書かない。
- S1 送信許可が全件再構成に到達する正確な箇所は、この packet の起草時点では特定していない (`home_link.rs` の `account_snapshot`・`PostgresAccountRepository.load` は特定済み)。実装開始時に 4 経路それぞれの到達箇所を一覧にして PR に残す。
- `registered_account_version` など `version` の大小に依存する箇所 (`home_link.rs`) の、`stream_revision` 導入後の扱い。
- 実装順序は記録にない。段階の順序を必須にしない (R-1 を最初に、R-5 のベースラインを実装前に、の 2 点を除く。どちらも S-Q16b・S-Q20 の記録)。

## Knowledge Maintenance (G461)

- Intent placement: ADR 0006 の訂正の実装。新しい intent node は不要。
- ADR candidate: 必要 (ADR 0006 へ実装結果の書き戻し。親が行う)。
- Diagram candidate: なし。
- Docs update: 必要 (`CLAUDE.md` の Optimistic concurrency control・Projection、復旧 CLI 手順)。
- Closeout learning: `write_back_required: true`。反例の再現結果、追記経路の一覧と移行検査、4 経路の置き換えと回帰試験、旧新 p99 を書き戻す。
- Guide reachability (G645): `no_role_facing_surface: true` (intent-cli のロール向けの新しい導線は追加しない)。
