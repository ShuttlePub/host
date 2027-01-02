## Goal

フロー C 単位 S 第 2 部の E6a-2b（2 段目の側）を、確定計画（版 5 ＋ 版 7 の差分）と確定制約 S2-C* に従って実装する。認証アプリ（TOTP）の登録、リカバリーコードの作成と確定、一般ユーザーの 2 段目の削除の、事前判定・hook・経路を含む。

## Why This Slice Exists Now

E6a-2a（unit `auth-settings-passkey-delete`、ShuttlePub/Emumet#168）で作る規則・初回登録の記録 R・保存後 hook の上に、2 段目の側を足す。frontends の F1-S の前提になる。起票の許可はユーザー回答 question-10ede69fbd64165030d112fb8f3aa0df-0（E6a-2a と同時に起票し、実装は S0b が合格してから始める）。

## Current Observed State

本文の「計画」は、フロー C 単位 S 第 2 部 詳細計画の版 5（run-01mba357mez7yhwqzkmdxw13j2 #705.0）に、版 7 の差分（同じ run の #736.1）を当てたものを指す。§ の番号は計画の節番号、D1〜D13 は版 7 の変更の番号。「原文」と書いた節は、計画または審査の文をそのまま写した（表は、この単位に関係する行だけを残した）。版 7 で変わった文は、版 7 の文に置き換えた。

**注記（再発行の前提は S0b で確認済み。host `d4521fa`・`ad4b7ce`・`0a719f4`）**: リカバリーコードが登録済みの settings の flow には `lookup_secret_regenerate` の node がないが、reveal せずに regenerate を送ると Kratos v1.3.1 は受け付け、確定で新しい 12 個に入れ替わる。確定の前は前の世代のまま。確定すると session は aal2 になり、そのままでは `?aal=aal2` が 400 になるので、SS-6b (2) はコードでログインし直してから本人確認する。S0b で確かめたのは Kratos の動きで、確定の後の Emumet の判定は SS-4b・SS-6b で確かめる。

計画が Emumet `1fb0a2e` を読んで確かめた事実（計画 §0.1 の原文。この単位に関係する行）。E6a-2a のマージの後は、K2・K4 は変わっている。

| # | 事実（場所） | 影響 |
|---|---|---|
| K2 | `permit_record(identity_id)` は session を受けず、本番も試験用の `AppModule` も `NoAssuranceRecords`（`server/src/handler.rs:75,263,359,605`） | port に session を足し、Postgres の実装に替える |
| K3 | settings は `required_aal: aal1`、privileged は 15m（`kratos.yml:78-79`） | TOTP を付けた直後も settings を使える |
| K4 | passkey の hook の body は `deny_unknown_fields` で、`flow_id` がない（`settings_hook.rs`） | `flow_id` を足す |
| K5 | helper `setUpRecoveryCodes`・`setUpTotp` は、ブラウザの Kratos session で settings を通す（`e2e/support/lookup-identity.ts`・`kratos-inside.ts`。既定の flows） | lookup の hook は V だけで許す。一般の TOTP→lookup は R_totp で通る |
| K8 | `docs/testing-policy.md`（#161）は以後の PR に適用される | §6 |
| K11 | `authenticated_at` は同じ session の refresh でも進む（`kratos_e2e.rs:1626-1635`）。lookup がある一般ユーザーの V には、コード＋2 段目の連なりが要る（`auth_assurance.rs:177-185,222-252`） | SS-1a、SS-6b |

## Accepted Baseline You May Assume

- E6a-2a（ShuttlePub/Emumet#168）がマージ済みであること。起票の時点では未着手。
- S0b は合格（S0-1T・S0-6・S0-10）。記録は host の `intents/emumet/evidence/2027-01-02-settings-probe-2/`（commit `d4521fa`。追加の観測は `ad4b7ce`・`0a719f4`）。
- 計画の正本: 版 5 ＋ 版 7 の差分。版 6 の審査（run-01mbaf2wt2mhwzymvweqeerv8j、条件付き承認）の 2 条件は版 7 に反映し、計画は確定した。確定制約は、この審査の §6 を末尾に写した（版 4 の審査の一覧を置き換える）。
- 着手の条件: **E6a-2a がマージされるまで着手しない**（計画 §2）。S0b（S2-C12）は合格した。Emumet に push する前に lead へ連絡する。

## Target Repo / Path / Part

Repository: `ShuttlePub/Emumet`

- Target paths: `ory/kratos/settings-hook-{totp,lookup-secret}.jsonnet`, `ory/kratos/kratos.yml`, `driver/src/kratos_admin.rs`, `kernel/src/auth_settings.rs`, `application/src/service/auth_settings.rs` と試験, `server/src/route/auth_settings.rs`, `server/src/auth_mail/` の settings の hook, `server/src/api/auth_settings.rs`, `server/src/schema/`, openapi, 計画 §6.2 の試験構成, 計画 §3.8 の文書

Target part: E6a-2b（Emumet の 2 段目の側）だけ。passkey の側（E6a-2a）と frontends は対象外。

## In Scope

### 受入単位と順序（計画 §2 の原文）

| 単位 | repo | 内容 | 着手の条件 | マージの依存 |
|---|---|---|---|---|
| S0b | host evidence | TOTP と lookup の hook、削除の実証（§4） | 計画の承認、S2-L4 | — |
| E6a-2b | Emumet | 2 段目の側。`totp_add`・`recovery_codes`・2 段目の削除、totp・lookup_secret の保存前 hook、totp の保存後 hook、一覧の TOTP の登録日（admin API の `created_at`。§3.5）、D15 の 1 本 | S0b の合格 | E6a-2a |

