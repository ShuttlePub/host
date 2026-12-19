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
- **Kratos の logout (決定済み。clarifications C6、ユーザーの決定 question-4d43a76055c76aa190fef601ecf12d9b-0「選択肢 2: 通常のログアウトもあわせて直す」)**: P0-5 の実測 (b8e296d の BFF、Kratos v1.3.1) で、今の BFF の `/auth/logout` は、flow の取得では `ory_kratos*` の cookie を転送するが、`logout_url` は cookie なしで呼び、例外は黙って捨てていつも 200 を返す。このため Kratos の session は失効せず (直後の whoami は 9 回中 9 回とも 200、Kratos admin でも `active:true`)、`ratcap_session` だけが消える。`logout_url` を cookie なしで単独で呼ぶと 303 で `ory.sh/kratos/docs/fallback/error` に飛び、`csrf_token_*` だけが設定される。flow の取得と `logout_url` の両方にブラウザと同じ cookie (session と、flow の応答で Kratos が設定した `csrf_token_*`) を付けると 303 で、whoami は 401、`ory_kratos_session` は消える。Kratos の `logout_url` は成功しても失敗しても 303 なので、状態コードでは成否を判定できない。`logout_url` の host は `http://127.0.0.1:14433` (= BFF の `KRATOS_PUBLIC_URL`)。既存の部品 (auth-bun の export、変えない): `CookieJar` (`mergeBrowserCookies` は `ory_kratos*` だけを転送し同名が複数なら転送しない、`ingest`、`applyToResponse` は `ory_kratos*` の Set-Cookie だけを返す)、`kratosSessionCookie(req)` (`ory_kratos_session` がちょうど 1 つで空でないときだけ `ory_kratos_session=…` の形の Cookie ヘッダーを返す)。先例: shuttlepub-web の `bff/auth.ts` 242〜262 行付近は、flow の `logout_token` と設定の `kratosPublicUrl` から logout の URL を組み立て、応答の `logout_url` はたどらない (`auth.test.ts` 371〜392 行付近で固定)。booskiff-web の `bff/auth-real.ts` 279〜301 行付近は emumet-web と同じ形 (未実測。範囲外、L-7)。
- **fault-proxy** は `bff` (BFF → Emumet) と `hydra` (Emumet → Hydra admin) の経路で `reset` と `drop-response` が使える (`e2e/fault-proxy.ts` 1〜10 行付近)。`psql` は `e2e/support/stack.ts` 174 行付近。U3 の e2e では Emumet の `HYDRA_ISSUER_URL` が `http://127.0.0.1:14444/`、BFF の `HYDRA_PUBLIC_URL` が `http://127.0.0.1:14444` (`e2e/run.sh` 99・123 行付近)。
- **ブラウザ**: この環境の P0 では、Playwright 同梱の chromium が使えず、`PLAYWRIGHT_CHROMIUM_PATH` に system の chromium を指定した (`e2e/playwright.config.ts` が対応)。

## Accepted Baseline You May Assume

- D121・契約 (README と E11)・P0 の実測は確定済みです。Emumet の API (発行・引換・G2・5′) は `link-consent-switch-account-server` (U7A) のマージで出ており、その squash commit を `apps/emumet-web/e2e/emumet-revision` に固定します。
- 契約の BFF の扱い (切替・cookie・引換の表・最初の GET の障害) は確定です。認証世代は契約の API には現れない BFF の実装です。
- 足りないものに気づいたら、黙って範囲を広げず、親に戻してください。

## Target Repo / Path / Part

Repository: `ShuttlePub/shuttlepub-frontends`

