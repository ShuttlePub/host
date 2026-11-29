# key-lifecycle-k2 Review Context

Review whether the implementation makes key state (active / retired / revoked) consistent across signing, actor documents, delivery and operator actions for both Profile and instance keys, without widening scope into the operator UI, MFA, remote key fetching or the ShuttlePub-side refetch.

`K-Q…` は host の `intents/emumet/interviews/key-lifecycle.json`、`S-Q…` は `signing-api.json` の回答。追記・訂正を含む JSON が正本で、D 番号の文書は索引。食い違いは JSON が正。

## AC ↔ 正本の項目 ↔ 合格を示す証跡

K2-01〜08 が K-Q15「1. 自動テスト」の 8 項目に順に対応する。K2-09〜12 は K-Q15 の完了条件 2〜5、K2-13 は K-Q16 の instance 固有の条件 (K-Q16b で範囲を限定)。

| AC | 正本の項目 | 合格を示す証跡 |
|---|---|---|
| K2-01 状態遷移と一意性 | K-Q15 ①-1、Q2〜4、Q10 | DB 試験: 状態ごとの署名・公開可否、(所有者, scheme) ごとの active 最大 1 本、keyId の一意・非再利用、最初の `#main-key` の保持、Profile 作成時の鍵生成と切替時の新旧更新が原子的 |
| K2-02 Profile ロック型の 4 点 | K-Q15 ①-2、Q1・Q4〜6 | (1) 署名不可 (503 `signing_unavailable`＋`Retry-After`)、(2) Profile 配送キュー停止、(3) 旧鍵署名の Update(Person) の配送、(4) 待ちの上限、を別々に assert。余裕・切替・保持後失効・actor 表現も検証。503 の assert の層 (アプリケーション層) と、ロック状態が再起動・複数プロセスをまたいで一貫することは**推奨・記録にない** |
| K2-03 復号済みキャッシュの無効化 | K-Q15 ①-3、Q1、S-Q19 | `sign_as_profile` の置き換え、署名ごとの KDF の除去、有界・TTL、キャッシュ後も DB の active 選択を尊重、keyId＋revision 変更・失効後に古い signer を再利用しない |
| K2-04 欠損のみ自己修復 | K-Q15 ①-4、Q10 | `ensure_profile_signing_keys` の置き換え。Profile のみ。system 監査・admin 通知・Update(Person) なし。復号不能は再生成せず `signing_unavailable`＋admin 警告。instance に広げない |
| K2-05 再暗号化の版と再開 | K-Q15 ①-5、Q9〜10 | 鍵ごとの版の記録、中断後の新旧の版の読み分け、鍵・keyId を変えない再開・完了、途中状態を破損扱いしない |
| K2-06 401 の再送分類 | K-Q15 ①-6、Q11 | 401 を新たに再送対象に加える。408・429 を含む 401 以外の現行分類は不変 (基準観測: `delivery_policy.rs:71-74`)。成功・上限到達・他の 4xx を区別する配送試験 |
| K2-07 相手の `publicKey` の配列解決 | K-Q15 ①-7、Q4・Q14・Q16 | 単体と配列の両方を同じ受信経路で解決。送信側は Profile で owner 付き単体、instance で配列。実装名で出し分けない |
| K2-08 RSA 移行 | K-Q15 ①-8、Q12〜13 | aws-lc-rs と OpenSSL の双方向検証、SPKI 出力、RSA-3072、鍵入出力の往復、PKCS#8 の即時暗号化、読めない既存形式の一度限りの再生成、本番依存から `rsa` 除去 (依存グラフ)、`nix develop` ビルド。方式と鍵長を替えられる下地 (K-Q13: (所有者, scheme) ごとの鍵、`assertionMethod`、署名経路での scheme 指定、鍵長のパラメータ化。新 scheme の追加と、後続の署名 API の endpoint (代理署名) は作らない。K2 の管理 API は範囲内) |
| K2-09 連合 E2E (K2 の E2E) | K-Q15 ②・実装時確認、Q13 | Mastodon と Iceshrimp のそれぞれでローテーション、切替後の Follow・Create の成功、相手側の新 keyId。少数の Profile と instance 鍵を含めて Q9 の全鍵一括ローテーションを通す (instance 鍵の事前公開型についての証跡は K2-13 の (6) を参照し、重複して求めない)。Mastodon の tombstone と D85 への影響。D79(2) の連合 E2E とは別 (K-Q15 ②と D79(2) の区別は維持)。Mastodon・Iceshrimp の試験が未実行なら合格にしない。K-Q14 の別単位を待たずに実施できる、という整理は**推奨・記録にない** |
| K2-10 計測と暫定値の再決定 | K-Q15 ③、Q5・Q8〜9・Q11 | ロック時間・一括ローテーション所要時間・配送停止時間の実測。余裕 2 分・上限 30 分・retired 保持 7 日・間隔 24 時間・401 再送 3 回の維持/変更の根拠。Q8 の再認証 5 分は別。計測条件の固定は**推奨・記録にない** |
| K2-11 インシデント対応手順書 | K-Q15 ④、Q9〜10 | 一括ローテーション・マスターパスワード再設定・復号不能の切り分けを追える。設定誤り/再暗号化の中断/個別破損の区別。再開で済む鍵を再生成しない。K-Q10 の手動の復旧経路 2 つ (パスワード喪失・控えなしの全鍵一括ローテーション、破損時の運営者による対象鍵の作り直し) と、「旧鍵で署名できない場合 Update(Person) で相手が回復することは保証できない」を載せる。禁止は自動での作り直しだけ |
| K2-12 管理 API の防止措置 | K-Q15 ⑤、Q7〜9 | MFA 検証以外の Q8 の措置を API 側で強制。拒否ケース、操作者付き監査、全 admin 通知、Q9 の間隔制限の例外 (2 操作だけ)。対象 instance の単体の操作 (Q7・Q8) と、全鍵一括ローテーション (Q9) の instance 鍵の部分は事前公開型 (K-Q16)。その証跡は K2-13 の (6)。対象鍵の作り直しを API の操作として用意することは**推奨・記録にない** (K-Q10 の「運営画面から」を API の操作と読んだもの)。`auth_time` は `server/src/auth.rs:54-62` の `AuthClaims` が取り込んでおらず、供給元・値は未確認 (UNRESOLVED) |
| K2-13 instance の無停止切替 | K-Q16、Q16b、Q2・Q7〜9・Q13 | (1) 事前公開中は新鍵で署名しない、(2) post-relay を止めない、(3) retired→revoked、(4) 待ち時間と保持期間が設定値、(5) 契約の写しと整合、(6) 2 つの入口 (単体の運営操作と全鍵一括ローテーション) の両方が事前公開型、(7) 既存の RSA-2048 の instance 鍵からの移行。(5) は 2 つの別々の証跡: (5a) host commit `e3654ab54dc4357806f6f2791717a03f5d671b3d` (v1.md に追記が入っている最新の commit) での再 snapshot (`post-relay-v1.snapshot.json` の host_commit と sha256 の更新、`cmp` 一致)、(5b) Emumet の実際の外側署名・公開鍵 (RSA-3072、keyId、`publicKey` 配列、Cavage rsa-sha256) の新契約への適合試験。古い写し (`b068e16`) のままで既存の試験が通っても K2-13 の証拠にならない。fixture 一式の再生成は必須にしない。写しは host の checkout を読めない子が手で作らない (読めなければ停止して親へ)。**15 分・7 日の決め直しは K2 本体の完了条件に含めない** (K-Q16b、host `5242300`)。(6) K-Q16 は、Q7・Q8 の単体の運営操作でも Q9 の全鍵一括ローテーションでも instance 鍵には事前公開型を使うと定める。**両方の入口から**起動した試験で、事前公開した鍵への署名鍵の切替 (事前公開の間は新鍵で署名しない) と、post-relay が止まらないことを示す。片方だけでは足りない。(7) 新規環境で最初から RSA-3072 が生成される試験とは**別の証跡**として、既存の正常な RSA-2048 の active 鍵の環境 (`application/src/instance_identity.rs:88-114,403-440` で起動時に検証されて再利用される) が、K-Q16 の切替を通じて RSA-3072 に到達し、切替後の実署名と公開鍵が新契約に適合する (5b と同じ項目を移行後の鍵で)。検証を 3072 に固定するだけでは既存の 2048 鍵の環境が起動を拒否される経路になる (コードを読んだ結論) ため、起動を拒否されずに切替へ到達できることも含める。起動時の自動再生成や、記録にない移行順序は足さない |

