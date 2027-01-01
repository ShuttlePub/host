## Goal

フローC単位S 第1部 E6a-1（F2bの前提）を、計画 v4 と確定制約 S1-C1〜C12 に従って実装する。E5の認証評価を再利用し、passkey追加の事前判定と保存前hookの双方で本人確認を強制する。passkey名の保存・一覧、hook向け `IdentityAdminJudge`、D15/renderer/OpenAPI/文書を計画範囲で実装・検証する。

## Why This Slice Exists Now

S0aで設定hookの到達・拒否時の非保存・製品jsonnetのsession照合を確認し、F2bの設定passkeyに先行するEmumet契約を確定した。S0a evidence は `intents/emumet/evidence/2027-01-01-settings-probe/`、host commit `aecd3f7`。S0-1P と S0-1J は各8/8で合格、S0-5も合格した。Kratos admin API の passkey `id` は padding 付き標準Base64で、paddingなしbase64urlに正規化するとWebAuthn `rawId` と一致した。

## Current Observed State

S0aの記録では、passkey追加・削除の双方でhookに到達した。hookの403＋`reauth` messages (4000101)、401、404では保存されず成功応答にならず、204対照では追加・削除が保存された。製品案jsonnetではsession cookieによるwhoamiが200で同じidentityとなった。ID対応も実測済みである。E6a-1はこの結果の範囲で実装する。

## Accepted Baseline You May Assume

- 計画正本: フローC単位S 第1部 E6a-1 詳細計画 v4（run-01mb7wrm23c47e4b8jgkxbnz1y）。plan-review（run-01mb7xt1z2f3xrshs6ddbcd4jz）の条件1〜5はv4に反映済み。
- 確定制約: plan-review §5 の S1-C1〜C12。全文は本 issue の末尾に転記。
- E5 `auth-renewal-evaluation`: ShuttlePub/Emumet#151、PR #153 squash `8b4e1e6` (merged)。
- S0a evidence: `intents/emumet/evidence/2027-01-01-settings-probe/` (commit `aecd3f7`)。

## Target Repo / Path / Part

Repository: `ShuttlePub/Emumet`

- Target paths: `kernel/src/auth_settings.rs`, `application/src/service/auth_settings.rs` と試験、`driver/src/database/postgres/passkey_name.rs` と migration、`driver/src/kratos_admin.rs`、auth account repository、server の auth-settings route/hook/API/schema、`ory/kratos/kratos.yml` と新規jsonnet、renderer・D15・post-relay構成、OpenAPI、計画指定のdocs。

Target part: フローC単位SのEmumet E6a-1。F2b/BFF・SPA実装は対象外。

## In Scope

計画 v4 §1.1 の範囲を、以下のとおり扱う。

- S0a（§4）。
- Emumet の E6a-1:
  - authorize の `passkey_add`（options の前と、名前付きの提出の前）
  - `passkey_names` と保存の規則
  - 一覧の API
  - passkey の保存前 hook
  - `IdentityAdminJudge`
  - D15、renderer、`kratos.web.yml`（passkey の hook だけ）
  - 文書
- F2b との契約（§3）。
- F2b のPRに頼む試験構成（§6.3）。

S0aはすでに実施済みであり、再実行を要求するものではない。E6a-1の着手条件はS0-1P・S0-1Jの合格とS0-5のID対応確認である。

## Out Of Scope

計画 v4 §1.2 の一覧だけを第2部へ送る。以下に設計を追加しない。

- `passkey_remove` の経路と、最後の passkey の規則（質問 B）。
- admin の初回の登録と、初回の記録 R。
- E5 の変更（port と `admin_entry`）。
- TOTP（開始・link・unlink、案 B）と、変更の記録 C（質問 A）。
- lookup（作成・確定）。
- C-76 の表示と確定の照合（質問 C）と、C-76 の操作（質問 D）。
- 一般ユーザーの 2 段目の削除（P-2）。
- 凍結の表と読み取り（SC-3）。
- 一覧の TOTP の登録日（取得元の実証 S0-10 が第2部にあるため）。
- `bff/auth-settings.ts`。
- C-40・C-46・C-47・C-70〜C-79 の画面と、C-40 の再ログイン（質問 E）。
- short-window の phase。
- 隔離 runner の外での admin の準備。
- `lookup-identity.ts`・`kratos-inside.ts`・`stack.ts` の変更。
- S0b（S0-1T・2・4T・6・7・10）。
  - S0-8 と P-1 は外します（案 B が既定のため）。

