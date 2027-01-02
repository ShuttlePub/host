## Goal

フロー C 単位 S 第 2 部の E6a-2a（passkey の側）を、確定計画 版 5 と確定制約 S2-C* に従って実装する。admin の初回の passkey の登録（C-40）と最後の passkey の削除、初回登録の記録 R と保存後 hook、E5 の入場の順序、凍結の表と読み取り、文書の修正を含む。

## Why This Slice Exists Now

E6a-1（Emumet#159、PR #160、squash `2bb3795`）で、passkey の追加の事前判定・名前・保存前 hook ができた。第 2 部の詳細計画は、版 4 の条件付き承認の 2 条件を反映した版 5 で確定した。E6a-2a は 2 段目の側（E6a-2b）と frontends（F1-S・F3a）の前提になる。起票の許可はユーザー回答 question-10ede69fbd64165030d112fb8f3aa0df-0。

## Current Observed State

本文の「計画」は、フロー C 単位 S 第 2 部 詳細計画 版 5（run-01mba357mez7yhwqzkmdxw13j2 #705.0）を指す。§ の番号は計画の節番号。「原文」と書いた節は、計画または審査の文をそのまま写した（表は、この単位に関係する行だけを残した）。

計画が Emumet `1fb0a2e` を読んで確かめた事実（計画 §0.1 の原文。この単位に関係する行）。その後の main `7dd4bea`（#167）は登録 gate の probe と試験の 2 ファイルだけを変えていて、下の場所は変わっていない。

| # | 事実（場所） | 影響 |
|---|---|---|
| K1 | `evaluate_assurance` は「strong か許可記録→`enter`」を setup より先に見る（`application/src/service/auth_assurance.rs:266-274`）。admin が最後の passkey を消しても `enter` のまま | §3.4 で順序を変える（回答 B） |
| K2 | `permit_record(identity_id)` は session を受けず、本番も試験用の `AppModule` も `NoAssuranceRecords`（`server/src/handler.rs:75,263,359,605`） | port に session を足し、Postgres の実装に替える |
| K3 | settings は `required_aal: aal1`、privileged は 15m（`kratos.yml:78-79`） | TOTP を付けた直後も settings を使える |
| K4 | passkey の hook の body は `deny_unknown_fields` で、`flow_id` がない（`settings_hook.rs`） | `flow_id` を足す |
| K8 | `docs/testing-policy.md`（#161）は以後の PR に適用される | §6 |
| K9 | `docs/auth-assurance.md:69` に `strong_satisfied` が残り、:52 の `admin_entry` と :24-25 の記録の説明も古い | §3.8 |
| K10 | `docs/key-operations-runbook.md:140`・`docs/instance-identity.md:34` は「旧鍵の暗号文を約 1 日後に revoked にして消す」。実装と D148 は retired の直後に消す（`switch.rs:458-495`） | §3.8 |
| K11 | `authenticated_at` は同じ session の refresh でも進む（`kratos_e2e.rs:1626-1635`）。lookup がある一般ユーザーの V には、コード＋2 段目の連なりが要る（`auth_assurance.rs:177-185,222-252`） | SS-1a、SS-6b |

## Accepted Baseline You May Assume

- E6a-1 は実装済み（Emumet#159、PR #160、squash `2bb3795`）。その契約（S1-C1〜C12）は、第 2 部に関係する範囲で引き続き適用する。
- U-4 は案 1 で確定: 初回の 15 分は、最後の本人確認の `authenticated_at` から数える（question-00bd00ffb83e6604326bfb256d14d698-0）。
- 計画の正本: 版 5。審査は run-01mba9wfw7ezyz1aap0y8nj5et（版 4 の条件付き承認。2 条件は版 5 に反映し、親が確認した）。確定制約は審査 §6 を末尾に写した。
- 着手の条件: 計画の承認（満たしている）。S0b を待たない。Emumet に push する前に lead へ連絡する。

