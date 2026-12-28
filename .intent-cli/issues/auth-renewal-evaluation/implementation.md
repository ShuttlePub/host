# auth-renewal-evaluation Implementation Packet

## Goal

フローC単位AのEmumet実装段E5として、Kratos認証履歴を評価する純関数、assuranceの2経路とJWT subject照合guard、OAuth同意⑤、登録送信元の計数、および登録済みidentityへのC-68案内を実装する。BFFの手続き状態・cookie・表示は含めない。

## Why

段PのKratos観測5項目が合格し、計画版6で固定した認証履歴の入力と登録済み照会の前提を確認できた。E4とE3がマージ済みであり、依存する内部permit/outbox契約を用いてE5を実装する段階である。

段Pの証拠はhost `intents/emumet/evidence/2026-12-29-auth-probe/`、commit `7f2f956`。whoamiの `authentication_methods` はセッションの認証履歴であり、credential種別はadmin APIで照会する。codeのrefresh後もaal2が残る。

## Scope

- 評価関数・port・driverを実装し、Kratosの認証履歴、主体、credential種別、2段目設定を計画版6 §2.5どおり判定する。
- `GET /auth/login-assurance`、`GET /api/v1/auth/assurance`、`AdminAssurance::{Entry, Fresh}` guard、OAuth同意⑤を実装する。⑤はJWT不要で、skip・同意処理・既存管理APIのguardを変えない。
- 送信元を1 transactionで数える `registration-sources` を実装し、openapiを更新する。
- 登録済みidentityの照会とC-68 outbox (`registration-notices`) を、E4の既存規則を変えずに実装する。
- X-A3、T5、post-relay、EA-1〜EA-9の計画対象試験を追加・移行し、`docs/auth-assurance.md` と `docs/auth-mail.md` を更新する。
- 変更ファイルの対象は計画版6 §3 E5の一覧に限る。

## Out of scope

- BFF・frontends・PureScript UI、cookie・手続き状態・画面・帯、F2a/F2b/F1。
- E4の既存permit・courier・worker・再試行・保持・ログの規則変更。
- `packages/auth-bun/**`、`bff/logout.ts`、同意画面および既存routeへのguard追加。
- 計画にない排他・復旧保証、listener、画面状態、他の登録メール挙動。

## Verification

計画版6 §6.1を正とする。`DATABASE_URL`ありの `cargo test`、EA-1・3・5/7・8・9、既存oauth2/login.rs成功対照の移行を実施する。X-A3・T5・post-relayを含む受入を行い、`openapi.json`・docs・対象差分を確認する。EA-2・4・6は計画版2から変更しない。`git diff --check`を実行する。

## Approved Plan Excerpts (版6)

### 目的と担当範囲

> パスワードをなくし、passkeyかメールのコードでログイン・登録する。2段目が要るか、/adminに入れるか、15分以内に本人確認しているかはE5の1か所で判定し、BFFと画面はその結果だけを使う。
>
> E5 | 評価関数（SC-1）、主体の照合、assuranceの2経路、guard、⑤、送信元の数え、登録済みの照会とC-68（E4の拡張）

段・順序:

> E5 | 評価関数・port・driver→2経路・guard・⑤・openapi→送信元→C-68→X-A3・T5・post-relay・docs | P、E4。E3のマージ後にrebase | 6.1

### 2.5 E5の評価関数（SC-1、CC-1・CC-2）

`application/src/service/auth_assurance.rs`の純関数1つだけが`authentication_methods`を読む。入力は版2の2.1の5つ。(4)のport `AssuranceRecords`（実装はS、E5は「なし」を置く）は`permit_record()`と`totp_change()`（`None`・`InProgress`）を持ち、取れなければErr。