**順序**

S0b ∥ E6a-2a → E6a-2b ／ F2b（実装中）→ F1-A → F1-S → F3a →（F3b・F4）

- Emumet の 2 つは同じファイル（`kratos.yml`、renderer、`settings_hook.rs`、`auth_settings.rs`）を触るので、順に進めます。
- E6a-2a・2b は、F2b と並行してマージしてかまいません。
  - F2b の `emumet-revision` は E6a-1 のままです。
  - E6a-2 は、C-62 の応答と、一般ユーザーの passkey の追加の規則を変えません。

### 状態の定義（計画 §3.1 の原文）

| 名前 | 定義 |
|---|---|
| W | E5 の `ReauthWindow`（既定 900 秒） |
| V（確認済み） | `Assurance::verified_at(now)`（E5 のまま） |
| 初回（admin） | admin ∧ passkey・TOTP・lookup がない ∧ `now < authenticated_at + W` |
| 初回（一般） | admin でない ∧ TOTP・lookup がない ∧ `now < authenticated_at + W`（passkey は 2 段目でないので見ない） |
| R_adm | 表 `auth_first_registrations` の行のうち、次をすべて満たすもの。同じ Kratos session、`state = registered`、`now < expires_at`、`as_admin`（method は問わない。§3.3） |
| R_totp・R_pk | 同じ条件で、`as_admin` の代わりに `method = totp`（R_totp）、`method = passkey`（R_pk）のもの |
| 凍結 | `auth_security_freezes.frozen_until > now` |
| lookup | 「なし」（`None`）、「未使用 0」（`Some(0)`）、「未使用あり」を分ける |

- 初回の起点は、最後の本人確認の `authenticated_at` です（U-4 の案 1 で確定。D143 と同じ）。
- 2 段目を消した一般ユーザーは、V でなくなっても「初回（一般）」なので、本人確認なしに C-75 で設定し直せる（回答 A）。

### 規則表（計画 §3.2 の原文）

規則表は E6a-2a と E6a-2b で 1 つの正本なので、全体を写す。この単位で作るのは `totp_add`・`recovery_codes`・2 段目の削除、totp と lookup_secret の保存前 hook。残りは E6a-2a。

**共通の判定の順**: (1) 本文の形が誤り→422 `invalid_op`　(2) 主体を照合できない→403 `subject_mismatch`・`identity_session_missing`　(3) 読めない（whoami、Kratos admin、Keto、DB、凍結、R）→503　(4) 凍結中→409 `frozen`　(5) 操作ごとの前提→409　(6) 許す条件→403　(7) 以降は E6a-1 のまま（422 `invalid_name` など）

| 操作（authorize の op） | 前提（外れたら 409） | 許す条件 | 許さないとき（403） | 許した後 |
|---|---|---|---|---|
| `passkey_add`（E6a-1 を拡張） | — | V、または初回（admin） | admin で資格情報がなく、V でも初回でもない → `relogin_required`。ほか → `reauth_required` | — |
| `passkey_remove` `{credential_id}` | Kratos にその credential がある（ない → `state_changed`） | V（admin の最後の passkey も消せる: 回答 B） | `reauth_required` | その identity の R を全部消す |
| `totp_add`（C-75 を開く・「確認」） | TOTP がない（ある → `state_changed`） | V、または初回 | `passkey_add` と同じく、`relogin_required` か `reauth_required` | — |
| `recovery_codes`（C-76 を開く・「確定」） | TOTP か lookup がある（どちらもない → `state_changed`） | V、または（R_totp ∧ TOTP あり ∧ lookup なし） | `reauth_required` | — |
| 2 段目の削除（経路 `…/second-step/delete`） | admin でない（admin → `admin_second_step_required`）。TOTP か lookup がある（ない → `state_changed`） | V | `reauth_required` | lookup、totp の順に消す。R を全部消す |

**保存前 hook**（`POST /auth-settings/hook`）

| method | 許す | 拒否 |
|---|---|---|
| passkey（追加・削除とも） | V、または初回（admin）。初回なら pending（passkey、as_admin）を書く | `reauth`（4000101） |
| totp で、今 TOTP がある（= unlink） | 許さない（製品に経路がない。回答 A・案 B） | `other`（4000199） |
| totp で、今 TOTP がない（= link） | V、または初回。初回なら pending（totp、その時の admin の判定）を書く | `reauth` |
| lookup_secret（確定と disable。本文が同じで区別できない。regenerate・reveal では呼ばれない） | V、または（R_totp ∧ TOTP あり ∧ lookup なし）。disable は受信の時点で lookup があるので、V のときだけ許す | `reauth` |
| 共通 | — | 凍結中、cookie がない、whoami の失敗、identity の不一致、admin・凍結・R の読み取りの失敗、5 秒の期限切れ → `other` |

- lookup の hook は、V なら credential の前提を見ない（前提は事前判定だけ。K5 の helper は変えず、lookup だけの作成は BFF が拒む: SM-1）。message id は足さない。
- **強制の場所**（S-R5）: passkey の追加・削除、TOTP の link、コードの確定は事前判定と保存前 hook。コードの作成は事前判定だけ。TOTP の unlink は hook が常に拒否。2 段目の削除は事前判定の後に Emumet が admin API で行う。

### 初回登録の記録 R（計画 §3.3 の原文）

