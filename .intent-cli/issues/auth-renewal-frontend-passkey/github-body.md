## Goal

`ShuttlePub/shuttlepub-frontends` の `apps/emumet-web` で、フローC単位A・段F2bを実装します。passkey のログインと登録、BFF の UV 検査、C-55 の帯、新規登録 C-60〜C-66、登録済みアドレスの BFF 側の分岐 (案C)、設定の passkey の追加 (名前の入力が先) が対象です。認証の判定は Emumet に委ね、BFF と SPA は判定を持ちません。

## Why This Slice Exists Now

依存順は 段P→E4→E3→E5→F2a→E6a→F2b→F1 です。前段の E5 (Emumet PR #153)、F2a (shuttlepub-frontends PR #75)、`strong_satisfied` の削除 (Emumet PR #156)、E6a-1 (Emumet PR #160) はマージ済みで、次は F2b です。

## Current Observed State

- frontends の `origin/main` は `42cd9648e0219bcd2a142d8fcf97e52402310243` (F2a #75)。`index.ts` に passkey・新規登録・`/auth/assurance` の経路はまだありません。`e2e/fault-proxy.ts` に route `kratos` はありません。
- `e2e/run.sh` の flows は spec 名を明示して選んでいます。
- `e2e/emumet-revision` は F2b で E6a-1 の squash `2bb379589ec4612a588c37ec6738425a1519d01e` にします。
- 計画版6の調査基準は frontends `6e5dd34`、Emumet `8a3e4dd` です。実装開始時の main SHA を PR に記録し、計画との差があれば親に報告してください。

## Accepted Baseline You May Assume

- 正本: フローC単位A 詳細計画版6 (run `run-01many999vhc0kshfb14bv6wjw` message `#1152.1`、thread `lane-thread-run-01many2mr10w8dnjvy00nk4t2b`)。確定制約: run `run-01map6kcws1d9hz2xvjrnhng6f` message `#92.6` の4節。承認: run `run-01map8vkaz1azb1tfvv70r260a` (`#58.4`、制約の追加・削除・変更なし)。
- 版6が「版2のまま」とする箇所: run `run-01mandsewyawp88yss2t94paxn` message `#317.1`。版6と違う箇所は版6が正です (版2の手続きの表・lease・結果の履歴・FB-8 は採らない)。
- 設定の passkey の契約: E6a-1 詳細計画版4 §3 (run `run-01mb7wrm23c47e4b8jgkxbnz1y` `#287.1`)、確定制約 S1-C* (run `run-01mb7xt1z2f3xrshs6ddbcd4jz` `#104.4` §5)、実装済みの正本 Emumet `docs/auth-settings.md` (`2bb3795`)。
- ユーザー決定の記録: host `intents/shuttlepub/decisions/2026-12-19-emumet-key-admin-auth-flow.md` (D127・D133・D134・D147、改訂1〜9)。
- Emumet 側の経路は実装済みです: E5 の assurance、内部 listener の `/auth-mail/registration-sources`・`/auth-mail/registration-notices`、E6a-1 の `/api/v1/auth/settings/authorize` と保存前 hook。
- 承認モックは v12。C-68 の正本は比較モックの案C です。

## Target Repo / Path / Part

Repository: `ShuttlePub/shuttlepub-frontends`

- Target paths: `apps/emumet-web/index.ts`, `apps/emumet-web/bff/`, `apps/emumet-web/src/`, `apps/emumet-web/e2e/`, `apps/emumet-web/openapi/`, `apps/emumet-web/scripts/sync-openapi.ts` の実行, `apps/ui-catalog/visual/screens/`

Target part: 単位Aの段F2b (passkey と UV、新規登録と OAuth の往復、REG-DUP、設定の passkey の追加、2.10 の登録・passkey の行)。

## In Scope

### 変更ファイル (版6 §3)

- 新設: `bff/{webauthn-uv,auth-registration,auth-passkey,client-source}.ts` (`client-source` には Emumet の `registration_protection/public/source.rs` の規則を移す)、`src/Client/{WebAuthn,Turnstile}.{js,purs}`、`src/App/View/{Signup,PasskeyName}.purs`、e2e の `support/{passkey,source-reset}.ts`・`tests/auth-{passkey,registration}.spec.ts`
- 変更: `index.ts`、Route など、`View.purs` (C-55)、`bff/auth-code.ts` (REG-DUP)、R-F の fault-proxy・その試験・stack (route `kratos`)、ui-catalog
- env: `TURNSTILE_SITE_KEY`・`AUTH_TRUSTED_PROXY_IPS` (任意)。`EMUMET_INTERNAL_URL` (既定 `http://127.0.0.1:8082`)、`EMUMET_INTERNAL_SECRET`/`_FILE` (real では必須)
- 編集しない: `bff/logout.ts`、`packages/auth-bun/**`、同意の画面。共有するファイルを編集する順序は lead が決める。

### 手続きの cookie (版6 §2.1)

- 名前: コードは `emumet_auth_registration` (ほかに `_login`・`_reauth`)、passkey は `emumet_auth_pk_login`・`_pk_settings` (`_pk_reauth` は F1)。新しく始めると上書き。
- 属性・封印: `Path=/auth; HttpOnly; SameSite=Lax`、https では `Secure`、`Max-Age=3600`。`@shuttlepub/auth-bun` の `sealCookie`・`unsealCookie` を import し、auth-bun は変えない。
- 中身: `v`、`purpose`、`rcpt` (正規化アドレスの SHA-256)、`idn` (reauth だけ)、`gen` (0 は成立した flow なし)、`flowId`・`flowExpiresAt`、`csrfCookie`・`csrfToken`、`sourceChecked`、`then` (登録だけ。C-60 で passkey→`passkey`、メール→`done` の2値)、`issuedAt`。封印前に固定長 (例 1,536 bytes) へ詰める。
- 送信 (初回・再送) は結果にかかわらず書き直す。中身を変えるのは (a) 初回 (gen 0)、(b) 送信元の判定を通った (`sourceChecked` を真に。gen・flow は不変、permit・Kratos の結果と独立)、(c) 送信の成立 (gen+1、新しい flow と csrf) だけ。提出の成功で消す。誤り (400) で Kratos の csrf の値が変われば csrf の2項目だけ書き直す。
- 手続きなし: cookie がない、封印が解けない、同名が複数、用途・`rcpt` が合わない。

### API (版6 §2.7。POST は `csrfCheck`)

| 経路 | 入力→出力 |
|---|---|
| `POST /auth/registration/code`、`…/resend`、`…/verify` | 初回 `{email, then: "passkey"\|"done"}` (C-60 の選択)。verify `{email, code, bot_token}`→200 `{next: "oauth", then}`、400、503。登録済みでも同じ形 |
| `GET /auth/assurance` (F2b・F1) | 200 `{admin_entry, verified_until, reauth_methods, second_step_methods, second_step_pending, recovery_codes_left}`、401 (app session なし)、403 (E5 の403)、503 |
| passkey: `POST /auth/login/passkey/options`・`/auth/login/passkey`、設定の `POST /auth/passkey/options`・`/auth/passkey` | §2.11 と下の「設定の passkey」。flow ID はブラウザに返さない (reauth の2経路は F1) |

### 送信と提出 (版6 §2.2・§2.3。登録の分)

1. `csrfCheck`、アドレスの正規化。再送で「手続きなし」なら何も呼ばず 200 `{restart: true}`。
2. 登録で `sourceChecked` が偽なら送信元を判定する (`POST /auth-mail/registration-sources` `{source_hash}`→`{allowed}`)。上限なら permit を取らず「送った後」の表示。通れば `sourceChecked` を真にし、後の結果にかかわらず cookie に書く。
3. permit (E4) を1回 (再試行しない)。許可でなければ Kratos を呼ばない。登録は許可の後に §2.13 の照会を1回し、登録済みなら Kratos を呼ばない。
4. 新しい flow F' を作り (5秒)、csrf cookie と `csrf_token` を取る。`expires_at − 今 < 600 + 60` 秒なら送らず不成立。
5. F' に送信する (csrf と BFF が組み立てた `transient_payload.permit_id`。5秒)。`sent_email` なら成立、確定した失敗なら不成立。時間切れ・5xx・切断なら同じ要求で F' を1回照会し、`sent_email` なら成立、ほかは不成立。
6. cookie を書き直す。応答は permit の結果だけで決める: 許可・`limit` なし・503・時間切れ・送信元の上限→`{state: "sent"}`、interval→`{state: "wait", after_secs}`、hourly→`{state: "limited", retry_at}`。

Kratos は作成・送信・照会の各1回まで。最悪約28秒なので、コードの経路だけ Bun の要求の上限を30秒にする (現状の `index.ts` は `/auth/login/` だけに30秒を設定している)。

提出: 「手続きなし」・gen 0・宛先が `rcpt` と違う→Kratos を呼ばず 400。ほかは cookie の flow に、`csrfCookie` と `csrf_token` を付け、登録は BFF が組み立てた `bot_token` も付けて出す。成功→cookie を消し、新しい session cookie・世代・旧 session の失効。確定した失敗 (誤り、5回超、flow の期限切れ、hook の拒否、同じ識別子)→400。時間切れ・5xx・切断→503 (結果不明。提出の応答が届かない場合は帯「もう一度お試しください」で入れ直しか再送。裏で成立していれば、登録し直すと C-68 が届きログインは通常どおり)。`transient_payload` は BFF が組み立て、ブラウザからのものは使わない。Turnstile の token は提出の直前に取り、BFF が `bot_token` に入れる。Turnstile は見えないモード (D147)。

### ログイン・登録の遷移 (版6 §2.8)

- ログイン・登録の flow にはブラウザの session cookie も `refresh` も付けない。
- 世代は Kratos が新しい session を作ったとき (コードの提出・passkey・登録の成功) だけ発行する。
- 新しい session を作った要求に `ory_kratos_session` が1つあれば、`logoutKratos` を呼ぶ。返る Set-Cookie は付けない。失敗しても応答は変えない。
- 登録の後: 提出の 200 `{next: "oauth", then}` で、SPA は `/auth/oauth/start` へ進む。`then=passkey` なら `return_to=/signup/passkey` (C-62)、`then=done` なら `return_to=/signup/done` (C-65)。C-62・C-65 は app session がある状態で開く。登録の passkey (C-62→C-63→C-64) は、同じ session に settings の flow で足す。

### passkey と UV (版6 §2.11、版2 §2.8)

- 全経路で UP と UV を確かめる (D133)。assertion は `authenticatorData` の flags、登録は `attestationObject` の中の `authData` の flags を読む。UP (0x01) と UV (0x04) がそろわなければ 400 `uv_required` で、Kratos に送らない。通ったものは本文を変えずに送る。
- 登録の flow に `method=passkey` も `profile` も送らない (直接送る要求は BFF が 400)。
- options: BFF が flow を作り (login は session cookie なし、設定は settings)、csrf・flow id・期限を `emumet_auth_pk_<用途>` に封印して、options だけを返す。
- 提出: UV がなければ 400 `uv_required`。cookie の flow に Cookie (csrf、設定は session cookie も) と本文の `csrf_token` を付けて出し、結果にかかわらず手続き cookie を消す。cookie がない・期限切れは 409。
- Kratos の public API は BFF 経由だけ (D134)。

### 設定の passkey の追加 (E6a-1 版4 §3。F2b は E6a を呼ぶだけ)

順序は「名前の入力が先」(D127) です。

| # | 場所 | すること | 結果 → SPA |
|---|---|---|---|
| 1 | C-62 (SPA) | 変更できる端末名の初期値を出し、利用者が名前を決める | — |
| 2 | 追加の操作 → `POST /auth/passkey/options` | (a) 名前なしの authorize `{op: "passkey_add"}` を呼ぶ。app session の JWT (Bearer) と、ブラウザの `ory_kratos_session` を付ける。(b) 200 なら settings の flow を作る。(c) options を返す | options の 200 → WebAuthn を始める (P1)。authorize が 200 以外・時間切れ → flow を作らず非2xx (P2)。WebAuthn の取消・失敗は P3 |
| 3 | `POST /auth/passkey` (検査) | UP と UV の両方と、有効な設定用の手続き cookie を確かめる | UP か UV が欠ける → 400 `uv_required`。手続き cookie がない・期限切れ → 409。どちらも名前入りの authorize と Kratos への提出をしない (P2) |
| 4 | `POST /auth/passkey` (続き) | (a) 名前入りの authorize `{op: "passkey_add", passkey: {credential_id: <応答の rawId>, name}}` を、JWT と `ory_kratos_session` を付けて呼ぶ。(b) 200 なら、Kratos の settings に `passkey_settings_register` を原文のまま出す | Kratos が 200 → 200 (P4、C-64)。(a)・(b) の拒否・失敗 → 非2xx (P2。C-62 に帯「再」) |

- 非2xx の status: Emumet の 403・409 はそのまま返す。422 は 400、503・時間切れは 503。Kratos の 4xx (hook の拒否、privileged 切れ) はそのまま返す。C-62 ではどれも P2。
- `passkey_remove` は Kratos に送らない (削除は単位S第2部)。

### SPA の遷移 (版6 §2.10 の登録・passkey の行)

SPA は「2xx の本文」「status」「`NetworkError`」だけで分け、4xx・5xx の本文に意味を持たせない。帯は `View/Login.purs` の `errorBanner` を使い、「再」=「もう一度お試しください」と「時」=「一時的に利用できません。しばらくしてからやり直してください」の2つだけ。「時」は GET の503、`next = unavailable`、`?error=` の `token_exchange_failed`・`token_exchange_error`・`assurance_unavailable` だけで、ほかの失敗は「再」。提出の400は帯でなく誤りの表示 (1種類)。

| # | 要求 | 応答 | 次の画面 | 帯 |
|---|---|---|---|---|
| S1 | 初回の送信 (登録 C-60) | 200 `{state}` | `then=passkey`→C-61、`then=done`→C-66。表示は「送った後」60秒・「再送 m:ss」・「再送 制限中」と時刻 (回数は出さない) | なし |
| S2 | 初回の送信 | 2xx 以外・`NetworkError` | 入口のまま (入力を残す) | 再 |
| S3 | 再送 (C-61・C-66) | 200 `{state}` | 同じ画面 (表示だけ更新) | なし |
| S4 | 再送 | 200 `{restart: true}` | 入口 (C-60) | 再 |
| S5 | 再送 | 2xx 以外・`NetworkError` | 同じ画面 (入力を残す) | 再 |
| V1 | コードの提出 (C-61・C-66) | 400 (誤り・期限切れ・gen 0・6回目) | 同じ画面 (入力を残す) | なし (誤りの表示) |
| V2 | コードの提出 | 503・ほかの2xx以外・`NetworkError` | 同じ画面 (入力を残す) | 再 |
| V4 | 登録の提出 | 200 `{next: "oauth", then}` | 上の「登録の後」 | なし |
| P1 | passkey の options (login C-50、登録 C-62→C-63) | 200 | WebAuthn を始める | なし |
| P2 | passkey の options・提出 | 2xx 以外 (400 `uv_required`、cookie がない 409 を含む)・`NetworkError` | login→同じ画面 (options からやり直す)、登録→C-62 | 再 |
| P3 | WebAuthn の取消・失敗 (ブラウザ) | — | login→同じ画面、登録→C-62 | なし |
| P4 | passkey の提出 | 200 | login→OAuth の開始、登録→C-64 | なし |

### 登録済みアドレス (版6 §2.13。案C)

- 登録の送信 (初回・再送) で宛先に identity があれば、コードの代わりに C-68 (案内メール。ログイン画面へのリンク) が届く。画面は通常どおり C-61・C-66。C-63 などの passkey の作成でやめた人も同じ扱い。
- BFF (送信の手順3): 送信元の判定と permit (`registration`) は通常どおりで、案内も1時間15通・60秒に1通・送信元20通の上限に数える。許可なら `POST /auth-mail/registration-notices {permit_id, recipient}` を1回呼ぶ。`{notified: true}`→Kratos を呼ばず、cookie は中身を変えずに書き直す (初回なら gen 0 なので提出は 400)。`{notified: false}`→送信の手順4へ。409・503・時間切れ→送らない (表示は permit が 503 のときと同じ)。
- 提出で Kratos が「同じ識別子」と返したら 400。
- C-68 の送信・文面は Emumet 側 (実装済み) で、この issue では変えない。

### 画面 (承認モック v12 と決定)

- C-50 の passkey ログインと新規登録への導線、C-55、C-60〜C-66。
- ボタンと選択肢の「メールのコード」は、すべて「メール」に統一する (例: 「メールで作る」。決定の改訂6)。コードそのものを指す説明は変えない。
- C-55 の帯は、リカバリーコードの残りが3個以下のときだけ出す。「🛡 再発行」の先の C-76 はまだないため、route だけ置き、単位S まで NotFound (版2 AQ-6 の lane 決定)。
- C-62 は端末名を初期値にし、名前を変えてから登録を始める。C-62 の取消・失敗は C-62 に留まる。
- C-65 の「追加」→C-72 は F3 との照合に残す。照合表を PR に載せ、「判断待ち」が残れば完了にしない (CC-14)。
- mock (`bff/emumet/auth-mock.ts`): 提出の結果は `ok`・`invalid`・`retry`。登録に「登録済み」を足す。ui-catalog に F2b の画面 (C-55、C-60〜C-62、C-64〜C-66) の visual を足す (C-63 はブラウザの画面で対象外)。

### E2E と CI の構成

- 段 B-0 の実証を先に行い、記録する。

| ID | 確かめること | 成り立たないとき |
|---|---|---|
| X-A7 | Kratos v1.3.1 の passkey の node 名・JSON・UV のビット。login・reauth・settings で、options と提出を別の要求にし、BFF の csrf で提出できるか | 経路を直す。持ち回れなければ lane へ |
| X-A8 | Playwright の仮想認証器で UV あり・なしを作れるか | 作り方を直す (受入は削らない) |
| X-A9 | E2E での Turnstile | 版2 の AQ-7 (lane 決定: E2E は Turnstile を求めない設定で試し、製品の値は変えない。受け渡しは bun) |
| X-A13 | listener を経由しても Cookie・Set-Cookie・csrf がそのまま往復するか。提出を path で区別できるか | lead へ (AU-4 の観測方法を決め直す) |

- AU-4 の観測用構成: 通常の E2E は F2b 以降も BFF の `KRATOS_PUBLIC_URL=http://127.0.0.1:14433`。AU-4 の観測用構成だけ、内部専用の計数用 Kratos listener 1つ (`127.0.0.1:14435`→`14433`) に向ける。listener は要求をそのまま転送し、`POST /self-service/{login,registration,settings}` (query は除く) を path ごとに数える。持つのは転送・計数・読出し・初期化 (制御口 18090) だけ。R-F の fault-proxy に action のない route `kratos` を足す形でよい。hold・drop・停止点・replica・別の BFF は持たない。FB-7 に自己試験を足す。
- E6a-1 版4 §6.3 の構成:

| ファイル | 変更 |
|---|---|
| `e2e/compose.override.yml` | kratos の `volumes: !override` で、Emumet の `e2e/post-relay/kratos.web.yml` を `/etc/e2e/kratos.yml` に mount。identity schema・`courier.jsonnet`・`ory/kratos/settings-hook-passkey.jsonnet` を `/etc/e2e/` に読み取り専用で mount。emumet に `AUTH_SETTINGS_HOOK_SECRET: post-relay-e2e-settings-hook-fixture-not-a-secret` |
| `e2e/run.sh` の `verify_stack` | bind の許可リストに `e2e/post-relay/kratos.web.yml` と `ory/kratos/settings-hook-passkey.jsonnet` |
| `e2e/run.sh` の `chmod 644` | `kratos.web.yml` を足す |
| `e2e/run.sh` の flows | `auth-passkey`・`auth-registration` が既定の実行に入る (spec 名を明示して足す) |
| `e2e/emumet-revision` | `2bb379589ec4612a588c37ec6738425a1519d01e` |
| `openapi/emumet.json`・`openapi/producer.lock.json`・`bff/emumet/generated/emumet-api.ts` | `bun scripts/sync-openapi.ts --commit 2bb379589ec4612a588c37ec6738425a1519d01e` の後 `bun run codegen`。同じ E6a-1 の commit にそろえる |

## Out Of Scope

- F1 (`/admin` の入場、本人確認 C-42〜C-45、`POST /auth/reauth/*`、reauth の passkey の2経路)。
- 単位S 第2部 (passkey の削除と最後の passkey の規則、TOTP・リカバリーコードの変更、C-40・C-46・C-47・C-70〜C-79、`bff/auth-settings.ts`、凍結、初回登録の許可記録)。
- Emumet 側の変更 (E5・E6a・メール・Kratos の設定)。
- recovery、外部アカウント、使った credential の受け渡し・端末 cookie・国と地域 (SC-6)、Kratos の版上げ。
- 旧 FB-8 の機構 (複数 BFF、replica、hold、停止点)、手続きの BFF 側の状態、複数台の排他、結果不明時の復旧の保証。
- 受け入れ済みで対処しないもの: 版6 §2.4 の4つの挙動、UC-1 (別アドレスの2タブ)、UC-2 (送信元判定の応答消失で再カウント)、時間差による登録有無の推測、他人の連打で送信上限を使い切られること、passkey の名前の行が孤立して残ること、C-62 を15分より長く開くと追加が「再」で終わること。

## Standalone Child Issue Contract

`apps/emumet-web` に、passkey のログインと登録 (BFF の UP・UV 検査つき)、メール確認を先にする新規登録 C-60〜C-66 (登録済みアドレスは案Cの分岐)、C-55 の帯、E6a を呼ぶ設定の passkey の追加 (名前の入力が先) を実装し、下の受入と制約を満たす PR を `main` に出す。F1、単位S 第2部、Emumet の変更は含めない。

## Acceptance Criteria

### 版6 §6.3 (F2b)

| ID | 入力 | 期待 |
|---|---|---|
| AU-4 | real の E2E (CDP の仮想 authenticator)。AU-4 の観測用構成で行い、手順ごとに数を0に戻す | 正の対照: UV ありの passkey のログインで `POST /self-service/login` が1、登録の passkey (C-63) で `POST /self-service/settings` が1。どちらも成功する。UV のビットを書き換えたログインと、UV のない登録の passkey: 400 `uv_required`。提出は0、credential は増えない。数が読めなければ失敗にする (skip しない) |
| AU-5 | real の E2E。C-60 でメール→C-66→C-65→C-55 | `then=done` (cookie から取る)。identity は1つ。件名「新規登録の確認コード」を製品の経路で確かめる (AU-8b。E4 の snapshot では代えない)。`/signup/done` で新しい主体の `/auth/session` が200 |
| AU-6 | real の E2E。C-60 で passkey→C-61→OAuth→C-62→C-63→C-64→C-55 | `then=passkey`。`/signup/passkey` で新しい主体の `/auth/session` が200。設定の追加が JWT と Kratos session で通り、E6a の事前判定と名前の保存を経て、名前付きの passkey が1つ |
| B-M | bun と spago。登録・passkey の行 | 2.10 の S1〜S5・V1・V2・V4 (登録。S1 は `then=passkey` で C-61、`then=done` で C-66) と P1〜P4 (login・登録) が表のとおり。登録済みのアドレスでも同じ |
| A-G7 | 1つの送信元から、初回の登録を21回 (同時を含む) | ちょうど20回通る。21回目は permit もメールも増えず「送った後」。判定済みの再送は数えない。上限→次の再送で判定を通るが interval→その次は数えない。`source-reset.ts` は試験の送信元の行だけ消す |
| RD-1 | real の E2E。登録済みのアドレス (コードで作った identity、C-63 でやめた identity) | 画面は passkey なら C-61、メールなら C-66。C-68 が1通届き、コードは届かない。提出は誤りで、identity は1つのまま。応答と cookie の長さは未登録と同じ。60秒以内のログインのコードは「再送 m:ss」 |
| RD-2 | bun (偽の E4・Emumet・Kratos) | `true`・409・503・時間切れ→Kratos を呼ばず、cookie の中身も変わらない。`false` だけ送信の手順4へ。不許可なら照会しない。「同じ識別子」は400 |
| PK-1 | bun (偽の Kratos) | options で csrf と flow を封印し、提出で付ける。提出の後は必ず cookie を消す。cookie なし→409。UV なし→400、Kratos に送らない |
| 旧session | passkey と登録の成功 | `logoutKratos` を呼び、Set-Cookie は付けない。失敗しても応答は同じ。cookie がない・複数なら呼ばない |

### E6a-1 版4 §3 の依頼

- **AU-6 に追加**: 登録した identity について、Kratos admin の passkey が1つ。`passkey_names` のその identity の行の `credential_id` が、Kratos のただ1つの passkey の ID と、正規化 (padding なしの base64url) の後に一致する。その行の名前が入力どおり (postgres の `127.0.0.1:15450` を読む)。
- **AU-6 の隣の回帰試験**: AU-6 で登録した既存の ID と別の名前で、名前入りの authorize を行う。409 `credential_exists` で、保存名は AU-6 の入力のまま変わらない。
- **PK-1 に追加**: BFF の順序が上の手順2・3・4のとおり (名前なしの authorize が flow の作成より先で、options はその後。UP・UV・手続き cookie の検査が名前入りの authorize より先で、Kratos への提出は最後)。UV だけが欠ける提出と UP だけが欠ける提出は、どちらも 400 `uv_required` で、名前入りの authorize と Kratos への提出をしない。手続き cookie がない提出と期限切れの提出は 409 で、同じく両方しない。名前入りの authorize が 403・409・422・503・時間切れなら Kratos に出さない。2つの authorize に JWT と `ory_kratos_session` が付き、名前入りの `credential_id` は `rawId`。名前の入力が先であること (手順1) は SPA 側で、C-62 の実装と受入に従う。
- **試験の fixture**: admin の passkey を settings で作るときは、admin を付ける前 (一般ユーザーの V) か、passkey でログインした session で作る (コードだけの admin は拒否される)。

### 版2から引き継ぐ受入

| ID | 期待 |
|---|---|
| AU-3 | passkey (UV あり) でログイン。lookup を持つ identity でも2段目なしで C-55。real-totp では TOTP の保有者でも同じ (`e2e/tests/real-totp/*.spec.ts`。R-F の FB-6 の runner。default CI 外。行えなければこの unit は完了にしない。実行審査で拒否されたら迂回せず手順書を用意する: D145) |
| A-4 | 登録の経路に `method=passkey`・`profile` を直接送る → BFF が 400。Kratos に届かない |
| Turnstile | bun: token は提出の直前に取り、BFF が `bot_token` に入れる |
| C-55 | 残り3個で帯が出て、4個で出ない |

### 回帰

- R-F の段 (FB-0〜FB-7) と F2a までの全 spec が通り、skip 0。zero-test の phase は失敗扱い。既存の検査を弱めない。上限試験 (AE-6・A-G7) で permit reset を使わない。
- password ログインは real・mock とも 404 のまま。

## Accepted Constraints

版6の確定制約 (F2b に関わるもの。確定文のまま。F は F2a・F2b・F1。F1 の分はこの issue の対象外):

| ID | 範囲 | 確定制約 | 検証 |
|---|---|---|---|
| A-C1 | E5 | §2.5 の純関数だけで認証履歴を評価。第1段なしは判定不能、code と2段目の間隔は900秒以内。BFF・SPA は履歴を評価しない | EA-1、grep、X-P1 |
| A-C2 | E5・F | JWT 認証の assurance・guard は Emumet が JWT の主体と Kratos identity を照合。不一致・判定不能は充足扱いにしない | EA-2、GA-2、callback 試験 |
| A-C4 | F | 通常ログイン・登録はブラウザの既存 session cookie と `refresh` なしで新しい session。本人確認は `refresh=true` | A2a-U、AU-8a〜c |
| A-C5 | F2a・F2b | 世代は新しい Kratos session 作成時だけ発行。2段目・本人確認では発行しない | A2a-U(ix)、世代回帰試験 |
| A-C6 | E5・F | 手続き状態は用途別の暗号化 cookie のみ。手続き表・lease・結果履歴を作らない。更新・削除は§2.1 | 差分、A2a-U(i)(ii) |
| A-C7 | F | 送信時は結果にかかわらず固定長 cookie を再封印。通常の送信表示は3種類、確定した誤りは1種類。C-51 は全員同じ | A2a-U、V3、C51-N |
| A-C8 | E5・F2b | 送信元の判定と記録を lock と同一 transaction で実施。通過の印は permit・Kratos の結果と独立に cookie に保存 | EA-5、A-G7 |
| A-C9 | F | 新しい flow を作って残り660秒以上で送信。permit・発行要求は各1回、結果不明の照会は同一要求で1回まで。成立した場合だけ世代を進める | A2a-U(ii)〜(v)、X-P2' |
| A-C10 | F2a・F2b | 旧 Kratos session の失効はベストエフォート。元の cookie が1つのときだけ呼び、返された Set-Cookie を採用しない | A2a-U(x)、AE-RL |
| A-C11 | F2b・F1 | 全 passkey 経路で BFF が UP・UV を検査。登録 flow に直接 passkey・profile を送らない。settings の追加は SC-2 の E6a 事前判定・名前保存を使用 | AU-4・6、A-4、PK-1 |
| A-C14 | E5・F | 入力中の画面は SPA、成立条件は E5、BFF に途中状態なし。2段目は§2.3 の前提と使用可能な手段が一致するときだけ。本人確認の鮮度は `now < verified_until` | EA-1、RA-0〜6、GA-3 |
| A-C15 | 全部 | SC-6 の保留部分を実装しない。製品の60秒・15通・20通・10分・flow ごと5回・本人確認15分・flow lifespan を変更しない | 差分、境界試験 |
| A-C16 | 全部 | 承認モック外の画面・状態を追加しない。決定3・6、案 C、確定後の UC-0 を反映。判断待ち・必須試験未実施を完了扱いにしない | 照合表、visual、実 TOTP の証跡 |
| A-C17 | 全部 | コード、WebAuthn 応答、Kratos cookie・csrf、内部 secret、手続き cookie、宛先を製品ログへ出さない。試験用一時値に追加の秘匿対策を求めない | FB-5、A2a-U(xii)、差分 |
| A-C18 | F | `bff/logout.ts`・`packages/auth-bun/**`・同意画面は編集しない。共有ファイルの編集順は lead と調整 | PR 差分、依存・マージ順 |
| A-C19 | E5・F2b | 登録済みと途中放棄を案 C で扱う。画面・応答・cookie 長・共通上限を変えない。照会中は DB lock なし。登録済みでは未使用の一致する permit を600秒未満で消費し、同一 transaction でコードなしの C-68 を保存。リンクにトークンなし | EA-9、RD-1・2、C-52 回帰 |
| A-C20 | F | Kratos の csrf cookie と本文 token は BFF が封印して持ち回り、要求時に付与。生の csrf cookie をブラウザへ中継しない | X-P2'、X-A7、A2a-U(xi)、PK-1 |
| A-C21 | E5・F | admin の入場結果は4値、いずれも200。未設定は `setup`、passkey のみのコードログインは `reauth`、使用可能手段なしは `unavailable`。callback は200なら発行 | EA-1(n)、GA-4・9、A2a-U(xii) |
| A-C22 | F | §2.10 の表を正とし、2xx 本文・status・通信失敗で分岐。帯は2種類。本人確認後の再取得は401なら `SessionExpired`、403・503・通信失敗なら C-42。登録の `then` は `passkey`・`done` | A2a-M、B-M、RA-M、AE-R、AU-5・6 |
| A-C23 | F2b | AU-4 の観測用構成だけ計数用 Kratos listener 1つ。UV ありで到達1件、なしで0件。転送と計数以外の障害注入なし | X-A13、FB-7、AU-4 |
| R0-13〜15 | E5・F・M 接点 | `sourceChecked`、要求ごとの permit 判定・表示。hourly 優先、遅い方の解除時刻と分単位切上げを維持 | EA-5、A-G7、AE-6 |
| RF-08・12 | F2a・F2b | 上限試験で permit reset 禁止。既存の検査は弱めず、callback の成功・失敗 fixture を移行。skip 0件 | helper 検査、FB-2・4、回帰試験 |
| RF-13 | F2a・F2b | 通常は `bff`・`hydra` の既存 proxy。AU-4 の観測時だけ計数用 `kratos` を使用 | 構成差分、FB-7、AU-4 |

E6a-1 の確定制約 (F2b に関わる部分):

| ID | 確定制約 | 検証 |
|---|---|---|
| S1-C2 | passkey 追加は options 前・提出前の authorize と保存前 hook の双方で V (確認済み) を要求。admin の setup はこの段では拒否。判定不能を許可しない | SP-1・4・5、PK-1 |
| S1-C3 | 名前は Emumet の `(identity_id, credential_id)` に保存。ID を正規化し、既存 credential は409。名前は trim 後1〜64 Unicode 文字、制御文字不可。一覧は Kratos の現存 credential だけ | SP-2・3・5、AU-6 と既存名の回帰 |
| S1-C5 | 単独 post-relay の設定は変更しない。frontends 用設定との差は指定の settings hook のみ。既存 bind 監査、隔離 runner、Kratos public の非公開を維持する | SP-6・7、compose 差分、`verify_stack` |
| S1-C6 | 変更可能な端末名の入力を先にする。UP・UV と有効な手続き cookie の確認後に名前入り authorize を呼ぶ。両 authorize は JWT と Kratos session 付き。設定への代理は追加だけ。P1〜P4 の応答を維持 | PK-1、B-M、AU-4・6 |
| S1-C10 | F2b は E6a-1 の squash に設定・schema・生成物を同期する | OpenAPI 検証、F2b の既定 E2E |

## Verification

B-0 の実証記録、bun の単体、spago の試験、mock と real の E2E、visual、real-totp の AU-3、R-F の全 phase を含む既定モードの E2E を実行する。skip は0件、zero-test は合格扱いにしない。`git diff --check`。実行していない検査は未確認と明記する。

## Related Links

- [Emumet E5 #151](https://github.com/ShuttlePub/Emumet/issues/151) / PR #153 — merge済み
- [Frontends F2a #74](https://github.com/ShuttlePub/shuttlepub-frontends/issues/74) / PR #75 — merge済み
- [Emumet #155](https://github.com/ShuttlePub/Emumet/issues/155) / PR #156 (`strong_satisfied` の削除) — merge済み
- [Emumet E6a-1 #159](https://github.com/ShuttlePub/Emumet/issues/159) / PR #160 — merge済み

## Knowledge Maintenance

- Intent placement: 既存の auth-flow decision。new node なし。
- ADR / diagram: none。
- Docs: 計画に明示された文書の変更はなし。配線の都合で必要になった場合は PR に記録する。
- Closeout writeback: この packet では要求しない。

## Guide Reachability (G645)

no new role-facing surface.

## Base Branch Policy

Policy: `direct-main`
Expected PR base branch: `main`
