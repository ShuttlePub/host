# signing-api Review Context

Review whether the implementation delivers the signing API `POST /internal/emumet/sign` as the host contract (`intents/shuttlepub/contracts/emumet-signing-api/`) defines it, using the shared state reader of `event-store-revision-integrity` and the key model of `key-lifecycle-k2` without re-implementing either, and without widening scope into the consent flow (`link-consent-flow`), the object proxy, the Emumet-wide RFC 9457 migration, origin transfer, or the ShuttlePub side.

`Q…` は host の `intents/emumet/interviews/signing-api.json`、`K-Q…` は `key-lifecycle.json`、`spec N` は契約 `spec.md` の章、`O-nn` は旧契約 11 章の項目 (現在は Q27〜Q46 で決定済みで、11 章に open item はない)。追記・訂正を含む JSON と `spec.md` が正本で、D 番号の文書は索引。食い違いは JSON (契約の文言は `spec.md`) が正。

## AC ↔ 正本の項目 ↔ 合格を示す証跡

| AC | 正本の項目 | 合格を示す証跡 |
|---|---|---|
| SA-01 着手条件と計測の証跡 | D89、Q19、Q20 (計測の合意 3 回) | PR に main の 40 桁 SHA、#131 と K2 が main にあること、共通の読み手と K2 の署名経路が使えること、K2 の鍵選択を認可の DB 照合と同じ接続で呼べること。足りなければ停止して親へ。① 実施済みのマイクロベンチと ② revision 整合性単位の p99 比較の証跡の引用 (新たな事前計測は必須でない。K2 後の再測定は推奨・記録にない) |
| SA-02 契約の写しと適合試験 | Q3、Q20 項目 5〜8、Q26-16、P1、Q4 (保留) | `docs/contracts/emumet-signing-api/` の `spec.md`・`fixtures/` が host の基準 commit と `diff -r` で同一 (PR 本文)、写しの単体で `run.sh` と `--mutations` が失敗 0、manifest・checksum なし。実装を実際に通す適合試験のcheck 単位で、対象にした check と対象外にした check (sender・dispatch・schedule・文書内の contract) を case の ID と件数で別々に (problem-body は trigger_case を実装に通して status・code・type URI 等を検証し、title/detail の文言と sender.action は求めない。Q36)。fixture の状態の写し方は (a) 実 DB INSERT の試験と (b) 固定 fixture を通す試験用の状態注入に分け (推奨・記録にない。fixture の ID (と、U1 の CHECK に入らない許可の値) が本番の表の制約に入らないため。写しの改変・制約の緩和なし)、(b) だけの case を列挙。DB を使う case は skip 0。モック適合の成功と読み替えない (Q23)。置き場・モック側の担当は interview 記録の外の割当 |
| SA-03 認証 | Q6a、Q7、Q9、Q26-7 | `iss` の完全一致 (末尾 `/` 含む)・`aud` (単一/配列)・`scp` の完全一致 (部分一致は拒否)・`ext` (link_id・profile_actor・grant_id) の必須・`exp`・JWKS の署名。fixtures/jwt/ の各 token の verdict。401 の `WWW-Authenticate`。Hydra が止まっていても有効な token で署名できる。ext (grant_id を含む)/scp 不正は署名せず 401 `invalid_token` (Q43)。試験用 JWKS が本番の信頼設定に入らない |
| SA-04 認可の状態と fail closed | Q1、Q9、Q16b、Q16c、Q21、Q22、Q25、Q26-6・9・14 | spec 3.2 の表の全行 (active・unlinked・Deactivated・停止/BAN × 通常 / Delete・Undo)、保存済み `client_id` の不一致 → 403 `origin_mismatch`、保存情報の欠損 → 503、共通の読み手が確定できない → 503 と `Retry-After` で署名 0 件 (403 と区別)、unlink 直後の次の要求で拒否 (キャッシュなし)、名前空間の外と actor 自体の Delete → 422。本番の署名経路に全件再構成を新設しない。署名 API 側の性質テスト (生成した履歴で projection と差分の判定が全件再構成の判定と一致、不足なら 503 で署名 0 件。全件再構成は試験にだけ置く。先行単位の性質テストの再実行で代用しない)。`ext.grant_id` と link 行の `grant_id` の不一致 → 401 `invalid_token` (どの type も。iat が新しくても同じ。再同意で Hydra の一括失効はしない。D110)、署名の許可を持たない link の通常の type → 403 `link_inactive` (Q33、Delete・Undo は署名。Q34)、link 行がない Delete・Undo → 403 `link_inactive` (Q30) |
| SA-05 要求・本文・Activity・inbox | Q12b、Q13、Q13b、Q14、Q26-1・5・8〜12 | body bytes の扱い (再シリアライズなし)、内側 1,048,576 / 外側 8,388,608 の ちょうど可・+1 不可 (gzip は受信と展開後)、7 type の最小形、`local-id` 文法、inbox 文法 (末尾ドット・`:443`・空 path・末尾 `?`・query はそのまま)、domain block (Delete・Undo は免除)、重複 → 422、上限超過 → 422、UTF-8 にできない body → 400 `invalid_request` (Q28)。旧 O-01・O-05・O-07・O-09・O-10・O-12・O-13 は決定済み (Q27・Q32・Q35・Q39〜Q42・Q44〜Q46) |
| SA-06 署名と応答 | Q12、Q12b、Q20b、Q26-2・15・17 | 署名ベクトルからの Digest・Host・request target・署名文字列の導出の一致、一時鍵での OpenSSL と aws-lc-rs の相互検証とバイト一致、`valid_until` = Date + 60 秒 (Emumet の出力は常に Z、受け手は Z と +00:00 を時刻として読む。Q29)、`headers` が 4 つだけ、`key_id` が鍵の行の値、`scheme_not_supported`。秘密鍵が repo にない |
| SA-07 エラーの形と再試行の分類 | Q15 (訂正を含む)、Q26-3・4 | 要求全体 14 種・宛先ごと 4 種の code と status、宛先ごとの失敗は HTTP 200 の中、`type` の URI と本文のアンカー、429 の `Retry-After` の丸め、`title`/`detail` は常に付けるが文面は固定しない (Q36)、503 の `Retry-After` は 1 以上の 10 進整数秒 (Q38)。署名 API の problem だけ (API 全体は別単位) |
| SA-08 共有バケット | Q17 (改訂)、Q26-13 | `inboxes.length` の一括消費・1 要求 1 回の更新・problem の分は返金しない・不足なら両方から消費せず 429・両方不足なら長い待ち。Delete・Undo も対象。値は設定値で暫定。後から 503 になった要求のバケットは返さない (Q31) |
| SA-09 台帳・marker・監査 | Q13、Q18、Q21、Q26-13 | 台帳の同期 upsert (全件 problem なら行なし、再要求は新しい成功分だけ加算)、台帳または marker の書き込み失敗 → 503 で署名 0 件、marker は署名の前に同期・Delete のみ・1 件も署名できなければなし・Undo は書かない、集計と事象行 (本文・Activity ID・digest を残さない)、保管 90 日 / 30 日、運営者用コマンド。通報参照の例外の扱いは UNRESOLVED (削除を有効にしない) |
| SA-10 鍵の契約 | Q19、spec 8.5、Q20 項目 13、K-Q1 | DB の active 鍵の選択 (認可の DB 照合と同じ接続。Q19 の契約 2)、retired・revoked は新規署名に使わない、`PreparedSigner` を key id で引き署名経路で KDF なし、鍵なし・復号不能 → 宛先ごとに `signing_unavailable`、ローテーション中の 503、失効が署名中の鍵を追い越す試験と壊れた鍵の行の試験 |
| SA-11 旧経路の削除と記述の訂正 | D77、P0 | 旧 `/internal/v1/accounts/...` の 410 ルートと参照する試験の削除、`/internal/` 不在の assert と『署名 API は無い』の記述の訂正。互換の残置物なし。openapi.json に載せるかは UNRESOLVED |
| SA-12 負荷試験と暫定値の確定 | Q16、Q17、Q18、Q19、Q20 (計測の合意の 3 回目)、Q20c | SLO (p99 100 ms、エラー率 0.1% 未満。分子・分母は Q16) の達成、台帳の同期書き込み・バケットの更新・鍵のキャッシュの影響、暫定値の確定と環境の記録 (本番 SLO の認定ではない)、全体バケットは飽和スループットの半分以下。未達なら親へ戻す |
| SA-13 運用文書 | Q17、Q18 | 設定値 (暫定 / 確定)、集計の間隔と取りこぼしの許容、429 の監視、運営者用コマンド、NTP の要件、保管期間 |