- Target paths: `packages/auth-bun`、`apps/emumet-web` (詳細は次の項目)
  - `packages/auth-bun`: `src/consent.ts`、`src/link-consent-view.ts`、`src/link-consent-switch.ts` (新)、`src/index.ts` (export が要る場合だけ)、`link-consent.test.ts`、`link-consent-switch.test.ts` (新)、`contract/link-consent-api/**` (契約の写し)
  - `apps/emumet-web`: `bff/auth-generation.ts`・`bff/logout.ts` (新) とその `*.test.ts`、`e2e/emumet-revision`、`e2e/support/{stack.ts,world.ts}` (helper の追加だけ)、`e2e/run.sh` の phase 1 の一覧、`e2e/tests/same-tab-and-accounts.spec.ts` の RE-04 の describe (118〜175 行付近) だけ、`e2e/tests/switch-account.spec.ts` (新)、`e2e/tests/logout.spec.ts` (新。LO-1〜LO-3)。E2E の helper (`stack.ts`・`world.ts` への追加だけ) は、元の cookie を付けて呼ぶ whoami と、Kratos admin で active な session を数える関数
  - **共有の例外 `apps/emumet-web/index.ts`**: 触るのは次の 5 か所だけ。(a) `@shuttlepub/auth-bun` の import の一覧と、`./bff/admin-ssr.ts` の import の直後の行、(b) `handleRealAuth` の中身、(c) `adminSsrState` の実モードの分岐、(d) 定数 `sessionAdapter` と `consentHandler`、(e) `Bun.serve` の中にある consent の route の条件 1 行 (`/oauth2/consent/switch` を足す)。U6 の領域 (`isLinksScenario` の import と `/__mock/links/scenario`) と `handleMockAuth` には触れない。

Target part: 切替の route・引換・券の cookie・認証世代・SPA の `prompt=login`・実 E2E (`switch-account.spec.ts`)・bun の試験。

## In Scope

