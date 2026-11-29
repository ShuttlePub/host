# event-store-revision-integrity Review Context

Review whether the implementation makes "revision *r* applied" mean "no event up to *r* was missed" for the five aggregates, without widening scope into the new signing API, key management or CRUD event sourcing.

`S-Q…` は host の `intents/emumet/interviews/signing-api.json`、`K-Q…` は `key-lifecycle.json` の回答。追記・訂正を含む JSON が正本で、D 番号の文書は索引。食い違いは JSON が正。

## AC ↔ 正本の項目 ↔ 合格を示す証跡

| AC | 正本の項目 | 合格を示す証跡 |
|---|---|---|
| R-1 反例の根拠を確立する | (a)(b) S-Q16b「先行単位の内容」末尾 (最初に反例をテストで再現し、独立にレビュー。high-reasoning)。(c) 合意済みの設計制約 DC-15 (S-Q16b の記録ではない) | (a) 反例の再現テストと出力 (actual output pasted)、基準版、期待した不変条件、実際の観測。(b) 修正に進む前の high-reasoning の独立レビュアーの結論。(c) 再現できない・別原因なら修正に進まず停止して親へ戻した記録。(a)(b)(c) はいずれも必須 |
| R-2 集約別の連番 | S-Q16b 成立条件 1・対象 5 集約 | stream-head のロック、`head+1` 追記、`UNIQUE(id, stream_revision)`。初回追記の競合・同じ期待値からの競合・rollback・復旧/移行経路の実 PostgreSQL 試験 (場面は**推奨・記録にない**)。復旧 CLI と移行が同じ契約に乗っている |
| R-3 projection の連続適用 | S-Q16b 成立条件 2 | 状態と `applied_revision` の原子保存、欠落で進まない、`seq` は合図、範囲読みで追いつく。既存行の検査・再構築結果。再起動・再読・通知の欠落/重複後の一致 |
| R-4 完全性を証明できない読み取りでは認可しない | S-Q16b 成立条件 3・照合方式、S-Q16c、S-Q20 項目 12 | 5 集約の性質テスト (完全なら一致、不足なら拒否)。既存 4 経路の置き換えと、停止・解除・移管のゲートと排他の回帰テスト。4 経路の入口→読み口: S1 = `post_relay/delivery.rs:351-366` → driver `delivery.rs:117-140` → `post_relay.rs:130-175` gate → `home_link.rs:141-174` owner → `account_repository.rs:17-29` load。登録・解除 = `application/.../home_link.rs:16-43` 共通 authorize (owner と caller_owns→`account_snapshot`)。移管 = 判定のための全件再構成 (`respond.rs:120-127` の移管依頼、`:149-157` の Profile。pending でない依頼・所有者が移管元でない Profile は拒否)、`respond.rs:102-108` の owner、:177 → `home_link.rs:245-260` transfer_owner。書き込み用の再構成には広げない。S1 は最終的な送信許可 (`Authorization` の `Permitted`/`Held`/`Expired`/`Stale`/`Busy`) の回帰テスト。共有の gate・authorize の他の呼び出し元の挙動は不変 |
| R-5 置換前後の p99 | S-Q20 項目 1・「計測の時期と方法 (合意)」第 2 回、D90 | 現行の認可のための全件再構成の経路と、同じ経路を置き換えた後の p99 を、旧新で経路・条件を同じにして比較 (旧新の SHA・経路・条件・結果)。対象経路の候補 (S1 の `authorize_send`、`caller_owns`→`account_snapshot`) は**推奨・記録にない**。全 4 経路の測定と 100 ms の合否線は足さない。条件の固定は**推奨・記録にない** |

R-1 の根拠は 2 つに分けて読む。(a)(b) 「最初に再現し、修正に進む前に high-reasoning の独立レビューを通す」は S-Q16b の記録。(c) 「再現できない、または別の原因だったら修正に進まず停止して親へ戻す」は、W11 計画レビューで合意済みの設計制約 DC-15 であり、S-Q16b の記録ではない。本文では (a)(b)(c) をいずれも必須条件として書いている。

## 適用する設計制約 (DC)