- **表**: `auth_first_registrations(identity_id, kratos_session_id, flow_id, method ∈ {passkey, totp}, as_admin, state ∈ {pending, registered}, expires_at)`。主キーは先頭の 3 つ。`expires_at = authenticated_at + W`。
- **書く**: (1) 保存前 hook が「初回」で許したとき、body の `method` とその時点の admin の判定（`as_admin`）で pending を書く。session id は cookie で呼んだ whoami から（`ctx.session.id` は取れない: S0-9）、flow id は body の `flow_id` から取る。同じ identity の期限切れの行をここで消す（worker は足さない）。(2) 保存後 hook が、identity・session・flow・method の一致する pending を registered にする。Kratos が保存しなければ保存後 hook は来ず、pending のまま。
- **使う**（用途ごとに行を分ける）: E5 の入場（setup でない admin を `enter`。§3.4）は R_adm だけ（C-47 の passkey と C-40→C-75 の TOTP。一般ユーザーのときに書いた行は、後で admin になっても使わない）。`recovery_codes` と lookup の hook は R_totp だけ（passkey の行は使わない）。`verified_until`（D144）、ほかの変更、鍵の操作には使わない（SC-1a）。
- **R_totp が今の TOTP のものである理由**: TOTP を替える道は「削除→設定」だけ（回答 A。admin は削除できない）で、削除を許すと R を全部消す。
- **消す**（S2-R1 ②）: `passkey_remove` か 2 段目の削除を authorize が許した時点で、その identity の R を全部消す。別の session で登録し直しても、古い session の R は残らない。
- **保存後 hook の応答**: 認証（Bearer・送信元）の後は常に 204。DB の失敗や時間切れはログだけ（500 だと保存済みでも Kratos が 400 を返す: S0a）。

### E5 の変更（計画 §3.4 の原文。E6a-2a で行う）

- **port**: `permit_record(identity_id, session_id)` にし、R_adm があるかを返す Postgres の実装に替える（本番と試験用の `AppModule` の両方）。`totp_change` は port を変えず、常に `None`（回答 A で書く単位がない）。
- **`admin_entry` の順序**: (1) passkey も 2 段目の設定もない→`setup`（strong・R に関係なく。回答 B）。(2) strong か R_adm→`enter`。(3) 本人確認の手段がある→`reauth`。(4) ほか→`unavailable`。
- 4 値でどれも 200（A-C21）は変えない（変わる点は §11.3）。

### Emumet の経路・hook・設定（計画 §3.5 の原文）

「単位」の列の 2a は E6a-2a、2b は E6a-2b。「2a・2b」の行は、この単位の分だけを行う。

| 対象 | 単位 | 内容 |
|---|---|---|
| `POST /api/v1/auth/settings/authorize` | 2a・2b | op に `passkey_remove`（2a）と `totp_add`・`recovery_codes`（2b）を足す。`passkey_remove` の形は `{op, passkey_remove: {credential_id}}`。拒否の code に `relogin_required`・`state_changed`・`frozen`・`admin_second_step_required` を足す |
| `POST /api/v1/auth/settings/second-step/delete` | 2b | 成功は 204。Kratos admin API の `DELETE /admin/identities/{id}/credentials/{type}` を、lookup_secret、totp の順に呼ぶ。途中の失敗は 503 で、やり直すと残りを消す。「ない」は、`error.reason`（`You tried to remove a <type> but this user have no <type> set up.`）のある 404 だけを済みとする。`reason` のない 404（`error.message` が `Unable to locate the resource`。identity がない）は 503。同期で行う（S2-L7） |
| `GET /api/v1/auth/security` | 2b | `totp_registered_at`（RFC 3339 か null）を足す。値は Kratos admin API の `credentials.totp.created_at`。設定の一覧側で取得し、`include_credential=totp` は付けない。登録日を渡すために E5 の port・判定結果・認証履歴の評価は変更しない（S2-C4）。 |
| `POST /auth-settings/hook` | 2a・2b | body を `{method, identity_id, session_cookie, flow_id}` にする（`flow_id` は `ctx.flow.id`）。method に `totp`・`lookup_secret` を足す（2b） |
| `ory/kratos/kratos.yml` | 2a・2b | 2a: `after.passkey` に保存後の web_hook を足す（`parse: false`、`ignore: false`）。2b: `after.totp` に保存前と保存後、`after.lookup_secret` に保存前を足す |
| jsonnet | 2a・2b | 2a: `settings-hook-passkey.jsonnet` に `flow_id` を足す。2b: `settings-hook-totp.jsonnet`・`settings-hook-lookup-secret.jsonnet` を新設する |
| renderer・`kratos.web.yml`・`prepare.py` | 2a・2b | 新しい hook を検査・追加し、D15 は 2 つの経路を `127.0.0.1:19483` へ。secret と比較の例外（`settings.after`）は増やさず、`e2e/post-relay/kratos.yml`・`kratos-nosettingshook.json` は変えない |

### 文書（計画 §3.8 の原文）

- `docs/auth-settings.md`: 「Not yet covered」を本文にし（§3.2〜3.6 の契約、R の用途、hook、削除、凍結）、setup の admin の行を差し替える。
- `docs/auth-mail.md` に `/auth-settings/hook/persisted`、`docs/registration-enforcement.md` に renderer が検査する hook を足す。「メール＋TOTP」を NIST AAL2 と書かない（CC-3）。

### S0b の合否と停止の範囲（計画 §4 の原文。D7 の結果の行を足した）

**結果**: S0-1T・S0-6・S0-10 は合格、S0-2・S0-4T は記録（host d4521fa。追加の観測は ad4b7ce・0a719f4）。E6a-2b の着手条件の S0b は満たした。H-1 は済み。