## Target Repo / Path / Part

Repository: `ShuttlePub/Emumet`

- Target paths: `kernel/src/{auth_assurance,auth_settings}.rs`, `application/src/service/{auth_assurance,auth_settings}.rs` と各 `tests.rs`, `driver/src/database/postgres/{first_registration,security_freeze}.rs`, `migrations/`, `server/src/{handler,root_router,main}.rs`, `server/src/api/auth_settings.rs`, `server/src/route/auth_settings.rs`, `server/src/auth_mail/{mod,config,settings_hook,settings_persisted}.rs`, `server/src/schema/`, openapi, `ory/kratos/{kratos.yml,settings-hook-passkey.jsonnet}`, 計画 §6.2 の試験構成, 計画 §3.8 の文書

Target part: E6a-2a（Emumet の passkey の側）だけ。2 段目の側（E6a-2b）と frontends は対象外。

## In Scope

### 受入単位と順序（計画 §2 の原文）

| 単位 | repo | 内容 | 着手の条件 | マージの依存 |
|---|---|---|---|---|
| E6a-2a | Emumet | passkey の側。E5 の変更（port と `admin_entry` の順序）、R（method・as_admin 付き）と保存後 hook（passkey）、初回の passkey、`passkey_remove`、凍結の表と読み取り（書くのは E6b）、文書（K9・K10）、D15 の 1 本 | 計画の承認 | E6a-1（済） |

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

規則表は E6a-2a と E6a-2b で 1 つの正本なので、全体を写す。この単位で作るのは `passkey_add` の拡張、`passkey_remove`、passkey の保存前 hook、共通の判定。残りは E6a-2b。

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
| lookup_secret（確定。regenerate では呼ばれない: S1 §4） | V、または（R_totp ∧ TOTP あり ∧ lookup なし） | `reauth` |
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
| `POST /auth-settings/hook` | 2a・2b | body を `{method, identity_id, session_cookie, flow_id}` にする（`flow_id` は `ctx.flow.id`）。method に `totp`・`lookup_secret` を足す（2b） |
| `POST /auth-settings/hook/persisted` | 2a | 内部 listener に置く。secret と送信元は `/auth-settings/hook` と同じ。body も同じ |
| `ory/kratos/kratos.yml` | 2a・2b | 2a: `after.passkey` に保存後の web_hook を足す（`parse: false`、`ignore: false`）。2b: `after.totp` に保存前と保存後、`after.lookup_secret` に保存前を足す |
| jsonnet | 2a・2b | 2a: `settings-hook-passkey.jsonnet` に `flow_id` を足す。2b: `settings-hook-totp.jsonnet`・`settings-hook-lookup-secret.jsonnet` を新設する |
| 凍結 | 2a | 表 `auth_security_freezes(identity_id PK, frozen_until)`。port `SecurityFreeze::frozen_until(identity) -> Result<Option<_>>`。書くのは E6b |
| renderer・`kratos.web.yml`・`prepare.py` | 2a・2b | 新しい hook を検査・追加し、D15 は 2 つの経路を `127.0.0.1:19483` へ。secret と比較の例外（`settings.after`）は増やさず、`e2e/post-relay/kratos.yml`・`kratos-nosettingshook.json` は変えない |

### 文書（計画 §3.8 の原文）

- `docs/auth-settings.md`: 「Not yet covered」を本文にし（§3.2〜3.6 の契約、R の用途、hook、削除、凍結）、setup の admin の行を差し替える。
- `docs/auth-assurance.md`（E6a-2a）: :69 の応答項目から `strong_satisfied` を除く（:47 の内部の定義の行は残す）。:52 の `admin_entry` を §3.4 の順序に、:24-25 の記録の説明を R_adm と session で書き直す。
- K10 の 2 行: 通常の切替では、旧鍵を retired にする時点で暗号文を消し、約 1 日（24 時間）後に revoked にする、と書く。ほかの行は変えない。
- `docs/auth-mail.md` に `/auth-settings/hook/persisted`、`docs/registration-enforcement.md` に renderer が検査する hook を足す。「メール＋TOTP」を NIST AAL2 と書かない（CC-3）。

