## Goal

shuttlepub-frontends の連携同意の画面 (フロー A) で、「別のアカウントでログイン」を**押した時点でログアウトし、別のアカウントで同じ接続元の同意を始め直せる**ようにします (D121)。BFF (`packages/auth-bun`、`apps/emumet-web`) の次の 3 つを実装し、実 E2E で確かめます。

1. **切替の経路**: `POST /oauth2/consent/switch` (CSRF → 発行 → Kratos の logout → 引換券の cookie `ratcap_switch` を付けて `/login?return_to=<同意 URL>` へ 303)。
2. **引換**: 同意の GET が 403 で、有効な券の cookie の `ref` が challenge と一致したときだけ、Emumet の引換 API を呼び、返った URL を検査して 302 する。失敗は既存の連携同意の失敗画面。
3. **認証世代** (emumet-web の実モードだけ): 押す前に始まった A の callback・応答・refresh の書き戻しが、押した後に A として認証されない仕組み。あわせて、SPA の oauth/start にいつも `prompt=login` を付ける (P0-4 の採用 2)。

画面・文言・新しい画面は**増やしません** (承認済みのものを変えない。C-A1)。決定は host の `intents/shuttlepub/decisions/2026-12-15-emumet-link-consent-flow.md` の D121、契約は host の `intents/emumet/contracts/link-consent-api/` (README の「別のアカウントでの続け方 (D121)」の BFF の扱いと `examples/E11.json`) が正です。決定・契約と本文が食い違えば、決定・契約が正です (誤りや曖昧さは直さず親に戻してください)。

## Why This Slice Exists Now