K2-06 の根拠: `kernel/src/entity/profile_graph/delivery_policy.rs:71-74` で、408 は Transient (HttpRequestTimeout)、429 は Transient (HttpTooManyRequests)、それ以外の 400〜499 は Permanent。K-Q11 の「現状」記述 (`delivery_policy.rs:68-81` が 401 を含む 4xx を永続失敗にしている) は、408・429 については基準版と一致しなかったが、host `dcb4b9b` で Q11 に訂正が追記済み (401 を新たに加え、408・429 を含む 401 以外は現行のまま)。AC はその訂正に従う。

## 適用する設計制約 (DC)

- DC-01 細部は JSON の Qx が決める。索引と食い違えば JSON。
- DC-02 記録にない決定・順序・割当は足さない。足すなら「推奨 (記録にない)」。暫定値は暫定と書く。
- DC-03 1 単位は 1 packet・1 issue・1 完了 PR。途中の merge を完了と扱わない。
- DC-04 `dependencies: []`。K2 は本体のみで、運営画面と `auth-renewal-mfa` は待たない。
- DC-12 子は host と他 repo を編集しない。契約の正本は host、子は写しと適合試験。ShuttlePub 側の再取得を Emumet PR の差分にせず、子の試験成功だけで受け手実装も完了したと報告しない (K-Q16b)。
- DC-13 調査基準は Emumet `439f747`。実装開始時の 40 桁 SHA を PR に記録する。
- 「後から統合する側が両方の回帰を引き受ける」「Q14 の別単位を待たずに実施できる」「対象鍵の作り直しを API の操作として用意する」は、記録にない推奨。