## Out Of Scope

- E6a-2b（unit `auth-settings-second-factor`）の範囲: `totp_add`・`recovery_codes`・2 段目の削除、totp・lookup_secret の保存前 hook、totp の保存後 hook、一覧の TOTP の登録日。
- frontends の F1-S・F3a（計画 §3.6・§3.7）。
- 凍結の表への書き込み（E6b）。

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
- hook を通らない経路（Kratos admin API を直接使う運用、E7b、D134 に反する配備、BFF を迂回した lookup の単独作成・disable）。
- リカバリーコードを使い切り、TOTP も passkey もない人は、自分では直せません（A §11 と同じ。回復は E7b）。
- 凍結が始まるのと保存との間の競合（SC-3 の F1 は M が決める）。
- Kratos の admin API の中のコードの並び順（確かめるのは集合・個数・未使用・旧世代の失効だけ）。

## Standalone Child Issue Contract

`ShuttlePub/Emumet` の main に対する 1 つの PR で、E6a-2a を実装する。規則は計画 §3.2 の純関数に置き、事前判定と保存前 hook で共用する。下の SS-1a・2a・3・4a・5a・6a・9a を満たし、既存の試験の期待を弱めない。2 段目の側（`totp_add`・`recovery_codes`・2 段目の削除、totp・lookup_secret の hook）と frontends は含めない。

## Acceptance Criteria

計画 §5 と §5.1 の原文。

- 層（K8）: L0 は固定の時計、L1 は `IsolatedDatabase` と偽の Kratos・Keto。D15 は L3 で、doc comment に「E2E でだけ保証すること」と下位層の対応する試験を書く。

- **新設**: migration 2 本（`auth_first_registrations`・`auth_security_freezes`。`20261227000001` の後）、`driver/src/database/postgres/{first_registration,security_freeze}.rs`、`server/src/auth_mail/settings_persisted.rs`（と試験）。
- **変更**: `kernel/src/{auth_assurance,auth_settings}.rs`、`application/src/service/{auth_assurance,auth_settings}.rs` と各 `tests.rs`、`server/src/{handler,root_router,main}.rs`、`api/auth_settings.rs`、`route/auth_settings.rs`、`auth_mail/{mod,config,settings_hook}.rs`、`schema/`、openapi、`ory/kratos/{kratos.yml,settings-hook-passkey.jsonnet}`、§6.1 の試験構成、§3.8 の文書。

**既存の試験の移行**（期待を弱めない）

| 場所 | 移行 |
|---|---|
| `server/src/auth_mail/settings_hook_tests.rs:92-114`（成功の body に `flow_id` がない） | `flow_id` を足した新しい body にする |
| `settings_hook_tests.rs:240-259`（`flow_id` を未知の項目として拒否） | 未知の項目の拒否は、`flow_id` の代わりに別の項目（例 `extra`）で残す。未知の method の拒否は、2a では `totp` のまま、2b では `password` に替えて残す |
| `settings_hook_tests.rs:286-323`（本番の `IdentityAdminJudge` の対照） | 資格情報のない admin のコードの直後は初回で 204 になるが、期待を替えるだけにしない。(1) 拒否の対照: passkey を持つ admin のコードだけの session で 4000101（admin の判定が常に「一般」を返す不具合を検出する）。(2) 初回の対照: 204 と pending（as_admin）が 1 行 |
| `server/src/route/auth_settings_tests.rs:285-301`（setup を 403） | "admin setup" の行を、初回の期待に移す（W 内は 200、W ちょうどで `relogin_required`） |
| `server/src/api/auth_settings.rs:44-85`（use case に identity しか渡さない） | session（id と identity）と `now` も渡す |