- **画面** (見た目は変えない。C-A1): アイコンを `<button type="submit" form="lc-switch" class="ibtn" aria-label title>` に変える (属性の値は今と同じ)。`#lc-form` の外に `<form id="lc-switch" method="post" action="/oauth2/consent/switch">` を置く (中身は hidden の `consent_challenge` だけ)。`.ibtn` に `padding:0` を足す。visual の差分は 0、文言のキーの増減は 0。
- **切替の route** (`link-consent-switch.ts`、`POST /oauth2/consent/switch`): ① `passesCsrf`。② 戻り先 T を決める (challenge が `isConsentReturnTo` を通れば `/login?return_to=<同意 URL>`、通らなければ `/login`)。③ `switchAccount` がない (mock) ときは 303 T。④ 発行が 200 でない、または通信に失敗したときは、Set-Cookie を付けずに 303 T。⑤ `switchAccount.logout(req)` (`require-kratos`) が `ok:false` なら ④ と同じ。⑥ 成功したら、303 T に logout が返した削除 (Kratos・session・世代・PendingOAuth) と `ratcap_switch` を付ける。booskiff は `linkConsent` が false なので、この route はない。
- **券の cookie と引換** (`consent.ts`): `ratcap_switch` は `sealCookie({kind:"switch",v:1,ref:b64url(sha256(challenge)),ticket,exp})`、`Path=/oauth2/consent; HttpOnly; SameSite=Lax; Max-Age=1800` (https では `Secure`)。同名が複数・改変・`kind` 違い・期限切れは cookie なしとして扱う。引換を頼むのは、GET が 403 で、`switchAccount` があり、`ref` が URL の challenge と一致したときだけ。結果の扱いは契約の表のとおり (200 で検査に通れば 302 して cookie を消す。200 で検査に拒否・409 `switch_ticket_invalid`・410・422 は失敗画面で cookie を消す。403・409 `consent_in_progress`・5xx・通信の失敗・応答なしは失敗画面で cookie を残す)。
- **最初の GET の障害 (K2)**: `switchAccount` があり、有効な `ratcap_switch` の `ref` が URL の challenge と一致するときだけ、X の GET の通信失敗・5xx を、汎用の 502 ではなく既存の連携同意の失敗画面 (`renderResult` の `failed`) にして cookie を残す。引換は試さない (試すのは 403 のときだけ)。session・世代の cookie は変えないので B のまま。この経路に当たらない GET は今のまま。
- **URL の検査 (BFF)**: 絶対 URL で userinfo がない。origin が `new URL(HYDRA_PUBLIC_URL).origin` と一致する。pathname が「`HYDRA_PUBLIC_URL` の path (末尾の `/` を除く) + `/oauth2/auth`」と完全に一致する。`prompt` がちょうど `["login"]`。fragment がない。
- **認証世代** (emumet-web の実モードだけ。`bff/auth-generation.ts`・`bff/logout.ts`): `ratcap_auth_gen` は 32 B の乱数の base64url で、`Path=/; HttpOnly; SameSite=Lax` (https では `Secure`)、`Max-Age` なし。`POST /auth/login` 成功で新しい値を設定する (発行するのはここだけ)。`GET /auth/oauth/start` は読むだけで、今の世代を PendingOAuth に封印する (なければ空)。callback は `pending.gen` が要求の世代と違えば、token の交換の前に既存の `invalid_state` の分岐へ。一致したときだけ `gen` を引き継いで session を設定する (世代の cookie は書かない)。`/auth/session`・GraphQL (refresh を含む)・管理画面の SSR は、session の `gen` と世代の cookie が一致したときだけ有効 (不一致・どちらかがない・同名の cookie が複数のときは未認証で、Set-Cookie を出さない)。`POST /auth/logout` と切替の成功は、世代・PendingOAuth・session を消す。型は `AppSession & {gen?}`・`PendingOAuth & {gen?}` を emumet-web の中だけで使い、auth-core と auth-bun の共有の型は変えない。`auth-generation.ts` に、世代の cookie の関数と `getCurrentSession(req)`、`withGeneration(adapter)` (GraphQL 用。refresh・seal・clear は元のものに任せる)、`handleSessionRequest(req, deps)` (`/auth/session` を挙動を変えずに移し、refresh を差し替え可能にする)、callback での照合を置く。
- **Kratos の logout (C-A16。ユーザーの決定: 1 つの正しい実装を切替と通常の `/auth/logout` の両方で使う)**: `bff/logout.ts` に `logoutKratos(req, deps)` (`{ok, setCookies}` を返し、例外は外に出さない) を 1 つ置き、`performLogout(req, mode)` の両モードが使う。`K` は `KRATOS_PUBLIC_URL` の末尾の `/` を除いたもの。設定 (Kratos・Hydra の URL と client) と `fetch` は引数で注入する (bun の試験で偽の Kratos を使うため)。
  1. 要求の Cookie の `ory_kratos_session` を数える。0 個なら Kratos を呼ばず `ok:true` (失効させる Kratos のログインがない)。2 個以上なら Kratos を呼ばず `ok:false` (`CookieJar` はどれも転送せず、失効を確かめられない)。
  2. `jar = new CookieJar()` を作り、`jar.mergeBrowserCookies(req)` で `ory_kratos*` だけを入れる (`ratcap_*` など他のアプリの cookie は Kratos に送らない)。
  3. `GET K/self-service/logout/browser` (`Accept: application/json`、`Cookie: jar.toCookieHeader()`、`redirect: "manual"`)。応答は `jar.ingest` する (Kratos が設定する `csrf_token_*` を次の要求に載せる。実測の条件と同じ)。401 なら `ok:true` (Kratos の session はすでに無効)。200 で本文の `logout_token` が空でない文字列なら 4 へ。それ以外 (ほかの状態コード、3xx、JSON でない・形が違う、通信の失敗、タイムアウト) は `ok:false`。
  4. `GET K/self-service/logout?token=<encodeURIComponent(logout_token)>` (`Cookie: jar.toCookieHeader()`、`redirect: "manual"`、`Accept` は付けない＝実測と同じ形)。応答は `jar.ingest`。通信の失敗・タイムアウトなら `ok:false`。状態コードでは判定しない (成功も失敗も 303)。
  5. **成功の判定 (K6)**: `kratosSessionCookie(req)` が返す元の Cookie ヘッダーをそのまま付けて `GET K/sessions/whoami` (`Accept: application/json`、`redirect: "manual"`)。jar の cookie (`csrf_token_*` など) は付けない。`kratosSessionCookie(req)` が null なら whoami を呼ばず `ok:false`。whoami の**直接の応答が 401 のときだけ** `ok:true`。200 (失効していない)・3xx (転送先は追わない)・401 以外の 4xx・5xx・通信の失敗・タイムアウトはすべて `ok:false`。
  6. `setCookies` には jar のうち `ory_kratos*` の Set-Cookie だけを入れる (`csrf_token_*` はブラウザに返さない)。
  - 各要求に `AbortSignal.timeout(3000)` (タイムアウトは通信の失敗と同じ扱い。最悪で Kratos の分が 9 秒)。失敗したときは、どちらのモードでも `console.warn` を 1 回出す (中身は段 `duplicate-cookie`・`flow`・`logout`・`verify` と状態コードだけで、cookie の値・`logout_token`・応答の本文は書かない)。応答の `logout_url` は使わない (設計上の決定 K8。応答の URL に session の cookie を送らないため。ユーザーの要件ではない)。`logout_url` の path と query が `<K>/self-service/logout?token=…` と同じことは仮定で、LO-1 で実 Kratos に対して確かめる。
  - `performLogout(req, mode)` は、`logoutKratos`、Hydra の token の失効 (best effort)、cookie の削除の順。`best-effort` (通常の `/auth/logout`): Kratos が失敗しても Hydra の失効と session・世代・PendingOAuth の削除を行い、`logoutKratos` が返した `ory_kratos*` の Set-Cookie は成否に関係なく付ける。応答は今と同じ 200 `{"loggedOut":true}` (SPA の PureScript は変えない)。`require-kratos` (切替): `logoutKratos` が `ok:false` なら、Hydra の失効も cookie の削除もせず、Kratos 由来を含め Set-Cookie を 1 つも付けずに `ok:false`。
  - 通常のログアウトの後は、同じ Kratos のログインを使う画面 (Emumet の連携同意など) もログインし直しになる (ユーザーの決定どおり)。`handleMockAuth` の `/auth/logout` は変えない。`auth-bun` の `CookieJar`・`kratosSessionCookie`・`csrfCheck` は使うが変えない。