**連なり**: `completed_at ≤ authenticated_at`の記録を時刻順に並べ、最新をr_nとする。r_nが第1段（code・passkey）なら`{r_n}`。第2段（totp・lookup_secret）なら、さかのぼって最も近い第1段r_kを探す。r_kがなければ判定不能、passkeyなら`{passkey}`、codeで`r_n − r_k ≤ 900 秒`（`CHAIN_GAP`）なら`{code, 2 段目}`、超えれば`{2 段目だけ}`（判定できるが満たさない）。r_kより前は数えない。ほかの判定不能:記録なし、r_nと`authenticated_at`の差が1秒超、未知のmethod、`authenticated_at`が60秒超先、inactive、portのErr。判定不能は充足にしない（SC-1a）。⑤は判定不能なら`login_required`、満たさないなら`second_step_required`。

|結果|定義|
|---|---|
|`second_step_configured`（R-a）|totpかlookup_secretがある（I7）。`totp_change`が`InProgress`でも真|
|`second_step_methods`|使える手段（totpがあれば`totp`、未使用のlookupがあれば`lookup_secret`）|
|`login_satisfied`|`{passkey}`か`{code, 2 段目}`。R-aが偽なら`{code}`も可|
|`strong_satisfied`（R-s）|`{passkey}`か`{code, 2 段目}`|
|`second_step_pending`|r_nがcode、R-aが真、使える手段が1以上、`now − r_n ≤ 900 秒`|
|`second_step_unavailable`|R-aが真で、使える手段が0|
|`verified_until`|満たせば`authenticated_at + 窓`、ほかはnull。adminはR-s。一般はR-aが真ならR-s、偽なら`{passkey}`か`{code}`|
|`reauth_methods`|passkeyがあれば`passkey`、使える2段目があれば`code_second_step`、一般でR-aが偽なら`code`。空もある|
|`admin_entry`（adminだけ）|`enter`: R-sか有効な許可記録。`setup`: passkeyもR-aも許可記録もない（C-40）。`reauth`:ほかで`reauth_methods`が1つ以上（passkeyだけのadminがコードで入った場合を含む。C-42）。`unavailable`:ほか（R-aは真だが使える2段目もpasskeyもない。404）|
|`recovery_codes_left`|lookupがあれば未使用数、なければnull|

`admin_entry`はどれも200で、503は判定不能だけ。/adminの入場は`enter`、重要な操作は`now < verified_until`。`strong_satisfied`はBFFに出さない。15分の境界（I4）・`AUTH_REAUTH_WINDOW_SECS`・C7-Bは版2のまま。`totp_change`のfixtureはE6aで足す。

### 2.6 Emumetの経路（E5）

|経路|認証|応答|
|---|---|---|
|`GET /auth/login-assurance`（public）|`ory_kratos_session`だけ（同名複数は401）|200 `{next, second_step_methods, recovery_codes_left}`。`next`: `login_satisfied`→`authorize`、`second_step_pending`→`second_step`、`second_step_unavailable`→`unavailable`、ほか→`restart`。sessionなし・inactiveは401、判定不能・上流障害は503|
|`GET /api/v1/auth/assurance`|JWTとKratos session（主体を照合）|200は版2の項目から`chain_started_at`を外し`second_step_pending`を足す。403 `subject_mismatch`・`identity_session_missing`、503は判定不能だけ|
|guard `AdminAssurance::{Entry, Fresh}`|同上|版2のまま（既存のrouteには付けない。CC-15）|
|⑤`GET /oauth2/login`（`server/src/route/oauth2/login.rs:24-37`→`login_consent/login.rs:68-107`）|今のままHydraの`login_challenge`とKratos session（Cookie）。token交換の前なのでJWTは要らない|skipの分岐は変えない（Q12）。通常の分岐で2.5の結果によりreject。JWTの主体の照合は⑥の交換の後（2.8）|
|`POST /auth-mail/registration-sources`（E4の内部listener。permitと同じBearer・peer）|—|`{source_hash}`→`{allowed}`。1 transactionで`pg_advisory_xact_lock(source_hash)`、`clock_timestamp()`で直近1時間の行が20未満なら行を足して真、以上なら書かず偽。2時間で掃除|
|`POST /auth-mail/registration-notices`（同上）|—|`{permit_id, recipient}`→`{notified}`（2.13）|

