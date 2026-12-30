# auth-renewal-frontend-login Implementation Packet

## Goal

フローC単位AのF2aとして、shuttlepub-frontends のBFFとSPAにメールコードlogin、OAuth callbackの⑥/resume、旧Kratos sessionのbest-effort失効を実装し、password loginをreal/mock両方から削除する。同じPRにR-FのE2E基盤F-0〜F-5を含める。認証の判定はE5に委ね、BFF/SPAに判定を複製しない。

## Why

E3・E4・E5と、前提となるMX #70がマージ済みで、計画版6の依存順ではF2aが次の実装段階である。F2aはコード経路でlogin・本人確認を進め、⑥での2段目要求から安全に再開する。実Kratosを使うE2E基盤R-F F-0〜F-5も同じPRに含め、既存のswitch-account等の回帰をcode loginへ移行する。

## Current Baseline

- 設計正本: フローC単位A 詳細計画版6。元の対象基準はfrontends `6e5dd34`、Emumet `8a3e4dd`。実装開始時のmain SHAをPRに記録し、対象基準との差分があれば親に報告する。
- MX #70はmerge済み。E3 #144・E4 #143・E5 #151（PR #153、squash `8b4e1e6`）もmerge済み。
- R-F改訂3は承認済み。版6 §9.2はR-F改訂3との不一致を置換する正本である。

## Scope

### F2a product work

- BFF: codeの初回送信・再送・提出・2段目、login next、OAuth resumeを実装する。手続きは用途ごとの暗号化cookieだけで持ち、サーバー側のsession/storeを新設しない。Kratos flow id/csrfをブラウザへ返さない。
- callback: `state`、pending、世代、期限、OAuth error、codeの順で検査する。`second_step_required`だけresume cookieを作り、ほかのerrorは`/login?error=...`へ戻す。token交換後にE5 assuranceを照会し、成功した場合だけapp session/`ks`を発行する。
- 新しいKratos sessionができた要求だけで世代を進める。要求に旧`ory_kratos_session`が1つある場合は`logoutKratos`で失効を試みるが、失敗・Set-Cookieでlogin結果を変えない。
- SPA: 計画版6 §2.10のlogin遷移表だけを正とする。`then`は`passkey`/`done`の2値。C-51は全員同じ、2段目が要る場合だけC-53/C-54へ進む。
- password loginはreal/mockとも404にする。mock、単体試験、E2E、visual、既存fixtureを同じ契約へ移行する。

### R-F E2E infrastructure F-0〜F-5 (same PR)

| 段 | 実施範囲 | 完了証拠 |
|---|---|---|
| F-0 | `emumet-revision`、`compose.override.yml`、BFF container、run.shの起動骨格、TLS、`<project>-secrets` の `master-key-password`、合成後のvolume/bind/port検査、ログ/phase出力、`fb0.ts` | FB-0: E4-OBSのoutbox行IDに紐づくTLS negativeとpositiveが成立する |
| F-1 | ブラウザ要求監査と自己試験、Kratos public到達不能確認、Playwright/CIの必要な設定 | 監査自己試験、FB-1(a)(b)、FB-7 |
| F-2 | E2E helper (`stack.ts`, `world.ts`, mailbox、permit-reset等) をcode loginとlocalhost/T2 namespaceへ移行 | FB-1(d)〜(h)、FB-3 |
| F-3 | 既存specの移行、全specのaudit適用、回帰・ログ試験、phaseごとの実装済み部分の実行 | FB-1(c)、FB-2、FB-4、FB-5。既存試験の弱体化なし、skip 0 |
| F-4 | TOTP auto runnerの隔離枠・forwarder・manual手順。実TOTP specはこのunitで増やさない | FB-6の枠と `--phase totp` smoke |
| F-5 | AE-6をhourly phaseに置き、default mode全体を実行 | AE-6と全phaseのCI成功、skip 0 |

版6 §9.2を適用する。古いR-F案のFB-8/FB-8a/FB-8b、replica、`front`、`kratos-a/b`、`permit-a/b`、hold/停止点、再起動・並行性試験は削除済みであり、復活させない。R-F側に残すproxyは既存の`bff`（18081→18080）と`hydra`（14446→14445）のdrop-response/reset、制御口18090のみ。F2aの通常E2E BFFはKratos public `http://127.0.0.1:14433`へ直接接続する。`kratos`の計数listenerはF2bのAU-4観測用構成だけであり、このunitでは追加しない。

## Out of Scope

- Emumet、E5のassurance判定、E4/E3、passkeyと登録（F2b）、/adminの入場と本人確認（F1）、E6a、recovery、外部アカウント。
- R-F旧案のFB-8、複数BFF/replica、hold・停止点・並行/再起動試験、R-F基盤以外のfault-proxy機能。
- 承認済み計画にない要件、仕様数値やUXの追加、strong_satisfiedの扱いの決定記録。強い認証の意味をBFF/UIで新たに判定しない。
- `packages/auth-bun/**`、`bff/logout.ts`、同意画面、Emumetリポジトリの変更。計画版6 §3に明記されたF2a対象以外は変更しない。

## Accepted Constraints

正本は確定制約A-C4〜7、A-C9〜10、A-C12、A-C17、A-C20、A-C22とR-F確定制約RF-01〜04、08〜10、12、14〜19、24。要点:

1. F2aのloginはsession cookieも`refresh=true`も付けず、新session時だけ世代を進める。暗号化・固定長cookieが手続き状態の唯一の保存先。CSRF cookie/tokenは封印してBFFが持ち回る。
2. 送信は新flowを作りpermitは1回、結果不明時の同一要求中の照会は1回。flow残り660秒未満は送らない。cookieの書き直し、4つの提出結果区分、誤り/不明時の画面は版6 §2.1〜2.4どおり。
3. 旧Kratos session失効はbest-effortで、失敗時も応答を変えずSet-Cookieを返さない。callbackのstate/世代/期限を先に検査し、`consentReturnTo`等の戻り先検査を緩めない。
4. SPAは版6 §2.10に従い、2xx body/status/`NetworkError`でだけ分岐し、帯は「もう一度お試しください」と既存の一時障害帯の2つ。E5の503/判定を独自解釈しない。
5. 製品ログにコード、cookie、csrf、token本文、secret、宛先を出さない。E2Eの一時値の出力はR-F承認どおり許容し、隠す独自仕組みを作らない。長期の外部資格情報は使わない。
6. R-F接続先は`USE_MOCK=false`、`APP_ORIGIN=http://localhost:3000`、`URLS_LOGIN=http://localhost:18080/oauth2/login`、E2E BFF→Kratos public `http://127.0.0.1:14433`。cookieはhost-onlyでDomainなし。Emumet/BFF製品ソースは変更しない。
7. E2E browserはallowlistを全contextで監査し、登録callback以外を拒否する。project名は`flowc-`、compose pathはabsolute、新規bind/anonymous volumeなし、named volume/tmpfsだけ。`master-key-password`は実行ごとのnamed volumeにowner `10001:10001`, mode `0600`, ro mountし、後片付け後のproject資源は0件。
8. `permit-reset`は承認済み削除文・合成宛先・列挙された再送箇所だけで、メール受領後・次の送信直前に使う。未消費permitとoutboxは消さず、hourly上限試験では使わない。
9. FB-0のpositive/negativeはSTARTTLSを使い、negativeはoutbox row idに紐づくE4-OBSの`SmtpTlsFailure/StartTls`で判定する。CA信頼だけを変え、positiveは30秒以内に1通、negativeは0通。
10. FB-2は基準`6e5dd34`のspec数と今回の追加分以上、skip 0。既存ログ検査は追従を終えた後に全ログを再取得し、token形式grepを保つ。取り直し失敗・grep一致は不合格。
11. TOTP runnerはdefault CI外、isolated network・docker socketなし・cap_drop ALL・ro rootfs・Kratos public 14433へ非到達。real-TOTP specはこのunitで増やさない。
12. 長期の外部資格情報はE2E/CIに使わない。E2E一時値が成果物に出ることは承認済みで、隠す仕組みを追加しない。helperの公開APIは維持し、`PASSWORD`削除だけが例外。
13. R-F old RF-13/20〜23はそのまま適用しない。版6 §9.2に従い、AE-6をhourly phaseに置き、`fb0 positive → 1 → auth-hourly → 2`の順でdefault modeを検証する。hourlyは実時間の15回許可後の制限、seed/resetなし、test timeout 20分、job timeout 120分。F-5後にdefault CI全体を通す。FB-8/停止点設計は撤回する。

## Verification

### F2a tests

- **A2a-U** (fake Kratos/E4/E5, fixed clock): cookie sealing/length and all mutation conditions; gen 0/no procedure; permit/Kratos call counts; `sent_email` single lookup; 659/660/661 second boundary; submit timeout; display 59/60/61 seconds; CSRF persistence/refresh; old session logout behavior; callback ordering, resume, `ks`, assurance and logging.
- **A2a-M** (fake E5 + spago): S1-S5, V1-V3, T1, T3-T5, N1-N5 and Q1/Q2 from §2.10; all next values, screen transitions and banners; no C-53/C-54 on unavailable/restart; ignore non-2xx bodies.
- **AE-R** mock E2E: submit retry and abort; input remains and new code can log in.
- **AE-RL** real E2E: two sequential logins in same browser; previous Kratos session is 401 and second login succeeds.
- **AE-6** real hourly E2E: interval, 15 allowed sends then limit, and another client consuming the 60-second window. Do not seed/reset.
- Move the §6.2(a-d) existing fixtures and switch-account test as specified without weakening negative assertions.

### R-F evidence

- F-0: FB-0 positive/negative STARTTLS evidence tied to the outbox row id; record chosen CA delivery method.
- F-1: audit selftest, FB-1(a)(b), FB-7. Normal browser contexts must not reach Kratos public; namespace whoami behavior remains as specified.
- F-2: FB-1(d-h), FB-3.
- F-3: FB-1(c), FB-2, FB-4, FB-5; spec count is at least the `6e5dd34` baseline plus additions, and skip count is zero.
- F-4: FB-6 frame/smoke; no real-TOTP spec in the default CI.
- F-5: AE-6 in the hourly phase; run default mode after all phases are implemented. A zero-test Playwright phase is failure; do not use `--pass-with-no-tests`.
- Keep Playwright's established trace/screenshot/report/upload behavior; pass absolute, phase-specific output/report paths. Verify project-scoped cleanup leaves no containers, volumes, or networks.
- `git diff --check`; CLI packet/body validation before publication. Do not report an unexecuted test as passing.

## Knowledge Maintenance (G461)

- Intent placement: existing auth-flow decision; no new intent node.
- ADR: none.
- Diagram: none.
- Docs: only the documentation explicitly assigned to F2a/R-F in plan v6; no E5/F2b/F1 docs.
- Closeout learning: record tests and phase evidence; no writeback required in this packet.
- Guide reachability: no new role-facing surface.