## Standalone Child Issue Contract

`ShuttlePub/Emumet` のmainに対するPRで、計画 v4 §1.1 に限定したE6a-1を実装する。認証判定はE5の `Assurance`・`verified_at`・`admin_entry` を使い、E5のport・評価関数・入場規則を変えない。passkey追加の事前判定と保存前hookでVを必須とし、hookは追加・削除に同じ規則を適用する。名前はEmumetの `passkey_names` にのみ保存し、Kratosの現存credentialとのID照合・409・一覧を計画どおり実装する。製品の `IdentityAdminJudge` は読み取り専用で既存auth host/accountを解決する。SP-1〜SP-7を満たし、既存期待を弱めず、文書を更新する。S-L5回答まではD15構成、`kratos.web.yml`、F2b §6.3に触れない。F2b設定passkeyの着手はE6a-1のマージ後とする。E6a-2・第2部の設計や要件は追加しない。

## Acceptance Criteria

### SP-1〜SP-7（計画 v4 §5。意味を変えずに転記）

| ID | 入力 | 観測する結果 |
|---|---|---|
| SP-1 | 規則: application の純関数（`evaluate_assurance` で作った `Assurance`、固定の時計、W = 900 秒）。authorize の route: 偽の Kratos の whoami と admin、JWT の fixture、Keto の wiremock | §2.2 の各行のとおりになる。一般ユーザーのコードのログインから 899.999 秒 → 200、900.000 秒 → 403 `reauth_required`。2 段目がある一般ユーザーでコードだけ → 403。admin の passkey → 200、コード＋TOTP → 200。passkey だけの admin のコード → 403。setup の admin → 403。主体の不一致 → 403 `subject_mismatch`。session なし → 403 `identity_session_missing`。whoami・admin API・Keto の失敗 → 503。未知の op → 422 |
| SP-2 | 提出の authorize（`credential_id`・`name`） | 新しい id → 200 で行が 1 つ。同じ要求の再送 → 200 で 1 つのまま。Kratos にある id を別の名前で → 409 で、既存の名前は変わらない（SP-3 の一覧で見る）。Kratos にない id の古い行 → 上書きされる。前後の空白は除いて保存される。64 文字 → 200。空・空白だけ・65 文字・制御文字 → 422 `invalid_name`。base64url でない値・1024 バイト → 422 `invalid_op`。V でないとき、422・409 のときは行を書かない |
| SP-3 | `GET /api/v1/auth/security`（偽の Kratos admin） | passkey 2 つのうち片方だけ名前の行がある → 名前と `display_name` が出る。`display_name` が空 → `"passkey"`。孤立した行と、別の identity の行は出ない。`added_at` と並びが §2.3 のとおり。`has_totp`・`recovery_codes_left` は E5 の reader と同じ。`is_admin` が出る。403・503 |
| SP-4 | (A) hook の route と設定 | 送信元が違う → 403。Bearer が違う・2 つある → 401。secret がない → 経路がない（404）。secret が courier・permit と同じ、または 32 バイト未満 → 設定の誤り。本文の形の誤り、cookie が null、whoami の 401、identity の不一致、admin の判定の失敗、判定できない → 403 で id 4000199。V → 204。V でない → 403 で id 4000101。応答とログに cookie と Bearer が出ない |
| SP-4 | (B) 本番の `IdentityAdminJudge` の対照。実 DB（DATABASE_URL）、偽の Keto（wiremock）、偽の Kratos の whoami。`with_identity_admin_judge` で差し替えず、本番の実装を通す | (1) 対応する auth host・auth account があり、Keto が admin を許可し、コードだけの session → 403 で id 4000101。(2) 同じ認証の状態で、Keto が admin でないと返す。2 段目なしで W 内 → 204。(3) auth host か auth account がない → 一般として判定する（(2) と同じ状態なら 204）。auth host・auth account の行を新しく作らない（行の数が変わらない）。(4) DB か Keto の失敗 → 403 で id 4000199 |
| SP-5 | D15 `real_kratos_settings_passkey`（製品の設定 `guarded.json`、ソフトウェア認証器。hook の admin の判定は試験用の実装。§6.1） | (a) 開始時に `set_admins(false)` を明示して呼ぶ。一般の identity がコードでログインし、settings で passkey を足す → 200 で、passkey が 1 つ。`rawId` と admin API の `id` が §2.4 の正の形で一致する。(b) W を 5 秒にして 6 秒待つ → 追加は Kratos が 4xx で id 4000101、`passkey_remove` も 4xx で id 4000101。passkey は 1 つのまま（Kratos の privileged は 15m のまま）。(c) W を戻して `set_admins(true)` に切り替え、同じ identity がコードでログインする → 追加は 4000101 で、1 つのまま。passkey でログインし直す → 追加は 200 で、2 つになる |
| SP-6 | renderer と `kratos.web.yml`（`tools/test_registration_kratos.py`） | settings の hook（method・body・parse・auth・placeholder）が欠けている、または変わっていると拒否する。3 つの secret のうち 1 組でも同じなら拒否する。hook の URL は loopback の http か https で、path は `/auth-settings/hook`。製品の `kratos.yml` を描ける。既存の製品と単独 post-relay の比較は、`settings.after` の例外のほかはそのまま通る。`kratos.web.yml` は、settings.after を除くと `e2e/post-relay/kratos.yml` と同じ。hook は製品の契約と同じ形（宛先 `127.0.0.1:8082`、固定の Bearer、body は `/etc/e2e/settings-hook-passkey.jsonnet`） |
| SP-7 | 回帰 | D15 の既存 5 本が通る（`real_kratos_assurance` は §6.1 の変種で動かし、assertion は変えない）。Emumet 単独の post-relay、lint-and-test、`check_no_kratos_password.py` が通る。E5 の試験（EA-*）は変えずに通る。openapi の差分は 2 つの経路と schema だけ。既存の試験の移行（`test_registration_kratos.py` の比較の例外、`AuthMailConfig` の fixture）で、成功・拒否の期待を弱めない（差分で確かめる） |