whoamiの項目は`driver/src/kratos.rs`に新しいtraitで足す（`VerifiedSession`は不変）。

### 2.7・2.8 E5接点

`GET /auth/assurance`の応答は`{admin_entry, verified_until, reauth_methods, second_step_methods, second_step_pending, recovery_codes_left}`。Emumet側はassurance結果を返し、BFF・F1の表示や途中状態は持たない。

⑥のcallbackではtoken交換後に`/api/v1/auth/assurance`を呼ぶ。200なら`admin_entry`の値にかかわらず`ks`を記録してapp sessionを発行する。403は`/login?error=subject_mismatch`、503・時間切れは`/login?error=assurance_unavailable`で、どちらもapp sessionを作らない。callback本体はF2aの範囲で、E5は上記assurance応答を提供する。

### 2.13 REG-DUP:登録済みアドレスでの新規登録（案C）— Emumet (E5)

> 文面の正本は比較モックartifact-0b830bbab5bbc8588a83b2be5c64fd76の案C（`q3-signup-registered-v1.html:164,182-185`）:件名「このアドレスは登録済みです」、本文「このアドレスはすでに登録されています。」とリンク「ログインはこちら」、末尾「新規登録の操作があったため送信 · 心当たりがなければ無視してください」。
>
> Kratos adminの`credentials_identifier`で完全一致を照会する（2,500 ms。照会中はDBのlockを持たない）。未登録なら書かずに`false`、adminの失敗は503。
>
> 登録済みなら1 transactionで、permitをC1-4のe〜hで検査し（未使用、`registration`、宛先が一致、行lockの後に`clock_timestamp() < created_at + 600 秒`。`auth_mail.rs:373-394`と同じ規則。外れたら409で何も書かない）、outboxに種別`registration_exists`の行を積み（コードなし。期限はpermit + 600秒）、permitを使用済みにする（R0 C1-1の例外、9.1）。
>
> outboxの種別はmigrationで足し、コードなしの行は案内の行だけに許す。worker・再試行・保持・ログはE4のまま。テンプレートはC-68の文言どおり（textとHTML）。リンクは`https://<AUTH_MAIL_SITE_HOST>/login`（`localhost`なら`http`）。C-52は変えない。docsに足す。

**影響する範囲**:変わるのは上のBFFとEmumetの2か所だけ。F2a・F1・cookie・表示・ui-catalogは変えない。登録の受付を止めている間はpermitが不許可なので、案内も送らない。E5 packetではEmumet側だけを実装する。

### 3. 変更ファイル（E5）

新設: `kernel/src/auth_assurance.rs`、`application/src/service/auth_assurance.rs`、`driver/src/kratos_admin.rs`、`server/src/route/auth_assurance.rs`、`server/src/auth_assurance_guard.rs`、送信元の`registration_source.rs`（kernelのrepositoryとdriverのpostgres）、`server/src/auth_mail/{registration_sources,registration_notices}.rs`、migration 2本（E3の`20261225000001`より後）、`docs/auth-assurance.md`

変更:
- `kernel/src/lib.rs`（`pub mod interfaces { … }`の中）、`kernel/src/{entity,repository}.rs`、`driver/src/kratos.rs`（whoamiと`credentials_identifier`）
- `login_consent/login.rs`（⑤）と`ory_tests.rs`（fixtureにwhoamiの記録を足す）、`server/src/route/oauth2/login.rs`の試験（`:100-153`の成功の対照。6.1）
- E4のrouter・`template.rs`・outboxの種別、`server/src/{root_router,handler,main}.rs`、`openapi.rs`・`openapi.json`、`docs/auth-mail.md`
- `server/tests/e2e_post_relay/{emumet,stack}.rs`（X-A3・EA-8）、`kratos_e2e.rs`・`e2e/expected-tests.json`（T5を足す）
- 作らない:版2の`auth_procedure`。

