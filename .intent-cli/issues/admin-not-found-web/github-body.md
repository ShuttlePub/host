## Goal

shuttlepub-frontends の emumet-web で、(1) SSR が `/admin` の範囲 (先頭の segment が `admin`) と実在する管理画面を区別し、ADMIN と確かめられた人にだけ管理画面を 200 で返し、未ログイン・admin でない人 (moderator を含む)・確かめられない場合は 404 の NotFound にします (D125)。(2) admin の Route から `/login` へ送りません。(3) Route にならない URL を HTTP 404 にし、emumet-web の NotFound を「404」「ページが見つかりません」にそろえます (Q-F0-2・Q-F0-3 の回答 b)。これはフロー C の実装単位 F0 です。

## Why This Slice Exists Now

- D125 は「admin でない人 (moderator を含む) には 404」と決めています。いまの emumet-web は SSR が常に 200 を返し、未ログインの人は `/login` へ送られ、admin でない人にも 200 の画面が返ります。
- F0 を先に出し、後続の F2a・F2b・F1 が同じ Route と判定の上に積めるようにします。F0 は MX (`link-consent-mock-v9-web`、shuttlepub-frontends#69) のマージの後にマージします。実装は並行してよく、MX は visual の 4 ファイルだけが重なります。

## Current Observed State

調査基準: shuttlepub-frontends origin/main `8a5cd7976efe168c434067ff2cd325caa7cba2f9`、Emumet `8a3e4dd`。子は実装開始時の `main` の 40 桁 SHA を PR に記録し、下の観察が変わっていないか確かめてください。

- `index.ts` の SSR は `/admin/registration`・`/admin/webhook` の完全一致のときだけ状態を読み、`serveSSR` は常に 200。`bff/admin-ssr.ts` は未ログイン・401・一時障害を `null` にして取得をクライアントへ回し、admin でない人は `isAdmin=false`。
- admin の Route は保護された画面で、未ログインの人を `/login` へ送る (`Model.purs` の `isProtectedRoute`、`Client/Update.purs`)。`Client/Admin.purs` の `ViewerLoaded` は session を見ずに `isAdmin = Just granted` を入れる。
- NotFound は `packages/ui` の部品 (「404」と「Page not found.」)。emumet-web では `View.purs` と `View/Admin.purs` だけが使う。
- routing-duplex 0.7.0 の `sum` は各分岐に `end` を付けるので `/admin/registration/x`・`/admin/registration/` は NotFound。segment は decode されるので `/%61dmin/registration` は AdminRegistration。
- `check.yml` の emumet-web は `renderPage` だけを宣言した `dist/server.d.ts` で tsc。上流の時間切れの既定は 10 秒で、viewer と gate は直列。Bun.serve の idleTimeout も既定 10 秒。
- visual (`capture.ts`) は文書を 200 と決め打ちし、400 以上の応答と console error を失敗にする。baseline (main) もブランチの driver で撮る。
- SSR より前に、静的ファイル・`/graphql`・`/__mock/*`・`/auth/*`・`/oauth2/consent*` が処理され、残りはすべて `serveSSR` に届く。

## Accepted Baseline You May Assume

- admin の正本は Emumet `GET /api/v1/me` の roles (Keto の `Instance#admins` / `moderators`)。MODERATOR は admin ではない。Emumet と `emumet-revision` は変えない。
- Q-F0-2 (b): emumet-web の 404 の文言をすべて「ページが見つかりません」にする (`packages/ui` は変えない)。Q-F0-3 (b): emumet-web の NotFound をすべて HTTP 404 にする。nav の差 (承認済みモック v11 は「設定」と利用者名だけ) は対象外で、既知の差のままにする (フロー C 共通)。
- 親が確定した制約 F0-1〜F0-9・F0-V・F0-T・F0-P と共有制約に従います (下の表)。

## Target Repo / Path / Part

Repository: `ShuttlePub/shuttlepub-frontends`

- Target paths: `apps/emumet-web/index.ts`, `apps/emumet-web/bff/admin-ssr.ts`, `apps/emumet-web/bff/admin-ssr.test.ts`, `apps/emumet-web/bff/admin-ssr-http.test.ts`, `apps/emumet-web/bff/registration-gate-admin-ui.test.ts`, `apps/emumet-web/src/Server.purs`, `apps/emumet-web/src/App/View/NotFound.purs`, `apps/emumet-web/src/App/View.purs`, `apps/emumet-web/src/App/View/Admin.purs`, `apps/emumet-web/src/App/Model.purs`, `apps/emumet-web/src/Client/Update.purs`, `apps/emumet-web/src/Client/Admin.purs`, `apps/emumet-web/test/Test/Main.purs`, `apps/emumet-web/test/Test/UpdateSpec.purs`, `apps/emumet-web/e2e/run.sh`, `apps/emumet-web/e2e/support/stack.ts`, `apps/emumet-web/e2e/tests/admin-not-found.spec.ts`, `apps/ui-catalog/visual/screens/cases.ts`, `apps/ui-catalog/visual/screens/features.ts`, `apps/ui-catalog/visual/screens/capture.ts`, `apps/ui-catalog/visual/screens/screens.test.ts`, `.github/workflows/check.yml` (emumet-web の d.ts の 1 手順だけ)

Target part: SSR の状態 (200 / 404)・本文・gate の取得の決め方、admin の Route の `/login` への転送の除去、emumet-web の NotFound の文言、それらの試験・visual・実 E2E (GA-2)。

## In Scope

### 振る舞い

**3 つの区別**: (a) admin の範囲 (TS `isAdminArea`): 先頭の segment を decode した値が `admin`。(b) 実在する管理画面 (PS `isAdminPagePath`): path (クエリを含む) を `routeCodec` で解釈した結果が `isAdminRoute`。(c) Route になる path (PS `isKnownPath`): 同じ解釈が成り立つ (`isAdminPagePath` が真なら真)。session・Emumet を読むのは (a) か (b) に入る (範囲内) ときだけ。

**SSR (範囲内)**:

| 条件 | gate の取得 | 状態 | 本文 |
|---|---|---|---|
| 実在する管理画面で SSR が ADMIN を確かめ、gate を取れた (または一時障害) | する | 200 | 管理画面 (一時障害なら枠だけ)。強制開放中の警告帯も SSR で出す |
| 実在する管理画面で gate が 403 / 401 | する | 404 | NotFound (403 は `forbidden=true`、401 は `isAdmin=false`) |
| 実在する管理画面ではない | しない | 404 | NotFound (ADMIN なら nav は admin 用のまま) |
| 未ログイン・世代違い・token の期限切れ (Emumet は呼ばない) | しない | 404 | NotFound (未ログインなら nav に Login) |
| `/me` が 401・403・5xx・時間切れ・契約違反、または roles が空か MODERATOR だけ | しない | 404 | NotFound。「管理」とベルは出さない |

- 200 は `isAdminPagePath(path) && state.isAdmin` のときだけ。範囲内の応答は `Cache-Control: no-store`。直列化は `username` (null を許す)・`isAdmin`・`forbidden`・`gate` だけ。

**SSR (範囲外)**: `isKnownPath` が真なら今のまま 200。偽 (`/visual-route-not-found`、`/settings/`、処理されなかった `/auth/*` など) は 404 の NotFound。どちらも session・Emumet を読まず、Cache-Control・時間の上限は変えない。状態は `routeCodec` の解釈だけで決める (TS に path の一覧を持たない)。

**文言**: emumet-web の NotFound は範囲内・範囲外・SPA のどれも、新しい `App.View.NotFound` で「404」と「ページが見つかりません」を出す。

**Route を足すとき (F2a 以降)**: `routeCodec` に足せば `isKnownPath` が真になる。admin の範囲の Route は `isAdminRoute` にも足す (忘れれば 404 のまま = fail closed)。`allRoutes` の足し忘れは SP-9 の網羅が、管理 Route の `isAdminRoute` の更新忘れは SP-9 の管理 Route の検査が止める。

**時間の上限**: 上流への要求は 1 件 `ADMIN_SSR_UPSTREAM_TIMEOUT_MS = 3_000` (本文の読み取りを含む)。`registrationGateTimeoutMs` に渡し、既存の `AbortSignal.timeout` が viewer と gate に付く。この signal が本文の読み取りも終わらせることは必須の条件 (HT-2b・3)。`Promise.race` など別の打ち切りで代えない。直列で最大 6 秒で、Bun.serve の idleTimeout の既定 10 秒より短い。

**SPA**: admin の Route では `/login` へ送らず、未ログインと分かった時点で `isAdmin = Just false` にして NotFound を出す。session がない間は `ViewerLoaded` を適用しない (失効の後に古い `true` が届いても管理画面は戻らない。正規の `SessionLoaded` の後に viewer を取り直せば戻る)。

### 変更するファイル

- BFF: `bff/admin-ssr.ts` (`username: string | null`、`isAdminArea`、`ADMIN_SSR_UPSTREAM_TIMEOUT_MS`、`createAdminSsrClient`、`createSsrHandler`。`isAdminPath` は削除)、`index.ts` (SSR の節だけ。`adminSsrCaller` と `createSsrHandler`。Bun.serve の設定と route の順序は変えない)。mock では既存の `sharedMockEmumetClient`、実モードは有効な session のときだけ `createAdminSsrClient`。
- PureScript: `Server.purs` (`username :: Maybe String`、`isAdminPagePath`、`isKnownPath` を export)、`App/View/NotFound.purs` (新規。`packages/ui` と同じ構造・class で p だけ「ページが見つかりません」)、`App/View.purs`・`App/View/Admin.purs` (NotFound の import を替えるだけ)、`App/Model.purs` (`isProtectedRoute` は `isAdminRoute r` なら `false`)、`Client/Update.purs` (`resetAdmin` で入れる値を `emptyAdminModel { isAdmin = Just false }` にする 1 行)、`Client/Admin.purs` (`ViewerLoaded` の granted を `isAdmin && not admin.forbidden && isJust model.session` にする)。
- CI: `check.yml` の emumet-web の d.ts の手順 (50 行付近) の printf に `isAdminPagePath`・`isKnownPath` の宣言を足す。ほかの app の行は変えない。
- 試験: `bff/admin-ssr.test.ts`・`bff/admin-ssr-http.test.ts` (新規)、`bff/registration-gate-admin-ui.test.ts` (`isAdminPath` を外し、`loadAdminSsrState` の呼び出しを新しい引数にする。`null` の検査は `isAdmin:false` に)、`test/Test/Main.purs`・`test/Test/UpdateSpec.purs` (追記)。
- visual・実 E2E: 下の「試験」。

### 試験

- **bun (状態、`admin-ssr.test.ts`)**: AS-1 `isAdminArea` の表 (真: `/admin`・`/admin/`・`/admin/registration/x`・`/%61dmin/registration`。偽: `/administrator`・`/Admin`・`//admin`・`/admin%2Fx`・`/%E0`・`/`)。AS-2 範囲外では caller も Emumet も 0 回。AS-3 未ログイン。AS-4 期限切れは username を保ち `isAdmin:false` で Emumet は 0 回。AS-5 roles が `[]` か `[MODERATOR]` なら `isAdmin:false` で gate は 0 回。AS-6 ADMIN で述語が真なら gate を取り (強制開放の fixture では `gate.overrideActive=true`)、偽なら gate は 0 回。AS-7 viewer が 401・403・503・`EmumetUnavailableError`・契約違反なら `isAdmin:false`。AS-8 gate が 403 なら `forbidden:true`、401 なら `isAdmin:false`、503 なら `isAdmin:true` で gate は null。
- **spago (`Main.purs`・`UpdateSpec.purs`)**: SP-1・2 `/admin/registration` の未ログイン (`404` と `href="/login"`、`admin-page`・「管理」・ベルなし)・admin でない人 (NotFound)・文言 (「Page not found.」なし)。SP-3 `isAdminPagePath` の表 (真: `/admin/registration`・`/admin/webhook`・`/%61dmin/registration`・`/admin/registration?x=1`。偽: `/admin`・`/admin/`・`/admin/registration/`・`/admin/registration/x`・`/Admin/registration`・`/`)。SP-4 各 path × 各状態で「`admin-page` の有無」＝「`isAdminPagePath p && isAdmin`」と「NotFound を描くか」＝「上の表で 404 か」(警告帯を含む)。SP-5 未ログイン・admin でない人・forbidden の HTML に gate のキー名 `overrideActive`・`enforcementVerified` がない (対照の gate を持つ admin にはある)。SP-6 確認済み session の `SessionExpired`、未確認 session の `SessionFailed` の後の `Admin (ViewerLoaded true)` が効果 0 件で `isAdmin == Just false` のまま、確認済み session への古い `SessionFailed` は無視。SP-7 対照: `SessionLoaded` の後は viewer を取り直せば管理画面が戻る。SP-8 session のない admin の Route で `SessionFailed`・`SessionExpired`・`UrlChanged` を受けても route は変わらず効果 0 件 (Home の `SessionFailed` は Login へ送る回帰)。SP-9 `isKnownPath` の表 (真: `/`・`/login?return_to=%2F`・`/settings?x=1`・`/accounts/new`・`/accounts/acc_01`・`/help/username`・`/admin/registration`。偽: `/visual-route-not-found`・`/settings/`・`/accounts`・`/accounts/a/b`・`/Login`・`/admin`)、`routeIndex` (ワイルドカードなしの case) で `allRoutes` の網羅と往復、各 Route `r` の `p = print routeCodec r` の先頭の segment が `admin` なら `isAdminRoute r` と `isAdminPagePath p` がともに真 (管理 Route の代表値を足して `isAdminRoute` だけ更新しなければ失敗する)。
- **bun (HTTP、`admin-ssr-http.test.ts`)**: `index.ts` と同じ既定の `Bun.serve` に `createSsrHandler` を載せ、上流は fixtures を返す偽の Emumet (client は `createAdminSsrClient`、描画は注入)。HT-1 未ログイン・admin でない人・moderator は 404・`no-store`、admin の `/admin/registration`・`/%61dmin/registration` は 200 で gate を要求、`/admin/registration/x`・`/admin` は 404 で gate 0 件、範囲外の `/` は 200 で `no-store` も上流への要求もない。HT-2 `/me` が応答しない 2 つの場合 (a ヘッダーを返さない、b ヘッダーの後で本文が止まる) で 404、経過は 3 秒以上 10 秒未満。HT-3 gate が応答しない場合は 200 (枠だけ) が 10 秒未満、gate が 401・403 のヘッダーの後で本文を止めても `safeText` が signal で終わり 404 が 10 秒未満。HT-4 `2 * ADMIN_SSR_UPSTREAM_TIMEOUT_MS + 1_000 < 10_000` と `index.ts` に `idleTimeout` がないこと。HT-5 範囲外: `/visual-route-not-found`・`/settings/` は cookie の有無によらず 404、`/`・`/settings?x=1`・`/accounts/acc_01` は 200。どれも caller 0 回、上流への要求 0 件、`Cache-Control` なし。
- **visual**: `cases.ts` に `ScreenFeature` の `"emumet-not-found-404"` と任意の `documentStatus?: 404` を足し、既存の `admin-not-found-for-member` と Emumet `not-found` に付ける (この 2 case には `requires` を付けず、旧 baseline でも撮影して skip させない)。case `admin-not-found-signed-out` (`/admin/registration`、`authenticated:false`、`documentStatus:404`) を足す。`features.ts` に `featuresFromEmumetNotFoundProbe(unknownStatus, adminStatus)` と `expectedDocumentStatus(item, features, side)`。`capture.ts` は cookie なしの probe (`GET {emumet}/visual-route-not-found`・`GET {emumet}/admin`) と、404 を許すのを期待値が 404 の case の主文書 (main frame・navigation・`document`・URL が `${server.url}${item.path}`・状態 404 のすべてを満たす応答) だけにする。console error の `Failed to load resource:.*404` も、期待値が 404 で location の URL が同じときだけ数えない。静的資産・API・別の URL・子フレームの 404 と条件外の状態は従来どおり失敗。`prepareAdminScreen` は signed-out も member と同じく検査する。`screens.test.ts` は全件数と admin の件数を各 +2 (MX の後の総件数 + 2)、username の baseline 試験の除外にこの機能を足し skip 24・全件ログイン済みを保つ。probe・`expectedDocumentStatus`・`selectCases`・例外の判定の試験で、通常の case・旧 baseline の既存 2 case (200)・branch の既存 2 case と signed-out (404)・同じ URL の子フレーム、静的資産、API、`documentStatus` のない case の 404 が失敗になることを確かめる。
- **実 E2E (GA-2、`e2e/tests/admin-not-found.spec.ts`)**: `stack.ts` に `KETO_WRITE` と `grantInstanceRole` (`PUT /admin/relation-tuples`)、`run.sh` の phase 1 にこの spec を足す。ログインは既存の helper だけ。GA-2b〜2e は文書の要求の前に、ログイン済みの側は `/auth/session` が 200 で `username` が本人 (`newUser` の照合先は LO-2 と同じ本人の `email`)、`viewer { accountId instanceRoles isAdmin }` が期待どおり (2b・2e の非 admin は `[]`・false、2c は `[MODERATOR]`・false、2d は ADMIN を含む・true で `registrationGate { revision }` の取得が成功)、未ログインの側は `/auth/session` が 401 であることを確かめる (対象文書の SSR から Emumet を呼ぶことは許さない)。GA-2a〜2e は hydration 後の DOM ではなく元の SSR 応答の `template-state` を検査する (2a〜2c・2e は `admin` の `gate`・`webhook` の `tag` が `NotLoaded`、`notifications`・`failures` が空。2d は `gate` の `tag` が `Loaded` で `overrideActive` を含む)。GA-2a 未ログインの `/admin/registration`・`/admin`・`/admin/x/y` は 404・URL 不変・`a[href^="/admin"]` 0 件。GA-2b・2c の `/admin/registration`・`/admin/webhook` は 404 で `/` は 200。GA-2d admin は `/admin/registration` が 200 で admin-page と「管理」が出て、`/%61dmin/registration` (`page.request.get`) は 200、`/admin`・`/admin/registration/x` は 404。GA-2e 範囲外 (未ログインと admin でない人) の `/visual-route-not-found`・`/settings/` は 404 で「404」「ページが見つかりません」があり「Page not found.」はない。`/` と (admin でない人の) `/settings` は 200。
- **回帰**: `emumet-web-link-consent-real-e2e` の phase 1 と phase 2 が skip 0 で通る (件数は「MX の後の main + GA-2」)。`check.yml` の purs-tidy、spago、bun test (emumet-web・auth-bun・ui-catalog)、tsc が通る。

## Out Of Scope

- C-40、C-42〜C-47 (C-41 自体は除外しない)、15 分判定、2 段階認証、新しい画面・状態、`/admin/reports`、nav の差の解消、SSR での refresh、GA-1・3〜5 (F1)。
- 既存の Route の中でデータがないこと (`/accounts/<存在しない id>` など。200 のまま)。`packages/ui` と Booskiff・ShuttlePub の NotFound。
- SSR より前の処理 (静的ファイル・`/graphql`・`/__mock/*`・`/auth/*`・`/oauth2/consent*`)、Emumet の `/api/v1/admin/*` の認可、`openapi`・`generated`・`packages/*`、`Route.purs`、`bff/auth-generation.ts`、Emumet と `emumet-revision`。
- PR のマージ、`automation pr-transition --transition approved`、closeout、claim の release は、MX (#69) のマージと最終レビューの後に親が行う。
- 画面の文言・配置・モックを host に保存すること (host には置かない)。

## Standalone Child Issue Contract

この issue の子 PR は、shuttlepub-frontends で、emumet-web の SSR を次のようにします。`/admin` の範囲 (先頭の segment が `admin`) では、実在する管理画面で ADMIN と確かめられ gate を取れた人にだけ 200 を返し、未ログイン・admin でない人 (moderator を含む)・確かめられない場合 (期限切れ、`/me` の失敗・時間切れ、gate の 401・403) は 404 の NotFound にします。範囲外では、Route にならない URL を HTTP 404、なる URL を 200 のままにします (session・Emumet は読まない)。SPA では admin の Route から `/login` へ送らず、session がない間は遅れて届いた viewer の応答を取り込みません。emumet-web の NotFound は「404」「ページが見つかりません」にそろえます。上流への要求は 1 件 3 秒、本文の読み取りも既存の timeout signal で終わらせ、10 秒以内に応答を返します。bun・spago・visual・実 Kratos の E2E (GA-2) の試験を足し、MX (#69) のマージの後に rebase してからマージします。

## Acceptance Criteria

- AC-1 状態・本文・gate の取得: 範囲内 (先頭の decode 済み segment が `admin`、または実在する管理 Route) では、実在する管理画面で SSR が ADMIN を確かめ gate を取れた (一時障害を含む) ときだけ 200。gate が 403 / 401、実在しない管理 URL、未ログイン・世代違い・token の期限切れ、`/me` の 401・403・5xx・時間切れ・契約違反、roles が空か MODERATOR だけ、は 404 の NotFound。gate を取るのは 200 になる場合だけで、200 は PureScript の描画と同じ解釈 (`isAdminPagePath && isAdmin`) と食い違わない。範囲内の応答は `Cache-Control: no-store`。
- AC-2 未ログインの人を admin の Route から `/login` へ送らない (SSR・SPA)。SPA では未ログインと分かった時点で `isAdmin=Just false` にして NotFound を出す。
- AC-3 admin でない人・moderator・未ログインの人の HTML に gate のデータ・「管理」・ベルがない。hydration 後の DOM だけでなく、元の SSR 応答の初期 Model (`template-state`) も検査する。GA-2b〜2e では文書の要求の前に、ログイン済みの側の本人 (`/auth/session` の `username` ＝ 本人の `email`) と roles、未ログインの側の `/auth/session` 401 を確かめる (対象文書の SSR から Emumet を呼ばせない)。
- AC-4 管理画面と警告帯は今と同じで、エンコードした URL (`/%61dmin/registration`) でも同じ。visual の期待する結果は case の id で次のとおり: Emumet `not-found` は文言の変更による差分 2 枚、`admin-not-found-for-member` は文言の変更による差分 2 枚、`admin-not-found-signed-out` は New 2 枚、認可済みの管理画面・警告帯を含むそのほかの既存の case は差分 0。既存の 2 case は旧 baseline でも撮影し skip させない。
- AC-5 適用された失効 (確認済み session の `SessionExpired`、SSR 由来の未確認 session の `SessionFailed`) の後の古い `ViewerLoaded true` で、管理画面も導線も戻らない (効果 0 件)。正規の `SessionLoaded` の後に viewer を取り直せば戻る。確認済み session への古い `SessionFailed` の無視は変えない。
- AC-6 `/me` の時間切れ (本文の停止を含む)・gate の 401・403 の本文の停止は 404、gate の一時障害は 200 が、既存の timeout signal (`ADMIN_SSR_UPSTREAM_TIMEOUT_MS` = 3 秒) だけで 10 秒以内に応答として届く。別の打ち切りで代えない。
- AC-7 変えたファイルが Target paths (と下の例外表) の範囲に収まる。MX (#69) の後にマージし、MX の squash の diff と rebase の結果を PR に書く。
- AC-8 実 Kratos の E2E (`emumet-web-link-consent-real-e2e`) の phase 1 と phase 2 が skip 0 で通る (件数は「MX の後の main + GA-2」)。purs-tidy、spago、bun test (emumet-web・auth-bun・ui-catalog)、tsc が通る。C-41 の照合 (desktop・mobile) に判断待ちがない (nav の差は既知の差として PR に書く)。
- AC-9 emumet-web の NotFound (範囲内・範囲外・SPA) はすべて「404」「ページが見つかりません」で「Page not found.」なし。範囲外は Route にならない URL が HTTP 404、なる URL が 200 で、どちらも session・Emumet を読まず Cache-Control も変わらない。`packages/ui`・Booskiff・ShuttlePub は不変。visual は AC-4 の区分どおり、GA-2e は AC-3 の事前確認の後に行う。

### 例外 (Q-F0-1。共有ファイルの担当表への例外)

| 対象 | 例外の内容 | 制限・その後 |
|---|---|---|
| `Model.purs` (`isProtectedRoute`)、`Client/Update.purs` (`resetAdmin` の 1 行) | 担当の順を F0 → F2a → F2b → F1 にする | F2a は rebase で取り込む |
| `cases.ts`、`screens.test.ts` | 「追記だけ」の例外。既存の case (`admin-not-found-for-member` と Emumet `not-found`) と既存の検査 (全件数・admin の件数・username の除外) を変える | AC-4 の範囲だけ |
| `capture.ts`、`features.ts` | 「追記だけ」の例外。文書の状態と主文書の 404 の検査を変える | 主文書だけ |
| `e2e/run.sh`、`support/stack.ts`、新しい spec | GA-2 を先に確かめるためだけに使う | 認証基盤の移行は F2a に残し、F2a の移行対象に GA-2 の spec も含める。F1・IT-2 で GA-2 をもう一度行う |
| `check.yml` の emumet-web の d.ts の 1 手順 | d.ts に関数を 2 つ足す | ほかの app の行は変えない |

## Confirmed Constraints (plan-review 確定。追加も緩和もしない)

| ID | 内容 | 検証 |
|---|---|---|
| F0-1 | 範囲内の 200 は `isAdminPagePath` が真で SSR が ADMIN を確かめたときだけで、ほかは 404。gate の取得・描画・状態は同じ解釈から決める (D125、CC-4) | AS、SP-4、HT-1、GA-2 |
| F0-2 | 確かめられなければ 404 (fail closed)。admin の Route から `/login` へ送らない。期限切れの SSR では Emumet を呼ばない | AS-3〜8、SP-8、GA-2a |
| F0-3 | admin でない人・未認証・認可できない人に「管理」・ベル・admin のデータを出さない。本文は `App.View.NotFound`。確かめた admin が実在しない URL を開いたときの nav は admin 用でよい (C-41) | SP-1・2・5、visual、GA-2 |
| F0-4 | 範囲外で変えるのは Route にならない URL の状態 (200→404) と NotFound の文言だけで、Route になる URL の状態・本文・時間の上限・Cache-Control、SSR より前の処理、`packages/ui` は変えない (CC-15)。状態は `isKnownPath` だけで決め (TS に path の一覧を持たない)、session・Emumet を読まない。管理 Route の代表値を足して `isAdminRoute` だけ更新しなければ SP-9 が失敗する | 差分、SP-9、HT-5、GA-2e、visual |
| F0-5 | admin の正本は Emumet の `/me` (Keto)。MODERATOR は admin ではない。mock は有効な session に既存の共有 client を使い、実 client を作らない | AS-5、GA-2c |
| F0-6 | MX (#69) の後にマージし、L1 (`index.ts`・`auth-generation.ts`・`/login?return_to`・visual の `{cases,capture}.ts`) の回帰を通す (CC-6) | PR、CI |
| F0-7 | C-40、C-42〜C-47、15 分、2 段階認証、新しい画面や状態を足さない (CC-14) | 差分 |
| F0-8 | SSR の上流への要求は 1 件 3 秒以内、直列で 2 件までとし、合計を Bun.serve の idleTimeout の既定値より短く保つ。本文の読み取りも既存の timeout signal で終わらせ、別の打ち切りで代えない (HT-2b・3 が通らなければ未達) | HT-2〜4 |
| F0-9 | session がない間は、admin の判定の応答を取り込まない | SP-6・7 |
| F0-V | visual の 404 の例外は期待値 404 の主文書だけ。通常の case は常に 200。旧 baseline の既存 2 case は 200 で撮影し、signed-out だけ skip。機能のない branch は失敗。MX の後の総件数・admin 件数に各 2 件追加。文言差分 4 枚・New 2 枚・その他差分 0 | `screens.test.ts`、probe、判定の試験、両側の撮影 |
| F0-T | GA-2a〜2e の利用者と roles の前提を確認し、元の SSR 応答の初期 Model と hydration 後の DOM を検査する。実 E2E は両 phase とも skip 0 | Playwright report、CI、visual |
| F0-P | 変更範囲は Target paths と上の例外表に限る。CI の変更は d.ts の 1 手順だけ。PR は MX の後にマージし、マージ確認の後に closeout する | PR の差分、MERGED・squash SHA |

共有制約: CC-3 (製品の 2 段階認証と NIST AAL を区別)、CC-4 (`/admin` 全体で未ログイン・非 admin に 404。未設定 admin の C-40 と C-42 は F1)、CC-6 (共有ファイルは担当表と例外表に限る。MX を先にマージ)、CC-14 (必須試験未実施・判断待ちを残して完了にしない。承認済みモック v11 の C-41 を desktop・mobile で照合し、nav の差を既知の差として記録)、CC-15 (既存の administrate API の認可は変えない)、CC-19 (未回答の Q・L を先行実装しない)、IT-a (F0 の GA-2 合格を F1 のゲート全体・IT-2 の合格として扱わない)。

## Verification

- `bun test` (emumet-web・auth-bun・ui-catalog)、`tsc`、`spago` のビルドと試験、`purs-tidy`、`git diff --check`。passed の件数を PR に示す (actual output pasted)。
- visual: AC-4 の区分 (Emumet `not-found` と `admin-not-found-for-member` は文言の差分 各 2 枚、`admin-not-found-signed-out` は New 2 枚、ほかは差分 0)。全件数は「MX の後の総件数 + 2」。
- 実 Kratos の E2E (PR の CI の `emumet-web-link-consent-real-e2e`): phase 1・phase 2 とも skip 0。GA-2a〜2e が report に出る。HT-2b・3 が通ること (通らなければ F0-8 未達で完了にしない)。
- C-41 の照合表 (desktop・mobile。nav は既知の差) と、着手時の main の SHA、MX の squash の `git diff --stat`、rebase 後の head、CI の URL を PR に書く。

## Related Links

- 決定 D125 (host `intents/shuttlepub/decisions/2026-12-19-emumet-key-admin-auth-flow.md`)。`registration-gate-admin-ui` (host `.intent-cli/issues/registration-gate-admin-ui/github-body.md`) の強制開放中の警告帯。
- 先行: MX `link-consent-mock-v9-web` (shuttlepub-frontends#69)。F0 は #69 のマージの後にマージします。
- 後続: F2a・F2b・F1 は F0 の判定 (`isAdminRoute`・`isKnownPath`・`ViewerLoaded` の境界) の上に積みます。
- モック: 親が保持します (v11 の C-41。host には置かない)。

## Knowledge Maintenance

- Intent placement: `registration-readiness-gate` の overview。新しい node は不要。
- ADR candidate: なし (決定は変えない)。
- Diagram candidate: なし。
- Docs update: なし (照合表・基準 SHA・MX の squash の記録は PR 本文に残す)。
- Closeout writeback expected: no。

## Guide Reachability (G645)

intent-cli のロール向けの新しい導線は追加しません (no role-facing surface)。

## Base Branch Policy

Policy: `direct-main`
Expected PR base branch: `main`

子 PR は shuttlepub-frontends の `main` に向けて開きます。PR 本文には `Closes #<この issue の番号>` を含め、実装開始時の `main` の 40 桁 SHA を記録してください。MX (#69) がマージされていなければ、今の `origin/main` に対して PR を作ってよく、MX の後に rebase します。マージはしないでください (親が MX の後に行います)。

## Additional Required Guidance

- 実装は `ShuttlePub/shuttlepub-frontends` だけで行い、host の packet・intent・queue・runs・契約正本を子リポジトリから編集しないでください。計画や制約に誤りや曖昧さを見つけたら、直さず親に戻してください。
- 宣言外のパスが必要になった場合は、黙って触らず、親に戻してください。記録にない決定を足さず、判断が必要な点は親に戻してください。
- 画面の文言・モックを repo の文書や host に保存しないでください。
- intent-cli から AI プロバイダを起動しないでください。ワークフローのラベル遷移は intent-cli で行い、手でラベルを編集しないでください。