SP-5、SP-6の `kratos.web.yml`、SP-7のD15部分はS-L5回答後に行う。S-L5回答まで止める範囲は計画 v4 §1.3 のとおり。

## F2bとの契約（計画 v4 §3）

A版6 §2.10（P1〜P4）・§2.11・A-C11・A-C22は変えない。A版6 §2.11の「E6aの事前判定と名前の保存」を以下の順序で具体化する。計画は「A版6への差分はありません」としている。

| # | 場所 | すること | 結果 → SPA |
|---|---|---|---|
| 1 | C-62 (SPA) | 変更できる端末名の初期値を出し、利用者が名前を決める（D127） | — |
| 2 | 追加の操作 → `POST /auth/passkey/options` | (a) 名前なしauthorize `{op: "passkey_add"}` をapp sessionのJWT（Bearer）とブラウザの `ory_kratos_session` 付きで呼ぶ。(b) 200なら設定flowを作る（設定用cookieはA版6 §2.11のまま）。(c) optionsを返す | optionsの200後にSPAがWebAuthn開始（P1）。authorizeが200以外・時間切れならflowを作らず非2xx（P2） |
| 3 | `POST /auth/passkey`（提出の検査） | UP・UVの両方と、有効な設定用手続きcookieを確かめる | UPかUVのどちらかが欠ければ400 `uv_required`。cookieがない・期限切れなら409。どちらも名前入りauthorizeとKratos提出をしない（P2） |
| 4 | `POST /auth/passkey`（続き） | (a) 名前入りauthorize `{op: "passkey_add", passkey: {credential_id: <応答の rawId>, name}}` をJWTと `ory_kratos_session` 付きで呼ぶ。(b) 200ならKratos settingsへ `passkey_settings_register` を原文のまま出す | Kratosが200なら200（P4、C-64）。(a)/(b)の拒否・失敗は非2xx（P2、C-62に帯「再」）。提出後のcookie削除はA版6 §2.11のまま |

### 非2xxと共通の約束

- Emumetの403・409はそのまま返す。422は400、503・時間切れは503。Kratosの4xx（hook拒否、privileged切れ）はそのまま返す。
- A版6のP2では、options・提出の非2xxと `NetworkError` をstatusによらず同じに扱い、C-62に帯「再」を出す。
- UP・UVと手続きcookieの確認は名前入りauthorizeより先。両authorizeにJWTとKratos sessionを付ける。Kratosへ送るのは `passkey_settings_register` だけで、`passkey_remove` は送らない（CC-11）。
- POSTはA版6 §2.7どおり `csrfCheck` を通す。C-62をW（15分）より長く開いているといずれかの確認で拒否されP2になる。C-46・C-72向け応答は第2部で決め、C-62の応答は変えない。