| ID | 入力 | 観測する結果 |
|---|---|---|
| SS-1a | L0 の規則（`passkey_add`・`passkey_remove`、凍結） | **初回の admin**: `authenticated_at + W − 0.001` 秒 → 200、`+ W` → 403 `relogin_required`。最後の passkey を消した直後の admin（passkey の連なり、資格情報なし）は、W 内なら 200。**U-4 の例**（固定の時計）: t0 に passkey でログインし、t0+20 分に passkey で refresh、t0+21 分に最後の passkey を削除する（V なので 200）。t0+22 分の `passkey_add` は 200 で、t0+35 分ちょうどで `relogin_required`。**削除**: admin の最後の passkey は、V → 200、V でない → 403 `reauth_required`。Kratos にない id → 409 `state_changed`。**凍結**: `frozen_until = now + 1 ms` → 409 `frozen`、`= now` → 凍結していない。読み取りの失敗 → 503 |
| SS-2a | L1 の R の repository | pending に method と as_admin が入る。書くと、同じ identity の期限切れの行が消える。registered になるのは、identity・session・flow・method がすべて一致する pending だけ。R_adm の問い合わせは `as_admin` の行だけを、R_totp の問い合わせは `method = totp` の行だけを返す。identity 単位の全削除ができる |
| SS-3 | L0 の E5（EA-1 に足す） | 資格情報なし＋R_adm → `setup`（`every_admin_entry_value` の期待を変える）。passkey＋R_adm → `enter`。一般のときに書いた行（as_admin = false）しかない admin → `enter` にしない（`reauth`）。資格情報なし＋passkey の連なり → `setup`。R は `verified_until` を変えない。`assess` が session id を渡す。ほかの EA-* の期待は変わらない |
| SS-4a | L1 の保存前 hook と保存後 hook（偽の whoami・admin API、専用の DB） | **保存前**: 初回の admin の passkey → 204 と pending（passkey、as_admin）。初回でも V でもない admin → 4000101。凍結 → 4000199。`flow_id` のない body → 4000199。**保存後**: Bearer が違う → 401、送信元が違う → 403。一致する pending → registered で 204。method だけが違う pending → 書かずに 204。pending がない → 書かずに 204。DB・whoami の失敗 → 204 とログ。応答とログに cookie と Bearer が出ない |
| SS-5a | L1 の authorize の route | `passkey_remove` が成功すると、その identity の R が消える。openapi の差分は、op・code・schema の追加だけ |
| SS-6a | D15 `real_kratos_settings_first_registration`（製品の設定、ソフトウェア認証器、`set_admins(true)`） | 資格情報のない admin が、session A と B でコードでログインする。B は options まで進める。A の passkey の提出 → 200 で、passkey が 1 つ。A の `admin_entry` は `enter` で、`verified_until` は null。A の session に registered（passkey、as_admin）が 1 行。その後の B の提出 → 4xx で 4000101、passkey は 1 つのまま、B は `reauth` |
| SS-9a | 回帰 | D15 の既存の 6 本、Emumet 単独の post-relay、lint-and-test が通る。上の移行のほかは、期待を弱めない。`docs/auth-assurance.md` の応答項目の行に `strong_satisfied` がない。K10 の 2 行が実装と D148 のとおりで、その 2 ファイルの差分はその 2 行だけ |

## Verification

### CI と試験の方針（計画 §6 の原文）

- **方針**: PR の CI は push から全 check の完了まで壁時計 20 分以内。毎回要らない E2E は PR では関係パスの変更時だけ、main へのマージ後と nightly に全部（切り替えは CI lane）。
- 第 2 部は、E2E を下の層に代わりがない保証だけにし（§6.1）、1 本ずつ名前で選べる単位にし、実測を PR に書きます（§6.3）。**workflow の YAML はどちらの repo でも変えず**（CI lane の計画まで）、必須の統合の受入を時間のために削りません。

