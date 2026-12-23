# key-lifecycle-k2 Review Context (E1 鍵エンジン・運用)

Review that this slice moves operation toward the documented intent without widening scope. 規則の正本は、親が添付する計画 (E1-0・E1-R・E1-P・E1-V) の確定制約。github-body.md の Confirmed Constraints は要点で、食い違えば添付の確定制約が正。

## AC ↔ 担当部 ↔ 合格を示す証跡

| AC | 担当 | 合格を示す証跡 |
|---|---|---|
| K2-01 状態と一意性 | E1-R・E1-0 | DB 試験 (状態ごとの署名・公開、K-1〜K-4、revision の更新、Profile 作成と切替の原子性) |
| K2-02 ロック型 | E1-R | (1)〜(4) を別々に assert、余裕・切替・失効・actor 文書、T26 ほか |
| K2-03 署名と cache | E1-R・E1-V | 別プロセスの失効・印・ロックの後に古い signer を使わない (MP-1、warm cache) |
| K2-04 自己修復 | E1-P | 複数プロセスの競合、system 監査・通知、Update 0 件、既存鍵は再生成しない (TP-4) |
| K2-05・K2-17 版と書込み世代 | E1-P | P-1、T12、全書込み経路 (W1〜W4・自己修復・全操作) の trigger、next の欠落 |
| K2-06 401 | E1-R | T23、既存の policy 試験、401 以外の混在 |
| K2-07 publicKey | E1-V | K7 (object と配列の実受信) |
| K2-08 RSA | E1-V | K8 (OpenSSL 双方向、`cargo tree`、release build) |
| K2-09 連合 E2E | E1-V | Mastodon・Iceshrimp の両方、相手の DB の新 keyId と SPKI、型付き JSON。IT-6 |
| K2-10 計測 | E1-V | M-a の採否表と生データ、M-b の 3 区間の記録 (数値で確定値を変えない) |
| K2-11 手順書 | E1-P・E1-R | 手順書で設定の誤り・中断・破損・紛失・縮退を区別できる |
| K2-13 instance | E1-R・E1-V | (1)〜(4) は E1-R の試験、(5a) 再 snapshot と cmp、(5b) 適合試験。(6) は E2、(7) は不要 |
| K2-14〜K2-16 一括・時間・即時 | E1-R・E1-P | 51 件で 2 バッチ、固定の時計の境界、T8・T20・T24、C-19 の案内 |
| K2-18 枠 | E1-V | F の 3 構成、PL-a〜e、`Arc::ptr_eq`、起動ログと `status()` |
| E1-X 競合 | 全部 | X1〜X16 と E1-R の競合表、MP-2、X11・T6 |

## 適用する設計制約 (DC)

- DC-01 規則と試験の ID は計画のものを使う。食い違えば添付の確定制約が正。
- DC-02 記録にない決定・順序・割当を足さない。足すなら親に戻す。確定値 (50 件・30 分・2 分・約 1 日) は試験での注入以外で変えない。
- DC-03 1 単位は 1 packet・1 issue・1 完了 PR。途中の merge を完了と扱わない。
- DC-04 `dependencies: []`。`signing-api` の依存は #131 とこの単位で、E2 を足さない。
- DC-12 子は host と他 repo を編集しない。契約の正本は host、子は写しと適合試験。
- DC-13 調査基準は Emumet `8a3e4dd`。実装開始時の 40 桁 SHA を PR に記録する。

## 宣言外のパスが必要になったら

**宣言外のパスが必要になったら、黙って触らず親に戻す。** DB 試験は `DATABASE_URL` 不在では skip され、汎用の `check` は `cargo test` を DB なしで実行する。application・server の DB 試験は専用 job (`key-ops-db`) でしか走らない。対象の試験が実際に走ったことを名前と件数で示すこと。宣言外の変更は CI が通っても検査されていない可能性がある。Target paths は github-body.md の Target Repo / Path / Part のとおり。

## 差し戻す逸脱

Flag findings if the implementation:

- retired を署名に使う、revoked を公開する、(所有者, scheme) ごとに active が 2 本以上になりうる、keyId を再利用する。暗号文を遷移と別の tx で消す、消去後に書戻しで復活しうる。
- 署名の cache が DB の確定状態 (印・失効・ロック・縮退) を迂回する、署名ごとの KDF が残る、`PreparedSigner` が無限・TTL なし。
- Profile の切替でロック・配送キューの停止・旧鍵署名の Update(Person)・待ちの上限のいずれかを欠く、Update(Person) を指定先以外へ送る、有効鍵のない actor を 410 にする。instance の切替でロック型を流用する、事前公開の間に新鍵で署名する、post-relay を止める。即時の失効が配送の完了を待つ、作り直しで Update(Person) を送る。
- 取得順 ①〜⑦ を破る、確保と解放を制御 tx 以外で行う、旧 runner や宣言で終了した操作が書き込める、`write_version` と違う版で暗号文を保存できる経路がある、締め出された runner が書ける。
- 通常配送の件数を配送表から数え直す、ロック・縮退・版の欠落で試行を数える、401 以外の分類 (408・429 を含む) を変える、401 を無制限に再送する。
- 復号に失敗した鍵を自動で作り直す、自己修復が instance・印のある所有者に及ぶ、縮退中に署名・配送・自己修復を続ける、W の不在だけで起動を止める。
- 本番依存に `rsa` が残る、SPKI でなく PKCS#1 を公開する、PKCS#8 を平文で保存する、RSA-3072 でない鍵を新規に作る。aws-lc-rs が 1.18.1 未満か FIPS。
- 同時処理数が資源の上限を超える、重い処理が tx を持つ、`KeyOpsPools` をプロセスに複数作る、容量の決定が初期化より後。M-a で c=1 が不合格・計測不能なのに S2 以降へ進む。M-b の数値で確定値・既定値を変える。
- 連合 E2E の未実行・skip・観測不能を合格に数える、PEM の一致だけで相手の keyId を確認したとする。契約の写しを古い commit のまま K2-13 の証拠にする、再 snapshot と適合試験の一方だけで足りたとする。`docs/contracts/` の写しを手で編集する。
- 新設 CI で生の出力・確認コード・自由な失敗本文を公開する、DB job の件数に環境固有の証跡や E2E を混ぜる。
- E2 の部分 (管理 API・確認 token・通知の送信・K2-12・K2-13 (6))、緊急用 CLI、画面に広げる。新しい署名方式を足す、署名 API の endpoint を作る。`support/auth.rs` の公開 helper の名前・引数・戻り値を変える。宣言外のパスを黙って変更する。host 状態を編集する。intent-cli から AI プロバイダを起動する。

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

この intent には一致する facet がなく、facet 検査は**未検査**として扱う。意味の整合は、計画の確定制約と host の決定 (D122〜D149、key-lifecycle Q1〜Q16b) に照らして手動でレビューする。

## Knowledge Writeback Expectation (G461)

`closeout_learning.write_back_required` は `true`。親が決定・backlog・契約正本に、M-a・M-b の測定結果、連合 E2E の結果、Misskey・GoToSocial の未確認事項、鍵運用の intent を書き戻すことを確認する。PR では、運用手順書の新設、`docs/instance-identity.md` の更新、契約の写しの再 snapshot を確認する。