### A（F2b）への依頼

- **AU-6**: 登録identityのKratos admin passkeyが1つ。`passkey_names` の同identity行の `credential_id` がKratosの唯一のpasskey IDと正規化後に一致し、名前が入力どおりであることをPostgres `127.0.0.1:15450` で確かめる。
- **AU-6の隣の回帰試験**: AU-6の既存IDを別名で提出の事前判定に渡し、409 `credential_exists` で、保存名がAU-6の入力のまま変わらないことを確認する。SP-2・SP-3は別途維持する。
- **PK-1 (bun)**: 手順2〜4の順序を確認する。名前なしauthorizeがflow作成より先、optionsがその後。UP・UV・cookie検査が名前入りauthorizeより先で、Kratos提出が最後。UVだけ欠落・UPだけ欠落の両方が400 `uv_required`、cookie欠落・期限切れは409であり、いずれも名前入りauthorize/ Kratos提出をしない。名前入りauthorizeが403・409・422・503・時間切れならKratosに出さない。2つのauthorizeにJWTと `ory_kratos_session` が付き、名前入りcredential_idはrawId。名前入力が先であることはSPA側でA版6 C-62に従う。
- **試験fixture**: adminのpasskeyをsettingsで作る場合は、adminを付ける前の一般ユーザーV、またはpasskeyでログインしたsessionを使う。コードだけのadminは拒否される。
- F2bのPRに入れる試験構成は計画 v4 §6.3に従う。F2bの設定passkey着手はE6a-1のマージ後。

## 第2部に送るもの（計画 v4 §1.2の一覧）

以下の一覧だけを第2部へ送る。ここでは設計を追加しない。

- `passkey_remove` の経路と、最後の passkey の規則（質問 B）。
- admin の初回の登録と、初回の記録 R。
- E5 の変更（port と `admin_entry`）。
- TOTP（開始・link・unlink、案 B）と、変更の記録 C（質問 A）。
- lookup（作成・確定）。
- C-76 の表示と確定の照合（質問 C）と、C-76 の操作（質問 D）。
- 一般ユーザーの 2 段目の削除（P-2）。
- 凍結の表と読み取り（SC-3）。
- 一覧の TOTP の登録日（取得元の実証 S0-10 が第2部にあるため）。
- `bff/auth-settings.ts`。
- C-40・C-46・C-47・C-70〜C-79 の画面と、C-40 の再ログイン（質問 E）。
- short-window の phase。
- 隔離 runner の外での admin の準備。
- `lookup-identity.ts`・`kratos-inside.ts`・`stack.ts` の変更。
- S0b（S0-1T・2・4T・6・7・10）。
  - S0-8 と P-1 は外します（案 B が既定のため）。

## 確定制約（plan-review §5、S1-C1〜C12）