- U3 の実測で、同意画面の「別のアカウントでログイン」は、SPA のセッションがあるとき同じ challenge・同じアカウントに戻り、別のアカウントでは元の challenge が 403 になると分かっています。ユーザーは「押した時点でログアウトして、別のアカウントで同じ接続元の同意を始め直す」ことを決めました (D121)。
- Emumet 側の API は `link-consent-switch-account-server` (U7A、Emumet#138) が出します。**この単位は U7A と U6 (`link-management-web`、PR #61、`b8e296d`) の両方がマージされた後の main で、packet の公開・着手・PR を行います**。

## Current Observed State

調査基準は frontends origin/main `b8e296d` (U6 のマージ後) と、実装開始時の main です。子は実装開始時の `main` の 40 桁 SHA を PR に記録し、下の観察を確かめてください (違えば親に戻す)。

- **アイコン**は `<a class="ibtn">` で、`link-consent-view.ts` の 127〜129・557 行付近、`.ibtn` は 260 行付近、`#lc-form` は 647 行付近。外の form を指すボタンの前例は `RETRY_FORM_ID` (510・515・648 行付近)。`button{font:inherit}` は 141 行付近。
- **失敗画面**: link の GET で Emumet が 403 なら既存の失敗画面、410 `consent_expired` なら期限切れの画面 (`link-consent.ts` 147〜160 行付近、入口は `consent.ts` の `createConsentHandler`)。GET の通信失敗や扱いのない 5xx は汎用の 502 (`errorResponse`、`consent.ts` 143〜166 行付近、`consent-common.ts` 9〜28 行付近)。連携同意の失敗画面は別物の `renderResult` の `failed` (`link-consent-view.ts` 702〜706 行付近)。
- **emumet-web の `index.ts`**: `/auth/login` は 170〜265 行付近、`/auth/oauth/start` は 268〜300 行付近 (Kratos を確かめず `prompt` なし)、callback は 304〜406 行付近 (失敗は `/login?error=…`、state 不一致は `invalid_state`)、`/auth/session` は 410〜440 行付近 (refresh 時は session cookie だけ書く)、`/auth/logout` は 443〜507 行付近 (best effort)。U6 が `index.ts` で触ったのは import の 1 行 (33 行の後) と `/__mock/links/scenario` の block だけ。
- **session の読み手**は `getRealSession` の 3 か所 (`/auth/session`、logout、`adminSsrState`) と GraphQL の `adapter.getSession` (`bff/context.ts` 36 行付近)。書き戻しは `/auth/session` と Yoga の `onResponse` (`bff/server.ts` 38〜45 行付近)。`refreshWithHydra` は session を展開して返し、`unsealCookie<T>` は型を検査しないので、足した項目は unseal でも refresh でも残る。`PendingOAuth`・`AppSession` は auth-core の共有の型 (`types.ts` 1〜25 行付近)。
- **`/auth/oauth/start` に入る正規の経路**は、`/auth/login` が成功した後の `LoginSuccess` だけ (`Update.purs` 211〜219 行付近、`ReturnTo.purs` 63〜65 行付近)。e2e の `spaLogin` も必ず `kratosLogin` の後 (`world.ts` 61〜62 行付近)。
- **P0 の実測** (host の `intents/emumet/evidence/2026-12-19-switch-account-checks.md`): `prompt` なしの SPA の認可は Hydra のログインの記憶で A に戻る。`prompt=login` ならすべて B (**採用 2**)。接続元の再認可 (引換が返す URL) もいつも `prompt=login`。
- **Kratos の logout (未決。clarifications C6)**: P0-5 の実測で、今の BFF の `/auth/logout` は Kratos の logout の URL を cookie なしで叩くため、Kratos の session を失効させず (whoami は 200 のまま)、`ratcap_session` だけが消える。flow の取得と logout の URL の両方に cookie (session と csrf) を付けると 303 で whoami は 401 になる。**この単位の着手前に、lane がユーザーに確認して方針を決める** (切替用の `require-kratos` だけ正しくするか、通常の `/auth/logout` も同じ実装に直すか。決まった方針は packet に追記する)。**この packet は方針を決め打ちしていない**。
- **fault-proxy** は `bff` (BFF → Emumet) と `hydra` (Emumet → Hydra admin) の経路で `reset` と `drop-response` が使える (`e2e/fault-proxy.ts` 1〜10 行付近)。`psql` は `e2e/support/stack.ts` 174 行付近。U3 の e2e では Emumet の `HYDRA_ISSUER_URL` が `http://127.0.0.1:14444/`、BFF の `HYDRA_PUBLIC_URL` が `http://127.0.0.1:14444` (`e2e/run.sh` 99・123 行付近)。
- **ブラウザ**: この環境の P0 では、Playwright 同梱の chromium が使えず、`PLAYWRIGHT_CHROMIUM_PATH` に system の chromium を指定した (`e2e/playwright.config.ts` が対応)。

## Accepted Baseline You May Assume

- D121・契約 (README と E11)・P0 の実測は確定済みです。Emumet の API (発行・引換・G2・5′) は `link-consent-switch-account-server` (U7A) のマージで出ており、その squash commit を `apps/emumet-web/e2e/emumet-revision` に固定します。
- 契約の BFF の扱い (切替・cookie・引換の表・最初の GET の障害) は確定です。認証世代は契約の API には現れない BFF の実装です。
- 足りないものに気づいたら、黙って範囲を広げず、親に戻してください。

## Target Repo / Path / Part

Repository: `ShuttlePub/shuttlepub-frontends`

- Target paths:
  - `packages/auth-bun`: `src/consent.ts`、`src/link-consent-view.ts`、`src/link-consent-switch.ts` (新)、`src/index.ts` (export が要る場合だけ)、`link-consent.test.ts`、`link-consent-switch.test.ts` (新)、`contract/link-consent-api/**` (契約の写し)
  - `apps/emumet-web`: `bff/auth-generation.ts`・`bff/logout.ts` (新) とその `*.test.ts`、`e2e/emumet-revision`、`e2e/support/{stack.ts,world.ts}` (helper の追加だけ)、`e2e/run.sh` の phase 1 の一覧、`e2e/tests/same-tab-and-accounts.spec.ts` の RE-04 の describe (118〜175 行付近) だけ、`e2e/tests/switch-account.spec.ts` (新)
  - **共有の例外 `apps/emumet-web/index.ts`**: 触るのは次の 5 か所だけ。(a) `@shuttlepub/auth-bun` の import の一覧と、`./bff/admin-ssr.ts` の import の直後の行、(b) `handleRealAuth` の中身、(c) `adminSsrState` の実モードの分岐、(d) 定数 `sessionAdapter` と `consentHandler`、(e) `Bun.serve` の中にある consent の route の条件 1 行 (`/oauth2/consent/switch` を足す)。U6 の領域 (`isLinksScenario` の import と `/__mock/links/scenario`) と `handleMockAuth` には触れない。

Target part: 切替の route・引換・券の cookie・認証世代・SPA の `prompt=login`・実 E2E (`switch-account.spec.ts`)・bun の試験。

## In Scope

- **画面** (見た目は変えない。C-A1): アイコンを `<button type="submit" form="lc-switch" class="ibtn" aria-label title>` に変える (属性の値は今と同じ)。`#lc-form` の外に `<form id="lc-switch" method="post" action="/oauth2/consent/switch">` を置く (中身は hidden の `consent_challenge` だけ)。`.ibtn` に `padding:0` を足す。visual の差分は 0、文言のキーの増減は 0。
- **切替の route** (`link-consent-switch.ts`、`POST /oauth2/consent/switch`): ① `passesCsrf`。② 戻り先 T を決める (challenge が `isConsentReturnTo` を通れば `/login?return_to=<同意 URL>`、通らなければ `/login`)。③ `switchAccount` がない (mock) ときは 303 T。④ 発行が 200 でない、または通信に失敗したときは、Set-Cookie を付けずに 303 T。⑤ `switchAccount.logout(req)` (`require-kratos`) が `ok:false` なら ④ と同じ。⑥ 成功したら、303 T に logout が返した削除 (Kratos・session・世代・PendingOAuth) と `ratcap_switch` を付ける。booskiff は `linkConsent` が false なので、この route はない。
- **券の cookie と引換** (`consent.ts`): `ratcap_switch` は `sealCookie({kind:"switch",v:1,ref:b64url(sha256(challenge)),ticket,exp})`、`Path=/oauth2/consent; HttpOnly; SameSite=Lax; Max-Age=1800` (https では `Secure`)。同名が複数・改変・`kind` 違い・期限切れは cookie なしとして扱う。引換を頼むのは、GET が 403 で、`switchAccount` があり、`ref` が URL の challenge と一致したときだけ。結果の扱いは契約の表のとおり (200 で検査に通れば 302 して cookie を消す。200 で検査に拒否・409 `switch_ticket_invalid`・410・422 は失敗画面で cookie を消す。403・409 `consent_in_progress`・5xx・通信の失敗・応答なしは失敗画面で cookie を残す)。
- **最初の GET の障害 (K2)**: `switchAccount` があり、有効な `ratcap_switch` の `ref` が URL の challenge と一致するときだけ、X の GET の通信失敗・5xx を、汎用の 502 ではなく既存の連携同意の失敗画面 (`renderResult` の `failed`) にして cookie を残す。引換は試さない (試すのは 403 のときだけ)。session・世代の cookie は変えないので B のまま。この経路に当たらない GET は今のまま。
- **URL の検査 (BFF)**: 絶対 URL で userinfo がない。origin が `new URL(HYDRA_PUBLIC_URL).origin` と一致する。pathname が「`HYDRA_PUBLIC_URL` の path (末尾の `/` を除く) + `/oauth2/auth`」と完全に一致する。`prompt` がちょうど `["login"]`。fragment がない。
- **認証世代** (emumet-web の実モードだけ。`bff/auth-generation.ts`・`bff/logout.ts`): `ratcap_auth_gen` は 32 B の乱数の base64url で、`Path=/; HttpOnly; SameSite=Lax` (https では `Secure`)、`Max-Age` なし。`POST /auth/login` 成功で新しい値を設定する (発行するのはここだけ)。`GET /auth/oauth/start` は読むだけで、今の世代を PendingOAuth に封印する (なければ空)。callback は `pending.gen` が要求の世代と違えば、token の交換の前に既存の `invalid_state` の分岐へ。一致したときだけ `gen` を引き継いで session を設定する (世代の cookie は書かない)。`/auth/session`・GraphQL (refresh を含む)・管理画面の SSR は、session の `gen` と世代の cookie が一致したときだけ有効 (不一致・どちらかがない・同名の cookie が複数のときは未認証で、Set-Cookie を出さない)。`POST /auth/logout` と切替の成功は、世代・PendingOAuth・session を消す。型は `AppSession & {gen?}`・`PendingOAuth & {gen?}` を emumet-web の中だけで使い、auth-core と auth-bun の共有の型は変えない。`auth-generation.ts` に、世代の cookie の関数と `getCurrentSession(req)`、`withGeneration(adapter)` (GraphQL 用。refresh・seal・clear は元のものに任せる)、`handleSessionRequest(req, deps)` (`/auth/session` を挙動を変えずに移し、refresh を差し替え可能にする)、callback での照合を置く。
- **`performLogout(req, mode)`** (`bff/logout.ts`): Kratos・token の失効・削除の順に行い、Set-Cookie の一覧を返す。`require-kratos` は Kratos の logout が成功しなければ (401 は成功とみなす) 何もせず `ok:false` を返す。`best-effort` は失敗しても続ける。**Kratos の logout の実装 (cookie を付けて成否を判定する) と、通常の `/auth/logout` を同じ実装に直すかどうかは、clarifications C6 の決定に従う**。
- **SPA の `prompt`**: emumet-web の SPA の `/auth/oauth/start` に、いつも `prompt=login` を付ける (P0-4 の採用 2)。
- **mock**: 変えない。
- **契約の写し**: `packages/auth-bun/contract/link-consent-api/**` を host の README と `examples/E1〜E11` の逐語の写しに更新する。`apps/emumet-web/e2e/emumet-revision` は U7A の squash commit にする。
- **試験**: bun の試験 (B-G1〜B-G4、B-S1〜B-S7)、実 E2E の `switch-account.spec.ts` (下)、`same-tab-and-accounts.spec.ts` の RE-04 の describe の 2 本を SW-1 と SW-F1 に置き換える。

## Out Of Scope

- Emumet の実装 (U7A)。画面・文言・新しい画面・visual の基準画像の変更、`CONSENT_RETURN_TO_PATTERN`・`ReturnTo.purs`・`safeReturnTo`・PureScript・`packages/auth-core` の変更 (C-A6)。booskiff 系、E1〜E10、`resume_token`。
- U6 の差分にあるファイル (上の例外を除く)、U9 (`link-management-org-name-web`) の担当 (`openapi/**`、`bff/emumet/**`、`schema.graphql`、`src/**`、`test/**`、ui-catalog)。
- Hydra の front-channel logout とログインの記憶の消去、`id_token_hint`・`login_hint` (既知の制限 L-2)、mock での切替、通常のログインの callback の失敗の改善、切替の前に始まった Kratos のログイン POST の遅延応答、押した時点より前の選択 POST をすべて無効にすること。
- 表にないファイルが必要になったとき、または U6 のマージで共有の例外 (a)〜(e) が U6 の領域と重なったときは、作業を止めて親に戻す。範囲外で見つけた問題は直さず、PR 本文と報告に書く。

## Standalone Child Issue Contract

この issue の子 PR は、frontends で、(1) 連携同意の画面の「別のアカウントでログイン」を押した時点で、引換券の発行 (Emumet) と Kratos の logout が成功したときだけログアウトし、`ratcap_switch` を付けて `/login?return_to=<同意 URL>` へ進む切替の route (`POST /oauth2/consent/switch`)、(2) 同意の GET が 403 で有効な券の `ref` が一致したときだけ引換を呼び、検査した URL に 302 する引換と、失敗の扱い (最初の GET の障害を含む)、(3) emumet-web の実モードの認証世代 (押す前に始まった A の callback・応答・refresh を A として認証しない) と、SPA の oauth/start のいつもの `prompt=login`、(4) 契約 `link-consent-api` (host の README と E1〜E11) の写しと `emumet-revision` の更新、(5) bun の試験と実 E2E (`switch-account.spec.ts`)、を届ける。画面・文言・新しい画面は増やさず、Kratos の logout の実装は clarifications C6 の決定に従う。受入は下の SW・B で、どれも実際に実行した結果で示す。

## Acceptance Criteria

**主な経路** (実 E2E)

- **SW-1 切替**: SPA と Kratos が A のときに押す。URL が `/login?return_to=X` になり、`/auth/session` と whoami は 401。B でログインすると、Y (Y≠X) に着く。Y の subject は B、一覧とアカウントの行も B。許可すると、state は元のまま、元の verifier で交換でき、link は B に付く。`/auth/session` は B。Kratos だけが A のときから始めても同じ結果。
- **SW-2 元に戻す**: 押した後に A でログインすると、X が A で表示される。確定すると、元の state と verifier で token を得られる。券は未消費 (SQL で確かめる)。
- **SW-3 他のタブ**: 押す前に開いていたタブを再読み込みすると、ログイン画面になり、GraphQL は UNAUTHENTICATED。
- **SW-4 見た目**: visual の差分は 0、文言のキーの増減も 0。`aria-label` と `title` は変わらない。`CONSENT_RETURN_TO_PATTERN`・`ReturnTo.purs`・`safeReturnTo` に差分はない。

**失敗と中止**

- **SW-F1**: `bff` 経路の発行を reset する → ログアウトせず、A のまま X に戻る。Set-Cookie はない。
- **SW-F2** (bun): Kratos の logout が `ok:false` を返す → cookie は 1 つも変わらない。
- **SW-F3a-1 最初の GET の障害 (K2)**: B でログインした後の X の最初の GET を、`bff` 経路の `GET /oauth2/consent` の reset (通信失敗) と、`hydra` 経路の consent request の GET の reset (Emumet が 5xx) の 2 通りで失敗させる。どちらも既存の連携同意の失敗画面 (汎用の 502 ではない)。引換は呼ばれない (proxy のログ)。`/auth/session` は B で、`/oauth2/auth` への遷移はない。cookie は残り、券は未消費 (SQL)。規則を外して再読み込みすると Y に進む。
- **SW-F3a-2 引換 API の障害**: `bff` 経路の redeem を reset する → 既存の失敗画面。`/auth/session` は B (A ではない) で、`/oauth2/auth` への遷移はない。cookie は残り、券は未消費 (SQL)。規則を外して再読み込みすると Y に進む。
- **SW-F3b 消費後の喪失**: `bff` の redeem を `drop-response` にする → 失敗画面になり、`used_at` は入っている。再読み込みしても失敗画面のままで、`/oauth2/auth` への遷移はなく、cookie は消える。
- **SW-F3c**: SQL で期限を切らせる → 失敗画面になり、cookie は消える。
- **SW-F4**: B の Kratos ログインの後、callback に `error=` を付ける → `/login?error=…` になり、`/auth/session` は 401 (A は戻らない)。ログインし直すと `/` に着く。
- **SW-F5 中止**: 押した後に何もしない → A は未ログインのまま。A でログインし直すと、SW-2 と同じになる。

**負例** (どれも再開への遷移は起きない。proxy のログと network で確かめる)

- SW-N1: cookie のないブラウザで、B が X を開く → 失敗画面で、引換は呼ばれない。
- SW-N2: cookie を改変する → 失敗画面と警告ログ。
- SW-N3: 引換が成功した後に B が X を開く → 403 の失敗画面で、引換は呼ばれない。A が開くと 410 の期限切れ画面。
- SW-N4: 別の challenge Z で 403 になる → `ref` が一致しないので、呼ばれない。
- SW-N5 (bun): mock では 303 `/login?return_to=X`。booskiff にはこの route がない。
- SW-N6 (bun): 引換が 200 でも、URL が origin 違い・path `/x/oauth2/auth`・`prompt` なしまたは `login consent`・fragment あり・userinfo あり のどれかなら、失敗画面・cookie の削除・警告ログで、302 はしない。

**旧セッションの復活** (それぞれ独立した context)

- **SW-R1 古い callback の要求**: タブ 2 で A の SPA の認可を始め、`page.route` で callback を捕まえて中止し、URL を控える。タブ 1 で押す。控えた URL を、(a) B がログインする前と、(b) B の callback の後に、タブ 2 で開く。(a) `/login?error=invalid_state`、交換なし、`/auth/session` は 401。(b) `invalid_state`、`/auth/session` は B のまま。どちらも A は返らない。
- **SW-R2 作られた後の callback の応答**: 押す前に、控えた要求を別の `APIRequestContext` から、その時点の cookie (A の PendingOAuth と gA) を付けて送り、A の session (gA) の Set-Cookie を得て保持する。押した後、(a) B の callback の前と、(b) その後に `addCookies` する。`/auth/session` は 401、GraphQL は UNAUTHENTICATED ((b) は B のログインし直しが要る)。A は返らない。
- **SW-R3**: 押す前に保存した A の session を、押した後に注入する → 401。
- **SW-R4 対照**: 別の context で、A の session と gA を両方注入する → A が返る (上の試験で検出できることの確認)。

**bun の試験**

- **B-G1**: 世代の不一致・欠落・重複 → 未認証になり、Set-Cookie も出ない。
- **B-G2**: `handleSessionRequest` の refresh (偽物) → Set-Cookie は `ratcap_session` だけで、`gen` は変わらない。
- **B-G3**: `createYogaHandler(withGeneration(createSessionAdapter(偽 Hydra)))` の refresh → 同じ結果。
- **B-G4**: callback は、世代なし・不一致で `invalid_state` (交換 0 回)。一致すれば `gen` が入り、世代は書かない。`/auth/login` は世代を設定する。logout と切替は、世代・session・PendingOAuth を消す。
- **B-S1〜B-S5**: 引換の結果の表の各行 (B-S5 は 403 のときに cookie を残すこと)。
- **B-S6**: 切替の route の ①〜⑥ の各分岐。
- **B-S7 (K2)**: 有効な券の cookie と一致する `ref` があるとき、GET の通信失敗と 5xx は、連携同意の失敗画面になる。cookie は残り、引換は 0 回。cookie がない・`ref` が一致しない・`switchAccount` がないときは、今のまま汎用の 502。

**SW-G 回帰と CI**

- `bun test` (auth-bun、emumet-web、booskiff)、`tsc`、`spago test`、visual が通る。U3 の 176〜225 行付近の既存の試験はそのまま通る。`kratosLogin` → `spaLogin` の既存の spec も通る。実 E2E は skip 0 で、report を証跡にする。
- 契約の写しは `diff -r` で E1〜E11 が一致する。`emumet-revision` は U7A の squash commit。
- **境界 (C-A12)**: 範囲外のことは直さず PR に書く。host に画面・モックは置かない。

**守る制約 (plan-review の確定制約のうち、この単位に関わるもの。緩めない)**:

- C-A1: 画面・文言・新しい画面を足さない。visual の差分 0、キーの増減 0、`aria-label`・`title` は不変。
- C-A2: 再開の URL は、引換のときに Emumet が取り直した `request_url` からだけ導く。ブラウザ・画面・`return_to` は使わない。
- C-A4: ログアウトは、発行が 200 で、Kratos の logout が成功した後だけ。それ以外は cookie を変えない。
- C-A5: 引換は、403 で有効な券の `ref` が一致したときだけ。最初の GET の通信障害・5xx (切替の経路だけ) は連携同意の失敗画面で cookie を残す。cookie は契約のとおり。A には戻さない。
- C-A6: 戻り先の検査、PureScript、auth-core、auth-bun の共有のセッションの部品は変えない。
- C-A7: 世代を発行するのは `/auth/login` だけ。callback、refresh、GraphQL は書かない。一致したときだけ有効。
- C-A8: SPA の `prompt` は P0-4 の結論 (採用 2) に従う。接続元の再認可はいつも `prompt=login`。
- C-A9: 契約を先に変え (host で済)、写しをバイト単位で一致させる。
- C-A10: U8 は U7A と U6 のマージ後の main で公開・着手・PR。`index.ts` は (a)〜(e) だけ。
- C-A12: 範囲外のことは直さず PR に書く。host に UI の仕様もモックも置かない。
- C-A13: 表 R の優先順位に従う (別の subject を許すのは引換だけ)。
- C-A14: URL は origin と path の完全一致で検査する (BFF 側は `HYDRA_PUBLIC_URL` 由来)。
- C-A15: 実 Hydra・ブラウザ E2E を含め、指定試験が skip 0 で通り、新規試験の実行記録を残す。

## Verification

- 上の SW・B の試験。`bun test` (auth-bun、emumet-web、booskiff)、`tsc`、`spago test`、visual。実 E2E は `EMUMET_CORE_DIR=<Emumet の checkout (emumet-revision)> bash e2e/run.sh` (apps/emumet-web から。この環境では `PLAYWRIGHT_CHROMIUM_PATH` が要ることがある) で skip 0。
- `diff -r <host の契約> packages/auth-bun/contract/link-consent-api` で差がないこと。
- `git diff --check`。

## Related Links

- 決定: host `intents/shuttlepub/decisions/2026-12-15-emumet-link-consent-flow.md` の D121
- 契約: host `intents/emumet/contracts/link-consent-api/README.md` の「別のアカウントでの続け方 (D121)」と `examples/E11.json`
- 事前実測: host `intents/emumet/evidence/2026-12-19-switch-account-checks.md`
- 未決: host `intents/emumet/clarifications/open.md` の C6 (Kratos の logout の実装方針)
- 前提: `link-consent-switch-account-server` (U7A、Emumet#138)、`link-management-web` (U6、frontends PR #61)
- backlog: `intents/emumet/packets/backlog.md` の `link-consent-flow` (RE-04)

## Knowledge Maintenance

- Intent placement: `intents/emumet/features/shuttlepub-link/overview.md`。新しい node は不要。
- ADR candidate: なし (決定は D121 に記録済み)。
- Diagram candidate: なし。
- Docs update: なし (契約の写しは docs ではなく contract の directory)。
- Closeout writeback expected: yes (マージ SHA、実 E2E の結果、Kratos の logout の決定を host の D121 の追記・clarifications・backlog に記録)。

## Guide Reachability (G645)

この slice は既存の同意画面の挙動の変更で、新しい role-facing の画面・案内を足さない。no role-facing surface。

## Base Branch Policy

Policy: `direct-main`
Expected PR base branch: `main`

Open all child PRs against `main` directly.