## 適用する設計制約 (DC)

- DC-01 細部は JSON の Qx と契約の `spec.md` が決める。索引と食い違えば JSON、契約と fixture が食い違えば `spec.md`。
- DC-02 記録にない決定・順序・割当は足さない。足すなら「推奨 (記録にない)」。暫定値は暫定と書く。旧 O-01〜O-15 は Q27〜Q46 で決定済み。契約本文と fixtures の決定済みの期待値に従い、食い違いは親に戻す。
- DC-03 1 単位は 1 packet・1 issue・1 完了 PR。途中の merge を完了と扱わない。
- DC-04 `dependencies` は `event-store-revision-integrity` と `key-lifecycle-k2` (D89、Q19)。`link-consent-flow` とは依存関係なし (Q23)。
- DC-05 先行単位の成果 (共通の読み手、K2 の鍵モデル・署名経路) を再実装しない。足りなければ停止して親へ。
- DC-06 interview 記録の外の割当 (lane の質問 question-9dcd58f9048177e3bf29b162ea6ce626-0〜3 への回答。後続で記録化予定): `client_id` 列の追加と保存は `link-consent-flow`、契約の写しの置き場は `docs/contracts/emumet-signing-api/`、モック側の適合試験は ShuttlePub の別単位、ドメイン移転・一括移行は含めない。これらは Q 番号の決定ではない。
- DC-07 子は host と他 repo を編集しない。契約の正本は host、子は写しと適合試験。契約に誤りを見つけたら直さず親に戻す。
- DC-08 調査基準は Emumet `439f747`。実装開始時の 40 桁 SHA を PR に記録する。契約の基準は host commit `f3df42f` (H-b の改訂。spec 11 章は open item なし)。
- DC-09 台帳の書き込みを非同期にしない。台帳・marker の失敗は 503 `signing_unavailable` で署名 0 件。
- 「K2 後の署名経路での署名 1 件の処理時間の再測定」「fixture の状態の写し方の (a)(b) の分け」「性質テストの履歴の生成の仕方」「通報参照の例外が決まるまで期限切れの削除を有効にしない」「署名ベクトルの比べ方を子が選ぶ」は、記録にない推奨。