| ID | 適用範囲 | 確定制約 | 根拠 | 検証 |
|---|---|---|---|---|
| S1-C1 | E6a-1 | 認証履歴の評価はE5だけ。`verified_at`、`admin_entry`を再利用し、E5のport・評価関数・入場規則を変更しない | CC-1・2、A-C1・21、D143 | 差分、SP-1、EA-* |
| S1-C2 | E6a-1・F2b | passkey追加はoptions前・提出前のauthorizeと保存前hookの双方でVを要求。adminのsetupはこの段では拒否。判定不能を許可しない | SC-1、SC-2 S2、D129 | SP-1・4・5、PK-1 |
| S1-C3 | E6a-1・F2b | 名前はEmumetの `(identity_id, credential_id)` に保存。IDを正規化し、既存credentialは409。名前はtrim後1〜64 Unicode文字、制御文字不可。一覧はKratosの現存credentialだけ | D127、SC-2、S1 §8、条件2 | SP-2・3・5、AU-6と既存名の回帰 |
| S1-C4 | E6a-1 | hookは内部listenerだけ。peer・単一Bearerを検査。secretはcourier・permit・登録guardと別。未設定時は経路なし。不正設定・認証失敗では許可しない。製品ログ・応答にcookieやBearerを出さない | CC-8、A-C17、§2.5 | SP-4・6、OpenAPI差分 |
| S1-C5 | CI | 単独post-relayの設定は変更しない。frontends用設定との差は指定のsettings hookのみ。既存bind監査、隔離runner、Kratos publicの非公開を維持する | D134・145、改訂1、§6.2・6.3 | SP-6・7、compose差分、`verify_stack` |
| S1-C6 | F2b | 変更可能な端末名の入力を先にする。UP・UVと有効な手続きcookieの確認後に名前入りauthorizeを呼ぶ。両authorizeはJWTとKratos session付き。設定への代理は追加だけ。P1〜P4の応答を維持 | D127・133・134、A-C11・20・22、条件1 | PK-1、B-M、AU-4・6 |
| S1-C7 | S0a・E6a-1 | S0-1P・1Jの合格前にE6a-1に着手しない。S0-5で、正規化してもIDの対応を確かめられなければ、依存する部分を止めてlaneに戻す。S0-9はE6a-1の合否に使わない | CC-12、条件3 | evidence、着手記録 |
| S1-C8 | E6a-1 | JWT経路はE5で主体照合。hookはwhoamiとのidentity一致を確認し、JWTと同じissuerのhost・accountを作成せずに解決。権限否認と判定障害を区別する | SC-1 I5、A-C2、§2.6、条件4 | SP-1・4、本番portと実DBの試験 |
| S1-C9 | 一覧API | JWTとKratos sessionの照合を必須とし、Vは要求しない。表示名の優先順位・並び・登録日・E5由来の2段目情報は§2.3どおり。TOTP登録日と最終使用日の先取りなし | §2.3、S2-R7、SC-6 | SP-3、OpenAPI差分 |
| S1-C10 | D15・F2b CI | D15のhookは19483へ直接接続。W短縮とadmin差替えは試験限定。既存5本の期待を維持し、SP-5を製品設定で追加。F2bはE6a-1のsquashに設定・schema・生成物を同期する | §6、条件4・5、A-C23 | D15全6本、SP-6・7、OpenAPI検証、F2b既定E2E |
| S1-C11 | 範囲・依存 | 削除用経路、R、TOTP・lookup変更、凍結、E5変更、設定画面は第2部。孤立行の完全回収・分散排他を追加しない。S-L5・8・9の判断待ち部分を先行実装しない | §1・8〜10、CC-19、ユーザー方針 | PR差分、判断記録、依存関係 |
| S1-C12 | 文書・共通 | Kratos v1.3.1、製品の本人確認15分、privileged設定を維持。メール＋TOTPをNIST AAL2と称さず、緊急CLIを画面に出さない | CC-3・5・7・9、D132 | 設定・文書・画面差分 |

## Verification

計画 v4 §5 のSP-1〜SP-7を、同じ入力・観測結果で検証する。SP-5/6/7のうちS-L5対象のCI構成変更は回答後のみ行う。E5のEA-*・既存D15 5本・post-relayの成功/拒否期待を弱めない。PR前に対象repoでの結果、OpenAPI差分、`git diff --check` を記録する。

## Related Links

- S0a: `intents/emumet/evidence/2027-01-01-settings-probe/` (host commit `aecd3f7`)
- Decision: `intents/shuttlepub/decisions/2026-12-19-emumet-key-admin-auth-flow.md`
- Plan v4: run `run-01mb7wrm23c47e4b8jgkxbnz1y`
- Plan review / fixed constraints: run `run-01mb7xt1z2f3xrshs6ddbcd4jz`, §5
- E5: ShuttlePub/Emumet#151; PR #153 squash `8b4e1e6`

## Knowledge Maintenance

- Intent placement: `intents/shuttlepub/decisions/2026-12-19-emumet-key-admin-auth-flow.md`; no new node.
- ADR candidate: none.
- Diagram candidate: none.
- Docs update: required; `docs/auth-settings.md`, `docs/auth-mail.md`, `docs/registration-enforcement.md`, `docs/container-runtime.md`.
- Closeout writeback expected: no.

## Guide Reachability (G645)

No role-facing surface is added: `no_role_facing_surface: true`, `routes: []`.

## Base Branch Policy

Policy: `direct-main`
Expected PR base branch: `main`

Open all child PRs against `main` directly.
