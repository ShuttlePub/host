## Goal

Emumet の認証を、**Kratos のメールのコードと passkey へ一括で切り替えます** (フロー C の実装単位 E3、計画名 R-E3。単位名は `auth-renewal-kratos`)。引き渡すのは次のすべてです。

- 製品の Kratos 設定の切替 (password・recovery・verification の無効化) と、その render 契約、`courier.jsonnet` (E4 の受け口へ向ける)。
- 登録の hook v2 と、canary のコード経路 (証拠の世代の切替)。
- 旧 email-challenges の API・処理・表の削除。
- 試験の stack (registration-enforcement・post-relay・dev・AP) の移行と、suite ごとの実行確認・結果の集計。
- 配備要件 (D134・D146) と関連文書の更新。

PR は 1 本で、commit は段 (S0〜S5) ごとに分けます。

## Why This Slice Exists Now

- フロー C の実装順序は E4 → E3 → F2a です。E4 (Emumet PR #143、squash `4f7f138`) と E1 (PR #141、squash `83bb478`) がマージ済みになり、E3 に着手できます。
- 計画 (R-E3 改訂 7) は承認済みです (改訂 6 が条件付き承認、条件 R6-1〜R6-3 を改訂 7 に反映)。後続の F2a (emumet-web の E2E 基盤) と単位 A (ログイン・本人確認・新規登録) は、この切替が前提です。

## Current Observed State

観測基準: Emumet `83bb4781f16f2e89f799d7ebc9cd81af322ae96c` (origin/main)、host `4909eab`。下は git の内容を読んで確かめたもので、実行はしていません。子は実装開始時の `main` の 40 桁 SHA を PR に記録してください。

計画の基準は `8a3e4dd` と E1 の途中 `0fd32db` です。**計画の行番号と件数は `8a3e4dd` のものなので、開始時の `main` で取り直してください。**

- `ory/`・`tools/`・`compose.yml`・`e2e/registration-enforcement/`・`server/src/route/registration_protection/` に `8a3e4dd` からの差分はありません。`server/src/registration_guard/` の差分は `kratos_e2e.rs` の `.await` 1 行だけです。
- E4 は `docs/auth-mail.md`、`take_captured_code` (`application/src/service/auth_mail.rs:616`)、`AUTH_MAIL_CODE_TTL` (`kernel/src/entity/auth_mail.rs:10`)、内部 listener (既定 `127.0.0.1:8082`)、`.github/workflows/auth-mail.yml` を追加済みです。
- E1 により migration は `20261224000006` まであります (E3 の `20261225000001` は最大のまま)。`main_starts_the_expected_workers` (`server/src/route/tests.rs:864`) は起動 12 件を期待します。`.github/workflows/key-lifecycle.yml` があります。

**計画の後に増えた E2E (計画の期待集合に入っていません)**

- post-relay: `key_conformance::k2_13_5b_instance_key_conformance` が増えました。通常の実行は `--skip` し、`key-relay-conformance` job が `T1_PRIVATE_DIR` を使う非公開の実行で 1 件だけ動かします。`e2e/post-relay/run.sh` にこの非公開の実行の分岐があります。`server/tests/e2e_post_relay/` の `#[ignore]` の行は 47 から 48 になりました。
- AP: 新しい target `server/tests/e2e_ap_key_rotation.rs` (`#[ignore]` の行は 2) が増えました。`EMUMET_E2E_SUITE=key-rotation` のときだけ動き、`key-rotation-e2e` job が使います。`server/tests/support/key_rotation.rs:925` が `get_jwt_for_test_user()` を呼びます。`e2e/run-ap-e2e.sh` は suite で分岐するようになり、計画の `:279-309` は行がずれています。

## Accepted Baseline You May Assume

- Kratos v1.3.1。R0 共有契約と確定制約 R0-01〜R0-26。全体の骨格と CC-*。R 版 5 (R0 10 節の置換を除く)。
- E4 の内部契約 (courier の受け口、permit API、`AUTH_MAIL_*`、`take_captured_code`)。**正本は E4 の `docs/auth-mail.md`** です。
- 本番の identity はありません (Emumet は未リリース)。password の identity の移行手順は作らず、dev は volume を作り直します。
- 承認済みの UX (モック) と上限の数値は変えません。画面・文言・数値の新しい決定は求めません。
- E2E・CI の試験用の一時的な値は秘密として扱いません (下の User Decisions)。

## Target Repo / Path / Part

Repository: `ShuttlePub/Emumet`

- Target paths: `ory/kratos/, tools/, server/, application/, kernel/, driver/, migrations/, e2e/, compose.yml, docs/, .github/workflows/e2e.yml, openapi.json, Cargo.lock, CLAUDE.md`

Target part: フロー C の E3 (Kratos の設定と render、courier の受け口への接続、hook v2、canary のコード経路、旧 email-challenges の削除、E2E の実行環境と結果の集計)。

## In Scope

### 1. 製品の Kratos 設定 (`ory/kratos/`)

- **methods**: password・link・profile・oidc・webauthn は無効。code は `enabled`・`passwordless_enabled: true`・`config.lifespan: "10m"`。passkey は有効 (`config.rp` は `{display_name: Emumet, id: localhost, origins: [http://localhost:3000]}`、配備では env で上書き)。totp (`config.issuer: Emumet`)・lookup_secret は有効。
- **flows**: registration・login の `lifespan` は `"1h"`。registration の after.code は [guard の web_hook (body `registration-hook.jsonnet`), `{hook: session}`]、after.passkey は [guard (body `registration-hook-passkey.jsonnet`)]、after.password は消す。settings は `privileged_session_max_age: "15m"`・`required_aal: aal1`。recovery・verification は無効。`session.whoami.required_aal: aal1`。
- **courier**: `delivery_strategy: http`、`message_retries: 5` (明示)、smtp の項目は消す。`http.request_config` は url `http://127.0.0.1:8082/courier/messages` (placeholder)・POST・body `file:///etc/config/kratos/courier.jsonnet`・api_key の Authorization (placeholder `__EMUMET_AUTH_MAIL_COURIER_BEARER__`)。
- `identity.schema.json`: email に `credentials.code {identifier: true, via: email}`・`credentials.passkey {display_name: true}`・`credentials.totp {account_name: true}`・`verification {via: email}` を付け、password を消す。`seed-users.json` は credentials なし・verified。
- `e2e/post-relay/kratos.yml` が製品と違うのは、port・URL・passkey の rp・registration の hook なし・courier の url と固定の Bearer だけ。

### 2. render 契約 (`tools/render_registration_kratos.py`)

`validate_contract` は次のどれかが外れれば ValueError:
(a) 登録に使える method は code (`passwordless_enabled: true`) と passkey だけ。password・oidc・webauthn・link・profile は明示的に無効。ほかに有効でよいのは totp・lookup_secret。
(b) after.code は [guard, session] の順、after.passkey は [guard] だけ。guard は現行の条件 (POST、`parse: true`・`ignore: false`、placeholder) と body のファイル名。global の `after.hooks` とほかの method の after はない。
(c) recovery・verification は無効。
(d) login・registration の `lifespan` が Go の duration で 600 秒より長い。
(e) code の lifespan はちょうど 600 秒。
(f) courier は http で url・method・body・auth (placeholder) が契約どおり、`message_retries` が整数で明示。
(g) `log.leak_sensitive_values` が true でない。

render に `--courier-secret-file` (0600、32 byte 以上の可視 ASCII、hook の secret と同じなら拒否) と `--courier-url` (path は `/courier/messages`、https か loopback の http、userinfo・query・fragment なし) を足し、`Bearer <secret>` を入れる。出力の扱い (0600、上書きしない、secret を表示しない) は変えない。

### 3. `courier.jsonnet` と到着の扱い

- http courier の入力から **5 項目だけ**を返す (本文・identity・traits は送らない)。`code` は login_code_valid なら `template_data.login_code`、registration_code_valid なら `template_data.registration_code`、ほかは null。`permit_id` は `template_data.transient_payload.permit_id` が文字列ならその値、ほかは null (`std.objectHas`)。
- 到着の扱いは E4 の実装のままです。canary (予約アドレス) は `captured` で SMTP 配送なし。通常の宛先で permit_id なしは `suppressed(no_permit_missing)`・204。6 桁でないか未知の template (`code: null`) は 400 で保存されず、Kratos は再試行の後 abandoned。

### 4. hook v2

- **jsonnet**: 2 ファイルの違いは `method` の定数だけ。送るのは `{flow_id, flow_type, method, email, email_verified, bot_token, registration_probe_id}`。`email_verified` は、`verifiable_addresses` に traits.email と (ASCII の大小を無視して) 一致し verified・via email・completed のものがあれば true。
- **`HookContext`**: `deny_unknown_fields` を保ち、`method` (code か passkey) と `email_verified` (bool) を必須にし、`email_proof` を消す。旧い形の body は 403。
- **`GuardApi::check` の順序**: (1) 予約アドレス → 受領を記録して Reject。(2) method ≠ code → Reject。(3) `email_verified` が false → Reject (gate・override に関係なく)。(4) enforcement の確認 (現行)。(5) `enforce_registration_checked`: Email は `email_verified` で満たし、readiness に書かず generation も照合しない。Bot は今の `verify_registration_bot_token` (readiness への記録と gate の再評価も)。(6) 最後の gate の再確認 (現行)。
- **`RegistrationAttempt`**: `{flow_id, email, email_verified, bot_token}`。Email の `record_result`・`without_evidence` は呼ばない。

### 5. canary のコード経路

- `RegistrationEnforcementProbeClient::submit` を `request_code` と `submit_code` に分け、driver は `{method: code, traits.email, transient_payload.registration_probe_id}` を送り、2 回目に `code` を加える。2 回目の 400 (message 4000001) を拒否とみなす (現行)。password の乱数は消す。
- **証拠の世代**: generation の接頭辞を `kratos-password-pre-persist-negative-v1` から `kratos-code-pre-persist-negative-v1` にする。target の key (`digest(public\nadmin)`) と周期は変えない。切替直後は旧い証拠が current でなくなり、`enforcement_lost_latch` で Stopped になる (latch は code の周期の成功後も手動の再開まで残る)。password の時代の未処理の canary は最初の周期の `pending_cleanup` が処理する。
- **並行の規則**: 周期の排他は外側の transaction だけが周期の終わりまで持つ (現行)。(target, mode) の 8 経路を周期の future の中で `join_all` で並行に動かす (`tokio::spawn` にしない)。コードの取得は `take_captured_code` を 200 ms ごと (上限は 10 秒と周期の残りの短い方)。待つ間は DB 接続を持たず、コードは局所変数だけ。異常を見た経路は他を待たずに共有の `failed` を立て、`invalidate_registration_enforcement()` (停止と通知を先に永続化) の後に cleanup する。証拠は全経路の終了後に 1 回だけ `verified = 経路が 1 つ以上 ∧ ¬failed ∧ 全経路が成功` で書く。周期全体の 20 秒の上限は現行のまま。`application/Cargo.toml` に `futures` 0.3 (lock にある)。

### 6. 旧 API と challenge の削除

- 消す: `/api/v1/registration/email-challenges` (発行と確認) と `EmailChallengePolicy`、環境変数 `REGISTRATION_PROOF_REUSE_WINDOW_SECS`・`REGISTRATION_EMAIL_MAX_PER_SOURCE_HOUR`・`REGISTRATION_EMAIL_TRUSTED_PROXY_IPS`、`server/src/kratos.rs`、challenge の kernel・repository・driver・application の処理、2 つの表 (migration `20261225000001_drop_registration_email_challenges.sql` で DROP)。
- 残す: canary の `send_code`、`SendPurpose`、readiness、probe、Bot。`NormalizedEmail` は試験ごと `kernel/src/entity/normalized_email.rs` へ移す (prelude の path は変えない)。
- ファイルごと消すもの: `server/src/route/registration_protection/{public,public/source}.rs`、`server/src/kratos.rs`、`kernel/src/entity/registration_email_challenge.rs`。`openapi.json` は作り直し、差分は challenge の削除だけにする。

### 7. 試験の stack

**(A) registration-enforcement (CI の実 Kratos)**

- compose: kratos は `serve`、新設 `kratos-courier` (同じ digest、`courier watch`、host network)。kratos 系の image の VOLUME (`/home/ory`・`/var/lib/sqlite`) は tmpfs で覆う (匿名 volume を残さないため)。project 名は `REGISTRATION_E2E_COMPOSE_PROJECT`、compose は絶対パス。run.sh は postgres と migrate だけを起動する。
- `KratosProcess`: kratos・kratos-courier の起動と停止はこの helper だけ。service を位置引数で限り `up -d --no-deps --force-recreate` を使い、postgres に触れない (DB を維持する)。`kratos_hook` の `compose restart` も置き換える。
- prepare.py: hook (19481) と courier (19482 = proxy) で render し、試験用の `kratos-flow1m.json`・`kratos-unverified.json`・`kratos-nohook.json` を書く。
- 部品: E4 はプロセス内の listener (19483)・worker・掃除。courier の proxy は permit_id ごとの到着回数・順序と E4 の 400 を数える。SMTP の fixture は接続数と宛先ごとの RCPT・DATA を数える。hook の wrapper は予約アドレス以外を `(method, verdict)` ごとに数える。
- BFF 役: permit を取り `transient_payload.permit_id` を付けて送らせる。canary は permit を取らない。passkey は試験専用のソフトウェア認証器 (`ring` の P-256・ES256。`server/Cargo.toml` の dev に `ring` 0.17)。TOTP の secret は作らない。
- 試験: T1 `real_kratos_d15_q01_through_q11` (名前は不変。D15・q08(a)・E3-3・E3-4・通知)、T2 `real_kratos_code_flow_limits`、T3 `real_kratos_courier_redelivery`、T4 `real_kratos_q08_smtp_failure`。同じ宛先の 60 秒は待って守り、permit の行は消さない。
- **証拠と gate の期待状態** (製品の周期と期限は変えない): 各 phase は `Expect {decision, admin, override, config_lost_latch, enforcement_lost_latch}` を宣言し、証拠の current と制御状態を別々に確かめる。helper は `fresh` (probe の後に確認し deadline を返す)・`within(deadline)` (hook・registration の permit・`app.restart` の直前。login・reauth の permit は対象外)・`intact` (判定の直後の再確認)・`expect_lost` (意図した喪失の phase だけ)。期待しない latch、期待した latch の消失、別の理由の失効は失敗。長い待ちの後は refresh を伴う操作の前に `fresh` し、観測の区間では probe も maintenance も動かさない。

**(B) post-relay**

- `e2e/post-relay/compose.yml`: kratos に `--watch-courier`、`ory/kratos/courier.jsonnet` を mount、各 image の VOLUME を tmpfs で覆う (postgres の名前付き volume は不変)。新設 `compose.emumet.yml` は `mailpit` (digest 固定、公開は `127.0.0.1:18025:8025` だけ) と kratos の `COURIER_DELIVERY_STRATEGY=smtp`・`COURIER_SMTP_CONNECTION_URI=smtp://mailpit:1025/?disable_starttls=true`。courier の既定は http のままで、認証は固定の試験用値 `Bearer post-relay-e2e-courier-fixture-not-a-secret`。
- project 名は `T1_COMPOSE_PROJECT` (既定 `emumet-post-relay-e2e`) だけが解決元。run.sh が `COMPOSE_PROJECT`・絶対パスの `COMPOSE_FILE`・`T1_COMPOSE_FILES` を export し、試験の各 helper が使う。
- helper: `create_identity` は資格情報なし・確認済み、`kratos_login` は code の 2 段。取ったコードを宛先ごとに保持し `login_codes(email)` で返す。`PASSWORD` は消す。
- **canary の隔離**: post-relay と AP は `REGISTRATION_ENFORCEMENT_PROBE_TARGETS=[]` を渡す (製品の既定は変えない)。外側の `e2e/stack_check.py --sentinel` が試験の間 `127.0.0.1:4433`・`4434` に listener を置き接続 0 を確かめる (post-relay だけ)。canary 行 0 件は、case30 の終わりに使用中の隔離 DB `w.db.iso.pool` で assert する (`w` の drop の前。共有 DB の確認で代用しない)。
- **コードの取得** (新設 `server/tests/support/mail_code.rs`。post-relay と AP が共有): 復号した `text/plain` の part だけを対象にする (ちょうど 1 part でなければ `code-ambiguous`)。コードは前後が数字でない 6 桁で、異なる値がちょうど 1 つ。通常は控えた ID より後の、宛先と用途の件名が一致するちょうど 1 通を 30 秒まで待つ。重複配送を許すのは q08(b) の結果不明だけで、E4 の outbox の行が 1 行と確かめた場合に限る。

**(C) dev と AP**

- dev の `compose.yml`: kratos public は `127.0.0.1:4433` だけに公開。mailpit (`127.0.0.1:8025`) と `COURIER_*` を足す。既存の volume は `down -v` で作り直すと docs と `CLAUDE.md` に書く。
- AP: `run-ap-e2e.sh` は mailpit を待ち、server の起動の行で `REGISTRATION_ENFORCEMENT_PROBE_TARGETS='[]'` を明示する。
- identity: `get_jwt_for_test_user()` (名前と引数は不変) は process の最初の呼び出しで合成 identity を 1 つ作り (資格情報なし・確認済み、201 以外は失敗)、以後は同じ宛先に code でログインする。

### 8. 実行確認と結果の集計、製品の漏えい試験

- **出力と成果物**は現行のまま残します (`result.log`・`stack.log` の upload、`tee`、`--nocapture`・`--show-output`)。試験用の一時的な値が出ることは許容し、隠す仕組みは作りません。本物の長期の資格情報は E2E に使わず、成果物にも入れません。
- **期待集合**: `e2e/expected-tests.json` に suite ごとの `{package, target, features, prefix, ids}`。registration-enforcement は `-p server --bin server`・prefix `registration_guard::kratos_e2e::`、post-relay は `--test e2e_post_relay` (`test-mode`)、AP は `ap-basic`・`ap-mock`・`ap-iceshrimp`・`ap-mastodon`。基準は `<bin> --list --ignored` (S0 で記録)。試験は消さず改名せず T2〜T4 を足す。AP の各 target は `support::ap_peer` の 3 件を含む。
- **runner** (`e2e/suite_runner.py <suite> [-- <libtest の flag>]`): 実行ファイルがちょうど 1 つで、一覧が期待集合と一致することを確かめる。期待 ID と一覧の ID は、集合にする前に重複を拒否する (`test-duplicate`)。
- **1 件ずつ**: 各 ID を `<bin> --exact <ID> --ignored --test-threads=1` の別 process で、ちょうど 1 回ずつ動かす。合格は exit 0 かつ `test result:` の行がちょうど 1 行で `test result: ok. 1 passed; 0 failed; 0 ignored;` と一致する場合だけ (そうでなければ `result-mismatch`)。最後に `e2e suite=<id> scope=full|partial expected=<n> passed=<n> failed=<n> not_run=<n> unexpected=<n>` を 1 行出し、全件が合格のときだけ exit 0。区分は `test-missing`・`test-unexpected`・`test-duplicate`・`test-failure`・`result-mismatch`・`timeout`・`not-run`。`--only` (post-relay の `T1_FILTER` も) は `scope=partial` で全件の証拠にしない。
- runner が `run.sh` (RE・post-relay) と `run-ap-e2e.sh` の `cargo test` と grep を置き換える。
- **製品の漏えい試験** (既存を維持し、新しい検査は足さない): `log_leak_tests.rs:374` を hook v2 に移す。post-relay の case30 は、password の代わりにそのログインで得たコード全部を現行の 4 つの検査対象で照合する (時刻の形の中の数字は数えず、前後が英数字でない出現だけを数える)。
- **観測値**: T1 は V6 の周期の秒数、T3 は V2 の到着回数と P3 (`confirmed`・`unconfirmed`) を `e3-metric <key>=<値>` の行で出す。合否は試験の assert で確かめる。

### 9. 文書

- `docs/registration-protection-readiness.md`: 旧 generation の readiness の成功は無効で、Kratos のコードの確認は generation に依存しない (Email の readiness を変えない)。challenge の記述は D127 の要約に置き換える。
- `docs/registration-enforcement.md`: 登録は code と passkey (passkey は hook が拒否)、password・recovery・verification は無効、本番の設定は render だけ (D146)、`L = 1h`、コードは 10 分、render の新しい引数、canary の世代の変化、配備の順序と canary の隔離。trusted proxy と 4 秒の下限の段落は消す。
- `docs/container-runtime.md` (D134): 外部への公開は Kratos public を直接出さず入口は BFF だけ (dev は `127.0.0.1` だけ)。内部の通信 (同じ private network か loopback で許す) を分けて書く。消す 3 変数を直し、`AUTH_MAIL_*` を確かめる。
- `docs/registration-enforcement-preparation.md` を D127 と、旧い generation の拒否をやめる決定に合わせる。`docs/auth-mail.md` に「試験の stack」の節。
- `e2e/registration-enforcement/README.md` の D15 の表を code の登録に合わせる。新設 `RESULTS.md` に試験 ID・合否・件数・V2・V6・P3 と、合格した試験に対応づけた検証結果を書く。
- 旧 `e2e/registration-guard/` は書き直さず残し、README・RESULTS の冒頭に「password の時代の独立した観測で、E3 以降の設定の証拠ではない」と注記する。
- 配備の順序: 旧 Emumet をすべて止める → Kratos の設定を入れ替える → 新しい Emumet を起動 → code の canary の周期が成功したら管理者が再開。

## Out Of Scope

- E4 のコードの変更 (E3 に合わせる可視性の調整を除く)。E5・E6a・E6b、BFF (A)、frontends の E2E (R-F / F2a)、F2b。
- UI と文言、上限の数値、public API の追加。
- `ory/hydra`・`ory/keto`、`e2e/post-relay/hydra.yml`、`compose.ap-e2e.yml`、`e2e/certs/nginx.conf`、`kernel/src/test_utils/log_capture.rs`、`e2e.yml` の upload と stack.log の step。
- CI の実行時間の短縮とテストポリシー (別の lane の担当)。
- 試験用の一時的な値を隠す仕組み。`e2e/registration-guard` の再実行。
- host の文書・状態の変更。

## Boundaries With Other Units

- **E4 (auth-mailer、マージ済み `4f7f138`)**: 内部契約は `docs/auth-mail.md` が正本です。S0 で次を照合します。文書との食い違いは着手前に lane へ戻し、コード側が合わなければ E3 側で直します (E4 のコードは可視性だけ)。
  - courier の受け口の 5 項目・検査の順・応答、permit API、`AUTH_MAIL_*` の 6 変数、`AUTH_MAIL_SITE_HOST` (試験は `localhost:3000`)、到着の扱いと reason、表・列・`recipient_hash` (試験は読むだけ。書くのは q08(b) の期限の 1 行)、readiness に記録する公開送信の失敗の範囲。
  - `take_captured_code` が短い transaction であること、listener・worker・掃除を試験から起動・停止できること、`AUTH_MAIL_CODE_TTL` が 600 秒であること、試験でも `DependOnAuthMailTransport` 経由で SMTP の fixture に送ること。
  - permit の判定は registration だけ gate を読み、login・reauth では refresh しないこと (**成り立たなければ先へ進まず lane に戻す**)。
- **E1 (key-lifecycle-k2、マージ済み `83bb478`)**: E3 が後からマージする側です。`server/src/handler.rs`・`main.rs`・`kernel/src/{entity,repository,lib}.rs`・`e2e_post_relay/emumet.rs` は E1 の変更を保って直します。`kratos_e2e.rs` の `.await` を保ちます。`server/src/route/tests.rs` は変えず、`main_starts_the_expected_workers` と `main_provisions_the_instance_identity_before_workers_and_routes` を名前で実行します。**E1 の `key-lifecycle.yml` の job (`key-ops-db`・`key-rotation-e2e`・`key-relay-conformance`) を壊さないでください。** この 2 つの E2E job は E3 が切り替える Kratos の stack を使います。
- **E5 / 単位 A (次以降)**: assurance の判定、BFF の画面と permit の呼び出し、passkey の UV の強制 (D133) は含みません。
- **R-F (F2a、shuttlepub-frontends。E3 の後)**: R-F が受け取る接点 L5-E1〜E7 (compose・courier・project 名など) を維持します (E3-11 (1))。F2a の実装はしません。
- **CI 最適化とテストポリシーの lane (`lane-run-01mapjq9mxyrrmnev87w76arqd`)**: `.github/workflows`・E2E の runner・試験ファイルが重なる可能性があります。順序は lead が調整します。**workflow を変える段に入る前に、lane (親) にもう一度知らせてください。** E3 の実行確認の保証は、CI 短縮を理由に弱めません。

## 実装前に lane へ確認する点

計画の後に増えた E1 の E2E (`e2e_ap_key_rotation`、非公開実行の `key_conformance` case) を、runner と `expected-tests.json` でどう扱うかは、承認済みの計画にありません。S0 で開始時の `main` の一覧を取り、**扱いを lane に確認してから** runner の置き換えに進んでください。確認が取れるまで、この 2 つの job の実行方法と非公開の出力の扱いは変えません。

## Standalone Child Issue Contract

この PR は、Emumet の認証を password から Kratos のメールのコードと passkey へ一括で切り替えます。製品の Kratos 設定と render 契約、E4 の受け口へ向ける `courier.jsonnet`、登録の hook v2、canary のコード経路と証拠の世代、旧 email-challenges の削除、registration-enforcement・post-relay・dev・AP の試験の stack の移行、suite ごとの実行確認と結果の集計、配備要件の文書を含みます。E4 のコードは可視性以外変えず、BFF・frontends・UI・上限の数値は変えません。合否は最後の commit の CI で判定します。受け入れ条件と確定制約は下のとおりで、計画 (R-E3 改訂 7) と審査の確定制約 (E3-C1〜C16) が添付されます。

## 実装の段

| 段 | 内容 | 完了の証拠 |
|---|---|---|
| S0 | E4 の接点の照合、runner と `--bin server` の基準、RE の compose と `KratosProcess`、Kratos 設定と render | E3-10 (1)〜(3)、tools の試験、E3-0 |
| S1 | hook v2、challenge の削除、NormalizedEmail、migration、handler、openapi、log_leak の移行 | `cargo test --workspace` (DATABASE_URL あり)、clippy `-D warnings`、`fmt --check`、E3-2a (0) |
| S2 | canary のコード経路・証拠の世代・並行化 | `probe_worker_tests` (E3-3 (3)〜(8)) と application の probe の試験 |
| S3 | T1〜T4、期待状態 | runner の要約行で RE passed 4、RESULTS.md、E3-10 (4) |
| S4 | dev・AP・post-relay の移行、AP の identity、`mail_code`、case30、canary の隔離、`stack_check.py` | E3-11 (1)〜(4) の post-relay 分、E3-7、login を使う case と case29・case30 の部分実行 |
| S5 | 文書 | E3-8・E3-9。CI 全体 (E3-6、E3-11 (3) の AP) |

S1〜S3 の間は旧い kratos_e2e が落ちてよいですが、各段の unit と DB の試験は通します。

**実行の分け方**: Worker は DB・unit を scratch の compose (`flowc-e3-db`、tmpfs)、registration-enforcement を `REGISTRATION_E2E_COMPOSE_PROJECT=flowc-e3-re`、post-relay を `T1_COMPOSE_PROJECT=flowc-e3-pr` (`--only` は partial) で動かします。`stack_check.py --static` は `flowc-` と既定名の両方で実行します (`config` だけ)。AP と dev は動かしません。既定名の project は起動せず、TOTP の secret に触れません。

## Acceptance Criteria

hook を伴う E3-2a〜2c の判定は、すべて `within`・`intact(expect)` を通します。

- **E3-0 起動**: render した製品設定で kratos・kratos-courier を起動し、ready 200、login・registration の API と browser の flow を作れる。X1〜X3 を RESULTS.md に書く。
- **E3-1 render 契約**: (a)〜(g) を 1 か所ずつ壊すと ValueError。出力は 0600 で secret を出さない。courier の secret・URL の不正を拒否する。post-relay の kratos.yml が上の差分どおり。code の lifespan = `AUTH_MAIL_CODE_TTL`。Kratos の image 3 つが同じ digest。
- **E3-2a (0) hook の形**: hook の単体と `log_leak_tests.rs:374`。method=passkey、`email_verified=false` (gate・override の全状態)、`email_proof` 付きは 403。canary は受領を記録して 403。log_leak は case ごとに status を固定し (正常は 204、canary は 403 と受領 1、旧の body は 403 と受領 0)、禁止値はどの case でも出ない。
- **E3-2a (1)〜(3) 登録**: (1) BFF 役で permit → 1 回目 → コードと Bot の token で 2 回目。(2) 大文字を含むメールで同じ。(1)(2) は identity 1、hook は code で +1 (Accept)、行は自分の permit_id で `sent`、DATA 1。(3) gate を閉じて permit を求め、通常の宛先に permit なしで送らせると `allowed:false`、`suppressed(no_permit_missing)`、DATA 0、identity 0。
- **E3-2a (4) 拒否の経路**: 版 5 RC-D の順序表の全行 (hook の 5 秒超過・503・port 不達) と未知の transient_payload の項目。拒否は期待の verdict で identity 0 (10 秒後も)。`kratos-unverified` (override 中も) と passkey の直接登録は hook +1 (Reject)、traits の変更は 400 (4000036) で hook +0、未知の項目は判定を変えない。
- **E3-2a (5)〜(7) コードの試行上限**: 宛先を分けた login で、誤り 4 → 正解 (session、`submit_count` 5)、誤り 5 → 正解と誤り 6 (6 回目は「多すぎる」の id、数は 5 のまま)、誤り 3 → 61 秒後に新しい permit で同じ flow に resend → 誤り 2 → 新しいコード (resend の前後で 3 のまま、最後は「多すぎる」)、61 秒後に新しい flow → 誤り 4 → 新しいコード (作成時 0、session)。registration も同じ。
- **E3-2a (8) 期限**: `kratos-flow1m` で 30 秒後に送らせ 70 秒後に正解すると期限切れの status と id で session・identity なし (login・registration)。対照 (0 秒で送り 40 秒で提出) は成功する。
- **E3-2a (9)**: T1〜T4 の全体で `courier_messages.template_type` は既知の 2 つだけ、proxy が数えた E4 の 400 は 0。
- **E3-2b 再配送**: 転送後の切断 1 回と 503 2 回は、到着が判定の前にそれぞれ 2 回以上・3 回以上で、行 1・消費 1・DATA 1、Kratos は sent。転送せず 503 を続けると abandoned・行 0・未消費。転送して 503 を続けると abandoned・行 1・DATA 1。2 つの login の permit の行はそれぞれ自分の permit_id で `code_expires_at` = 自分の permit の `created_at` + 600 秒。到着が「A の 503 → B の転送 → A の 2 回目」なら `p3: confirmed`、違えば `unconfirmed` (成功扱いにしないが試験は落とさない)。
- **E3-2c (1) D15 の状態表 1〜11**: 表どおり。2・7 行目は Email が operational でないままコードが届き登録できる (旧からの変更。README・RESULTS.md に書く)。q09 の警告の未確認は 400、明示の確認の後は成功。
- **E3-2c (2) q08(a)**: 状態 4・5・6・10 で、login のコードが届いてログインでき、Account を 2 つ作れる (201・201)。登録の hook +0、registration の permit は `allowed:false`。
- **E3-2c (3) q08(b) SMTP の失敗**: 4 宛先で同時に。一時は sent・attempts 2・DATA 1 でログインできる。恒久は abandoned(permanent)・DATA 0。回数は abandoned(attempts)・attempts 5。結果不明は行 1・最後は sent・DATA 1 以上で、重複配送を許す選択でコードを取りログインできる。期限は abandoned(expired)・attempts 0・接続 0。全体で Email の readiness と gate の decision は不変。
- **E3-2c (4) q08(c)**: `REGISTRATION_EMAIL_ENABLED=false` の間は行が `pending`・attempts 0・接続 0 で、passkey のログインができる。SMTP を戻すと同じ permit_id の行が `sent` (attempts 1) で、そのコードで同じ flow にログインできる。
- **E3-2c (5)〜(7)**: 送信後・提出前に SMTP の設定を変えても identity 1。送信後に管理者が閉じると Reject・identity 0。未検証の Email の generation の下で hook を通しても Email の protection の status・reason・時刻は変わらない。
- **E3-3 (1)(2) canary**: 4 target × api・browser の 1 周期が 20 秒の内に Ok、8 件とも受領があり identity はない。コードは `take_captured_code` だけで取り、E4 の 8 行が captured → consumed、permit の行は増えず、SMTP の fixture に予約アドレスは 0。`kratos-nohook` で `expect_lost` が通り、hook を戻しても手動の再開まで Stopped。
- **E3-3 (3)(4) 世代**: 旧い世代で期限内の証拠と未処理の canary がある状態で新しい module を起動すると、Stopped と `enforcement_lost_latch`、通知 `enforcement_lost_stopped` 1 件、最初の周期で旧い canary を cleanup。code の周期の成功後も Stopped、`open` の後に Accept。世代の違う 2 つの client が交互に書いても、相手の証拠を current としない。
- **E3-3 (5)〜(8) 並行** (fake Kratos・fake capture): 1 経路の失敗は他の完了を待たずに永続化され、後の成功が上書きしない。周期の abort と再起動で通知も証拠も偽装されず収束する。pool 3 本で 8 経路が待っても refresh が 2 秒の内に終わる。周期全体が 20 秒を超えると invalidate する。
- **E3-4**: 実 Kratos で recovery (400 か 404) と verification の flow の作成が拒否される (作成できれば不合格)。`method=password` の login・registration は 404 で session・identity なし。違えば lane へ。
- **E3-5 削除**: 旧 2 path への POST は 404。`openapi.json` に path も schema もない。2 表の `to_regclass` が NULL。削除した 3 変数を読む箇所は 0。
- **E3-6 CI**: 各 suite の要約行が `scope=full`、passed = 期待集合の件数、failed・not_run・unexpected 0。registration-enforcement は passed 4 で、`result.log` に T1 の V6 と T3 の V2・P3 の行がある。lint-and-test の各 filter が 1 件以上通り ignored 0 (DATABASE_URL ありの log_leak を含む)。
- **E3-7 helper**: pub fn の名前と引数は同じ (消すのは `PASSWORD` だけ)。同じ process の 2 回の呼び出しは同じ宛先と `sub`、別 process は別の宛先、作成が 201 以外なら失敗。`mail_code` の単体: 別の宛先・控えより前のメールを選ばない、控えより後の 2 通は `code-ambiguous`、multipart は text のコードだけを使う、重複配送は「同じコード 2 通・行 1」だけ取る。
- **E3-8 password がないこと** (`tools/check_no_kratos_password.py`): 製品と post-relay の kratos.yml で password が無効、schema に password の拡張なし、seed に credentials なし。`server/tests/**`・`e2e/**` (registration-guard を除く)・`server/src/registration_guard/**`・canary の driver に Kratos の password の要求が E3-4 以外にない (master password・Iceshrimp・Mastodon は対象外)。
- **E3-9 文書**: 上の 9 のとおり。
- **E3-10 runner** (`tools/test_suite_runner.py`。偽の実行ファイルの単体と RE の stack): (1) 欠け・余り・期待 ID の重複・一覧の ID の重複・0 件・ignored の残り・実行ファイル 2 つ・`--bin server` 以外は、各区分で exit≠0。(2) 試験の exit≠0・時間切れ・成功の集計がない場合は `test-failure`・`timeout`。exit 0 でも矛盾する集計や複数の集計は `result-mismatch`。(3) `--only` は `scope=partial`。(4) kratos の再作成の前後で postgres の container ID・起動時刻と identity 数が同じで、kratos-courier だけの起動は kratos を再作成しない。
- **E3-11 stack と隔離** (`stack_check.py` と CI の記録): (1) 静的: L5-E1〜E7、base だけでは `COURIER_*`・mailpit がなく、override を合わせた公開 port は既存と `127.0.0.1:18025`、名前のない volume はない。(2) 起動後: kratos の env に `COURIER_DELIVERY_STRATEGY=smtp`、触るのはその project だけ、login のコードが mailpit に届く。(3) canary の隔離: post-relay は見張りの接続 0、case30 の終わりに `w.db.iso.pool` で canary 行 0、予約 identity なし。AP は CI で起動の行の `[]`・canary 行 0・予約 identity なし・ログインの成立。(4) case30 が 4 つの検査対象すべてでコードを照合し、既存の秘密値と検査対象が減らない。時刻の小数部の 6 桁は数えず `code=<コード>` は数える。

## Confirmed Constraints (要点)

添付の確定制約と食い違えば、添付が正です。E3-C6 と E3-C17 は欠番です。

- **E3-C1** 製品 Kratos は v1.3.1 のリポジトリ設定を render する。password などと recovery・verification を無効化し、code・passkey、hook の順序、600 秒・1 時間、courier と secret の契約を保つ。外部への公開は BFF 経由だけ。
- **E3-C2** hook v2 は予約アドレス、method、`email_verified`、既存の enforcement の順。Email の readiness を更新せず generation も照合しない。Bot と最後の gate の再確認を保つ。
- **E3-C3** courier は指定の 5 項目だけ。指定の負の対照以外の公開送信は permit 必須。canary は permit・SMTP なしで captured → consumed。
- **E3-C4** canary は周期の排他を保ち最大 8 経路を並行。待つ間は経路が接続を保持せず、失敗を先に永続化し、全経路の成功時だけ verified。周期全体の上限は 20 秒。
- **E3-C5** 承認済みの UX・上限の数値と permit の行を変えない。試験で期限を変えるのは q08(b) の outbox の 1 行だけ。公開の認証 helper の名前と引数を保つ。
- **E3-C7** L5-E1〜E7 と project 名の単一の解決元を保つ。post-relay の SMTP・mailpit は Emumet 専用の override に限る。RE の Kratos・courier の再作成で DB を保つ。
- **E3-C8** Worker は指定の scratch project だけを使う。AP・dev は起動せず、TOTP の secret に触れない。最終の合否は CI。現行の生ログの成果物を保ち、RESULTS.md に試験と結果を対応づける。
- **E3-C9** E4 → E3 → F2a の順序を保つ。E1・E4 との重複は後にマージする側が直して再検証する。旧 challenge の API・処理・表を削除し、NormalizedEmail を保つ。migration の版を重複させない。
- **E3-C10** enforcement の generation を code 用に変え、target_key は保つ。旧い証拠を拒否し、既存の pending cleanup・停止・通知・手動の再開を保つ。
- **E3-C11** 証拠の current と gate の期待状態を別々に照合する。意図しない latch を消して合格にしない。D15・q08・管理操作の契約を保つ。`within` の permit の対象は registration だけ。
- **E3-C12** 登録を試験しない post-relay・AP は canary の target 0 件。製品の既定は変えない。4433・4434 の見張りは post-relay だけ。post-relay の canary 行は使用中の隔離 DB で確かめる。
- **E3-C13** 基準の集合を保ち T2〜T4 を足す。RE は `-p server --bin server`。各 suite の単一の test target で各 ID を 1 回実行する。0 件・欠落・余り・重複・ignored・矛盾する集計・異常終了は不合格。partial は全件の証拠にしない。
- **E3-C14** 製品の既存の漏えい試験を保つ。hook は v2 の正常処理・canary の受領・旧形式の拒否を区別する。case30 は取得した全コードを既存の 4 検査対象で照合し、ほかの検査を減らさない。
- **E3-C15** AP は試験ごとの合成 identity。同じ試験の直接のログインと Account の helper で共有し、別の試験の遅れたメールを選ばない。
- **E3-C16** コードは復号した text/plain から決める。通常は宛先・件名に一致する新着 1 通。重複を許すのは q08(b) の結果不明の単一の発行だけ。

**実装中に確かめる点 (外れたとき)**: profile 無効のままのコード登録などが成り立たなければ lane へ (X1)。registration の node の group と、各拒否の status・id は実測で固定する (X2・X3。E3-4 が版 5 と違えば lane へ)。ソフトウェアの認証器で passkey が通らなければ受入先を lane へ (X8)。`up --no-deps` で DB を保てなければ lane へ (X10)。1 件ずつの所要時間を記録し、CI が 30 分を超える job は `timeout-minutes` を見直す (X15)。cargo の JSON からは test の実行ファイルを識別し、同時に build される server の bin を数えない (X12)。

## User Decisions

- **試験用の値**: E2E・CI で出る試験用の一時的な値 (試験で発行したコード、試験用の secret・token・cookie、合成 identity) は機密ではありません。隠す仕組み (伏せ字、公開境界、生ログ upload の停止、新しい漏えい検査) は作りません。製品そのものの振る舞いとその既存の試験は維持します。本物の長期の資格情報は E2E に使いません。
- **旧い generation**: 登録の Email の確認で、旧い generation の拒否はやめます (Kratos のコードの確認は generation に依存しない)。
- **本番の identity はありません**。移行の手順は作りません。
- 承認済みの UX と上限の数値は変えません。

## Verification

- `cargo fmt --check`、`cargo clippy --all-targets -- -D warnings`、`cargo test --workspace` (DATABASE_URL あり)、`git diff --check`。
- render と runner の Python の試験 (`tools/test_render_registration_kratos.py`、`tools/test_suite_runner.py`)、`tools/check_no_kratos_password.py`、`e2e/stack_check.py`。
- `openapi.json` を作り直し、差分が challenge の削除だけであること。
- CI の registration-enforcement・post-relay・AP の各 job と、E1 の `key-lifecycle.yml` の job が通ること。
- PR 本文に、受け入れ条件 E3-0〜E3-11 の試験名と結果を対応づける。

## Related Links

- 計画 R-E3 改訂 7: run `run-01mamrmtpjv1b7bcgjxhpftk8q`、output_ref `out-v1-sha256:d2738c6b6d3d8b21587a52037c88aec02f6dc4cc1553acf8db4eacbd3f282d29`。
- 計画の審査 (条件付き承認、確定制約 E3-C1〜C16): run `run-01manbwt1jk2y6wrt6v8gjh291`、output_ref `out-v1-sha256:70a7c6f456f23cbb507dd48098e18e8b106515c9d445c6bb998910eea224c047`。
- R0 共有契約: 計画 run `run-01mam7xr5q0bj0md428yvvqv7j`、確定制約 run `run-01mama768vpzs6q7xk80kagr5c` (`out-v1-sha256:23554896b6199780cfba933a6dd3af499422d895f723ef6c528b81d425f5fb2e`)。
- 全体の骨格 版 4 改訂 3: run `run-01mah8mppwn9nzwtmwtp4gqbsk` (`out-v1-sha256:ad4d10b3110f750c62c0df2811977f28b6bef6e9ecc0d8f3956f520aa7db508a`)、審査 run `run-01mahhgnr1kzxh8bfv3mqjc0y2` (`out-v1-sha256:41957b0f5de1c5cc17cdbf1c959ae9aa52872fbba08c483b3526040a35200829`)。
- E4 の計画 R-E4 改訂 2: run `run-01mamb3ct2ndfp8epkdfqm84ts`。実装: ShuttlePub/Emumet#142 (PR #143)。
- R-F の計画 改訂 3: run `run-01mamb3d07nd81jj15zp99p0aw` (`out-v1-sha256:a8b0a36cca5b16851370766c64b9eac668b4f0e5fba6729913a8fcc374ac4e16`)。
- E1: ShuttlePub/Emumet#140 (PR #141)。
- 決定: host `intents/shuttlepub/decisions/2026-12-19-emumet-key-admin-auth-flow.md` (D127・D133・D134・D146・D147、2026-12-25 の改訂 1)。

## Knowledge Maintenance

- Intent placement: `intents/emumet/features/registration-readiness-gate/overview.md` の延長。新しい node は不要。
- ADR candidate: none (認証方式の決定は D127 に記録済み)。
- Diagram candidate: none
- Docs update: Emumet の `docs/registration-protection-readiness.md`・`docs/registration-enforcement.md`・`docs/registration-enforcement-preparation.md`・`docs/container-runtime.md`・`docs/auth-mail.md`、`e2e/registration-enforcement/{README,RESULTS}.md`、`e2e/registration-guard/{README,RESULTS}.md` の注記、`CLAUDE.md`。
- Closeout writeback expected: no

## Guide Reachability (G645)

この単位は role 向けの guide・prompt の画面を増やしません (`no_role_facing_surface: true`)。

## Base Branch Policy

Policy: `direct-main`
Expected PR base branch: `main`

Open all child PRs against `main` directly.
