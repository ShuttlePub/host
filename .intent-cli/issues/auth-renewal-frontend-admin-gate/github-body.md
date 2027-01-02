## Goal

`ShuttlePub/shuttlepub-frontends` の `apps/emumet-web` で、フローC単位A・段F1 の単位Aの分 (F1-A) を実装します。`/admin` の入場の判定 (SSR と SPA) と、本人確認 C-42〜C-45 の部品と BFF が対象です。認証の判定は Emumet に委ね、BFF と SPA は判定を持ちません。

## Why This Slice Exists Now

単位Aの依存順は 段P→E4→E3→E5→F2a→E6a→F2b→F1 です。F2b (shuttlepub-frontends PR #77) がマージ済みなので、次は F1 です。F1 は F1-A (単位Aの分) と F1-S (単位Sの分) の2つの PR に分けます (lead 了承 S2-L2)。単位S 第2部の順は F2b → F1-A → F1-S → F3a です。

## Current Observed State

- frontends の `origin/main` は `0fe5b6c84220ed57478ab8014a2b7cb0a99c8748` (F2b #77)。`e2e/emumet-revision` は `7dd4bea5a016e4c1e6b94b62349e7c09eaccad13` です。
- `bff/auth-reauth.ts`、`src/App/View/Reauth.purs`、`e2e/tests/admin-gate.spec.ts` はまだありません。
- `GET /auth/assurance` は F2b で実装済みです (`bff/assurance.ts`。`admin_entry`・`verified_until`・`reauth_methods`・`second_step_methods`・`second_step_pending`・`recovery_codes_left` を返す)。mock (`bff/emumet/auth-mock.ts`) の応答は `admin_entry: null` で固定です。
- `bff/admin-ssr.ts` の `ADMIN_SSR_UPSTREAM_TIMEOUT_MS` は 3,000 です。
- `e2e/run.sh` の flows は spec 名を明示して選んでいます。実 TOTP は `--phase totp` です。
- Emumet 側では、E6a-2a (PR #171) と E6a-2b (PR #174) がマージ済みです。E6a-2a は E5 の `admin_entry` の順序を変えています (下の「Accepted Baseline」)。
- 計画版6の調査基準は frontends `6e5dd34`、Emumet `8a3e4dd` です。実装開始時の main SHA を PR に記録し、計画との差があれば親に報告してください。

## Accepted Baseline You May Assume

- 正本: フローC単位A 詳細計画版6 (run `run-01many999vhc0kshfb14bv6wjw` message `#1152.1`、thread `lane-thread-run-01many2mr10w8dnjvy00nk4t2b`)。確定制約: run `run-01map6kcws1d9hz2xvjrnhng6f` message `#92.6` の4節。承認: run `run-01map8vkaz1azb1tfvv70r260a` (`#58.4`)。
- 版6が「版2のまま」とする箇所: run `run-01mandsewyawp88yss2t94paxn` message `#317.1` (thread `lane-thread-run-01mah87pmf3157z71qg4ee28mv`)。版6と違う箇所は版6が正です。版2の手続きの表・lease・結果の履歴・FB-8 と、版2 §2.6 の本人確認の遷移表は使いません (遷移表は版6 §2.10 だけ)。
- F1-A と F1-S の境界: 単位S 第2部の詳細計画版8 (run `run-01mba357mez7yhwqzkmdxw13j2`、`out-v1-sha256:faf3f8b815474b2b75c59f2373dadba096a8e6acdb8e9f4cbd6786ea54a8ec20`)。確定制約 S2-C*: run `run-01mbaf2wt2mhwzymvweqeerv8j` (`out-v1-sha256:9181c9abc9a9e25e0b37be5e17b8461ffbd83c66323a9fb1c801faac7adcfed5`)。
- ユーザー決定の記録: host `intents/shuttlepub/decisions/2026-12-19-emumet-key-admin-auth-flow.md` (D125・D133・D143・D144・D145、改訂1〜6)。
- Emumet 側は実装済みです: E5 の `/api/v1/auth/assurance` と `/auth/login-assurance`、E4 の認証メール (`reauth` の件名は「本人確認のコード」)。
- E5 の `admin_entry` は4値で、どれも200です (503は判定不能だけ)。版8 §3.4 (E6a-2a) で順序が次に変わっています: (1) passkey も2段目の設定もない→`setup` (strong・許可記録に関係なく)。(2) strong か初回登録の記録 (R_adm)→`enter`。(3) 本人確認の手段がある→`reauth`。(4) ほか→`unavailable`。
- F2a・F2b の手続き cookie、コードの送信と提出、passkey と UV の BFF (`bff/auth-proc-cookie.ts`・`auth-code.ts`・`auth-passkey.ts`、`webauthn-uv`) は実装済みです。
- 承認モックは v12 です。

## Target Repo / Path / Part

Repository: `ShuttlePub/shuttlepub-frontends`

- Target paths: `apps/emumet-web/index.ts`, `apps/emumet-web/bff/`, `apps/emumet-web/src/`, `apps/emumet-web/e2e/`, `apps/ui-catalog/visual/screens/`

Target part: 単位Aの段F1-A (`/admin` の入場の SSR・SPA、本人確認 C-42〜C-45 の部品と BFF、2.10 の本人確認・E の行)。

## In Scope

### 変更ファイル (版6 §3 の F1)

- 新設: `bff/auth-reauth.ts`、`View/Reauth.purs`、e2e の `tests/admin-gate.spec.ts`
- 変更: `bff/admin-ssr.ts` とその試験、`App/Admin/Types.purs`、`Client/Admin.purs`、`View/Admin.purs`、`src/Server.purs`、`index.ts`、ui-catalog、`admin-not-found.spec.ts`
- 実 TOTP: `e2e/tests/real-totp/*.spec.ts`
- 編集しない: `bff/logout.ts`、`packages/auth-bun/**`、同意の画面。共有するファイルを編集する順序は lead が決める。

### API (版6 §2.7。POST は `csrfCheck`)

| 経路 | 入力→出力 |
|---|---|
| `GET /auth/assurance` (F2b・F1。実装済み) | 200 `{admin_entry, verified_until, reauth_methods, second_step_methods, second_step_pending, recovery_codes_left}`、401 (app session なし)、403 (E5 の403)、503 |
| `POST /auth/reauth/{code,code/resend,code/verify,second-step}` | アドレスは session から、flow は `refresh=true`。verify→200 `{next: "done"\|"second_step", second_step_methods?, recovery_codes_left?}` (成功の後の `second_step_pending`。E5 が503なら `done` で SPA が取り直す)、400、503 |
| passkey: `POST /auth/reauth/passkey/options`・`/auth/reauth/passkey` | 版6 §2.11。flow ID はブラウザに返さない |

### 手続きの cookie・送信・提出 (版6 §2.1〜2.3。本人確認の分)

- 名前: コードは `emumet_auth_reauth`、passkey は `emumet_auth_pk_reauth`。新しく始めると上書き。
- 属性・封印: `Path=/auth; HttpOnly; SameSite=Lax`、https では `Secure`、`Max-Age=3600`。`@shuttlepub/auth-bun` の `sealCookie`・`unsealCookie` (AES-GCM、`COOKIE_SECRET_BASE64`) を import し、auth-bun は変えない。
- 中身: `v`、`purpose`、`rcpt` (正規化アドレスの SHA-256)、`idn` (reauth だけ identity id)、`gen` (0 は成立した flow なし)、`flowId`・`flowExpiresAt`、`csrfCookie`・`csrfToken`、`sourceChecked`、`issuedAt` (`then` は登録だけ)。封印前に固定長 (例 1,536 bytes) へ詰める。
- 送信 (初回・再送) は結果にかかわらず書き直す。中身を変えるのは (a) 初回 (gen 0)、(c) 送信の成立 (gen+1、新しい flow と csrf)。提出の成功で消す。誤り (400) で Kratos の csrf の値が変われば csrf の2項目だけ書き直す。((b) の送信元の判定は登録だけ)
- 手続きなし: cookie がない、封印が解けない、同名が複数、用途・`rcpt`・`idn` が合わない。
- Kratos の csrf cookie はブラウザへ渡さない。BFF が flow を作った応答から cookie と `csrf_token` を取って封印し、Cookie ヘッダと本文に付ける。
- 送信 (版6 §2.2): (1) `csrfCheck`、アドレスの正規化。再送で「手続きなし」なら何も呼ばず 200 `{restart: true}`。((2) の送信元の判定は登録だけ) (3) permit (E4) を1回 (再試行しない)。許可でなければ Kratos を呼ばない。(4) 新しい flow F' を作り (5秒)、csrf cookie と `csrf_token` を取る。`expires_at − 今 < 600 + 60` 秒なら送らず不成立。(5) F' に送信する (csrf と BFF が組み立てた `transient_payload.permit_id`。5秒)。`sent_email` なら成立、確定した失敗なら不成立。時間切れ・5xx・切断なら同じ要求で F' を1回照会し、`sent_email` なら成立、ほかは不成立。(6) cookie を書き直す。応答は permit の結果だけで決める: 許可・`limit` なし・503・時間切れ→`{state: "sent"}`、interval→`{state: "wait", after_secs}`、hourly→`{state: "limited", retry_at}`。
- Kratos は作成・送信・照会の各1回まで。最悪約28秒なので、コードの経路だけ Bun の要求の上限を30秒にする。
- 提出 (版6 §2.3): 「手続きなし」・gen 0・宛先が `rcpt` と違う→Kratos を呼ばず400。ほかは cookie の flow に、Cookie に `csrfCookie` とブラウザの session cookie、本文に `csrf_token` を付けて出す。成功→cookie を消す。確定した失敗 (誤り、5回超、flow の期限切れ、hook の拒否)→400。時間切れ・5xx・切断→503 (結果不明。取り直せば確認済み)。
- 2段目 `/auth/reauth/second-step` `{method, code}` (状態を持たない): `/api/v1/auth/assurance` の `second_step_pending` が真で、`method ∈ second_step_methods` のときだけ送る。偽なら Kratos に送らず409、E5 の503は503。真なら同じ要求で flow を作り (csrf はその応答から) すぐ提出する。`refresh=true&aal=aal2`、ブラウザの session cookie を付ける。成功200 `{next}`、誤り400、時間切れ503。
- 本人確認は `refresh=true`。世代は新しい Kratos session を作ったときだけ発行し、2段目と本人確認では発行しない (版6 §2.8)。
- passkey (版6 §2.11): BFF が flow を作り (`refresh=true` で session cookie あり)、csrf・flow id・期限を `emumet_auth_pk_reauth` に封印して options だけを返す。提出は UP・UV がなければ400 `uv_required`。cookie の flow に Cookie (csrf と session cookie) と本文の `csrf_token` を付けて出し、結果にかかわらず cookie を消す。cookie がない・期限切れは409。

### E5 の値 (版6 §2.5。判定は Emumet だけ)

| 結果 | 定義 |
|---|---|
| `second_step_methods` | 使える手段 (totp があれば `totp`、未使用の lookup があれば `lookup_secret`) |
| `second_step_pending` | r_n が code、R-a が真、使える手段が1以上、`now − r_n ≤ 900 秒` |
| `verified_until` | 満たせば `authenticated_at + 窓`、ほかは null。admin は R-s。一般は R-a が真なら R-s、偽なら `{passkey}` か `{code}` |
| `reauth_methods` | passkey があれば `passkey`、使える2段目があれば `code_second_step`、一般で R-a が偽なら `code`。空もある |
| `recovery_codes_left` | lookup があれば未使用数、なければ null |

/admin の入場は `admin_entry = enter`、重要な操作は `now < verified_until`。BFF と SPA は認証の履歴を評価しない。

### 本人確認 (版6 §2.9)

E5 は成立条件 (`admin_entry`・`verified_until`・`second_step_pending`) だけを返す。入力中の画面 (C-42〜C-45) は SPA が持ち、BFF は途中の状態を持たない。遷移は下の表に従う。

- **開く**: 呼び出し元が持つ assurance の結果 (/admin では入場の判定。SSR の初期状態を含む) で C-42 を描く。
- **✕**: 最優先で、どこでも中断して呼び出し元へ戻る (assurance で画面を選ばない)。
- **応答の採否**: 要求を出したときの `reauthSeq` が今と同じ応答だけを使う。`reauthSeq` は開く・✕・遷移で進める。
- **成功の後** (コードの `done`、2段目の200、passkey の200): `/auth/assurance` を取り直し、呼び出し元の条件 (/admin では `admin_entry`、重要な操作では `now < verified_until`) で決める (R1〜R5)。
- **取り直しが失敗したら C-42 へ戻す**。成功でコードと flow を使い終え、留まっても操作がないため。裏で済んでいれば ✕ の後に呼び出し元が自分の条件で通す。
- **✕ の後の /admin**: 入場を判定し直す。C-43 の成功の後に C-44・C-45 で ✕ すると、連なりは `{code}`、`admin_entry = reauth` で、/admin は C-42 になる。

### SPA の遷移 (版6 §2.10 の本人確認・E の行)

SPA は「2xx の本文」「status」「`NetworkError`」だけで分け、BFF の4xx・5xx の本文に意味を持たせない。時間切れは503か `NetworkError` になる。帯は `View/Login.purs` の `errorBanner` を使い、「再」=「もう一度お試しください」と「時」=「一時的に利用できません。しばらくしてからやり直してください」の2つだけ。提出の400は帯でなく誤りの表示 (1種類)。

| # | 要求 (画面) | 応答 | 次の画面 | 帯 |
|---|---|---|---|---|
| S1 | 初回の送信 (本人確認 C-42) | 200 `{state}` (`sent`・`wait`・`limited` のどれでも) | C-43。表示は「送った後」60秒・「再送 m:ss」・「再送 制限中」と時刻 (回数は出さない) | なし |
| S2 | 初回の送信 | 2xx 以外・`NetworkError` | 入口のまま (入力を残す) | 再 |
| S3 | 再送 (C-43) | 200 `{state}` | 同じ画面 (表示だけ更新) | なし |
| S4 | 再送 | 200 `{restart: true}` | 入口 (C-42) | 再 |
| S5 | 再送 | 2xx 以外・`NetworkError` | 同じ画面 (入力を残す) | 再 |
| V1 | コードの提出 (C-43) | 400 (誤り・期限切れ・gen 0・6回目) | 同じ画面 (入力を残す) | なし (誤りの表示) |
| V2 | コードの提出 | 503・ほかの2xx以外・`NetworkError` | 同じ画面 (入力を残す) | 再 |
| V5 | 本人確認の提出 | 200 `second_step`／`done` | C-44 (lookup だけなら C-45)／取り直し (R) | なし |
| T2 | 本人確認の2段目 (C-44・C-45) | 200 | 取り直し (R) | なし |
| T3 | 2段目 | 400 | 同じ画面 | なし (誤りの表示) |
| T4 | 2段目 | 409 (前提が偽) | C-42 | 再 |
| T5 | 2段目 | 503・ほかの2xx以外・`NetworkError` | 同じ画面 | 再 |
| P1 | passkey の options (本人確認 C-42) | 200 | WebAuthn を始める | なし |
| P2 | passkey の options・提出 | 2xx 以外 (400 `uv_required`、cookie がない409を含む)・`NetworkError` | 同じ画面 (options からやり直す) | 再 |
| P3 | WebAuthn の取消・失敗 (ブラウザ) | — | 同じ画面 | なし |
| P4 | passkey の提出 | 200 | 取り直し (R) | なし |
| R1 | 取り直し (本人確認の成功の後の `GET /auth/assurance`) | 200 で、呼び出し元の条件を満たす | 呼び出し元の操作へ | なし |
| R2 | 同上 | 200 で満たさず、`second_step_pending` が真 | C-44 (lookup だけなら C-45) | なし |
| R3 | 同上 | 200 で満たさず、`second_step_pending` が偽 | C-42 | 再 |
| R4 | 同上 | 401 | 既存の `SessionExpired` (ログインへ) | — |
| R5 | 同上 | 403・`NetworkError`／503 | C-42 | 再／時 |
| E1 | /admin の入場 (SSR・SPA の `GET /auth/assurance`) | 200 `admin_entry` | `enter`→管理画面、`setup`→C-40、`reauth`→C-42、`unavailable`→404 | なし |
| E2 | 同上 | 401・403・503・時間切れ・`NetworkError` | 404 (fail closed。CC-4) | — |

注:
- **2段目への遷移**: この単位では V5 の `second_step` と R2 だけで、どちらも E5 の `second_step_pending` が真のとき。
- **/admin からの本人確認**: /admin が呼び出し元のときは、R1・R3 の代わりに、取り直した `admin_entry` を E1 で扱う (`unavailable` なら404)。R2 は先に適用する。
- **リカバリーコードだけの人**: 本人確認は C-45 から始める。「認証アプリのコードを使う」は TOTP があるときだけ出す。
- **残数**: 直前の応答の `recovery_codes_left`。3個以下で注意文 (ボタンなし)。
- **C-42 の手段**: `reauth_methods` と `second_step_methods` で出し分ける。

### /admin の入場 (版6 §2.12、版2 §2.9)

- **4状態**は E1・E2 のとおり。SSR の初期状態に `entry`・`reauthMethods`・`secondStepMethods` を入れる。
- **SSR** (`bff/admin-ssr.ts`): viewer (ADMIN か) → admin なら `GET /auth/assurance` → `enter` のときだけ管理データ、の直列3回。管理範囲の `no-store` と、admin でない人・実在しない管理画面の404は今のまま。`ADMIN_SSR_UPSTREAM_TIMEOUT_MS` を2,500にする (HT-4)。`reauth` は C-42 (200、`no-store`)。
- **SPA** (`Client/Admin.purs`): 管理者の `ViewerLoaded`、管理画面への遷移 (`UrlChanged`)、本人確認の ✕・成功で入場を判定し直し、データ・通知は `Entered` の後に取る (今は viewer の取得後・遷移で取り始める)。`Unknown` の間は何も描かない。
- **`entrySeq`**:
  - 進めるとき: 入場の判定の開始、ログアウト・`SessionExpired`・`SessionFailed`、本人確認の ✕ と成功。
  - 管理データ (gate、protections、webhook、failures、通知とその続き、`RefreshAdmin`) の応答は、開始時の `entrySeq` が今と同じで、かつ `Entered` のときだけ取り込む。
- **判定し直す間**:
  - 今のデータは残し、新しい要求は始めない。
  - 結果が `Entered` なら取り直す。それ以外なら管理データ・警告帯・通知・ベルを消す (`resetAdmin`)。
  - ベルは入場の前に取らない。`ViewerUnavailable` の後も、`Entered` のときだけ取る。
- `isAdmin` は役割のヒント (「管理」の導線) のままにする。既存の管理 API に guard は足さない。

### 画面 (承認モック v12 と決定)

| 画面 | 要点 |
|---|---|
| C-40 | `admin_entry = setup` で出すだけ。C-40 の操作は F1-S |
| C-41 | F0 (済)。SSR と SPA の両方で404を保つ |
| C-42 | `reauth_methods` の手段だけ。目的の行は呼び出し元が渡す (/admin は「管理画面」)。✕ は呼び出し元へ |
| C-43 | 「次へ」→C-44 (TOTP あり)・C-45 (lookup だけ)、2段目なしは「確認」。再送の3状態 |
| C-44 | 「リカバリーコードを使う」→C-45 |
| C-45 | 残数と、3個以下なら注意文 (ボタンなし)。「認証アプリのコードを使う」は TOTP があるときだけ |

- **ユーザー決定**: C-42 のボタンは「メール + 認証アプリ」「メール + リカバリーコード」。ボタンと選択肢の「メールのコード」は、すべて「メール」に統一する。コードそのものを指す説明 (「届いた 6 桁」など) は変えない (決定の改訂6)。
- 照合表を PR に載せ、「判断待ち」が残れば完了にしない (CC-14)。

### mock と visual (版6 §2.14、版2 §2.10)

- mock の BFF (`bff/emumet/auth-mock.ts`): 版6 §2.7 と同じ経路で固定の6桁を受ける。`/__mock/auth/scenario` で2段目の要否 (TOTP・lookup だけ)、送信の状態、残数、`admin_entry` を切り替える。提出の結果は `ok`・`invalid`・`retry`。
- ui-catalog: `emumet-admin-gate` の単位Aの分に C-42、C-43 (2状態)、C-44、C-45 (残り2)。

## F1-A と F1-S の境界 (版8 §1・§2・§5.3)

| | 持つもの |
|---|---|
| F1-A (この issue) | 単位A 版6の F1: `/admin` の入場 (SSR・SPA。`setup` で C-40 を出すだけまで)、本人確認 C-42〜C-45 の部品と BFF (`/auth/reauth/*`。passkey の2経路を含む) |
| F1-S (別の unit。F1-A と E6a-2b の後) | `bff/auth-settings.ts` (2段目の削除の経路を含む)、C-40 の操作、C-46・C-47、C-75、C-76、C-55→C-76、C-40 の15分超過の自動ログアウト、`e2e/emumet-revision` の E6a-2b への更新と openapi・lock・生成 TS、E2E `admin-gate-setup.spec.ts` |

- **GA-3 (版2 §6.4、版6で残した試験) は F1-A では扱わず、F1-S の時点で確かめる。F1-S の起票でその受入に入れる。** GA-3 は C-55 の「🛡 再発行」から C-76 へ進む試験で、C-76 と C-55→C-76 は F1-S が持ち、版8は統合の受入 IT-2 を F1-S の時点で確かめる。落とすのではなく移す。F1-A の受入は、C-42 の部品と15分の判定 (RA-0〜6 など) です。
- GA-1 (未設定の admin が C-40 から登録する) は F1-S です。
- 版8 §5.3 の回帰では、F1-S が F1-A の E2E を E6a-2b の revision でも流します。版8 §11.3: 「**A の F1 の fixture**: E6a-2b の後、admin のコードだけの session では lookup を付けられず、TOTP も W 内の初回だけ。A の fixture（GA-9、AU-8c など）は「一般で資格情報を作ってから admin にする」順にし、F1-S の回帰で見る（一般のときの R は入場に使わない: SS-3）。」

## Out Of Scope

- 上の表の F1-S の分、F3a (設定のセキュリティ欄 C-70〜C-79、passkey の削除)、F3b・F4。
- Emumet 側の変更 (E5・E6a・メール・Kratos の設定)。
- recovery、外部アカウント、SC-6、Kratos の版上げ。
- 旧 FB-8 の機構、手続きの BFF 側の状態、複数台の排他、結果不明時の復旧の保証。
- 認証アプリの変更、最終使用日、通知・メール変更、登録 probe の修正。
- 受け入れ済みで対処しないもの: 版6 §2.4 の挙動、UC-1〜3。

## Standalone Child Issue Contract

`apps/emumet-web` に、`/admin` の入場の判定 (SSR と SPA。`enter`・`setup`・`reauth`・`unavailable` と fail closed の404) と、本人確認 C-42〜C-45 (passkey、メールのコードと2段目) の部品と BFF を実装し、下の受入と制約を満たす PR を `main` に出す。単位S の分 (F1-S。C-40 の操作、C-46・C-47・C-75・C-76、C-55→C-76)、F3a、Emumet の変更は含めない。

## Acceptance Criteria

### 版6 §6.4 (F1。単位Aの分)

| ID | 入力 | 期待 |
|---|---|---|
| GA-2・2d | `/admin`・`/admin/registration`・`/admin/webhook`、`admin-not-found.spec.ts:117-136` | 未ログイン・admin でない人は404 (F0 の回帰を含む)。正の対照は入場済みの fixture、C-42 は別の対照 |
| GA-4 | passkey だけの admin がコードで入り、`/admin/registration` | C-42 (手段は passkey だけ) →UV ありで本人確認→入場して200 |
| GA-5 | ログアウトして `/admin/registration`、入り直して同じ URL | 404→2段階認証を満たして入り直すと入場して200 |
| HT-4 | `bff/admin-ssr-http.test.ts:210-212` | SSR は viewer→assurance→管理データ (`Entered` のときだけ) の直列3回。検査を `2 ×` から `3 × ADMIN_SSR_UPSTREAM_TIMEOUT_MS + 1,000 < 10,000` (2,500 ms) に直す |
| GA-8 | 遅れた応答 (assurance・管理データ・通知) を、ログアウト・遷移・再入場の後に返す | 取り込まない |
| GA-9 | admin が TOTP あり、リカバリーコードだけ、passkey と TOTP、passkey だけ (コードで入った)、未設定、使い切り passkey なし | ボタンは2つの methods のとおり。passkey だけ→`reauth`、C-42 は passkey。未設定→`setup` で C-40、callback は app session を発行する。使い切り→最後のリカバリーコードの直後 (`{code, lookup}`) は `enter`。その後コードだけで本人確認した (`{code}`) なら404 |
| AU-8c | 初期状態: リカバリーコードだけの admin が、コード＋リカバリーコードで入場済み→本人確認で C-43 に成功→C-45 で ✕ (`{code}`、`reauth`。コードは2個以上残す) | `/admin/registration` は C-42→C-43 (件名「本人確認のコード」) →C-45 (残数と注意文) →200 |
| RA-M | bun と spago。本人確認・/admin の行 | 2.10 の S1〜S5・V1・V2・V5・T2〜T5・P1〜P4 (本人確認)、R1〜R5、E1・E2 と注が、表のとおりになる。R は200 (満たす・pending の真偽)・401・403・503・`NetworkError` をすべて試す |
| RA-0〜6 | spago と E2E | RA-0: C-42 で送る→C-43。誤りの後も C-43。RA-1: C-42・C-43 で ✕→呼び出し元。`admin_entry`・`verified_until` は変わらない。RA-2: R-a が偽の一般ユーザーが C-43 で成功→`verified_until` が進む。RA-3: C-43 で成功→C-44 で ✕→/admin は C-42。RA-4: 第2段だけを送る→409。Kratos には届かない。RA-5: リカバリーコードだけの admin: C-43→C-45→`enter`。RA-6: ✕ の後に届いた応答は使わない。別のタブでやり直した後の先のタブの第2段は EA-1 (l) のとおり |

EA-1 (l) (版6 §6.1): code T0→totp T0+900 は `{code, 2 段目}`。T0+901 は満たさない (pending は偽)。

### 版2から引き継ぐ受入 (版6 §6 の「版2のまま使う試験」)

| ID | 入力 | 期待 |
|---|---|---|
| GA-6 | `reauth` の admin が `/admin/registration`・`/admin/webhook` に直接行く | SSR は C-42。初期状態に管理データがない。管理 API (`/api/v1/admin/*`) への要求が0 |
| GA-7 | `reauth` の admin がホームから「管理」で画面内遷移する。hydration の後に viewer を取り直す | C-42 のまま。管理 API への要求が0。本人確認の後に管理画面とデータが出る |
| 実 TOTP | C-44 (D145。R-F の FB-6 の runner。`--phase totp`) | 本人確認の TOTP で `verified_until` が進む。行えなければこの unit は完了にしない。実行審査で拒否されたら迂回せず手順書を用意する (D145) |

GA-3 は上の「F1-A と F1-S の境界」のとおり F1-S に移します。

### 回帰

- R-F の段と F2b までの全 spec が通り、skip 0。既存の検査を弱めない。上限試験で permit reset を使わない。

## Accepted Constraints

版6の確定制約 (F1 に関わるもの。確定文のまま。F は F2a・F2b・F1):

| ID | 範囲 | 確定制約 | 検証 |
|---|---|---|---|
| A-C1 | E5 | §2.5 の純関数だけで認証履歴を評価。第1段なしは判定不能、code と2段目の間隔は900秒以内。BFF・SPA は履歴を評価しない | EA-1、grep、X-P1 |
| A-C2 | E5・F | JWT 認証の assurance・guard は Emumet が JWT の主体と Kratos identity を照合。不一致・判定不能は充足扱いにしない | EA-2、GA-2、callback 試験 |
| A-C4 | F | 通常ログイン・登録はブラウザの既存 session cookie と `refresh` なしで新しい session。本人確認は `refresh=true` | A2a-U、AU-8a〜c |
| A-C5 | F2a・F2b | 世代は新しい Kratos session 作成時だけ発行。2段目・本人確認では発行しない | A2a-U(ix)、世代回帰試験 |
| A-C6 | E5・F | 手続き状態は用途別の暗号化 cookie のみ。手続き表・lease・結果履歴を作らない。更新・削除は§2.1 | 差分、A2a-U(i)(ii) |
| A-C7 | F | 送信時は結果にかかわらず固定長 cookie を再封印。通常の送信表示は3種類、確定した誤りは1種類。C-51 は全員同じ | A2a-U、V3、C51-N |
| A-C9 | F | 新しい flow を作って残り660秒以上で送信。permit・発行要求は各1回、結果不明の照会は同一要求で1回まで。成立した場合だけ世代を進める | A2a-U(ii)〜(v)、X-P2' |
| A-C11 | F2b・F1 | 全 passkey 経路で BFF が UP・UV を検査。登録 flow に直接 passkey・profile を送らない。settings の追加は SC-2 の E6a 事前判定・名前保存を使用 | AU-4・6、A-4、PK-1 |
| A-C13 | F1 | SSR・SPA は入場確認後だけ管理データを取得・描画。通知・ベルも同様。`entrySeq` が一致する応答だけ採用し、再判定中は新規取得を止める | GA-2・4〜9、HT-4、SSR 試験 |
| A-C14 | E5・F | 入力中の画面は SPA、成立条件は E5、BFF に途中状態なし。2段目は§2.3 の前提と使用可能な手段が一致するときだけ。本人確認の鮮度は `now < verified_until` | EA-1、RA-0〜6、GA-3 |
| A-C15 | 全部 | SC-6 の保留部分を実装しない。製品の60秒・15通・20通・10分・flow ごと5回・本人確認15分・flow lifespan を変更しない | 差分、境界試験 |
| A-C16 | 全部 | 承認モック外の画面・状態を追加しない。決定3・6、案 C、確定後の UC-0 を反映。判断待ち・必須試験未実施を完了扱いにしない | 照合表、visual、実 TOTP の証跡 |
| A-C17 | 全部 | コード、WebAuthn 応答、Kratos cookie・csrf、内部 secret、手続き cookie、宛先を製品ログへ出さない。試験用一時値に追加の秘匿対策を求めない | FB-5、A2a-U(xii)、差分 |
| A-C18 | F | `bff/logout.ts`・`packages/auth-bun/**`・同意画面は編集しない。共有ファイルの編集順は lead と調整 | PR 差分、依存・マージ順 |
| A-C20 | F | Kratos の csrf cookie と本文 token は BFF が封印して持ち回り、要求時に付与。生の csrf cookie をブラウザへ中継しない | X-P2'、X-A7、A2a-U(xi)、PK-1 |
| A-C21 | E5・F | admin の入場結果は4値、いずれも200。未設定は `setup`、passkey のみのコードログインは `reauth`、使用可能手段なしは `unavailable`。callback は200なら発行 | EA-1(n)、GA-4・9、A2a-U(xii) |
| A-C22 | F | §2.10 の表を正とし、2xx 本文・status・通信失敗で分岐。帯は2種類。本人確認後の再取得は401なら `SessionExpired`、403・503・通信失敗なら C-42。登録の `then` は `passkey`・`done` | A2a-M、B-M、RA-M、AE-R、AU-5・6 |
| R0-02・08 | E5・F・E4 接点 | C-68 の permit 消費例外を追加。コードの寿命・C-52 は維持。A-G8 は送信前の660秒検査 | EA-9、A2a-U(v) |
| R0-10〜12 | A | 直列化・集約・復旧保証を撤回。順次操作の4区分、成立時のみ flow 更新、成功時削除を維持 | A2a-U、AE-R |
| R0-13〜15 | E5・F・M 接点 | `sourceChecked`、要求ごとの permit 判定・表示。hourly 優先、遅い方の解除時刻と分単位切上げを維持 | EA-5、A-G7、AE-6 |

骨格の CC-*・SC-* と、R0・R-F の変更対象外の確定制約は引き続き適用します。A-C14 の検証の GA-3 は F1-S で確かめます。

版8の確定制約 (F1-A に関わるもの。確定文のまま):

| ID | 適用範囲 | 確定制約 |
|---|---|---|
| S2-C9 | 試験・CI | §6.1の分担を維持し、規則・境界・組合せは下位層。追加E2Eは固有の保証に限定し個別選択可能にする。固定待ち・共有DBのTRUNCATEを追加しない。追加所要とpushから全check完了までを実測し、20分超過はlead経由でCI laneへ申し送る。workflowはCI laneの計画まで変更しない。必須受入を削らない |
| S2-C10 | frontends試験 | 製品のメール間隔・上限・期限を維持。試験で間隔を外す場合は許可された`permitReset`だけ。AE-6には追加しない。隔離runnerは製品の待ちに従い、Docker socket・Keto・Kratos publicを追加しない |
| S2-C15 | 範囲・依存・文書 | Emumetは2a→2b、frontendsはF2b→F1-A→F1-S→F3a。C-65の追加はF3aでC-72へ。認証アプリの変更、最終使用日、通知・メール変更、登録probe修正を先取りしない。F3bとの完了境界、IT-3・5、§3.8と§12の記録を維持 |

(S2-C9 の §6.1 は版8 の第2部の E2E の分担です。)

## Verification

- `bun test`、`spago build` と `spago test`、ui-catalog の visual。
- `bash e2e/run.sh` (既定)。実 TOTP は `--phase totp` (default CI 外)。
- `git diff --check`。skip は0件、zero-test は合格扱いにしない。実行していない検査は未確認と明記する。
- PR 本文に、追加した E2E の所要の実測、push から全 check 完了までの時間、画面とモックの照合表、計画との差分を記録する。

## Related Links

- 単位Aの計画: thread `lane-thread-run-01many2mr10w8dnjvy00nk4t2b`
- 決定: https://github.com/ShuttlePub/host/blob/main/intents/shuttlepub/decisions/2026-12-19-emumet-key-admin-auth-flow.md
- F2b: https://github.com/ShuttlePub/shuttlepub-frontends/issues/76 / PR https://github.com/ShuttlePub/shuttlepub-frontends/pull/77
- E5: https://github.com/ShuttlePub/Emumet/issues/151 / PR https://github.com/ShuttlePub/Emumet/pull/153
- E6a-2a: https://github.com/ShuttlePub/Emumet/pull/171、E6a-2b: https://github.com/ShuttlePub/Emumet/pull/174

## Knowledge Maintenance

- Intent placement: フローC単位Aの BFF/SPA の F1-A。製品の認証決定は変更しない。
- ADR candidate: none
- Diagram candidate: none
- Docs update: none (計画に明示された文書の変更はない)
- Closeout writeback expected: no

## Guide Reachability (G645)

利用者向けの guide surface は追加しない (`no_role_facing_surface: true`)。

## Base Branch Policy

Policy: `direct-main`
Expected PR base branch: `main`

Open all child PRs against `main` directly.