- 環境は S0a と同じ（隔離した Docker、Kratos v1.3.1 の同じ digest、使い捨ての identity、`down -v`）。TOTP のコードはコンテナの中の probe が計算する（D145・改訂 1）。置き場所は `intents/emumet/evidence/<日付>-settings-probe-2/`。受け手は S0a の 4 つの応答に 403＋`other`（4000199）を足す。

| ID | 確かめること | 合格 | 不合格のとき |
|---|---|---|---|
| S0-1T | TOTP の link・unlink、lookup の確定のそれぞれで、保存前 hook が 403＋`reauth`・403＋`other`・401・404・204 を返す | 受け手の記録で対象の hook への到達を確かめたうえで、(1) 拒否の 4 通りで保存されない（admin API の前後が同じ）、(2) `reauth` で Kratos が 4xx と 4000101、`other` で 4xx と 4000199、(3) 401・404 が成功の応答にならない、(4) 204 で保存され 200 | totp・lookup の hook で強制する部分を止め、lane に戻す |
| S0-6 | 製品案の jsonnet（§3.5）で、資格情報のない identity がコードでログインし TOTP を link、続けて lookup の regenerate と確定。別に、コードの誤りの提出と、保存前 hook が拒否した提出 | (1) 保存前と保存後の body で identity・`flow_id`・method が一致。(2) 両方の cookie で呼んだ whoami が同じ identity・session。(3) 保存後 hook の時点で admin API に TOTP がある。(4) 誤り・拒否の提出では保存後 hook が来ず TOTP もない。(5) regenerate では hook が呼ばれず、確定では保存前 hook だけ | R_totp に依る部分（C-40→C-75→C-76、一般ユーザーの初回の TOTP→C-76）を止め、再審査に戻す |
| S0-10 | lookup→totp の製品の順で、admin API の `DELETE …/credentials/{type}` を、その種類がある場合・ない場合・存在しない identity に呼ぶ。TOTP の `created_at` | (1) ある場合は 2xx で、その後の admin API にその種類がない。(2) ない場合の status と本文を記録し、存在しない identity の応答と区別できるかを書く | DELETE が成り立たなければ、`totp_unlink`＋`lookup_secret_disable` で消す案を審査に諮る。「ない」を区別できなければ、その応答の後に admin API を読み直し、その種類がないときだけ済みとする。`created_at` がなければ登録日は出さない |
| S0-2 | `lookup_secret_disable` の有無と hook | 記録だけ | — |
| S0-4T | TOTP・lookup の node の名前と、コードの誤りの応答の形 | 記録だけ | BFF を観測に合わせる |

## Out Of Scope

- E6a-2a（unit `auth-settings-passkey-delete`）の範囲。文書の K9・K10 の修正も E6a-2a で行う。
- S0b の追加の確認と記録（host の evidence）。
- frontends の F1-S・F3a（計画 §3.6・§3.7）。

計画 §1.2 の原文:

- F2b の全部（境界は §2.1）。A の F1（入場、C-42〜C-45）。E6b、F3b（通知とメールの行、C-80〜C-84）、F4（C-57〜C-59）、E7b。「最終使用日」（SC-6）。
- 認証アプリの「変更」（回答 A。admin は D138 の案 B のまま）。変更中の記録 C、S0-7、S0-8、P-1 も作りません。

受容する挙動（計画 §11.1 の原文）:

- C-76 で確定の前に離れると、表示した 12 個は無効のままです（D139）。
- confirm の手続きの cookie がないとき（15 分を過ぎた、別のタブで確定した）も、`reissue` になります。
- C-40 起点の C-76 で照合が外れると、帯は入場の判定の行き先（多くは管理画面）に出ます。発行し直すのは、設定の「発行」からです。
- 削除を許した後に Kratos の保存が失敗しても、消した R は戻しません。
- 保存後 hook の書き込みが失敗すると、R はできません。その admin は、通常の本人確認で入ります。

保証外（計画 §11.2 の原文）:

- setup の admin のメールを奪われると、他人が C-40 で登録できます（D125 の前提）。
- 2 つの端末がほぼ同時に初回の登録を提出して、両方とも保存されると、両方に R ができます。
- hook を通らない経路（Kratos admin API を直接使う運用、E7b、D134 に反する配備）。D134 に反して BFF を迂回した提出のうち、reveal と regenerate は hook を呼ばない（reveal は今のコードを表示する）。lookup の単独作成と disable は保存前 hook を通り、V なら許される（確定と disable は本文で区別できない）。
- リカバリーコードを使い切り、TOTP も passkey もない人は、自分では直せません（A §11 と同じ。回復は E7b）。
- 凍結が始まるのと保存との間の競合（SC-3 の F1 は M が決める）。
- Kratos の admin API の中のコードの並び順（確かめるのは集合・個数・未使用・旧世代の失効だけ）。

## Standalone Child Issue Contract

S0b の合格と E6a-2a のマージの後に、`ShuttlePub/Emumet` の main に対する 1 つの PR で、E6a-2b を実装する。規則は E6a-2a と同じ純関数（計画 §3.2）に足し、事前判定と保存前 hook で共用する。下の SS-1b・4b・5b・6b・8・9b を満たし、既存の試験の期待を弱めない。認可の規則は試験に合わせて緩めない。frontends は含めない。

## Acceptance Criteria

計画 §5 と §5.2 の原文。SS-4b・SS-5b・SS-6b・SS-9b は版 7 の文（D8〜D11）。`obs` は、S0b の evidence の observed.txt（数字は行）。