## 宣言外のパスが必要になったら

**宣言外のパスが必要になったら、黙って触らず親に戻す。** 理由: DB 試験は `DATABASE_URL` 不在では skip され、汎用の `check` (共有 workflow `check.yml`) は `cargo test` を DB なしで実行し、DB 付きなのは汎用の `check-driver` だけ。application・server の DB 試験は専用 job (例: `home-links.yml:20-38`) でしか走らない。対象テストが実際に走ったことを名前と件数で示すこと。宣言外の変更は CI が通っても検査されていない可能性がある。宣言した Target paths は `kernel/, application/, driver/, server/, migrations/, Cargo.toml, Cargo.lock, docs/, e2e/, compose.ap-e2e.yml, flake.nix, openapi.json, .github/workflows/`。

## 差し戻す逸脱

Flag findings if the implementation:

- retired を署名に使う、revoked を公開する、(所有者, scheme) ごとに active が 2 本以上になりうる、keyId を再利用する、または最初の `#main-key` を付け替える。
- Profile の切替で署名ロック・配送キュー停止・旧鍵署名の Update(Person)・待ちの上限のいずれかを欠く、または Update(Person) を指定先以外 (フォロワー・フォロー先以外) へ配送する。有効鍵のない actor を 410 にする。
- instance の切替でロック型を流用する、事前公開の間に新鍵で署名する、post-relay を止める。
- 署名ごとの KDF が残る、`PreparedSigner` が無限・TTL なし、または失効・keyId/revision 変更後に古い signer を使う。
- 復号に失敗した鍵を**自動で**作り直す (Q10 の自動修復の対象は欠損の自己修復だけ。Q12 の読めない既存形式の一度限りの作り直しは Q10 の規則とは別の扱いで、自動で行うかどうかは記録になく断定しない。運営者の手動の復旧は禁止ではない)。自己修復で Update(Person) を配る。instance 鍵に自己修復を広げる。
- 401 以外の分類 (408・429 を含む) を変える、または 401 を無制限に再送する。
- 本番依存に `rsa` crate が残る、SPKI でなく PKCS#1 を公開する、PKCS#8 を平文のまま保存する、RSA-3072 でない鍵を新規に作る。
- 管理 API が防止措置 (権限・確認トークン・識別子手入力・理由・直前再認証・監査・通知・間隔制限) のいずれかを欠く、または間隔制限の例外が 2 操作以外に及ぶ。`auth_time` を確認できないまま危険な操作を許可する。
- instance 鍵の切替が、単体の運営操作と全鍵一括ローテーションのどちらかの入口で事前公開型にならない (Profile のロック型を使う)、または片方の入口だけで事前公開した鍵への切替と post-relay の継続を示す。
- 既存の正常な RSA-2048 の instance 鍵の環境が、切替に到達する前に起動を拒否される。移行を新規生成の試験だけで代用する、移行後の実署名と公開鍵の新契約への適合を示さない、起動時の自動再生成や記録にない移行順序を足す。
- 連合 E2E の未実行・skip を合格に数える。15 分・7 日の決め直しを K2 本体の完了に含める。暫定値を確定値として扱う。
- 契約の写しを古い host commit (`b068e16`) のまま K2-13 の証拠にする、または再 snapshot と適合試験の一方だけで K2-13 を満たしたとする。
- 運営画面・MFA・相手鍵の取得・ShuttlePub 側の取り直しに広げる。新しい scheme (署名方式) を足す、または後続の署名 API の endpoint (代理署名) を作る (K2 の運営向けの管理 API (K-Q15 の 5・K2-12) は範囲内で、差し戻し対象ではない)。`docs/contracts/` の写しを手で編集する。宣言外のパスを黙って変更する。host 状態を編集する。intent-cli から AI プロバイダを起動する。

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

`intent-cli intent facet-check --domain emumet --packet key-lifecycle-k2 --format json` の起草時の記録: `no_facet_data: false`、抽出された語はすべて `unmatched`、`coverage.nodes` は空、`coverage.gap` は `true`。これは lexical scaffold の結果であり、合格でも意味の承認でもない (この intent には一致する facet がなく、**未検査**として扱う)。facet node は作っていない。意味の整合は、`intents/emumet/interviews/key-lifecycle.json` の Q1〜Q16b と、post-relay 契約の追記に照らして手動でレビューする。

## Knowledge Writeback Expectation (G461)

`closeout_learning.write_back_required` は `true`。親が決定索引 (D92〜D101)・backlog・契約正本に、E2E と計測の結果、暫定値 (2 分・30 分・7 日・24 時間・3 回) の結論、Misskey・GoToSocial の未確認事項を書き戻すことを確認する。PR では、インシデント対応の手順書の新設、`docs/instance-identity.md` の更新、契約の写しの再 snapshot を確認する。
