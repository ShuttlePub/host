## Goal

`ShuttlePub/shuttlepub-frontends` のフローC単位A・段F2aを実装します。BFFとSPAにメールコードlogin、2段目からのOAuth再開、旧Kratos sessionの失効を実装し、password loginを削除します。**R-FのE2E基盤F-0〜F-5も同じPRに含めてください。** 認証の判定はEmumet E5に委ねます。

## Why This Slice Exists Now

前提のMX #70、E3 #144、E4 #143、E5 #151（PR #153、squash `8b4e1e6`）はマージ済みです。承認済み計画版6の順序ではF2aが次の段です。F2a後のF2b、F1、Emumet側の範囲はこのissueに含めません。

## Current Observed State

- 計画版6の調査基準はfrontends `6e5dd34`、Emumet `8a3e4dd`です。実装開始時のfrontends main SHAをPRに記録し、基準と異なる点があれば親に報告してください。
- E2E基盤の正本はR-F改訂3（承認済み）。ただし後述のとおり、計画版6 §9.2がR-F改訂3の旧FB-8/replica/hold構成を置き換えます。

## Accepted Baseline You May Assume

- 正本: フローC単位A 詳細計画版6、run `run-01many999vhc0kshfb14bv6wjw` message `#1152.1`。確定制約: run `run-01map6kcws1d9hz2xvjrnhng6f` message `#92.6`。R-F改訂3: run `run-01mamb3d07nd81jj15zp99p0aw` message `#387.1`、承認 run `run-01mand8qkdbfsx30fca45gz8eh` message `#112.3`。
- MX #70の上に積みます。マージ後のmainを基準にしてください。
- 版6 §9.2とR-F改訂3が食い違う場合は、**版6 §9.2が正**です。通常のE2EはF2a以降もBFF→`http://127.0.0.1:14433`。`14435`のKratos計数listenerはF2bのAU-4観測用構成だけです。

## Target Repo / Path / Part

Repository: `ShuttlePub/shuttlepub-frontends`

- Target paths: `apps/emumet-web/index.ts`, `apps/emumet-web/bff/`, `apps/emumet-web/src/`, `apps/emumet-web/e2e/`, `apps/emumet-web/emumet-revision`, `apps/emumet-web/generated/emumet-api.ts` と必要なlock、`apps/ui-catalog/visual/screens/`、`.github/workflows/e2e.yml` の emumet-web jobだけ

Target part: メールコードによるloginとOAuth callback/2段目再開のBFF・SPA実装、およびR-F F-0〜F-5の実Kratos E2E基盤と回帰移行。

## In Scope

### Product behavior

- `/auth/login/code`, `/resend`, `/verify`, `/second-step`, `/auth/login/next`, `/auth/oauth/resume`を計画版6 §2.7どおり実装する。loginはsession cookieなし・`refresh`なしの新sessionとする。
- procedure stateは用途ごとの暗号化・固定長cookieだけに置く。flow id、Kratos CSRF cookieとtokenはBFFで封印し、ブラウザへ直接返さない。送信ごとに新しいflowを作り、permitは1回、結果不明時のflow照会も同一要求中に1回。残り660秒未満のflowには送らない。
- 世代は新しいKratos sessionが作られたときだけ進める。要求に旧Kratos sessionが1つあれば失効をbest-effortで試みる。失効失敗で結果を変えず、logoutのSet-Cookieを返さない。
- OAuth callbackはstateなし→`missing_params`、pending/state/gen不一致→`invalid_state`、期限切れ→`state_expired`、その後にerror、最後にcodeを検査する。`second_step_required`のみresumeへ進む。token交換後のE5 assuranceが200のときだけ`ks`とapp sessionを発行し、403/503/timeoutはlogin errorに戻す。
- SPAは計画版6 §2.10だけに従う。`then`は`passkey`・`done`。C-51は全員共通、2段目が必要な場合だけC-53/C-54へ進む。分岐に使うのは2xx body、HTTP status、`NetworkError`だけ。帯は既存の「一時的に利用できません…」と「もう一度お試しください」の2つ。
- password loginはreal/mockとも404。mock、単体試験、visual、E2E、既存fixtureを移行する。

### R-F F-0〜F-5