- 層（K8）: L0 は固定の時計、L1 は `IsolatedDatabase` と偽の Kratos・Keto。D15 は L3 で、doc comment に「E2E でだけ保証すること」と下位層の対応する試験を書く。

- **新設**: `ory/kratos/settings-hook-{totp,lookup-secret}.jsonnet`。**変更**: `driver/src/kratos_admin.rs`（DELETE と `created_at`）、規則、route、hook、設定、`api/auth_settings.rs`（一覧の内部型 `Security` に `totp_registered_at`）、§6.1 の試験構成、文書。
- **既存の試験の移行**: `route/auth_settings_tests.rs:498-529`（一覧の完全一致）を、`totp_registered_at` を足した応答に移す。

| ID | 入力 | 観測する結果 |
|---|---|---|
| SS-1b | L0 の規則（`totp_add`・`recovery_codes`・削除） | **`totp_add`**: 初回の admin は W 内 → 200、W → `relogin_required`。passkey だけの admin は V → 200、V でない → `reauth_required`。TOTP あり → 409。2 段目を消した直後の一般ユーザー（コード＋2 段目の連なり、W 内）→ 200（初回）。lookup だけの一般ユーザーで V でない → 403。**`recovery_codes`**: どちらもない → 409。V → 200。同じ session の R_totp ∧ TOTP ∧ lookup なし → 200（as_admin は問わない）。lookup あり → V が要る。R_pk だけ ∧ TOTP あり ∧ lookup なし ∧ V でない → 403 `reauth_required`（審査の順次操作）。別の session の R_totp → 403。R_totp の `expires_at` ちょうど → 403。削除の後、別の session で登録し直したとき、古い session の R_totp → 403。**削除**: admin → 409 `admin_second_step_required`。一般で V → 許可、V でない → 403、何もない → 409。凍結 → 409 |
| SS-4b | L1 の hook（totp・lookup）と E5（実 Kratos の動きは S0b が前提）。偽の whoami は、lookup の確定の後を S0b の形にする（AAL を aal2 にし、`completed_at` が `authenticated_at` より後の `lookup_secret` の記録を足す。`authenticated_at` は変えない）。SS-4b (f) の「`verified_until = null`」は、この形の入力で確かめる | (a) TOTP があるときの totp → 4000199。(b) link は V か初回で 204。初回なら pending（totp、その時の as_admin）。(c) 保存後の totp → registered。(d) lookup: V → 204。R_totp ∧ TOTP ∧ lookup なし → 204。R_totp ∧ lookup あり → 4000101。(e) 審査の順次操作: A に R_pk だけ、TOTP は別の session B が V で足した（B に R はない）、A は V でない → A の lookup の hook は 4000101。(f) 初回の admin の TOTP: 資格情報のない admin の session A（コードだけ、W 内）で、`totp_add` 200 → 保存前 hook 204 → 保存後 hook → A の `/api/v1/auth/assurance` は `admin_entry = enter`、`verified_until = null` → `recovery_codes` 200 → lookup の hook 204 → assurance は `enter` のまま、`verified_until = null` |
| SS-5b | L1 の削除の経路（偽の Kratos admin、専用の DB） | lookup、totp の順に DELETE して 204 で、R も消える。lookup の後に totp が 5xx → 503。やり直すと totp だけを消し、204 になる（lookup の「ない」は、偽の Kratos admin が obs:135 の本文の 404 を返し、済みとする）。`reason` のない 404（obs:141 の本文。identity がない）→ 503。admin → 409 で、何も消さない |
| SS-6b | D15 `real_kratos_settings_second_step`（TOTP を使わない。S2C-R1） | (1) 一般の identity（`set_admins(false)`）がコードでログインし、lookup を作成して確定 → 200（2 段目がないので V）。admin API のコードが、表示した 12 個と同じ集合で未使用。確定の後、Kratos の session は aal2 になるが、`authenticated_at` は変わらない。Emumet の `verified_until` は null（lookup があり、確定の記録は `authenticated_at` より後なので、連なりに入らない: K11）。<br>(2) 作成した session のまま `?aal=aal2` を呼ぶと、400 `session_already_available` になる（コードの `refresh=true` の後も同じ）。そのため、次の手順で本人確認する（`kratos_e2e.rs:1582-1624` の `browser_code_login` からの形）。<br>・コードでログインし直す。新しい aal1 の session で、lookup が登録済みであり、Emumet の `verified_until` が null であることを確認する。<br>・同じ session の `?aal=aal2` の login flow でリカバリーコードを 1 個使って本人確認し、`verified_until` が null でないことを確認する。<br>(3) (2) の本人確認済みの session で、もう一度作成する。lookup が登録済みの flow には regenerate の node がないが、`lookup_secret_regenerate` を送る（reveal は送らない）。確定の前の admin API は前の世代のままで、1 個が使用済みのまま → 確定 → 200。admin API が、表示した新しい 12 個と同じ集合で未使用。前の世代の未使用のコードはない。<br>(4) `set_admins(true)` にしてコードで入り直し、作成 → 確定 → 4xx で 4000101。admin API の lookup は変わらない。<br>(5) `set_admins(false)` に戻し、(2) の「再ログインから本人確認まで」の手順で V にする。この手順の中で、次の 2 つを確かめる。<br>・コードでログインし直した新しい session では、本人確認の前の `verified_until` が null。<br>・リカバリーコードで本人確認した後は、`verified_until` が null でない。<br>(4) で確定を拒否された session の AAL は仮定しない。その後、削除の経路 → lookup の credential がなくなり、TOTP の「ない」は済み扱いで 204。<br>認可の規則は試験に合わせて緩めない |
| SS-8 | renderer・`kratos.web.yml` | 5 つの web_hook（保存前の passkey・totp・lookup_secret、保存後の passkey・totp）の url・path・`parse`・body が欠けたり違ったりしたら、拒否する。`kratos.web.yml` は、`settings.after` を除いて `kratos.yml` と同じ |
| SS-9b | 回帰 | SS-9a と同じ。一覧の `totp_registered_at` が、S0-10 の形（RFC 3339）にそろう。偽の Kratos admin への要求に `include_credential=totp` がない |