## 宣言外のパスが必要になったら

**宣言外のパスが必要になったら、黙って触らず親に戻す。** 理由: DB 試験は `DATABASE_URL` 不在では skip され、汎用の `check` (共有 workflow `check.yml`) は `cargo test` を DB なしで実行し、DB 付きなのは汎用の `check-driver` だけなので、CI が通っていても宣言外の変更は検査されていない可能性がある。

## 差し戻す逸脱

Flag findings if the implementation:

- 認可のための全件再構成を署名経路に新設する、共通の読み手が確定できないのに署名を返す (または 403 にする)、unlink の即時の反映を損なうキャッシュを置く。
- 通常の type を署名の許可を持たない link・非 active の link で署名する、古い grant の token (ext.grant_id が link 行と違う) を署名する、Delete・Undo を spec 3.2 の条件と違う状態で署名する (または拒否する)、名前空間の外の Delete・Undo や actor 自体の Delete を署名する。
- JWT の `iss` の部分一致・`aud` の共用・`scp` の部分一致を許す、`sub` を actor の代わりに使う、origin を JWT の claim や HTTP の `Origin`・inbox の host で判定する、Hydra へ要求のたびに問い合わせる。
- 本文を再シリアライズして Digest を計算する、内側・外側の上限を spec と違う値にする、gzip の受信と展開後の両方に上限を適用しない。
- `#main-key` を決め打ちする、署名ごとに KDF を回す、retired・revoked の鍵で署名する、署名の対象に spec の 4 行以外を含める、`headers` に `Host` を入れる。
- 台帳を非同期に書く、marker を署名の後に書く、1 件も署名できなかった Delete に marker を残す、Undo に marker を書く、本文・Activity ID・digest を集計や事象行に残す。
- バケットを部分的に消費する、problem の分を返金する、不足を 429 以外で返す、`Retry-After` を丸めない。
- 旧 O-01〜O-15 (Q27〜Q46 で決定済み) について契約本文と fixtures の決定済みの期待値と違う挙動にする、記録にない決定を確定事項として書く、暫定値を確定値として扱う。
- 先行単位 (共通の読み手、K2 の鍵・署名経路) を署名 API の側で再実装する、`client_id` 列の本番 migration をこの単位で足す、ドメイン移転・一括移行・object プロキシ・API 全体の RFC 9457 化・承認付き引用に広げる。
- 契約の写しを手で編集する、host の基準 commit と異なる内容を取り込む、manifest・checksum・snapshot ファイルを作る、テスト用の秘密鍵や JWT の秘密鍵を repo に置く、試験用 JWKS を本番の信頼設定に入れる。
- テスト用 JWT や fixtures の成功を、同意フローの通し試験・ShuttlePub モックの適合・連合 E2E の成功として報告する、DB 試験の skip を合格に数える、適合試験の対象外にした case を skip と数える。
- 性質テストを署名 API 側に置かない、先行単位の性質テストの再実行で代用する、全件再構成を本番の署名経路に入れる。fixture の写しを改変して状態を通す、本番の表の制約 (ID 長、許可の CHECK) を緩める。problem-body を title/detail の完全一致や sender.action で比べる。
- 負荷試験の SLO 未達に対して、親に戻さずに逃げ道 (バッチの上限、台帳の書き込み方式) を選ぶ。台帳の非同期化を選ぶ。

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

## Knowledge Writeback Expectation (G461)

`closeout_learning.write_back_required` は `true`。親が決定索引 (D77〜D91)・backlog・契約正本の 11 章・ADR 0003 に、負荷試験で確定した暫定値、SLO の達成状況、旧 O-01〜O-15 (決定済み) の実装での確認結果、実装時の確認結果を書き戻す。interview 記録の外の割当 (DC-06) は、後続で interview に記録化する。
