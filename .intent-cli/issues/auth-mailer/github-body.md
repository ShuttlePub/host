## Goal

Emumet の**認証メールの配信**を実装します (フロー C の実装単位 E4、計画名 R-E4)。単位名は `auth-mailer` です。引き渡すのは次のすべてです。

- Kratos (courier) からコード付きメールを受ける内部専用の受け口 `POST /courier/messages` と、BFF が送信前に取る許可 `POST /auth-mail/permits` (内部 listener、既定 `127.0.0.1:8082`。公開 router・OpenAPI には載せない)。
- outbox と送信 worker (最大 5 回の再送、lease、fencing、開始期限)、掃除 (24 時間の保持)。
- プロセス内 API: E6b が使う `enqueue_auth_code` と、E3 の canary が使う `take_captured_code`。
- 4 用途 (login・reauth・registration・email_change) のメール本文 (承認モックの警告文 C-52)。
- 公開送信の失敗の Email readiness への記録。

Kratos の設定・hook (E3)、BFF (A)、frontends の E2E (R-F)、コードの発行と照合状態 (E6b) は含みません。

## Why This Slice Exists Now

- フロー C の実装順序は E4 → E3 → F2a です。E3 が Kratos の courier をこの受け口に向け、BFF がこの permit を使うため、先に内部契約を固定して提供します。
- 計画 (R-E4 改訂 2) と、その審査 (条件 1〜5 を反映済み) が承認されました。U1 (ホスト名) の決定もそろっています。

## Current Observed State

調査基準: Emumet `8a3e4dd` (origin/main)、host `c9073df`。子は実装開始時の `main` の 40 桁 SHA を PR に記録し、計画が読んだ位置が変わっていないか確かめてください。下は計画の作成時に読んだ位置で、実行して確かめたものではありません。