### この単位の E2E の分担（計画 §6.1 の原文）

| 試験（置き場所） | 下の層が主担当の保証 | E2E でだけ保証すること（この試験が主担当） |
|---|---|---|
| SS-6a（D15 `real_kratos_settings_first_registration`） | 初回・R の規則と境界（SS-1a・SS-2a・SS-3）、hook の判定（SS-4a） | 製品の `kratos.yml` の保存前・保存後の hook が、実 Kratos の session と flow で呼ばれて R ができ、入場が `enter` になる。2 つの session の順次操作 |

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

## 確定制約（plan-review §6 の原文）

骨格の CC-*・SC-*、単位 A の A-C*、第 1 部の S1-C* は、第 2 部に関係する範囲で引き続き適用する。下は S2-C* のうちこの単位に関係する行。S2-C5・C6・C7・C10・C11・C13 は frontends の制約なので載せない。S2-C12（S0b）は E6a-2b の制約なので載せない。

| ID | 適用範囲 | 確定制約 | 根拠 | 検証 |
|---|---|---|---|---|
| S2-C1 | E6a-2 | 認証履歴の評価はE5だけ。操作の許可は§3.2の純関数で決め、事前判定と保存前hookで共用する。主体不一致・判定不能を許可しない。操作別の強制点を維持 | CC-1・2、SC-2、S1-C1・8 | SS-1a/b、SS-4a/b、SS-5a/b |
| S2-C2 | E6a-2・E5 | 初回の保存前hookでmethod・as_admin付きpendingを作成。一致するidentity・session・flow・methodの保存後hookでのみregistered。期限は`authenticated_at + W`。入場はR_adm、初回TOTPに続くlookupはR_totpだけ。通常のVや重要操作には使わない。削除を許したら当該identityのRを全削除 | D137・144、SC-1a、S2B-R1 | SS-1b・2a・3・4a/b・6a |
| S2-C3 | E6a-2・F | BFFは`totp_unlink`・`lookup_secret_disable`・`reveal`を送らない。TOTPのunlinkはhookで拒否。adminの2段目削除は409。一般の削除はVの下でlookup→totpの順。passkeyだけのadminは最後のpasskeyを削除でき、その後はsetup | D129・138、回答A・B、CC-17 | SS-1a/b・4b・5b、SM-1・4、AL-2、ST-3B・4 |
| S2-C4 | E5 | 変更はpermit_recordのsession引数、記録実装、admin_entryの順序、関連文書に限定。資格情報なしのadminはstrong・Rより先にsetup。4値・200を維持。初回の15分は最後の`authenticated_at`からで、期限ちょうどは失効 | 回答B、U-4、A-C21、S2-L6 | SS-1a・3、EA-*、API差分 |
| S2-C8 | E6a-2 | 凍結表はE6a-2aが作成・読み取り、書込みはE6b。凍結・Rの読取失敗は503または保存前hookのother。保存後hookは認証後常に204。内部listener、peer・Bearer検査、秘密値の非露出を維持 | SC-3、S0a、S1-C4・8 | SS-1a・4a/b・8、設定・ログ・OpenAPI差分 |
| S2-C9 | 試験・CI | §6.1の分担を維持し、規則・境界・組合せは下位層。追加E2Eは固有の保証に限定し個別選択可能にする。固定待ち・共有DBのTRUNCATEを追加しない。追加所要とpushから全check完了までを実測し、20分超過はlead経由でCI laneへ申し送る。workflowはCI laneの計画まで変更しない。必須受入を削らない | CI方針、testing-policy、S2-L5、条件1 | §6.1〜6.3、差分、試験ID・実行記録、各PR本文 |
| S2-C14 | 設定・既存試験 | 製品設定とfrontends用設定のhookを同期し、rendererで検査。単独post-relayと指定のhookなし変種は維持。既存試験の期待を弱めない。F1-SでE6a-2bのsquashにrevision・OpenAPI・lock・生成TSを同期 | S1-C3〜6・10、A-C23、§2.1・6.2 | SS-8・9a/b、D15、post-relay、F2b・F1-A回帰、`verify_stack` |
| S2-C15 | 範囲・依存・文書 | Emumetは2a→2b、frontendsはF2b→F1-A→F1-S→F3a。C-65の追加はF3aでC-72へ。認証アプリの変更、最終使用日、通知・メール変更、登録probe修正を先取りしない。F3bとの完了境界、IT-3・5、§3.8と§12の記録を維持 | S2-L1・2・8、SC-2・6、回答A、Emumet#166、§1・2・12 | PR差分、依存関係、モック照合表、文書・host記録 |