### 6.1 E5（`cargo test`、DATABASE_URLあり）

|ID|入力|期待|
|---|---|---|
|EA-1|whoamiのfixture。X-P1で観測した形で、時刻は固定する。観測と同じ入力に別の期待を置かない|版2の(a)〜(k)（`chain_started_at`を除く）と次。<br>(g)第1段のないtotpだけ→判定不能。⑤は`login_required`。<br>(l) code T0→totp T0+900は`{code, 2 段目}`。T0+901は満たさない（⑤は`second_step_required`、pendingは偽）。<br>(m) code T0・totp T0+60の後、本人確認でcode T1（T0+2,000）→totp T1+901は満たさず、T1+900は満たす。<br>(n) adminの場合:<br>・未設定→`setup`（`reauth_methods`は空）。<br>・passkeyだけでコードで入った→`reauth`（`[passkey]`）。<br>・lookupを使い切りTOTP・passkeyなし→最後のリカバリーコードの直後（連なり`{code, lookup}`）は`enter`、`{code}`だけなら`unavailable`（200）。<br>一般ユーザーはlookupを使い切りTOTPなし（R-aは真）で、今回`{code}`のときだけ→`second_step_unavailable`、login-assuranceは`unavailable`。2段目が未設定（R-aは偽）で`{code}`の一般ユーザーは`authorize`（(a)のとおり）。<br>(o) `totp_change`がInProgress→R-aは真。Err→503|
|EA-2・EA-4・EA-6|計画版2から変更なし|既存の受入を弱めず維持する|
|EA-3|⑤（HydraのchallengeとKratos sessionのCookie。JWT・Authorizationなし）|TOTPありでcodeだけ→reject `second_step_required`。aal2の後→accept。whoamiの失敗→`login_required`。skip→今のまま。どれもJWTなしで判定する|
|EA-5・7|送信元のAPI、`openapi.json`|直近19行で2つ同時→allowedは1つ。ほかは2.6のとおり。openapiの差分は2経路とschemaだけ|
|EA-8|post-relayのstack（Hydraあり。⑤にJWTはない）|リカバリーコードだけのidentity（X-P4）がコードで入ると、⑤のrejectで`error=second_step_required`と`state`がclientに届く。aal2の後はaccept|
|EA-9|`registration-notices`（偽のKratos admin、DBあり）|(i)登録済み→`true`。コードなしの行が1つでき、permitは使用済み。<br>(ii)未登録→`false`、書き込みなし。そのpermitは後のcourierで通る。<br>(iii) permitが不明・不一致・用途違い・使用済み→409。599.999秒は通り、600.000秒は409。<br>(iv) adminの時間切れ→503。<br>(v) Bearer・peerが違えば拒否。<br>(vi) snapshotはC-68と一致し、リンクはhttps（`localhost`はhttp）。C-52は変わらない。<br>(vii) workerが送り、終わった行にもログにも宛先が残らない|
|既存の試験の移行（E5）|`server/src/route/oauth2/login.rs:100-153`の成功の対照（whoamiに認証の記録がなく、credentialの応答もない）|whoamiにX-P1の観測に合う有効な認証の記録を、偽のKratos adminにcredentialの応答を足す。redirectの期待と拒否の対照は変えない（判定は緩めない）|

### 審査確定制約（版5条件1〜6反映後、reviewer §4からE5に関わる行）