| 段 | 範囲 | 完了証拠 |
|---|---|---|
| F-0 | `emumet-revision`、compose/BFF image/run.shの骨格、TLS、実行ごとの`master-key-password` secret、合成後のvolume/bind/port検査、phase別出力とログ、`fb0.ts` | FB-0: 正負のSTARTTLS対照。negativeは該当outbox row idのE4-OBS記録で確認 |
| F-1 | browser要求監査・自己試験、Kratos public到達不能確認、Playwright/CI設定 | 監査自己試験、FB-1(a)(b)、FB-7 |
| F-2 | E2E stack/world/mailbox/permit-reset helperをcode loginへ移行 | FB-1(d)〜(h)、FB-3 |
| F-3 | 既存spec移行、全specの監査・回帰・製品ログ試験 | FB-1(c)、FB-2、FB-4、FB-5。skip 0 |
| F-4 | TOTP隔離runner・forwarderの枠とmanual手順。実TOTP specは追加しない | FB-6枠と`--phase totp` smoke |
| F-5 | AE-6 hourly phase、最終default mode | AE-6と全phaseのCI成功、skip 0 |

**版6 §9.2によるR-F改訂:** 古いR-F案のFB-8/8a/8b、複数replica、`front`/`kratos-a/b`/`permit-a/b`、hold/停止点、並行・再起動試験は撤回されています。追加しないでください。残すproxyは既存の`bff`（18081→18080）と`hydra`（14446→14445）のdrop-response/reset、制御口18090だけです。F2aでは`kratos`計数listenerを作りません。

## Out Of Scope

- F2b（passkey/登録/REG-DUP/AU-4 listener）、F1（/adminと本人確認）、Emumet/E5/E4/E3、E6a、recovery、外部アカウント。
- FB-8系、複数BFF、replica、hold/停止点、停止・並行・再起動の追加保証。
- strong_satisfiedの意味を決める記録、計画にないUX・数値・要件の追加。
- `packages/auth-bun/**`、`bff/logout.ts`、同意画面、Emumet側ファイル。共有ファイルの順序はleadと確認してください。

## Acceptance Criteria

### F2a: A2a-U / A2a-M

- **A2a-U**: 暗号化cookieの固定長と書き換え条件、gen 0/手続きなし、permit/Kratosの回数、送信結果不明の1回照会、659/660/661秒境界、timeout、CSRF持ち回り、誤り時のCSRF更新を確認する。
- **A2a-U**: 世代更新、旧session失効の呼出/Set-Cookieなし/失敗時不変、callback state/pending/gen/期限の順、resume、token交換後のassurance、主体不一致/503、`ks`発行、ログ制約を確認する。
- **A2a-M**: S1〜S5・V1〜V3・T1・T3〜T5・N1〜N5・Q1/Q2が計画表どおりの画面、遷移、帯になる。`unavailable`/`restart`でC-53/C-54を出さない。login-assuranceの503後にverifyが`authorize`を返す。4xx/5xx本文を読まない。
- **AE-R**: mockのsubmit retryとabortで「もう一度お試しください」、入力保持、再送後の新コードloginを確認する。
- **AE-RL**: 同一ブラウザで2回login。前のKratos sessionはwhoami 401、2回目は成功。
- **AE-6**: real E2Eでinterval、15回許可後の制限、別端末が先に60秒を使う条件を確認する。seed/resetしない。
- §6.2(a-d)のcallback・switch-account成功/拒否fixtureを移行し、既存のstate検査、主体照合、拒否対照を弱めない。

### R-F F-0〜F-5

- **FB-0**: positiveで30秒以内に該当outbox行がsent・mailboxに1通。negativeはattempts≥1、同じrow idに結び付く`SmtpTlsFailure/StartTls`、sent以外、0通。CA delivery methodを記録。
- **FB-1**: (a) host browserからKratos publicの`localhost:14433`、`127.0.0.1:14433`、netns bridge IP`:14433`、`kratos:14433`へ届かない、(b) namespace内whoami、(c)全spec/全browser contextのaudit、(d-h) callback/cookie/code login/OAuth round trip/token主体を確認。
- **FB-2/3/4/5**: MX/F0/F2aを含む全specが通り、基準`6e5dd34`と追加分以上、skip 0。helper public APIを維持（唯一の例外はPASSWORD削除）。consent-roundtrip/SW/LO回帰とSW-N2警告確認、BFF token形grepを維持する。
- **FB-6/7**: TOTP枠・isolated runner・forwarder・manual手順とsmoke。FB-7は版6 §9.2で改訂されたproxy分類/action/count self-testのみ。
- **F-5**: AE-6をhourly phaseに置き、`fb0 positive → 1 → auth-hourly → 2`の既定順でCI全体が成功。zero-test phaseは失敗扱い、skip 0。phaseごとの出力先は絶対パスで分離。
- 実行後はproject名でcontainers/volumes/networksを絞り、後片付けが0件であることを確認する。PRにはbase SHA、phase別の所要時間、テスト件数・結果を記録する。

## Accepted Constraints