SS-6b の根拠と補足（版 7 §2 の原文。「second」は observed-second-step.txt、「reissue」は observed-reissue.txt、「README」は README.md。どれも S0b の evidence）:

**根拠**
- (2) で作成した session を使えない理由: second の (1)(2)。
- 新しい session の本人確認の前（code だけ、aal1）: reissue:80-81。
- 本人確認の後（lookup_secret の 2 段目、`authenticated_at` が進む）: reissue:85-87。
- node のない regenerate: reissue:40-53 の (b)。
- 新しい試験 ID と、メールでのログインは足していません。

**案 2 を採らない理由**
- 案 2 は、同じ session で `?refresh=true&aal=aal2` を使う形です。
- 確定で aal2 になった session でこの形が通るかは、まだ観測していません（README「成り立つ手順」）。
- そのため、観測済みの経路（案 1）にしました。

**Kratos の版を上げるとき**
- (3) で、node のない regenerate が受け付けられるかも確かめます。BFF（D5）と同じ形で送るためです。

既存の試験の移行のうち、計画 §5.1 の表にあって E6a-2b にも関係する行（原文）:

| 場所 | 移行 |
|---|---|
| `settings_hook_tests.rs:240-259`（`flow_id` を未知の項目として拒否） | 未知の項目の拒否は、`flow_id` の代わりに別の項目（例 `extra`）で残す。未知の method の拒否は、2a では `totp` のまま、2b では `password` に替えて残す |

SS-9b が指す SS-9a（計画 §5.1 の原文）:

| ID | 入力 | 観測する結果 |
|---|---|---|
| SS-9a | 回帰 | D15 の既存の 6 本、Emumet 単独の post-relay、lint-and-test が通る。上の移行のほかは、期待を弱めない。`docs/auth-assurance.md` の応答項目の行に `strong_satisfied` がない。K10 の 2 行が実装と D148 のとおりで、その 2 ファイルの差分はその 2 行だけ |

## Verification

### CI と試験の方針（計画 §6 の原文）

- **方針**: PR の CI は push から全 check の完了まで壁時計 20 分以内。毎回要らない E2E は PR では関係パスの変更時だけ、main へのマージ後と nightly に全部（切り替えは CI lane）。
- 第 2 部は、E2E を下の層に代わりがない保証だけにし（§6.1）、1 本ずつ名前で選べる単位にし、実測を PR に書きます（§6.3）。**workflow の YAML はどちらの repo でも変えず**（CI lane の計画まで）、必須の統合の受入を時間のために削りません。

### この単位の E2E の分担（計画 §6.1 の原文）

| 試験（置き場所） | 下の層が主担当の保証 | E2E でだけ保証すること（この試験が主担当） |
|---|---|---|
| SS-6b（D15 `real_kratos_settings_second_step`） | 規則（SS-1b）、hook（SS-4b）、削除の順とやり直し（SS-5b） | 実 Kratos の lookup の確定の時点、世代の入れ替え、admin API の DELETE |

- 単位: D15 は `expected-tests.json` の個別の ID。frontends は 1 つの `test(...)` に 1 つの ID で、試験名の先頭を ID にする（例 `GA-1: …`）。D15 の doc comment に「E2E でだけ保証すること」と下の層の試験を書く（policy §2）。

### 変えるファイルと job（計画 §6.2 の原文。frontends の項を除く）

- **Emumet**: L0・L1 の試験（lint-and-test・coverage）。D15: `kratos_e2e.rs`・`kratos_e2e/harness.rs`（E4 listener に `/auth-settings/hook/persisted`）・`e2e/expected-tests.json`（`ids` に 2 つ）・`e2e/registration-enforcement/prepare.py`（その宛先）。D15 の自己試験の step: `tools/{render,test}_registration_kratos.py`・`e2e/post-relay/kratos.web.yml`（SS-8）。
- **変えない**: Emumet の他 lane（C1）の `.github/workflows/e2e.yml`・`e2e/suite_runner.py`・`e2e/{registration-enforcement,post-relay}/run.sh`、PR-E の `application/src/key_ops/tests/*`。D15 の compose は `ory/kratos` を丸ごと mount する（`compose.yml:34,44`）ので、新しい jsonnet も届きます。C1 の後に試験の選び方が変われば、後から入る側が合わせます。
- 新しい表は TRUNCATE の一覧に足しません（D15 は毎回新しい identity、L1 は `IsolatedDatabase`）。固定の待ちを入れません（D15 の「V でない」は admin のコードだけの session で作り、回答 E は L0 と bun・spago で見る）。

### 所要と PR 本文に書くこと（計画 §6.3 の原文）