- **SPA の `prompt`**: emumet-web の SPA の `/auth/oauth/start` に、いつも `prompt=login` を付ける (P0-4 の採用 2)。
- **mock**: 変えない。
- **契約の写し**: `packages/auth-bun/contract/link-consent-api/**` を host の README と `examples/E1〜E11` の逐語の写しに更新する。`apps/emumet-web/e2e/emumet-revision` は U7A の squash commit にする。
- **試験**: bun の試験 (B-G1〜B-G4、B-S1〜B-S7)、実 E2E の `switch-account.spec.ts` (下)、`same-tab-and-accounts.spec.ts` の RE-04 の describe の 2 本を SW-1 と SW-F1 に置き換える。

## Out Of Scope

- Emumet の実装 (U7A)。画面・文言・新しい画面・visual の基準画像の変更、`CONSENT_RETURN_TO_PATTERN`・`ReturnTo.purs`・`safeReturnTo`・PureScript・`packages/auth-core` の変更 (C-A6)。booskiff 系、E1〜E10、`resume_token`。
- U6 の差分にあるファイル (上の例外を除く)、U9 (`link-management-org-name-web`) の担当 (`openapi/**`、`bff/emumet/**`、`schema.graphql`、`src/**`、`test/**`、ui-catalog)。
- booskiff-web と shuttlepub-web の logout (booskiff-web には同じ形の欠陥のおそれがある。未実測。直さず PR と報告に書く。L-7)、Kratos の失敗を SPA に知らせること (応答を変えない)、E2E で Kratos の障害を起こすこと (fault-proxy は BFF → Kratos の経路を持たない。B-L4 で代わりに確かめる)。
- Hydra の front-channel logout とログインの記憶の消去、`id_token_hint`・`login_hint` (既知の制限 L-2)、mock での切替、通常のログインの callback の失敗の改善、切替の前に始まった Kratos のログイン POST の遅延応答、押した時点より前の選択 POST をすべて無効にすること。
- 表にないファイルが必要になったとき、または U6 のマージで共有の例外 (a)〜(e) が U6 の領域と重なったときは、作業を止めて親に戻す。範囲外で見つけた問題は直さず、PR 本文と報告に書く。

## Standalone Child Issue Contract

この issue の子 PR は、frontends で、(1) 連携同意の画面の「別のアカウントでログイン」を押した時点で、引換券の発行 (Emumet) と Kratos の logout が成功したときだけログアウトし、`ratcap_switch` を付けて `/login?return_to=<同意 URL>` へ進む切替の route (`POST /oauth2/consent/switch`)、(2) 同意の GET が 403 で有効な券の `ref` が一致したときだけ引換を呼び、検査した URL に 302 する引換と、失敗の扱い (最初の GET の障害を含む)、(3) emumet-web の実モードの認証世代 (押す前に始まった A の callback・応答・refresh を A として認証しない) と、SPA の oauth/start のいつもの `prompt=login`、(4) 契約 `link-consent-api` (host の README と E1〜E11) の写しと `emumet-revision` の更新、(5) bun の試験と実 E2E (`switch-account.spec.ts`)、を届ける。画面・文言・新しい画面は増やさず、Kratos の logout は `bff/logout.ts` の 1 つの実装を切替と通常の `/auth/logout` の両方で使う (clarifications C6 の決定、C-A16)。受入は下の SW・B で、どれも実際に実行した結果で示す。