適用制約はA-C4〜7、A-C9〜10、A-C12、A-C17、A-C20、A-C22とR-Fの確定制約RF-01〜04、08〜10、12、14〜19、24。要点は以下です。

- procedure stateは暗号化cookieだけ。固定長・CSRF封印・新flow・単一permit・660秒境界・単一照会は計画どおり。
- loginはsession cookieなし/refreshなし。新Kratos session時だけgenを更新し、旧session logoutはbest-effort・Set-Cookieなし。
- callback state検査と`consentReturnTo`を緩めない。E5判定を複製せず、ログにコード/CSRF/token/secret/宛先を出さない。
- R-FのT2 namespace/localhost、host-only cookie、allowlist audit、STARTTLS positive/negative、E2E一時値の扱い、helper/ログ回帰、TOTP runner分離、project/volume/secret/後片付け制約を保つ。
- RF-13/20〜23の旧内容は版6 §9.2が置換・撤回する。FB-8を追加せず、AE-6とF-5の既定CI条件を使う。

具体的なR-F制約:

- `USE_MOCK=false`、`APP_ORIGIN=http://localhost:3000`、Hydra `URLS_LOGIN=http://localhost:18080/oauth2/login`。Kratos publicはnamespace内の127.0.0.1に閉じ、公開portは承認済み表の127.0.0.1だけ。cookieはDomainなしのhost-only。Emumet/BFF製品ソースは変更しない。
- browser要求監査は全spec/全contextに適用し、allowlist外を拒否する。試験callbackはhelperが登録したものだけ。監査自己試験で未登録portと新しいbrowser contextを検出する。
- compose project名は`flowc-`、compose pathはabsolute、新しいbind mount/anonymous volumeなし。volumeはnamedまたはtmpfs。`master-key-password`は実行ごとに`<project>-secrets`へ作成し、owner `10001:10001`・mode `0600`・`/run/secrets` ro mount。projectのcontainers/volumes/networksは後片付け後0件。
- FB-0の正負はCA信頼だけを変える。positiveは30秒以内にsent・1通。negativeはattempts 1以上、当該outbox row idの`SmtpTlsFailure/StartTls`、sent以外・0通。E4-OBSは共有readinessでは代替しない。
- `permit-reset`は承認済みSQL・宛先・列挙対象だけ。メール受領後、次の送信直前に限り、未消費permit/outboxは消さない。AE-6ではseed/resetしない。
- FB-2のspec件数は`6e5dd34` baselineと追加分の合計以上、skip 0。既存helper公開API・ログ検査を保ち、`PASSWORD`削除だけを例外とする。ログ追従終了後に全ログを再取得し、既存token形grepを行う。
- 長期の外部資格情報をE2E/CIに使わない。一時的なテスト値がtrace/screenshot/video/CI artifactに含まれることは許容し、隠す仕組みを追加しない。
- TOTP runnerはdefault CI外。isolated network、docker socketなし、cap_drop ALL、ro rootfs、Kratos public 14433への経路なし。real-TOTP specはこのunitでは追加しない。
- R-F旧RF-13/20〜23は版6 §9.2に置換される。AE-6をhourly phaseに置き、`fb0 positive → 1 → auth-hourly → 2`。hourlyは実時間で15回許可後の制限、test timeout 20分、job timeout 120分。F-5後にdefault CI全体を通す。FB-8/replica/hold/停止点試験は撤回済み。

## Verification

`A2a-U`, `A2a-M`, `AE-R`, `AE-RL`, `AE-6`, `FB-0`〜`FB-7`を実装済みphaseごとに実行し、F-5後にdefault mode全体を実行してください。zero-testを合格扱いにせず、skipは0件。`git diff --check`とissue body validationも実施してください。実行していない検査は未確認と明記してください。

## Related Links

- [Frontends MX #69](https://github.com/ShuttlePub/shuttlepub-frontends/issues/69) — merge済み
- [Emumet E3 #144](https://github.com/ShuttlePub/Emumet/issues/144) — merge済み
- [Emumet E4 #143](https://github.com/ShuttlePub/Emumet/issues/143) — merge済み
- [Emumet E5 #151](https://github.com/ShuttlePub/Emumet/issues/151) / PR #153 — merge済み

## Knowledge Maintenance

- Intent placement: 既存のauth-flow decision。new nodeなし。
- ADR / diagram: none.
- Docs: 計画版6 §3 F2a/R-Fで明示された変更だけ。
- Closeout writeback: このpacketでは要求しない。

## Guide Reachability (G645)

no new role-facing surface.

## Base Branch Policy

Policy: `direct-main`
Expected PR base branch: `main`