各 PR（E6a-2a・E6a-2b・F1-S・F3a）の本文に、次を書きます。
1. 追加した E2E の 1 本ごとの所要（D15 は suite の試験ごと、frontends は Playwright の試験ごと）の実測。
2. 最も長い job を延ばしうるときは、policy §6 の方法で変更前と変更後を比べた値。
3. PR の壁時計: 対象 head の push 時刻を記録し、その push に対応する全 check のうち最後の完了時刻との差（最初の check の開始までの待ちを含む。check の開始時刻を push 時刻の代わりにしない）。1・2 とは分けて書く。workflow と計測の仕組みは足さない。
4. 繰り返しの回数（policy §7）: L0・L1 は手元で 50 回（うち 20 回は CPU 2 個）、D15 の 2 本は手元で 10 回。手元で動かせないときだけ、理由を書いて PR の CI の job の再実行で 3 回以上。

- 3 の値が 20 分を超えたら、CI lane（lead 経由）に 1〜3 と、パス条件に回せる候補（§6.1 の ID と関係するパス）を申し送る。drive-web-e2e は版 3 で約 31 分と見ていた（未実測）が、既存の超過はこの単位では縮めない。Emumet に push する前に lead へ連絡する。

### 回帰のリスク（計画 §11.3 の原文）

- **A の F1 の fixture**: E6a-2b の後、admin のコードだけの session では lookup を付けられず、TOTP も W 内の初回だけ。A の fixture（GA-9、AU-8c など）は「一般で資格情報を作ってから admin にする」順にし、F1-S の回帰で見る（一般のときの R は入場に使わない: SS-3）。
- **E5 の入場**: strong な連なりで資格情報のない admin（最後の passkey を消した直後）は `enter` から `setup` になる。記録は session に結び付く（§3.4）。
- **CI**: D15 と drive-web-e2e の所要が延びる（§6.3）。`verify_stack` の許可リストに足し忘れると、frontends の E2E が起動の時点で止まる。
- **登録 probe の欠陥**（`registration_enforcement_probe.rs`）は、別の単位 Emumet#166 で直します。第 2 部には入れません。

PR の前に `git diff --check` を実行する。

## 確定制約（版 6 の plan-review §6 の原文。2 条件の反映後）

骨格の CC-*・SC-*、単位 A の A-C*、第 1 部の S1-C* は、第 2 部に関係する範囲で引き続き適用する。下は S2-C* のうちこの単位に関係する行。S2-C5・C7・C10・C11・C13 は frontends の制約なので載せない。S2-C6 は F1-S の制約だが、SS-6b (3) で確かめる項目があるので載せる。

| ID | 適用範囲 | 確定制約 | 根拠 | 検証 |
|---|---|---|---|---|
| S2-C1 | E6a-2 | 認証履歴の評価はE5だけ。操作の許可は§3.2の純関数で決め、事前判定と保存前hookで共用する。主体不一致・判定不能を許可しない。操作別の強制点を維持 | CC-1・2、SC-2、S1-C1・8 | SS-1a/b、SS-4a/b、SS-5a/b |
| S2-C2 | E6a-2・E5 | 初回の保存前hookでmethod・as_admin付きpendingを作成。一致するidentity・session・flow・methodの保存後hookでのみregistered。期限は`authenticated_at + W`。入場はR_adm、初回TOTPに続くlookupはR_totpだけ。通常のVや重要操作には使わない。削除を許したら当該identityのRを全削除 | D137・144、SC-1a、S2B-R1 | SS-1b・2a・3・4a/b・6a |
| **S2-C3** | E6a-2・F | BFFは`totp_unlink`・`lookup_secret_disable`・`reveal`を送らない。TOTPのunlinkはhookで拒否。adminの2段目削除は409。一般の削除はVの下でlookup→totpの順。DELETEの「ない」は、対象種類の不在を示すD3の`error.reason`に一致する404だけを済みとする。identity不在を含むその他の404は503。passkeyだけのadminは最後のpasskeyを削除でき、その後はsetup | D129・138、回答A・B、CC-17、S0-10、D3・D9 | SS-1a/b・4b・5b・6b (5)、SM-1・4、AL-2、ST-3B・4 |
| S2-C4 | E5 | 変更はpermit_recordのsession引数、記録実装、admin_entryの順序、関連文書に限定。資格情報なしのadminはstrong・Rより先にsetup。4値・200を維持。初回の15分は最後の`authenticated_at`からで、期限ちょうどは失効 | 回答B、U-4、A-C21、S2-L6 | SS-1a・3、EA-*、API差分 |
| **S2-C6** | F1-S | 「安全な場所に保存した」のチェックまで確定不可。表示・コピー・`.txt`は同じ順の12個。再表示の導線なし。確定前の離脱では旧世代を維持し、確定時に置換。BFFはregenerateのnodeの有無を提出条件にしない。Kratos v1.3.1のこの挙動は版上げ時にSS-6b (3)で確認する。admin API内部の配列順は問わない | D139、回答C・D、S0b再発行(b)、D5・D10 | SM-1・2、SS-6b、RC-1、ST-1・5r |
| S2-C8 | E6a-2 | 凍結表はE6a-2aが作成・読み取り、書込みはE6b。凍結・Rの読取失敗は503または保存前hookのother。保存後hookは認証後常に204。内部listener、peer・Bearer検査、秘密値の非露出を維持 | SC-3、S0a、S1-C4・8 | SS-1a・4a/b・8、設定・ログ・OpenAPI差分 |
| S2-C9 | 試験・CI | §6.1の分担を維持し、規則・境界・組合せは下位層。追加E2Eは固有の保証に限定し個別選択可能にする。固定待ち・共有DBのTRUNCATEを追加しない。追加所要とpushから全check完了までを実測し、20分超過はlead経由でCI laneへ申し送る。workflowはCI laneの計画まで変更しない。必須受入を削らない | CI方針、testing-policy、S2-L5、版4承認条件1 | §6.1〜6.3、差分、試験ID・実行記録、各PR本文 |
| **S2-C12** | S0b・E6a-2b | S2-L4の許可、§4の隔離環境、合否・停止条件を適用。S0-1T・6・10は合格済み（host `d4521fa`、追加観測`ad4b7ce`・`0a719f4`）。TOTP登録日は設定の一覧側で`credentials.totp.created_at`を読み、`include_credential=totp`を付けない。登録日のためにE5の変更範囲を広げない。実証記録に実資格情報を残さない。隔離環境の使い捨て試験値はユーザー回答の扱いに従う | CC-12、D145・改訂1、S2-L4回答、§2・4、D1・D4・D7・D11、S2D-R1 | host evidence、着手記録、S0b結果、SS-9b、E5差分 |
| S2-C14 | 設定・既存試験 | 製品設定とfrontends用設定のhookを同期し、rendererで検査。単独post-relayと指定のhookなし変種は維持。既存試験の期待を弱めない。F1-SでE6a-2bのsquashにrevision・OpenAPI・lock・生成TSを同期 | S1-C3〜6・10、A-C23、§2.1・6.2 | SS-8・9a/b、D15（S2D-R2反映後のSS-6bを含む）、post-relay、F2b・F1-A回帰、`verify_stack` |
| S2-C15 | 範囲・依存・文書 | Emumetは2a→2b、frontendsはF2b→F1-A→F1-S→F3a。C-65の追加はF3aでC-72へ。認証アプリの変更、最終使用日、通知・メール変更、登録probe修正を先取りしない。F3bとの完了境界、IT-3・5、§3.8と§12の記録を維持 | S2-L1・2・8、SC-2・6、回答A、Emumet#166、§1・2・12 | PR差分、依存関係、モック照合表、文書・host記録 |