## Acceptance Criteria

**主な経路** (実 E2E)

- **SW-1 切替**: A はこの試験のためだけに作る専用の identity。押す前に、A の `ory_kratos_session` の値と identity の ID を控え、**控えた cookie だけを付けた whoami が 200 で identity が A であること、Kratos admin で A の active な session が 1 件であること**を確かめる (K7。押した後の値と比べる)。SPA と Kratos が A のときに押す。URL が `/login?return_to=X` になり、`/auth/session` と context の whoami は 401、context に `ory_kratos_session` がなく、控えた A の cookie だけを付けた whoami も 401、Kratos admin で A の active な session が 0 件。B でログインすると、Y (Y≠X) に着く。BFF の client の `/oauth2/auth` の要求 (page の request で見る) に `prompt=login` がちょうど 1 つある (P0-4 の採用 2)。Y の subject は B、一覧とアカウントの行も B。許可すると、state は元のまま、元の verifier で交換でき、link は B に付く。`/auth/session` の username は B。Kratos だけが A のときから始めても同じ結果。
- **SW-2 元に戻す**: 押した後に A でログインすると、X が A で表示される。確定すると、元の state と verifier で token を得られる。券は未消費 (SQL で確かめる)。
- **SW-3 他のタブ**: 押す前に開いていたタブを再読み込みすると、ログイン画面になり、GraphQL は UNAUTHENTICATED。
- **SW-4 見た目**: visual の差分は 0、文言のキーの増減も 0。`aria-label` と `title` は変わらない。`CONSENT_RETURN_TO_PATTERN`・`ReturnTo.purs`・`safeReturnTo` に差分はない。

**失敗と中止**

- **SW-F1**: `bff` 経路の発行を reset する → ログアウトせず、A のまま X に戻る。Set-Cookie はない。
- **SW-F2** (bun、2 層): (1) auth-bun (`link-consent-switch.test.ts`): 注入した logout が `ok:false` を返すと、303 T になり、Set-Cookie は 0 件 (`ratcap_switch` も出さない)。(2) emumet-web (`logout.test.ts`): `performLogout(req,"require-kratos")` に B-L4 の各失敗を当てると、`ok:false`、Set-Cookie は 0 件、Hydra の revoke は 0 回。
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
- **B-G4**: callback は、世代なし・不一致で `invalid_state` (交換 0 回)。一致すれば `gen` が入り、世代は書かない。`/auth/login` は世代を設定する。logout (best-effort) と切替 (require-kratos) は、Kratos の失効に成功したとき、Kratos の `ory_kratos*` の Set-Cookie と、世代・session・PendingOAuth の削除を返す。logout は、Kratos が失敗しても世代・session・PendingOAuth を消して 200 `{"loggedOut":true}` を返す (B-L4)。
- **B-L (emumet-web の `bff/logout.test.ts`)**: 偽の Kratos は実 Kratos の振る舞いをまねる。flow は有効な `ory_kratos_session` があれば 200 `{logout_url, logout_token}` (`logout_url` は別の origin を指す)、なければ 401。logout は session の cookie と一致する token のときだけ失効させて 303 と `ory_kratos_session` の削除を返し、cookie がなければ 303 でエラーのページへ飛ばす (失効させない)。whoami は有効な session なら 200、それ以外は 401。今の実装 (cookie を付けない) は失効しないので、P0-5 の欠陥が戻ればこの試験で検出できる。
  - **B-L1 成功 (両モード)**: 要求は flow、`K/self-service/logout?token=…`、whoami の順で 3 回。`logout_url` の origin には 1 回も要求しない。flow と logout の Cookie は `ory_kratos*` と flow の応答が設定した cookie だけで `ratcap_*` を含まない。偽物の flow が設定した CSRF の cookie (例: `csrf_token_x`) が logout の要求の Cookie に入る (K7)。whoami の要求の Cookie は元の `ory_kratos_session=…` だけ (`csrf_token_*` も `ratcap_*` も含まない)で `redirect` は `manual` (K6・K7)。偽物の session は失効し `ok:true`。返す Set-Cookie は `ory_kratos*` だけ。
  - **B-L2 cookie の数**: 0 個なら Kratos は 0 回で `ok:true`。2 個以上なら Kratos は 0 回で失敗。
  - **B-L3 flow が 401**: flow の後の要求は 0 回で `ok:true`。
  - **B-L4 失敗の段**: flow が 5xx・3xx・`logout_token` なし/空・JSON でない・通信の失敗・タイムアウト (偽物を止めて時間内に返ること)、logout が通信の失敗・タイムアウト、whoami (K6・K7: **元の session が有効なまま** = logout が 303 と削除の Set-Cookie を返すが偽物の元の session は失効させず元の cookie の whoami に 200 を返す、**3xx** = 直接の応答が 3xx で Location の先は 401 を返すようにしておき、その先へは要求せず失敗になる、5xx、通信の失敗、タイムアウト、**元の cookie を取れない** = Cookie が `ory_kratos_session=` (空) で flow と logout は成功を返すが whoami は呼ばず失敗)、重複した cookie。結果: require-kratos は Kratos 由来を含め Set-Cookie 0 件・Hydra の revoke 0 回。best-effort は 200 `{"loggedOut":true}`、session・世代・PendingOAuth の削除は維持し、Hydra の revoke を試みる。どちらも警告ログは 1 件で、段の名前を含み、cookie の値・token・本文を含まない。