- SMTP は `driver/src/registration_protection/smtp.rs` の既存の `send_code`・`probe_connection` だけです。公開送信用の outbox・worker・permit・courier の受け口はありません。
- `kernel/Cargo.toml` に Tokio の依存はありません。lettre 0.11.23 は SMTP の 3xx 応答も `Ok` で返し、現行の `deliver` は本文を送った後の応答を捨てます。
- `driver/src/registration_protection/tests/smtp_mock.rs` に `data_reply` があります。
- Email readiness の記録は `kernel/src/repository/registration_protection.rs:235` の `record_provider_result` です。
- E1 (PR #141、`feat/key-lifecycle-k2`) が `server/src/main.rs`・`server/src/route/tests.rs` などを並行して変えています。

## Accepted Baseline You May Assume

- Kratos v1.3.1、R0 共有契約 (permit_id による対応付け、4 用途横断の 60 秒・15 通/時、コード寿命 600 秒、5 回の再送、24 時間の保持、5 秒の応答期限)。確定制約 R0-01〜R0-26。
- 実装順序 E4 → E3 → F2a。E3 は Kratos の設定を一括で切り替える。この単位では `ory/**` を変えない。
- 承認モック (C-52 の警告文、件名 4 種類)。画面・文言・上限数値の新規決定は求めない。

## Target Repo / Path / Part

Repository: `ShuttlePub/Emumet`

- Target paths: `kernel/, application/, driver/, server/, migrations/, docs/, .github/workflows/auth-mail.yml`

Target part: フロー C の E4 (認証メールの配信)。内部 listener・outbox と送信 worker・`enqueue_auth_code`・`take_captured_code`・掃除・テンプレート・readiness への記録。

## In Scope

- 内部 listener (`AUTH_MAIL_COURIER_LISTEN`) と、`/courier/messages`・`/auth-mail/permits` (別々の secret の Bearer、接続元 allowlist、8 KiB、`deny_unknown_fields`、要求受信から 5 秒)。
- migration `20261223000001` (`auth_mail_permits`・`auth_mail_outbox`)、kernel の型・port・repository、driver の実装。
- permit の判定 (4 用途横断の 60 秒の間隔と 1 時間 15 通)、`retry_at` の丸めない返却。
- courier 到着の処理 (C1-4 の順序、重複排除、予約アドレスの captured)。
- 送信 worker (poll、lease 30 秒、5・15・45・135 秒の間隔で最大 5 回、fencing、開始期限 m = 10 秒)、SMTP adapter の本文送信前後の応答の扱い (E4 の経路だけ)。
- 掃除 (60 秒周期、1 transaction 最大 1,000 件)、24 時間の保持と終了行の宛先・コードの消去。
- `enqueue_auth_code` (E6b の transaction の中だけ。ttl 600 秒、code は ASCII 数字 6 桁)、`take_captured_code`。
- 4 用途のテンプレート (text・html、snapshot)。警告文のホスト名は専用設定 `AUTH_MAIL_SITE_HOST`。
- 公開送信の失敗の Email readiness への記録 (宛先提示前の失敗だけ)。
- 環境変数 6 行 (`AUTH_MAIL_COURIER_LISTEN`、`AUTH_MAIL_COURIER_SECRET`/`_FILE`、`AUTH_MAIL_PERMIT_SECRET`/`_FILE`、`AUTH_MAIL_COURIER_ALLOWED_PEERS`、`AUTH_MAIL_PERMIT_ALLOWED_PEERS`、`AUTH_MAIL_SITE_HOST`) の追加。
- `docs/auth-mail.md` (正本)、`docs/container-runtime.md` の行、`.github/workflows/auth-mail.yml`。

## Out Of Scope

- `ory/**` (Kratos の設定・courier の jsonnet・hook・canary の切替は E3)、`openapi.json`、公開 API、依存 (すべての crate の `Cargo.toml` と `Cargo.lock`)、compose、既存の E2E。
- BFF (A)、frontends の E2E (R-F)、通知メール (E2 ほか)、UI と表示、上限の数値。
- E6b のコードの発行・照合状態・その保存。
- 既存の `send_code`・`probe_connection`・`classify_smtp_failure` の結果の変更。

## Boundaries With Other Units

- **E1 (key-lifecycle-k2、PR #141)**: 重なるファイルは計画の規則どおり。起動順序の試験 `main_starts_the_expected_workers` は `auth_mail::spawn(` を含めて件数を 1 増やし、順序の検査と `tokio::spawn` を禁じる検査は弱めない。後からマージする側が両方の期待値を残す。migration は `20261223000001` のままで、どちらが先にマージしても改番しない。
- **E3 (次)**: courier の jsonnet の 5 項目・URL・認証ヘッダを合わせる。canary は `take_captured_code` を最大 10 秒 poll する。`registration_email_challenge.rs` を消すときは `NormalizedEmail` を残す。registration-enforcement の試験構成で `AUTH_MAIL_SITE_HOST` を設定する。E3 の「E4 の既定値」は定数 `AUTH_MAIL_CODE_TTL` (600 秒) と読み替える。
- **F2a (その後)**: この単位の内部契約を前提にする。E4 では実装しない。
- **E6b / A / R-F**: `enqueue_auth_code` の呼び出し規則 (E6b の transaction の中で呼び、返った `code_expires_at` を照合状態と同じ transaction に保存する、など) と permit の契約は `docs/auth-mail.md` が正本。

## Standalone Child Issue Contract

この PR は、Kratos からのコード付きメールを受けて配信する内部基盤を、Emumet に追加します。内部 listener (courier の受け口と permit)、outbox と送信 worker、`enqueue_auth_code`・`take_captured_code`、掃除、4 用途のテンプレート、readiness への記録を含みます。`ory/**`・公開 API・`openapi.json`・依存は変えません。警告文のホスト名は専用設定 `AUTH_MAIL_SITE_HOST` から取り、未設定なら配信を試みません。受け入れ条件と確定制約は下のとおりで、計画 (R-E4 改訂 2) と審査 (確定制約 E4-C1〜C17) が添付されます。

## Acceptance Criteria

- **E4-1 テンプレート**: 4 用途の件名と、text・html の本文 (コード・「Emumet (`AUTH_MAIL_SITE_HOST`) 以外の画面には入力しないでください」・「10 分有効 · 心当たりがなければ無視してください」の 3 要素をこの順で。URL なし) が snapshot と一致する。`AUTH_MAIL_SITE_HOST` が未設定・不正なら送信の設定がないものとして扱い、lease を取らず attempts を消費せず、期限で `abandoned(expired)` にする。`docs/auth-mail.md` に C-52 との照合表がある。
- **E4-2 受け口と permit の境界と 5 秒**: 認証 (Bearer 1 個)・接続元・8 KiB・schema を守り、要求受信から 5 秒 (body・pool・lock 待ち・commit まで) で 503 を返す。503 の後の再到達は 204 で、行 1・消費 1・DATA 1 回に収束する。TCP proxy・deferred trigger・pool 枯渇・宛先 lock 待ちの実試験を含む。
- **E4-3 用途と期限**: 用途の導出 (`refresh=true` だけ reauth)、期限は permit 作成から 600 秒、`enqueue_auth_code` は ttl が 600 秒でなければ `Err`、code が ASCII 数字 6 桁 (先頭 0 可) でなければ permit も outbox も書かず `Err`。
- **E4-4 permit の判定と応答**: 4 用途と `enqueue_auth_code` を横断した 60 秒 (ちょうど 60 秒は許可) と直近 1 時間 15 通の判定。hourly 優先で、遅い方の解除時刻を丸めずに `retry_at` で返す。判定時刻は宛先 lock の後の `clock_timestamp()`。`enqueue_auth_code` は呼び出し側の transaction の中だけで動き、rollback で何も残らず、transaction でない executor には `Err`。
- **E4-5 到着・重複・保持・送信**: C1-4 の順序の到着処理、permit 単位の重複排除、24 時間の保持と終了行の消去、captured の 1 回だけの取得 (行 lock の後で期限を判定)、掃除。送信は最大 5 回・lease・全結果に fencing・開始期限 (lease の取り直しにも適用)。SMTP は DATA への 354 の後に本文を送り、本文の後の 2xx だけを受理とする。3xx と本文後の時間切れ・切断は Unknown。
- **E4-6 ログ**: 製品のログに宛先・hash・コード・permit_id・request_url・secret・lease_token・SMTP の応答本文・`AUTH_MAIL_SITE_HOST` の値を出さない (既存の LogCapture の形の試験で維持する)。
- **E4-7 readiness**: SMTP との対話を始めた後の公開送信の失敗 (既存の分類の接続拒否・MAIL FROM・AUTH など) だけを、fencing 成立と同じ transaction で adapter の観測時刻により記録し、commit の後に同期する。成功・RCPT や DATA 以降の失敗・fencing の敗者・`NotAttempted`・ローカルの構築失敗・captured は記録しない。
- **E4-8 境界**: `ory/`・`openapi.json`・すべての crate の `Cargo.toml` と `Cargo.lock` に差分がない (kernel の port は `std::time::Instant` で Tokio に依存しない)。公開 router に 2 つの path を載せない。`main_starts_the_expected_workers` が通る。migration は他をすべて適用した後でも成功する。既存の registration_protection の試験は変更なしで通る。

## Confirmed Constraints (要点)

添付の確定制約と食い違えば、添付が正です。

- E4-C1 5 秒は handler に入った時点から数え、外側で包む。`SET LOCAL` は補助。503 は保存の成否を保証しない。
- E4-C2 判定の時刻は lock の後の DB 時刻だけ。worker は query の前の単調時計から `start_before` を求め、adapter が接続直前に検査する。kernel の引数は `std::time::Instant`。
- E4-C3 permit_id は OS の CSPRNG の 128 bit。E4 が出すのは permit の応答と DB だけ。
- E4-C4 readiness は fencing が 1 行で、SMTP の対話の後の失敗のときだけ、adapter の観測時刻で記録する。
- E4-C5 既存の `send_code`・`probe_connection`・`classify_smtp_failure` の結果を変えない。
- E4-C6 `ory/**`・`openapi.json`・依存・公開 router を変えない。環境変数は 6 行だけ。TTL は定数 600 秒。
- E4-C7 E1 との共有箇所は計画の規則どおり。起動順序の試験を弱めない。
- E4-C8 必須の DB 試験は ignored 0。回帰は failed 0。
- E4-C9 送信できない間は lease を取らず、attempts を消費しない。
- E4-C10 `enqueue_auth_code` は呼び出し側の transaction の中だけ。ttl 600 秒、code は数字 6 桁だけ。
- E4-C11 C-52 の 3 要素をすべて入れる。host は `AUTH_MAIL_SITE_HOST` だけから取り、推測・代用しない。
- E4-C12〜C17 60 秒・15 通/時の判定と `retry_at`、本文開始後の結果不明の分類、lease と fencing、captured の取得、保持と掃除、内部専用 listener とログ。

## User Decisions

- **U1 (警告文のホスト名)**: メール専用に「コードを入力する画面のホスト名」の設定 `AUTH_MAIL_SITE_HOST` を新しく作って必須にする。未設定ならコードのメールを送らない。`PUBLIC_BASE_URL` や `request_url` では代用しない。
- **テスト用の値**: E2E・CI で出るテスト用の一時的な値 (試験で発行したログインコード、試験用 secret、cookie など) は機密情報ではない。それを隠す仕組み (伏せ字、公開境界、失敗診断からの除去、生ログ upload の停止、漏えい検査) は作らない。製品そのものの振る舞い (本番でコードや secret を製品のログに出さない、DB に平文で残さない) は計画どおり守り、その試験も維持する。E2E に本物の長期の資格情報は使わない。

## Verification

- `cargo fmt --check`、`cargo clippy --all-targets -- -D warnings`、`git diff --check`。
- `cargo test -p kernel auth_mail` (依存を足さずに通ること)、`DATABASE_URL` を付けた `cargo test -p driver auth_mail`・`cargo test -p driver auth_mail_smtp`・`cargo test -p application auth_mail`・`cargo test -p server auth_mail`、`cargo test -p server main_starts_the_expected_workers`。それぞれ passed が 1 件以上で ignored 0。
- 回帰: `cargo test -p driver registration_protection`、`cargo test -p application registration_protection::tests` が failed 0。
- `git diff origin/main --stat -- ory openapi.json Cargo.lock ':(glob)**/Cargo.toml'` が空。openapi の再生成で差分なし。
- 新設の `.github/workflows/auth-mail.yml` が PR の CI で通る。
- 計画と審査 (下の Related Links) の受入表 E4-1〜E4-8 の試験が、PR 本文に試験名と結果で対応づけられている。

## Related Links

- 計画 R-E4 改訂 2: run `run-01mamb3ct2ndfp8epkdfqm84ts`、output_ref `out-v1-sha256:03dd210cde960c4fcd69440cc689cfce311e86ba09b74af44ac9dd8737902cb4`。
- 計画の審査 (条件付き承認、確定制約 E4-C1〜C17): run `run-01mame9dybygxv37cnsd5dkk5j`、output_ref `out-v1-sha256:8359a8544f98f0dacc1ada63e17c36376effc4e4c46bdd3dcd2d185445358b76`。
- R0 共有契約の審査 (条件付き承認、確定制約 R0-01〜R0-26): run `run-01mama768vpzs6q7xk80kagr5c`、output_ref `out-v1-sha256:23554896b6199780cfba933a6dd3af499422d895f723ef6c528b81d425f5fb2e`。審査対象の R0 計画は run `run-01mam7xr5q0bj0md428yvvqv7j` (改訂 3 が最終。審査した改訂 2 の output_ref は `out-v1-sha256:bb3b088565bef02f96ca064db38416bfb49860dcf1c61240cadd9bc4f889a16e`)。
- 並行する E1: ShuttlePub/Emumet#140 (PR #141)。
- 決定: host `intents/shuttlepub/decisions/2026-12-19-emumet-key-admin-auth-flow.md` (D134・D141)。

## Knowledge Maintenance

- Intent placement: `intents/emumet/features/registration-readiness-gate/overview.md` の延長。新しい node は不要。
- ADR candidate: none
- Diagram candidate: none
- Docs update: Emumet の `docs/auth-mail.md` を新設 (正本)、`docs/container-runtime.md` に環境変数の行を足す。
- Closeout writeback expected: no

## Guide Reachability (G645)

この単位は role 向けの guide・prompt の画面を増やしません (`no_role_facing_surface: true`)。

## Base Branch Policy

Policy: `direct-main`
Expected PR base branch: `main`

Open all child PRs against `main` directly.