| ID | 範囲 | 確定制約 | 根拠 | 検証 |
|---|---|---|---|---|
| A-C1 | E5 | §2.5 の純関数だけで認証履歴を評価。第1段なしは判定不能、code と2段目の間隔は900秒以内。BFF・SPA は履歴を評価しない | CC-1・2、SC-1 | EA-1、grep、X-P1 |
| A-C2 | E5・F | JWT 認証の assurance・guard は Emumet が JWT の主体と Kratos identity を照合。不一致・判定不能は充足扱いにしない | B4、I5、SC-1a | EA-2、GA-2、callback 試験 |
| A-C3 | E5 | ⑤は challenge と Kratos session を使用し JWT 不要。skip・同意処理を変えず、既存の管理 API に guard を付けない | Q12、CC-15、条件3 | EA-3・4・8、既存 route 試験、差分 |
| A-C8 | E5・F2b | 送信元の判定と記録を lock と同一 transaction で実施。通過の印は permit・Kratos の結果と独立に cookie に保存 | R0-13 | EA-5、A-G7 |
| A-C14 | E5・F | 入力中の画面は SPA、成立条件は E5、BFF に途中状態なし。2段目は§2.3 の前提と使用可能な手段が一致するときだけ。本人確認の鮮度は `now < verified_until` | SC-1、D143・144 | EA-1、RA-0〜6、GA-3 |
| A-C15 | 全部 | SC-6 の保留部分を実装しない。製品の60秒・15通・20通・10分・flow ごと5回・本人確認15分・flow lifespan を変更しない | SC-6、CC-7、R0-16 | 差分、境界試験 |
| A-C16 | 全部 | 承認モック外の画面・状態を追加しない。決定3・6、案 C、確定後の UC-0 を反映。判断待ち・必須試験未実施を完了扱いにしない | CC-14、AQ-22 | 照合表、visual、実 TOTP の証跡 |
| A-C17 | 全部 | コード、WebAuthn 応答、Kratos cookie・csrf、内部 secret、手続き cookie、宛先を製品ログへ出さない。試験用一時値に追加の秘匿対策を求めない | R0-22 の製品部分、ユーザー方針 | FB-5、A2a-U(xii)、差分 |
| A-C18 | F | `bff/logout.ts`・`packages/auth-bun/**`・同意画面は編集しない。共有ファイルの編集順は lead と調整 | CC-6、L1 | PR 差分、依存・マージ順 |
| A-C19 | E5・F2b | 登録済みと途中放棄を案 C で扱う。画面・応答・cookie 長・共通上限を変えない。照会中は DB lock なし。登録済みでは未使用の一致する permit を600秒未満で消費し、同一 transaction でコードなしの C-68 を保存。リンクにトークンなし | 決定7、AQ-21・22 | EA-9、RD-1・2、C-52 回帰 |
| A-C21 | E5・F | admin の入場結果は4値、いずれも200。未設定は `setup`、passkey のみのコードログインは `reauth`、使用可能手段なしは `unavailable`。callback は200なら発行 | D125、CC-4、条件5 | EA-1(n)、GA-4・9、A2a-U(xii) |
| R0-02・08 | E5・F・E4 接点 | C-68 の permit 消費例外を追加。コードの寿命・C-52 は維持。A-G8 は送信前の660秒境界検査 | 決定1・7、§9.1 | EA-9、A2a-U(v) |
| R0-13〜15 | E5・F・M 接点 | `sourceChecked`、要求ごとの permit 判定・表示。hourly 優先、遅い方の解除時刻と分単位切上げを維持 | §9.1、承認 UX | EA-5、A-G7、AE-6 |

## Knowledge Maintenance (G461, optional)

- Intent placement: `intents/shuttlepub/decisions/2026-12-19-emumet-key-admin-auth-flow.md`; no new intent node.
- ADR candidate: none; the packet implements already approved constraints.
- Diagram candidate: none.
- Docs update: `docs/auth-assurance.md` and `docs/auth-mail.md` are in scope.
- Closeout learning: record E5 acceptance results and any implementation delta; `write_back_required: false`.
- Guide reachability: no role-facing surface is added (`no_role_facing_surface: true`).