上位の制約との対応（計画 §7 の原文）:

- CC-1・CC-2・A-C1・A-C2・S1-C1・S1-C8: E5 の `Assurance` と §3.2 の純関数だけで判定。JWT は E5、hook は whoami で照合。
- CC-3・CC-5・S1-C12: §3.8。C-77 にも CLI を書かない。CC-4・A-C21: 4 値・200（§3.4）。CC-7: 15 分・12 個・3 個以下を変えない。
- CC-10・CC-11・A-C11・S1-C6: passkey は F2b の経路のまま。BFF は §3.6 の許可リストだけ。CC-12・S1-C7: E6a-2b は S0b の後。
- CC-14・A-C16: モックにない表示は U-1 だけ。ST-1 が通るまで F3a を完了にしない。CC-15・A-C3・SC-6a: 既存の administrate の API、⑤、SC-6 は触らない。
- CC-17・SC-2a・SC-2b: TOTP の unlink は hook で拒否、admin の削除は 409、lookup は確定で入れ替わる、「変更」はない。SC-1a・SC-3a: §3.3。凍結は E6a が作って読み、E6b が書く。
- A-C17・A-C18・A-C20・A-C22: §3.6・§3.7（帯の例外は `reissue` だけ）。S1-C2・S1-C11: setup の admin の拒否を §3.2 の初回に置き換える。S1-C3〜S1-C5: そのまま。

## Related Links

- 計画 版 5: run `run-01mba357mez7yhwqzkmdxw13j2`（#705.0）、thread `lane-thread-run-01mapjq9dg4y5nnagamyr1b6sx`
- plan-review と確定制約: run `run-01mba9wfw7ezyz1aap0y8nj5et` §6
- 決定: `intents/shuttlepub/decisions/2026-12-19-emumet-key-admin-auth-flow.md`（D125〜D129、D137〜D145、D148、改訂 1・8・10〜19）
- E6a-1: [Emumet#159](https://github.com/ShuttlePub/Emumet/issues/159)、PR #160、squash `2bb3795`
- S0a の実証: `intents/emumet/evidence/2027-01-01-settings-probe/`（host `aecd3f7`）
- 許可: 起票は question-10ede69fbd64165030d112fb8f3aa0df-0、実装・PR は同 -1

## Knowledge Maintenance

- Intent placement: `intents/shuttlepub/decisions/2026-12-19-emumet-key-admin-auth-flow.md`。新しい node は作らない。
- ADR candidate: none.
- Diagram candidate: none.
- Docs update: required（Emumet の PR に含める）; `docs/auth-settings.md`, `docs/auth-assurance.md`, `docs/key-operations-runbook.md`, `docs/instance-identity.md`, `docs/auth-mail.md`, `docs/registration-enforcement.md`.
- Closeout writeback expected: no.

## Guide Reachability (G645)

No role-facing surface is added: `no_role_facing_surface: true`, `routes: []`.

## Base Branch Policy

Policy: `direct-main`
Expected PR base branch: `main`

Open all child PRs against `main` directly.
