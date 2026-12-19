# 2026-12-19 別のアカウントで続ける (RE-04) の事前実測 (P0)

出どころ: 連携同意フロー A の RE-04 (同意画面の「別のアカウントでログイン」) の実行計画 版 5 の P0。決定は [D121](../../shuttlepub/decisions/2026-12-15-emumet-link-consent-flow.md)。
この記録は観測した事実だけを書く。challenge・token・cookie の値は記録しない。

## 環境と方法

- 実 E2E (U3) の環境を使った。Emumet `7467e9a` の image (frontends の `apps/emumet-web/e2e/emumet-revision`)、frontends `b8e296d` の emumet-web の BFF (実モード)、Hydra v2.3.0、Kratos、Keto、PostgreSQL (Emumet の `e2e/post-relay/compose.yml`)。ローカルの docker で実行し、CI では実行していない。
- ブラウザは、この計算機の system の chromium (Playwright の `PLAYWRIGHT_CHROMIUM_PATH`)。試験は commit しない一時の spec で、製品のコードと既存の spec は変えていない。終了後に stack と volume は削除した。
- 接続元 C は public client (PKCE S256、`state`・`nonce`・`audience` つき)。A と B は別の Kratos identity で、どちらも Profile を 1 つ持つ。A の consent request を X、B で取り直した新しい consent request を Y と呼ぶ。
- Y の subject は Hydra の admin API (consent request) で読む。SPA の subject は `/auth/session` の username と、GraphQL `accounts` の Profile の username で見る。Kratos の session は `/sessions/whoami` で見る。

## 観測した事実

| # | 結果 |
|---|------|
| P0-1 | 成立。A が C を認可して X が出た。admin API で読んだ X の `request_url` は絶対 URL で、origin と path が `http://127.0.0.1:14444/oauth2/auth`、query は元の 9 個の組 (`client_id`・`response_type`・`scope`・`redirect_uri`・`state`・`nonce`・`audience`・`code_challenge`・`code_challenge_method`) と同じ値で、余計な項目はない。Emumet の `HYDRA_ISSUER_URL` は `http://127.0.0.1:14444/` (container の env で確認)、BFF の `HYDRA_PUBLIC_URL` は `http://127.0.0.1:14444` (起動時の指定)。 |
| P0-2 | 成立。同じ browser context で A から B に替えた後、元の `request_url` に `prompt=login` を足してたどると、Y の subject は B。Y は X と別の challenge で、Emumet の一覧には B の Profile だけが出て、A の Profile は出なかった。対照 (別の context で A → X → 切替 → B のログインの後、`prompt` を付けず元の `request_url` をたどる) では、新しい challenge の subject は A で、B には Emumet の失敗画面 (403 の分類) が出た。 |
| P0-3 | 成立。Y を B の Profile で確定すると、callback の `state` は元の値のまま。元の `code_verifier` で token 交換が 200、access token の `sub` は B (A ではない)。 |
| P0-4 | 4 つの変種を、それぞれ新しい context で 2 回ずつ実行した (A でログイン → `/auth/logout` → B で `/auth/login` → `/auth/oauth/start?return_to=/`)。下の表。 |
| P0-5 | **成立しなかった**。下の「P0-5」。 |

**P0-4** (SPA の認可に `prompt` を付けるか。(c)(d) は、手順の 1 で A が C を認可して X を表示した状態から始め、最後に X の `request_url` を `prompt=login` にしてたどって Y の subject も見た)

| 変種 | `prompt` | 2 回の結果 (一致) |
|---|---|---|
| (a) | なし | SPA は A (`/auth/session` の username と Profile が A)。Kratos の whoami は B |
| (b) | `login` | SPA・Kratos とも B |
| (c) | なし、X あり | SPA は A。Kratos の whoami は B。Y の subject は B |
| (d) | `login`、X あり | SPA・Kratos・Y のすべて B |

結論: `prompt` なしでは Hydra のログインの記憶で SPA だけが A に戻る。`prompt=login` ならすべて B。計画の「採用 2」(SPA の oauth/start にいつも `prompt=login` を付ける) に当たる。(a)(b) と (c)(d) の結論は同じ。

**P0-5** (`/auth/logout` の後の whoami)

- 実在の BFF の `/auth/logout` は 200 を返すが、Set-Cookie で消すのは `ratcap_session` だけ。直後の Kratos の whoami は 200 で A のまま (P0-5 と P0-4 の合計 9 回すべて)。`ory_kratos_session` の cookie は残り、Kratos admin の session は active。Hydra の `ory_hydra_session_dev` も残る。
- 原因: BFF は Kratos の `logout/browser` で logout_url を取り、その URL を**サーバー側で cookie なしに**叩いている。cookie なしの logout_url は 303 で Kratos のエラーページ (`https://www.ory.sh/kratos/docs/fallback/error?id=…`) へ向かうだけで、session は失効しない。例外が出ないので `/auth/logout` は常に 200 になる。
- 対照: flow の取得と logout_url の両方で、browser の cookie (session と Kratos が付けた csrf) を付けると、logout_url は 303 で、直後の whoami は 401、`ory_kratos_session` の cookie も消える。
- 計画の `performLogout` は best-effort を「今の `/auth/logout` の挙動」としているため、そのままでは「押した後に whoami が 401」にならない。Kratos の logout の実装方針は、ユーザーが「選択肢 2: 通常のログアウトもあわせて直す」と決めた (question-4d43a76055c76aa190fef601ecf12d9b-0、[clarifications の C6](../clarifications/open.md))。これは H-A (D121・契約・E11) と U7A (Emumet) の内容には影響しない。影響するのは U8 の `logout.ts` と、その受入だけ。

## 限界

- ローカルでの 1 回の実行 (P0-4 は各変種 2 回)。CI での再現はしていない。
- 実ブラウザは system の chromium で、Playwright 同梱のものではない。
- Hydra の login 記憶の期限や、複数 client のあるときの挙動は測っていない。
- 切替の前に始まった Kratos のログイン POST の遅延応答は測っていない (保証の範囲外。D121)。