- **B-S1〜B-S5**: 引換の結果の表の各行 (B-S5 は 403 のときに cookie を残すこと)。
- **B-S6**: 切替の route の ①〜⑥ の各分岐。
- **B-S7 (K2)**: 有効な券の cookie と一致する `ref` があるとき、GET の通信失敗と 5xx は、連携同意の失敗画面になる。cookie は残り、引換は 0 回。cookie がない・`ref` が一致しない・`switchAccount` がないときは、今のまま汎用の 502。

**LO (実 Kratos の E2E、`e2e/tests/logout.spec.ts`、それぞれ新しい context)**

- **LO-1 通常のログアウトで Kratos も失効する**: この試験のためだけに作る専用の A (Kratos と SPA) でログインし、`ory_kratos_session` の値と identity の ID を控える。操作の前に、控えた cookie だけを付けた whoami が 200 で identity が A、Kratos admin で A の active な session が 1 件であることを確かめる (K7)。Origin を付けて `POST /auth/logout` (page の request)。観測: 200 `{"loggedOut":true}`、Set-Cookie に `ory_kratos_session`・`ratcap_session`・`ratcap_auth_gen`・`ratcap_oauth` の削除、`/auth/session` は 401、context の whoami も 401、context に `ory_kratos_session` がない、控えた cookie だけを付けた whoami も 401、Kratos admin で A の active な session が 0 件。これで logout の URL の組み立てが実 Kratos で通ることも確かめる。
- **LO-2 ログアウトの後に別のアカウントでログインする**: LO-1 の後、同じ context で B を `kratosLogin` してから `spaLogin` する。BFF の client の `/oauth2/auth` の要求に `prompt=login` がちょうど 1 つある。`/auth/session` と whoami は B (A ではない)。
- **LO-3 Kratos のログインがすでにないときのログアウト**: A でログインした後、Kratos admin で A の session を消してから `POST /auth/logout`。200 `{"loggedOut":true}` (flow の 401 を成功として扱う)、session・世代・PendingOAuth の削除がある、`/auth/session` は 401。

**SW-G 回帰と CI**

- LO-1〜LO-3 も skip 0 で report に載る。`kratosLogin` → `spaLogin` を使う既存の spec は、`prompt=login` を付けた後も通る。
- `bun test` (auth-bun、emumet-web、booskiff)、`tsc`、`spago test`、visual が通る。U3 の 176〜225 行付近の既存の試験はそのまま通る。`kratosLogin` → `spaLogin` の既存の spec も通る。実 E2E は skip 0 で、report を証跡にする。
- 契約の写しは `diff -r` で E1〜E11 が一致する。`emumet-revision` は U7A の squash commit。
- **境界 (C-A12)**: 範囲外のことは直さず PR に書く。host に画面・モックは置かない。

**守る制約 (plan-review の確定制約のうち、この単位に関わるもの。緩めない)**:

- C-A1: 画面・文言・新しい画面を足さない。visual の差分 0、キーの増減 0、`aria-label`・`title` は不変。
- C-A2: 再開の URL は、引換のときに Emumet が取り直した `request_url` からだけ導く。ブラウザ・画面・`return_to` は使わない。
- C-A4: ログアウトは、発行が 200 で、Kratos の logout が成功した後だけ。それ以外は 303 T で Set-Cookie なし・Hydra の revoke なし (cookie を変えない)。Kratos の logout の成功は C-A16 の判定 (元の session cookie を付けた whoami の直接の 401、または flow が 401、または cookie なし。whoami の 3xx は追わずに失敗)。
- C-A5: 引換は、403 で有効な券の `ref` が一致したときだけ。最初の GET の通信障害・5xx (切替の経路だけ) は連携同意の失敗画面で cookie を残す。cookie は契約のとおり。A には戻さない。
- C-A6: 戻り先の検査、PureScript、auth-core、auth-bun の共有のセッションの部品は変えない。既存の `CookieJar`・`kratosSessionCookie`・`csrfCheck` は使うが変えない。
- C-A7: 世代を発行するのは `/auth/login` だけ。callback、refresh、GraphQL は書かない。一致したときだけ有効。
- C-A8: P0-4 は採用 2 に確定。実モードの SPA の oauth/start と接続元の再認可には、いつも `prompt=login` をちょうど 1 つ付ける。
- C-A9: 契約を先に変え (host で済)、写しをバイト単位で一致させる。
- C-A10: U8 は U7A と U6 のマージ後の main で公開・着手・PR。`index.ts` は (a)〜(e) だけ (`/auth/logout` と `/auth/oauth/start` はどちらも (b) の `handleRealAuth` の中)。U8 の担当に `apps/emumet-web/e2e/tests/logout.spec.ts` を含む。
- C-A12: 範囲外のことは直さず PR に書く。host に UI の仕様もモックも置かない。
- C-A13: 表 R の優先順位に従う (別の subject を許すのは引換だけ)。
- C-A14: URL は origin と path の完全一致で検査する (BFF 側は `HYDRA_PUBLIC_URL` 由来)。
- C-A15: 実 Hydra・ブラウザ E2E を含め、指定試験が skip 0 で通り、新規試験の実行記録を残す。実 Kratos の LO-1〜LO-3 は `e2e/run.sh` の phase 1 の実行対象に含め、SW-1 とともに元の session の失効を実証する。
- **C-A16 (Kratos の logout の共通実装)**: `bff/logout.ts` に 1 つの `logoutKratos` を置き、切替 (require-kratos) と `/auth/logout` (best-effort) の両方で使う。Kratos に送る cookie は要求由来では `ory_kratos*` だけ (flow が設定した CSRF cookie は次の要求に載せる)。ブラウザへ中継する Kratos 側の Set-Cookie は `ory_kratos*` だけ。宛先は設定の `KRATOS_PUBLIC_URL` とエンコードした `logout_token` から組み立て、応答の `logout_url` とリダイレクト先はたどらない。成功条件は cookie なし、flow 401、または元の session cookie を付けた whoami の直接の 401 (重複・確認不能・通信失敗・タイムアウトは失敗。logout の 303 だけでは成功としない)。各要求は 3 秒で打ち切る。失敗時は段と状態コードだけの警告を 1 件出し、秘密や応答本文は記録しない。通常ログアウトは Kratos の成否にかかわらず Hydra の revoke を試み、session・世代・PendingOAuth を削除し、200 `{"loggedOut":true}` を維持する。切替は失敗時に Kratos 由来を含め何も返さない。

## Verification

- 上の SW・B の試験。`bun test` (auth-bun、emumet-web、booskiff)、`tsc`、`spago test`、visual。実 E2E は `EMUMET_CORE_DIR=<Emumet の checkout (emumet-revision)> bash e2e/run.sh` (apps/emumet-web から。この環境では `PLAYWRIGHT_CHROMIUM_PATH` が要ることがある) で skip 0。
- `diff -r <host の契約> packages/auth-bun/contract/link-consent-api` で差がないこと。
- `git diff --check`。

## Related Links

- 決定: host `intents/shuttlepub/decisions/2026-12-15-emumet-link-consent-flow.md` の D121
- 契約: host `intents/emumet/contracts/link-consent-api/README.md` の「別のアカウントでの続け方 (D121)」と `examples/E11.json`
- 事前実測: host `intents/emumet/evidence/2026-12-19-switch-account-checks.md`
- 決定済み: host `intents/emumet/clarifications/open.md` の C6 (Kratos の logout の実装方針。ユーザーの決定: 選択肢 2)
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