- DC-01 細部は JSON の Qx が決める。索引と食い違えば JSON。
- DC-02 記録にない決定・順序・割当は足さない。足すなら「推奨 (記録にない)」。暫定値は暫定と書く。
- DC-03 1 単位は 1 packet・1 issue・1 完了 PR。途中の merge を完了と扱わない。独立 merge が要るなら親が単位を切り直す。
- DC-04 `dependencies: []`。K2 と並行してよい (D89)。署名 API はこの単位と K2 の後。
- DC-09/10 置き換えの担当は確定 (S-Q16c): 共通の読み手と既存 4 経路の置き換え・回帰テストはこの単位。署名 API 単位は共通の読み手を使うだけ。二重にも無担当にもしない。
- DC-11 この単位は旧新の p99 比較で、100 ms を合否線にしない。要求あたり p99 100 ms・エラー率 0.1% 未満は署名 API 単位のもの。
- DC-12 子は host と他 repo を編集しない。ADR 0006・intent への書き戻しは親。
- DC-13 調査基準は Emumet `439f747`。実装開始時の 40 桁 SHA を PR に記録する。
- DC-15 反例を再現できない、または別の原因だった場合は、修正に進まず停止して親へ戻す (W11 計画レビューで合意済み。S-Q16b の記録ではない)。

## 宣言外のパスが必要になったら

**宣言外のパスが必要になったら、黙って触らず親に戻す。** 理由: DB 試験は `DATABASE_URL` 不在では skip され、汎用の `check` (共有 workflow `check.yml`) は `cargo test` を DB なしで実行し、DB 付きなのは汎用の `check-driver` だけ。application・server の DB 試験は専用 job (例: `home-links.yml:20-38`、`post-relay-storage.yml`) でしか走らない。宣言外の変更は CI が通っても検査されていない可能性がある。宣言した Target paths は `kernel/, application/, driver/, server/, migrations/, .github/workflows/, CLAUDE.md, docs/`。

## 差し戻す逸脱

Flag findings if the implementation:

- 反例を再現せずに修正へ進む、独立レビュー (high-reasoning) を通す前に修正へ進む、再現できない・別原因なのに停止して親へ戻さず進む、または再現できていないのに「観測済み」と書く。
- 5 集約のいずれかに `stream_revision`・`UNIQUE(id, stream_revision)` がない、または復旧 CLI・移行・イベント表へ直接 INSERT する書き手が契約の外に残る。
- projection が欠落を飛ばして `applied_revision` を進める、状態と `applied_revision` が別 transaction。`seq` を revision として扱う。
- 照合が projection・差分・head を同じスナップショットで比較しない、または欠落があっても許可する (fail open)。
- 既存 4 経路のいずれかが全件再構成のまま残る、または置き換えで停止・解除・移管のゲートと排他が弱まる。共有の gate・authorize の他の呼び出し元の挙動を変える。署名 API の endpoint・鍵管理に踏み込む。
- DB 試験が skip されたまま合格扱い、専用の CI job がなく application・server の DB 試験が CI で走らない、または対象テストが実際に走ったことを名前と件数で示さない。
- R-5 で 100 ms を合否線にする、全 4 経路の測定を条件に足す、署名マイクロベンチで代用する、旧新で経路・条件の違う測定を同列に比較する。
- 宣言外のパスを黙って変更する。host 状態を編集する。intent-cli から AI プロバイダを起動する。

## Facet context

<!-- BEGIN GENERATED FACET CONTEXT (G530) -->
### vocabulary
- (none overlapping this packet's intent_references)
### invariant
- (none overlapping this packet's intent_references)
### decider
- (none overlapping this packet's intent_references)
### acceptance-property
- (none overlapping this packet's intent_references)
<!-- END GENERATED FACET CONTEXT (G530) -->

`intent-cli intent facet-check --domain emumet --packet event-store-revision-integrity --format json` の起草時の記録: `no_facet_data: false`、抽出された語はすべて `unmatched`、`coverage.nodes` は空、`coverage.gap` は `true`。これは lexical scaffold の結果であり、合格でも意味の承認でもない (この intent には一致する facet がなく、**未検査**として扱う)。facet node は作っていない。意味の整合は、`intents/emumet/interviews/signing-api.json` の Q16b・Q16c・Q20 と ADR 0006 の訂正に照らして手動でレビューする。

## Knowledge Writeback Expectation (G461)

`closeout_learning.write_back_required` は `true`。親が ADR 0006、backlog、D87/D89/D90 に、反例の再現結果、追記経路の一覧と移行検査、4 経路の置き換えと回帰テスト、旧新 p99 の条件と結果を書き戻すことを確認する。PR では `CLAUDE.md` と復旧 CLI の手順の更新を確認する。
