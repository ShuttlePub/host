## Goal

Emumet の Profile 鍵と instance 鍵の**鍵エンジンと運用**を実装します (フロー C の実装単位 E1。単位名は `key-lifecycle-k2` のまま、K2 本体の前半)。引き渡すのは次のすべてです。

- 鍵の状態 (prepared・published・active・retired・revoked と、復号できない鍵の印) と、所有者ごとの署名可否の判定、有界の復号済み cache。
- Profile のロック型、instance の事前公開型のローテーション、即時の失効、50 件ずつの全鍵一括、復号できない鍵の作り直し。
- マスターパスワードの版と再暗号化、紛失の宣言、縮退起動、欠損だけの自己修復、Profile 配送の 401 の再送。
- RSA 処理の aws-lc-rs への移行と RSA-3072、相手の `publicKey` の配列解決。
- 先行実証、資源の計測、Mastodon・Iceshrimp での連合 E2E、運用手順書。

管理 API (HTTP)・確認 token・進捗の画面向け API・通知の送信は含みません。それらは別の新しい単位 `key-lifecycle-k2-admin-api` (E2) に移します。E1 は E2 が呼ぶ use case と出力を提供します。

## Why This Slice Exists Now

- ローテーションも失効も、鍵の状態・署名・actor 文書・配送が一致しなければ漏えい対策になりません。決定 D122〜D149 (host `intents/shuttlepub/decisions/2026-12-19-emumet-key-admin-auth-flow.md`) が、一括 50 件・30 分・2 分・約 1 日、即時の失効、作り直し、縮退起動、資源の枠を決めました。この単位がそれを実装します。
- 後続の `signing-api` は、この単位の `select_signing_key`・`SigningUnavailable` の 5 種類・`PreparedSigner` を使うだけで、復号・ローテーションを再実装しません。`signing-api` の依存は `event-store-revision-integrity` (#131) とこの単位で、E2 は待ちません (E2 を依存に足さない)。
- 管理 API (E2)・緊急用 CLI (E7a)・鍵管理画面 (F5) はこの単位の use case の上に積みます。
- 本番公開の宣言の前提 (D79 の 6) は、K2 本体 (この単位 + E2) と K2 運営画面の両方の完了です。この単位だけでは満たしません。

## Current Observed State

調査基準: Emumet `8a3e4dd` (origin/main)、host `5137e70`。子は実装開始時の `main` の 40 桁 SHA を PR に記録し、下の観察が変わっていないか確かめてください。下は計画の作成時に読んだ位置で、実行して確かめたものではありません。

- 起動 (`server/src/main.rs:91-97`) は Profile の鍵の補完が先で、版や容量の決定の順序がありません。鍵ごとに鍵ファイルを読む作りが残っています (`application/src/profile_signing_key.rs:72-76`)。マスターパスワードは `/run/secrets/master-key-password`、なければ `./master-key-password` (`driver/src/crypto/password.rs:81-107`)。
- 暗号処理は `rsa` crate (本番依存は `driver/Cargo.toml`)。instance 鍵は `instance_identity.rs` が `Rsa2048` だけを受け付けます。
- Profile 配送の 401 は恒久失敗です (`kernel/src/entity/profile_graph/delivery_policy.rs:71-74`。408・429 は一時失敗で、これは変えません)。ロック中の job は claim で試行を数える作りです (`profile_delivery.rs:316-320`)。Update(Person) の配送はありません。
- アカウント作成は Profile と鍵を同じ transaction で作ります (`application/src/service/account/create.rs:121-136`)。これが 51 件目の保存と再暗号化の開始の競合になります (E1-0 の審査で確認済み)。
- 受信側は相手の `publicKey` に単体を要求します (`application/src/service/activitypub/remote_actor.rs:109`、`kernel/src/activitypub.rs:145-146`)。`driver/src/http_signing/actor_key.rs:61-86` は既に配列から鍵を選びます。
- Profile の鍵の keyId は `#main-key` 固定です。K2-09 の Follow・Create の送信も既存の `server/tests/support/auth.rs` の公開 helper を使います。

## Accepted Baseline You May Assume

- 細部は計画の確定制約が正です (下の Confirmed Constraints と Related Links の run ID・output_ref。親が実装 Worker に添付します)。この本文に書かれていない決定を足さないでください。「推奨 (記録にない)」は必須ではありません。
- **未リリース**です (C0-S3)。旧 `#main-key` の保持、読めない既存形式の一度限りの再生成、既存の RSA-2048 の instance 鍵からの移行の証跡は不要です。通常運用での復号不能鍵の**自動**再生成は禁止のままです。
- 確定値: 一括は Profile だけを 50 件ずつ順に (バッチ内は並列、既定の同時数は M-a の結果で決まり min(U, 4)、設定上限の最大は 8)、バッチごとの上限 30 分、ロックの余裕 2 分、旧公開鍵の保持は切替から約 1 日 (24 時間)。**変えない値**です (試験での注入だけ可。CE-4)。設定の既定値: Profile 配送の 401 の再送 3 回 (総試行の上限 12 回)、instance の事前公開の待ち 15 分。通常操作の間隔 (24 時間) は E2 の担当です。
- 判断は済んでいます: 一括は 50 件のバッチを順に処理し instance も含める (Q2)、確定値と暫定値の扱い (Q7)、縮退起動 (Q4 (a))、紛失した版の鍵だけを明示の操作で作り直す (Q4-b)、`link_consent_seal.rs` を 2 つの鍵で検証する (L3)、K2 と署名の経路は C が実装し signing-api は E1 の後に rebase (L4)、signing-api の依存は E1 だけ (Q1)。
- 認証基盤・admin の本人確認・画面は別の単位です。この単位は `support/auth.rs` の既存の公開 helper の名前・引数・戻り値を変えません。
- 計画は 4 部に分かれ、それぞれ審査を通しています。E1-0 共通契約 (状態・排他・世代・入口)、E1-R ローテーションと配送、E1-P パスワードと復旧、E1-V 実証・計測・適合性。E1-0 の共通契約は E1-R・E1-P・E1-V が同じ状態機械を使うための土台で、各部の規則は規則 ID で互いを参照します。

## Target Repo / Path / Part

Repository: `ShuttlePub/Emumet`

- Target paths: `kernel/, application/, driver/, server/, migrations/, Cargo.toml, Cargo.lock, docs/, e2e/, compose.ap-e2e.yml, flake.nix, openapi.json, .github/workflows/`

Target part: 鍵・配送・起動の接点。crate 全体を宣言しても、編集目的は次に限ります。

| 面 | 含める接点 |
|---|---|
| 鍵の状態・操作・版 (migration を含む) | 鍵の 2 つの表 (Profile 鍵・instance 鍵) の状態列と K-1〜K-4、`key_operations`・`key_operation_targets`・`key_owner_state`・`key_events`・`key_notifications`・`master_key_versions`・`master_key_state` と trigger。kernel の `entity/{profile_signing_key,instance_identity}.rs` と新しい `entity/key_ops/*`、driver の `database/postgres/key_ops/*`、application の `key_ops/*` (`KeyMaterialStore`・`KeyOpsPools`・`select_signing_key`・use case) |
| 暗号 | `driver/Cargo.toml` の本番 `rsa` 依存と workspace の Cargo ファイル (aws-lc-rs 1.18.1 以降・非 FIPS)、`driver/src/crypto/`、`driver/src/http_signing/`、`link_consent_seal.rs` |
| 利用側・配送・起動 | `application/src/{profile_signing_key,instance_identity}.rs`、`application/src/service/{profile_relationship,post_relay}/delivery.rs`、`application/src/service/activitypub/{profile_actor,remote_actor}.rs`、`kernel/src/activitypub.rs`、`kernel/src/entity/profile_graph/{delivery_job,delivery_policy}.rs`、`server/src/{main,handler,key_ops_worker,post_relay_operator,post_relay_worker}.rs`、`server/src/route/activitypub/{profile_actor,instance_actor}.rs`、`server/src/route/test_mode.rs` (試験用入口)、`openapi/tests.rs` |
| 試験・CI・文書 | `server/tests/` (`key_ops_proof.rs`・`key_ops_resource.rs`・`e2e_ap_key_rotation.rs` など)、`server/tests/support/`、`e2e/` (`run-ap-e2e.sh` の `EMUMET_E2E_SUITE`・`key-evidence-summary.sh`)、`compose.ap-e2e.yml`、`.github/workflows/` (新しい `key-lifecycle.yml` と、既存 job からの新 case の除外)、`docs/` (運用手順書の新設、`docs/instance-identity.md`、`docs/contracts/` の再 snapshot)、公開 API 記述に変更が生じる場合の生成物 `openapi.json` |

**宣言外のパスが必要になったら、黙って触らず親に戻してください。** DB 試験は既定の CI で skip されるため、CI が通っていても宣言外の変更は検査されていない可能性があります。`openapi.json` と共有ファイル (`login_consent/*`、`server/src/auth.rs`、`docs/emergency-cli.md`) の扱いは L2〜L5 と骨格の共有ファイル表に従い、この単位は `driver/src/link_consent_seal.rs`・`application/src/profile_signing_key.rs` の担当です (L3・L4)。

## In Scope

担当は計画の 4 部に対応します。「部」は計画上の担当で、PR 内の実装順ではありません。実装の順は下の段 S1〜S6 です。

**E1-0 共通契約** (3 部が共有。変えない)
- 状態 (revoked → retired → active → published → prepared の順で判定、印は別属性)、世代 (鍵の revision、`master_key_state.gen`、`key_owner_state.gen`、操作の `lease_epoch`・`confirm_epoch`)、ロック順 ① 制御 → ② 操作 → ③ 所有者 → ④ 鍵 → ⑤ 書込み版 → ⑥ 観測 → ⑦ 配送。
- 操作の種類 (単体の通常・即時、instance、一括、作り直し、再暗号化) の合成規則 R1〜R7、primary は最大 1 つ・緊急は数を限らない、確保と解放、紛失の宣言による終了、runner・lease・引継ぎ、版の観測と完了 (O1〜O5)。
- 入口 (`preview` → digest → `start`・`resume`・`declare_lost`・`result`・`status`)、配送の不変条件 D1〜D7、signing-api への契約。

**E1-R ローテーションと配送** (K2-02・06・13 (1)〜(4)・14・15・16、手順書 9 章)
- 鍵表の状態列・K-1〜K-4・操作・確保・所有者の表と、③ の行を作る trigger、`select_signing_key` の `Locked` と cache、実際の切替部品 (`switch_keys` → `finish_switch`)。
- Profile のロック型 (旧鍵署名の Update(Person) をフォロワー・フォロー先だけへ、通常キューの停止、2 分の余裕、30 分の上限、切替、約 1 日後の失効)、instance の事前公開型 (post-relay を止めない)、即時の失効 (配送の完了を待たない)、50 件ずつの一括 (印のある鍵は C-27 への案内で飛ばす)。
- 配送の許可 (③ で直列化)、件数の確定 (操作側で確定し、配送表から数え直さない)、401 の再送 (K2-06)、actor 文書の公開、post-relay の署名選択。E2 への出力 (preview・進捗・完了・`status()`・Busy)。

**E1-P パスワードと復旧** (K2-04・05・11・17、手順書 5 章)
- マスターパスワードの版 (`master_key_versions`・`write_version`)、書込みを全経路で縛る trigger と `KeyMaterialStore`、初期化と起動の順 (migration → 容量 → 初期化 → O1 → W4 → W3 → worker)、縮退起動、W1〜W4 (アカウント作成・組織作成・起動時の補完・instance 鍵の初回) の書換え、欠損だけの自己修復。
- 再暗号化 (C-21〜C-26。`.next` の事前配置、次の版への変換、完了の確認、中断と再開)、紛失の宣言、復号できない鍵の作り直し (C-27〜C-31、再暗号化中の要求 R4)、seal の 2 鍵検証、通知 outbox (`key_notifications`、送信は E2)、Profile の keyId の生成元の一元化 (U-5)。

**E1-V 実証・計測・適合性** (K2-07・08・09・10・18、K2-13 (5a)(5b)、IT-6)
- 先行実証 P-1〜P-5、資源の採否 M-a、運用計測 M-b、同時処理数と枠 (`KeyOpsPools`)、相手の `publicKey` の配列解決、aws-lc-rs への移行と RSA-3072、`#main-key` の期待値と fixture、契約の写しの再 snapshot と適合試験、Mastodon・Iceshrimp での連合 E2E、試験用入口、実プロセス試験、試験台帳と専用 CI。

## Stages (S1〜S6)

PR の中の実装の順です。各段の門は「その段の試験が通り、判断待ちがない」ことで、後の段の結果を前の段の門に使いません。

| 段 | 内容 | 主な担当 |
|---|---|---|
| S1 先行実証 | 試作用 schema (`migrations/` に入れない) で P-1 (版の trigger と ⑤ の `FOR SHARE`)・P-2 (③ による許可の直列化)・P-5 (CAS と再読出し) を barrier で順序を固定して実証。P-3 (配送の件数/秒)、P-4a (PoC との照合)、M-a (RSA-3072 の資源の採否)、容量の式 (F)、枠の試験 PL-a〜c、aws-lc-rs の依存の固定と新しい型 (K8 の前段)、契約の写し (5a)。**M-a で c=1 が不合格・計測不能なら S2 以降を止めて親に戻す** | E1-V |
| S2 共通基盤 | 鍵表の状態列と K-1〜K-4、操作・確保・所有者の表、`select_signing_key`、版・trigger・`KeyMaterialStore`・初期化・縮退起動、W1〜W4 と自己修復、`KeyOpsPools` と容量の決定、RSA の移行 (K8)、Profile の keyId の生成元と fixture (MK)。製品の C-21 は S2 に要求しない | E1-R・E1-P・E1-V |
| S3 単体のローテーション | Profile のロック型 (通常)・即時の失効・instance の事前公開型、配送の許可・件数・401 の再送、消去、actor 文書、post-relay、試験用入口 I-3、実プロセス試験 MP-1 | E1-R |
| S4 一括と作り直し | 50 件ずつの一括 (instance は並行)、印のある鍵を飛ばす案内 (C-19→C-27)、単体の作り直し | E1-R・E1-P |
| S5 再暗号化と復旧 | C-21〜C-26、紛失の宣言、再暗号化中の作り直し (R4)、seal の 2 鍵検証、試験用入口 I-5、実プロセス試験 MP-2 | E1-P・E1-V |
| S6 受入 | 連合 E2E (K2-09)、IT-6、(5b) の適合試験、P-4b、M-b (運用計測。記録だけ)、試験用入口 I-6、新設 CI の最終確認 (X1〜X16 を含む全行) | E1-V |

## Out Of Scope

- **E2 `key-lifecycle-k2-admin-api` に移すもの**: `/api/v1/admin/keys…` の HTTP、確認 token の発行と検証、画面向けの進捗の API、通知の**送信** (宛先は Keto の admin 全員のメール、webhook は既存の送り先に鍵の種別を足す)、K2-12 (管理 API の防止措置)、K2-13 (6) (単体の運営操作と一括の両入口が事前公開型であることの最終証跡)、C-33 の webhook のタブ、直前再認証。E1 の範囲にこれらを含めません。E1 は `preview`・`start`・`resume`・`declare_lost`・`result`・`status` と `key_events`・`key_notifications` までを提供します。
- 緊急用 CLI (E7a。同じ use case を `initiator=cli` で呼ぶ。`docs/emergency-cli.md` は E7a)、鍵管理の画面 (F5)、`/admin` の本人確認・2 段階認証、Kratos の設定、ログインとセッションの失効 (他の単位)。
- 新しい署名方式の追加、署名 API の endpoint (`signing-api`)、相手 actor の署名付き取得・相手鍵の cache・受信 Update(Person) の取込み (Q14)、ShuttlePub 側の instance 鍵の取り直し (Q16b)。15 分・7 日の決め直しは完了条件に含みません。
- 既存の administrate の API の認可 (Q8 の回答まで変えない)。host 状態の編集。

## Standalone Child Issue Contract

この issue の子 PR は、Emumet で、(1) 鍵の状態・世代・排他 (所有者ごとの active 最大 1 本、`{actor}#key-{opaque}` の一意で再利用しない keyId、取得順 ①〜⑦、primary 最大 1・緊急は共存) と、毎回 DB を読んで署名可否を決める `select_signing_key` (有界・TTL 付き cache は DB の判定を通ったときだけ使う)、(2) Profile のロック型・instance の事前公開型・即時の失効・50 件ずつの一括・作り直しと、その配送の許可・件数の確定・401 の再送、(3) マスターパスワードの版を全書込み経路で縛る trigger と `KeyMaterialStore`、縮退起動、欠損だけの自己修復、再暗号化・紛失の宣言・作り直し・seal、(4) RSA の aws-lc-rs への移行と RSA-3072、相手の `publicKey` の配列解決、(5) 先行実証 (S1)・資源の計測・Mastodon と Iceshrimp での連合 E2E・運用手順書を提供します。管理 API・確認 token・通知の送信・K2-12・K2-13 (6) (E2)、緊急用 CLI (E7a)、画面 (F5) は含みません。この issue と、親が添付する計画 (E1-0・E1-R・E1-P・E1-V の確定制約) だけで実装・検証・closeout 判断ができます。食い違いや曖昧さは、直さず親に戻してください。

## Acceptance Criteria

各 AC の担当部を括弧で示します。試験の ID (T・X・TP・P・MP・K など) は添付の計画が定義し、同じ番号でも部が違えば別の試験です (E1-V の X1〜X16 は `V-X…` と書く)。

- **K2-01 状態遷移と一意性** (E1-R・E1-0): DB 試験で、active は署名・公開、retired は公開のみ、revoked は署名も公開もしない。(所有者, scheme) ごとに active も未 active も最大 1 本 (K-1)、`key_id_uri` は UNIQUE で非再利用 (K-2)、暗号文は retired・revoked への遷移と同じ transaction で一度だけ消す (K-3)、行は消さない (K-4)。revision は遷移・印・消去で +1、再暗号化では上げない。Profile 作成と初回鍵生成、切替時の新旧の更新は同一 transaction。
- **K2-02 Profile ロック型** (E1-R): (1) ロック中は署名不可 (`Locked{retry_after}`)、(2) 通常の Profile 配送が止まる (ロックで試行を数えない)、(3) 旧鍵で署名した Update(Person) がフォロワー・フォロー先だけに届く、(4) 待ちに上限がある (30 分)、を別々に assert。余裕 2 分、新 active・旧 retired の同一 transaction での切替、約 1 日後の revoked、actor 文書 (`publicKey` は owner 付き単体、旧鍵は `assertionMethod`、revoked は非公開、有効鍵のない actor は 404) も検証。
- **K2-03 署名の経路と cache** (E1-R・E1-V): `sign_as_profile` を置き換え、署名ごとの Argon2 をなくす。cache は有界・TTL 15 分で、DB の確定状態 (印・失効・ロック・縮退) を迂回しない。別プロセスでの失効・印・ロックの後に古い signer を使わない。
- **K2-04 欠損だけの自己修復** (E1-P): 起動時と定期に、active 鍵のない Profile だけ生成。system 監査と通知 (outbox) を記録し、Update(Person) は送らない。既存の鍵が復号できなくても再生成せず、`Undecryptable` と警告。印のある所有者・instance には広げない。
- **K2-05 再暗号化の版と再開** (E1-P): 鍵ごとの版を記録し、再設定の中断後に新旧の版が混在しても、鍵・keyId を変えずに再開・完了できる。途中状態を破損扱いして鍵を捨てない。完了は残りの行が 0 件かつ O3 の確認。
- **K2-06 401 の再送** (E1-R): Profile 配送の 401 を、初回の後に既定 3 回 (設定値) まで再送し、総試行の上限 12 回と先に達した方で終わる。401 による再送と総試行を分けて数える。401 以外 (400・410 などの恒久 4xx、408、429、5xx、timeout、`Retry-After`) の分類・間隔は変えない。
- **K2-07 相手の `publicKey` の解決** (E1-V): 単体でも配列でも、同じ受信経路で解決する (配列は先頭以外の要素で署名しても通る)。受信用の型だけを分け、送信側と OpenAPI の `Actor` は変えない。
- **K2-08 RSA の移行** (E1-V): aws-lc-rs 1.18.1 以降・非 FIPS を M-a の前に固定し、本番依存から `rsa` を除く。RSA-3072、SPKI、PKCS#8 の即時暗号化、方式・鍵長を引数にする下地 ((所有者, scheme) ごとの鍵、`assertionMethod`)。OpenSSL との双方向の署名検証、実署名・検証、`cargo tree`、`nix develop` の release build。新しい署名方式と署名 API の endpoint は作らない。
- **K2-09 連合 E2E** (E1-V・S6): Mastodon と Iceshrimp の両方で、同じ Profile で K0→K1 (通常)→K2 (即時)→K3 (一括、instance を含む) を実際に切り替え、切替後の Follow・Create の成功と、相手の DB の新 keyId と SPKI の一致を確かめる (PEM だけで代えない)。Mastodon では object の Delete を K2 で送り tombstone の行を観測・記録する (観測は必須、結果は記録だけ)。認証は既存の公開 helper だけを使う。未実行・skip・観測不能は合格に数えない。IT-6: 認証の移行の後からマージする側が、移行後の helper で同じ E2E を CI で通す。
- **K2-10 計測** (E1-V): M-a (S1。RSA-3072 の資源の採否。c=1・2・4・8 を対照付きで 3 回、合格は連続して合格した最大の c=U から決める。c=1 が不合格・計測不能なら S2 以降を止めて親に戻す)。M-b (S6。120 Profile、バッチ 50・50・20、通常負荷と対照で、ロック・一括・配送停止の 3 区間を記録。**記録だけで、数値で確定値・既定値を変えない**)。
- **K2-11 運用手順書** (E1-P・E1-R): 手順書で、設定の誤り・再暗号化の中断・個別の破損・紛失・縮退を区別できる。`.next` の事前配置と差替え、再開で済む鍵を再生成しないこと、パスワードを失ったときの全鍵一括、破損の作り直し (どちらも Update(Person) は送れず、相手側の回復は保証できない) を載せる。HTTP・通知の送信・緊急 CLI は載せない (別単位)。
- **K2-13 instance の無停止切替** (E1-R・E1-V): (1) 事前公開の間は新鍵で署名しない、(2) 切替中も post-relay を止めない、(3) 旧鍵は retired から revoked へ、(4) 待ち時間 (15 分) と保持期間 (約 1 日) は設定値、(5a) 契約の写し (`docs/contracts/` の再 snapshot。host commit `e3654ab54dc4357806f6f2791717a03f5d671b3d`、`post-relay-v1.snapshot.json` の host_commit と sha256 を更新し `cmp` で一致、`post_relay_contract` が通る)、(5b) 実際の外側署名と公開鍵の適合試験 (RSA-3072、keyId `{origin}/ap/instance#key-{opaque}`、`publicKey` の配列、Cavage の `(request-target) host date digest`、実際の送信から keyId で選んだ公開鍵で検証)。(5a)(5b) は別の証跡。(6) は E2、(7) は不要 (未リリース)。
- **K2-14 一括** (E1-R): Profile を 50 件ずつ順に処理し (バッチ内は並列、51 件で 2 バッチ)、instance は並行。進捗・区分・件数を永続化し、再起動から再開できる。開始後に増えた Profile は対象外。印のある鍵は飛ばして C-27 へ案内。先行する緊急があれば `superseded`。
- **K2-15 時間** (E1-R): 余裕 2 分・上限 30 分 (バッチごと)・約 1 日・打ち切りが、固定の時計の注入で境界 (30 分・2 分・24 時間・15 分) どおりに動く。確定値は試験での注入以外で変えない。期限は ③ を取った後の `clock_timestamp()` からの絶対時刻で延ばさない。
- **K2-16 即時と作り直し** (E1-R・E1-P): 即時の失効は配送の完了を待たず、短いロックは切替の tx の間だけ。未着の配送は後の操作で gen が上がるまで続け、件数は操作側で確定する (D135)。復号できない鍵の作り直し (C-27〜C-31) は Update(Person) を送らない。
- **K2-17 書込み世代** (E1-P): 鍵を書くすべての経路 (Profile 作成・自己修復・ローテーション・一括・作り直し・再暗号化) が `KeyMaterialStore` を通り、保存と同じ transaction で版を確かめる。C-23 の完了の後は旧い版の鍵が残らず、新しく保存もされない (先に始まった処理を含む)。next のファイルが途中で見えなくなった場合は正常な切替と区別して止める。
- **K2-18 資源の枠** (E1-V・E1-R・E1-P): 起動時 (migration の後、初期化の前) に同時処理数 = min(設定上限, 使える CPU, ⌊(メモリ上限 − 基準) ÷ 1 件の見積り⌋) を決めて記録し、1 未満は c=1 で動かし `resource_shortage` を出す。署名用の復号は別枠 (2)。重い処理は tx を持たず、実処理が終わるまで permit を返さない。`KeyOpsPools` はプロセスに 1 つ。
- **E1-X 境界の競合** (E1-R・E1-P・E1-V): E1-0 の競合表の勝者と最終状態を試験で示す (primary 同士は R5、同じ対象は R3、緊急と一括、書戻しと消去・印、runner の交代、C-25 と宣言、完了と否定の観測ほか)。実プロセスでの停止・引継ぎ (MP-1・MP-2) と旧い資格での書込みの拒否 (X11・T6) を区別して示す。

## Confirmed Constraints (plan-review 確定。追加も緩和もしない)

詳細な規則と試験は添付の計画の ID に従います。ここは要点です。

| 出典 | 制約 |
|---|---|
| E1-0 C0-1・CE-8 | 状態は revoked → retired → active → published → prepared の順で判定、印は別属性。prepared は公開せず、published の新鍵では切替前に署名しない。K-1〜K-4 は DB で守る |
| C0-2・C0-3 | primary は最大 1 つ。確保と解放は制御 tx だけが行う。全 tx で ①〜⑦ の取得順を守り、段 tx から ① を後取りしない |
| C0-4 | digest の正本は E1。開始・再開・宣言と同じ制御 tx で再照合する。一括は件数が同じでも入替えを検出する。再暗号化は ⑤ の後に数え直す |
| C0-5 | 署名は毎回 DB を読む。cache は鍵 id と revision が一致し DB の判定を通ったときだけ使い、印・失効・ロック・縮退を迂回しない |
| C0-6・C0-7・C0-13 | 消去は遷移と同じ tx で一度だけ。書戻しは CAS と再読出しの分類。鍵素材を扱えるのは O2 の資格を持つプロセスだけ。引継ぎは自操作の項目を確保のまま引き取り、旧 runner と宣言で終了した操作の書込みを拒否する |
| C0-8・C0-9 | ③ でロック・切替・印の確定と許可を直列化する。操作固有の Update を別の鍵で署名し直さない。件数は操作側で確定する |
| C0-10・C0-12 | 欠損した Profile 鍵だけ自己修復。破損・紛失は自動再生成しない。作り直しは Update(Person) を送らず、request id ごとに対象・予定の keyId・結果を対応させる |
| C0-11・CE-5・CC-13 | 同時処理数は資源から自動で制限して記録。署名用復号は別枠、重い処理は上限付き blocking 枠で tx を持たない |
| CE-1・CE-4・CE-10 | 暗号文の書込みを `KeyMaterialStore` に集約し trigger で版を強制。50 件・30 分・2 分・約 1 日は確定値、401 の 3 回・instance の 15 分は設定の既定値。`support/auth.rs` の公開 helper は不変 |
| C0-R1〜R3 | 一括は 51 件で 2 バッチ、instance は別並行。通常は絶対期限で打ち切り 2 分後に切替。ロック待ちで試行を消費しない。D7 (宛先 0 件) の起算点は E1-R が確定 |
| C0-P1〜P4 | `.next` を全プロセスに事前配置。C-25 は `from_missing` のときだけ。確認・作り直しは W だけで足りる。seal は 2 つのファイルがある間 current で作成し両方で検証 |
| C0-V1〜V4 | S1 で P-1・P-2・P-5・M-a を先行実証、試作 schema は migration に入れない。M-b は記録だけ。K2-09 は相手の DB で観測。製品経路ごとに先行実証を再確認 |
| C0-S1〜S4 | 管理 HTTP・確認 token・K2-12・通知の送信・K2-13 (6) は E2。signing-api の依存は E1 で、E2 を足さず #131 を残す。未リリースなので旧形式の移行は不要。未実施の必須試験を保証外にして完了にしない |
| E1-R CR-1〜15 | 時刻は用途ごとの地点で一度だけ決めて読み直さない。通常配送の件数は `decided_at` と B_u で決める。unit の区分・解放・操作の終了は制御 tx だけが書く。印を見た unit は MK1 に従う。署名は tx の外で SG1 の順に判定し、許可は署名の成功だけ。固定の Update は 1 回だけ終端に着く。ロック・縮退・版の欠落で試行を数えない。切替は 1 tx に 1 回。宣言は E1-P の地点に E1-R の部品を差し込む。新鍵は `KeyMaterialStore` でだけ保存する。操作の終了と同じ tx で通知 1 件を書く。外部への公開可否は route が判定する。401 は初回の後に 3 回まで、401 以外の分類は変えない |
| E1-P CP-1〜21 (P4-C1〜C6 反映後) | 版は指紋だけで決め、current と next は独立に照合する。起動は migration → 容量 → 初期化 → O1 → W4 → W3。版付き暗号文のある DB は W の不在だけで止めない。保存は O2 かつ W を保存 tx の中でも確かめる。`EKW01` は tx 全体をやり直す (3 回まで)。縮退中は署名・配送・自己修復を止め、管理と復旧は残す。印を付けるのは指紋確認済みの AEAD 失敗と宣言だけ。通知の重複は原因の継続中だけ除き、宣言ごとに区別する。keyId の生成元は一元化する (U-5) |
| E1-V CV-1〜20 | P-1・P-2・P-5 は 20 回、待ちを観測できなければ合格にしない。M-a の判定の順と対照・U・E の決め方。容量は migration の後・初期化の前に決める。`KeyOpsPools` はプロセスに 1 つ。試験用入口は test-mode と token で保護し、新パスワードを応答に出さない。MP-1・MP-2 は実プロセス。`publicKey` の object と配列を解決。aws-lc-rs 1.18.1 以降・非 FIPS。(5a)(5b) は別の証跡。新設 CI の生出力は非公開で、公開は既知の試験名・終了状態・検査済みの件数から再構成した要約だけ |

## Verification

- **DB を使う試験**: `DATABASE_URL` (Postgres 16) を設定して実行し、passed の件数・failed 0・**ignored (skip) 0** を示す。application・server の DB 試験は既定の CI で走らないため、`.github/workflows/key-lifecycle.yml` の job `key-ops-db` で、`server/tests/key_ops_required.txt` の各名前を `--exact` で単独に実行し、全件が `--list` に出て、検査した個別の結果が一覧と一致することを示す (S2 で作り、各段の終了時にその段の行を検査し、S6 で全行 (X1〜X16 を含む) がそろったことを確かめる)。
- **環境固有・E2E の証跡は区分して示す**: P-3・P-4a・M-a・F・M-b は指定の環境・方法の記録、K2-09・IT-6・P-4b は `key-rotation-e2e`、(5b) は `key-relay-conformance` (既存の T1 target を `T1_FILTER` と `T1_PRIVATE_DIR` で専用に実行し、既存 job からは除く)、`#main-key` の移行に伴う外部 E2E 2 件は既存の `e2e.yml` の `all` 経路で示す。5a・K8 の依存とビルドは PR に出す。DB job の件数と混ぜない。
- **新設 CI の公開物**: 生の出力 (cargo・server・script・compose のログ・一時ディレクトリ) は成功でも失敗でも非公開のディレクトリにだけ書き、公開するのは既知の試験名・終了状態・検査済みの件数から再構成した固定形式の行と型付きの JSON だけ。自己試験 (確認コードを模した値、許容を超える数字の結果行) を各 job の最初に置く。
- **依存グラフ (K2-08)**: `cargo tree` で本番 (非 dev) 依存から `rsa` が除かれ、aws-lc-rs が 1.18.1 以降・非 FIPS であること。`nix develop` の release build。
- **ローカルの実行場所**: ローカルの重い試験や実プロセス試験は Docker の中だけ (`docker compose -p flowc-<名前> -f <絶対パス>`、名前付き volume か tmpfs、bind mount と port 公開なし、試験用の資格情報はコンテナ内で作る。製品の設定・資格情報・確認コード・メールは使わない)。拒否されたら原文を添えて親に戻す。GitHub Actions はこの制約の外だが、証跡の保護は同じ。
- 実行できなかった項目は未実行と書き、合格に数えない。全体: `cargo fmt --check`、`cargo clippy`、`cargo test`、`git diff --check`。

## Related Links

この本文だけで実装の要点が分かるようにしています。次は由来と計画の追跡用です。計画の本文は host に保存せず、親が実装 Worker に添付します。

- 決定 D122〜D149 (host `intents/shuttlepub/decisions/2026-12-19-emumet-key-admin-auth-flow.md`)。key-lifecycle Q1〜Q16b (host `intents/emumet/interviews/key-lifecycle.json`)、決定の索引 D92〜D101 (`intents/shuttlepub/decisions/2026-11-29-emumet-key-lifecycle.md`)、契約 (`intents/shuttlepub/contracts/emumet-post-relay/README.md`)、ADR 0003 (`intents/emumet/decisions/0003-delegated-signing.md`)。
- 計画と審査の記録 (run ID と output_ref)。各 run の最新の出力が承認版です。
  - 骨格 (実装単位・順序・packet の切り方。11 節が E1 の範囲): Planner `run-01mah8mppwn9nzwtmwtp4gqbsk` / `out-v1-sha256:ad4d10b3110f750c62c0df2811977f28b6bef6e9ecc0d8f3956f520aa7db508a`。審査と確定制約: Reviewer `run-01mahhgnr1kzxh8bfv3mqjc0y2` / `out-v1-sha256:41957b0f5de1c5cc17cdbf1c959ae9aa52872fbba08c483b3526040a35200829`。
  - E1-0 共通契約 版 4: Planner `run-01mahmz4xqsvrbnh7p0d7c2djc` / `out-v1-sha256:58033c930b2eb1f61fa1b6c0c1b79c7d00f6173549a005c1de93010032f65554`。確定制約: Reviewer `run-01mahwzxbwprc7yddzzryts1v7` / `out-v1-sha256:6c86c5cd49fcdb671e9f4865fda95aaa45258dca32ce55adb9c06e908395ca10`。
  - E1-R ローテーションと配送 版 6 (確定制約 CR-1〜15 は本文末尾の付録): Planner `run-01mahxfrdyw8jym7gd9y6116hz` / `out-v1-sha256:c4379e445d54e646a2e480797afc59badfb9bbdbfd3737c941da6747c915c486`。審査 (条件 R5-C1〜C7): Reviewer `run-01maj5qgxcdq1jsgw3csqrhh58` / `out-v1-sha256:8822eefba1c2f845a55d7364a7cb2d1220ea3c55a000f217ad7268b4ae873c79`。
  - E1-P パスワードと復旧 版 5: Planner `run-01mahxgr5v5qgng984wtyrgx43` / `out-v1-sha256:b76fd57b9b61f1056da6a3d7445828587ef5f5d05bd15021618d124f774e7664`。確定制約 (CP、条件 P4-C1〜C6): Reviewer `run-01maj2skrz6555z6ym509pp2jk` / `out-v1-sha256:c988f45b2795a42ae6d1a6d561c5bbdc5efbacf7b83f07b1dec7fd2512dff8cc`。
  - E1-V 実証・計測・適合性 版 5: Planner `run-01mahxj87x88w4t1eq931r56qm` / `out-v1-sha256:53deb48ca57e8f5c9e875f9c32760831e6b88cdce70383c21ab7391a01098ff9`。確定制約 CV-1〜20 (条件 V4-C1〜C6): Reviewer `run-01maj392jr53dj8ga6xrte63qr` の最新の出力 / `out-v1-sha256:3ad8f41fe0a0c7a0d13e2946b6f7593ae2a0a4ccf1551f42665e65e5864446c2`。
- 並行してよい単位: `event-store-revision-integrity` (#131)。後続: `signing-api` (この単位と #131 の後。E2 は待たない)、`key-lifecycle-k2-admin-api` (E2。この単位の use case の上に積む)、緊急用 CLI (E7a)、鍵管理画面 (F5)。認証基盤の移行 (E3) の後は IT-6 を通し直す。

## Knowledge Maintenance

- Intent placement: 鍵の更新・失効の intent node はまだない (`new_intent_needed: true`: closeout 後に、親が鍵運用の node を新設するか既存 node へ統合するかを決める)。ADR 0003 は参照先であり、書き戻し先の候補。
- ADR candidate: ADR 0003 の「署名要求ごとの KDF 復号は採用しない」と、`sign_as_profile` の置き換え・cache・縮退の整合の追記 (親が closeout 時に行う)。
- Diagram candidate: なし。
- Docs update: 必要。運用手順書の新設 (K2-11)、`docs/instance-identity.md` を RSA-3072・事前公開型に合わせて更新、契約の写し (`docs/contracts/`) の再 snapshot。
- Closeout writeback expected: yes。親が、連合 E2E の結果 (Mastodon の tombstone・D85 への影響)、M-a・M-b の測定結果、Misskey・GoToSocial の RSA-3072 の未確認事項、鍵運用の intent を、決定索引・backlog・契約正本に書き戻す。

## Guide Reachability (G645)

intent-cli のロール向けの新しい導線は追加しません (no role-facing surface)。これは運用手順書を不要にする指定ではありません。手順書 (K2-11) は `docs/` に置いて引き渡します。

## Base Branch Policy

Policy: `direct-main`
Expected PR base branch: `main`

子 PR は Emumet の `main` に向けて開きます。PR 本文には `Closes #<この issue の番号>` を含め、実装開始時の `main` の 40 桁 SHA を記録してください。`event-store-revision-integrity` (#131) と並行する場合、鍵表と操作表の migration は別ファイルにして番号を調整し、後から統合する側が最新の `main` 上の両方の接点 (`driver/src/database/postgres.rs`、migration、DI、Profile 鍵の試験) を再試験してください。

## Additional Required Guidance

- 実装は `ShuttlePub/Emumet` だけで行い、host の packet・intent・queue・runs・契約正本を子リポジトリから編集しないでください。計画や制約に誤りや曖昧さを見つけたら、直さず親に戻してください。
- 宣言外のパスが必要になった場合は、黙って触らず親に戻してください。記録にない決定を足さず、判断が必要な点は親に戻してください。暫定値を確定値として書かないでください。
- E2 の部分 (管理 API・確認 token・通知の送信・K2-12・K2-13 (6))、緊急用 CLI、画面に広げないでください。未実行の連合 E2E や必須の試験を合格に数えないでください。
- 復号に失敗した鍵を**自動で**作り直さないでください。運営者が明示して行う復旧 (一括、作り直し、紛失の宣言) は禁止ではなく、手順書に載せます。
- M-a で c=1 が不合格・計測不能なら、S2 以降を始めず親に戻してください。M-b の数値で確定値や既定値を変えないでください。
- intent-cli から AI プロバイダを起動しないでください。ワークフローのラベル遷移は intent-cli で行い、手でラベルを編集しないでください。

## Revision History

- 2026-12-23: 未公開だった旧 `key-lifecycle-k2` (K2 本体の全体。調査基準 `439f747`) を、フロー C の E1「鍵エンジン・運用」の範囲に書き直した。K2-12・通知の送信・K2-13 (6) と管理 API を E2 (`key-lifecycle-k2-admin-api`) に移し、K2-14〜K2-18 と段 S1〜S6 を足した。旧 packet の「7 日」を約 1 日 (D148)、「MFA (AAL2)」を「/admin の 2 段階認証」に改め、未リリースのため旧 `#main-key` の保持・読めない既存形式の再生成・RSA-2048 の instance 鍵の移行 (K2-13 (7)) を外した。