上位の制約との対応（計画 §7 の原文）:

- CC-1・CC-2・A-C1・A-C2・S1-C1・S1-C8: E5 の `Assurance` と §3.2 の純関数だけで判定。JWT は E5、hook は whoami で照合。
- CC-3・CC-5・S1-C12: §3.8。C-77 にも CLI を書かない。CC-4・A-C21: 4 値・200（§3.4）。CC-7: 15 分・12 個・3 個以下を変えない。
- CC-10・CC-11・A-C11・S1-C6: passkey は F2b の経路のまま。BFF は §3.6 の許可リストだけ。CC-12・S1-C7: E6a-2b は S0b の後。
- CC-14・A-C16: モックにない表示は U-1 だけ。ST-1 が通るまで F3a を完了にしない。CC-15・A-C3・SC-6a: 既存の administrate の API、⑤、SC-6 は触らない。
- CC-17・SC-2a・SC-2b: TOTP の unlink は hook で拒否、admin の削除は 409、lookup は確定で入れ替わる、「変更」はない。SC-1a・SC-3a: §3.3。凍結は E6a が作って読み、E6b が書く。
- A-C17・A-C18・A-C20・A-C22: §3.6・§3.7（帯の例外は `reissue` だけ）。S1-C2・S1-C11: setup の admin の拒否を §3.2 の初回に置き換える。S1-C3〜S1-C5: そのまま。

## 改訂の記録

- 2027-01-02: 計画の版 7 に合わせて改訂した。D1〜D4・D7〜D11・D13 を当て、確定制約を版 6 の審査の一覧に置き換え、再発行の前提の注記を「S0b で確認済み」にした。規則の関数と経路は変わらない。

## Related Links

- 計画: run `run-01mba357mez7yhwqzkmdxw13j2` の版 5（#705.0）と版 7 の差分（#736.1）、thread `lane-thread-run-01mapjq9dg4y5nnagamyr1b6sx`
- plan-review と確定制約: run `run-01mbaf2wt2mhwzymvweqeerv8j` §6（版 4 の審査は `run-01mba9wfw7ezyz1aap0y8nj5et`）
- 決定: `intents/shuttlepub/decisions/2026-12-19-emumet-key-admin-auth-flow.md`（D125〜D129、D137〜D145、D148、改訂 1・8・10〜19）
- E6a-1: [Emumet#159](https://github.com/ShuttlePub/Emumet/issues/159)、PR #160、squash `2bb3795`
- E6a-2a: [Emumet#168](https://github.com/ShuttlePub/Emumet/issues/168)
- S0a の実証: `intents/emumet/evidence/2027-01-01-settings-probe/`（host `aecd3f7`）
- S0b の実証: `intents/emumet/evidence/2027-01-02-settings-probe-2/`（host `d4521fa`・`ad4b7ce`・`0a719f4`）
- 許可: 起票は question-10ede69fbd64165030d112fb8f3aa0df-0、実装・PR は同 -1

## Knowledge Maintenance

- Intent placement: `intents/shuttlepub/decisions/2026-12-19-emumet-key-admin-auth-flow.md`。新しい node は作らない。
- ADR candidate: none.
- Diagram candidate: none.
- Docs update: required（Emumet の PR に含める）; `docs/auth-settings.md`, `docs/registration-enforcement.md`.
- Closeout writeback expected: no.

## Guide Reachability (G645)

No role-facing surface is added: `no_role_facing_surface: true`, `routes: []`.

## Base Branch Policy

Policy: `direct-main`
Expected PR base branch: `main`

Open all child PRs against `main` directly.
