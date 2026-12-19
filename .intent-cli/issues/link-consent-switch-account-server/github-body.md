## Goal

Emumet の連携同意 API (フロー A) に、**「別のアカウントで続ける」(D121) のサーバー側**を足します。
同意の途中で別のアカウント B に替えた利用者が、同じ接続元の同じ認可要求 (state・PKCE・nonce は元のまま) の同意を B で続けられるように、次の 3 つを実装します。

1. **引換券の発行** `POST /oauth2/consent/link/switch/ticket` と**引換** `POST /oauth2/consent/link/switch/redeem`。引換は、元の challenge X の subject (A) とは別の subject (B) を許す、D111 の**唯一の例外**です。B のための新しい challenge Y を、Hydra から取り直した X の `request_url` (`prompt` を `login` だけにしたもの) として返します。
2. **確定との排他**。発行・再発行・引換・確定は、同じ challenge の同じ advisory lock の下で直列化し、先に commit した方だけが成り立ちます。引換済みの X は終了状態です (同意の GET は G2、選択 POST は 5′、R1 は同一スナップショットで判定)。
3. **契約の改訂の写し**と、順序付きの競合試験 (DR-1〜10)、実 Hydra v2.3.0 の試験 (SA-7)。

決定は host の `intents/shuttlepub/decisions/2026-12-15-emumet-link-consent-flow.md` の **D121**、契約は host の `intents/emumet/contracts/link-consent-api/` (README の「別のアカウントでの続け方 (D121)」と `examples/E11.json`) が正です。決定・契約と本文が食い違えば、決定・契約が正です (誤りや曖昧さは直さず親に戻してください)。

## Why This Slice Exists Now

- 連携同意の画面の「別のアカウントでログイン」は、U3 (`link-consent-real-e2e`) の実測で、別アカウントでは元の challenge が 403 になり、続けられないと分かっています。ユーザーは「押した時点でログアウトして、別のアカウントで同じ接続元の同意を始め直す」ことを決めました (D121)。
- BFF (frontends の `link-consent-switch-account-web`、U8) が使う API を、先にこの単位が出します。U8 はこの PR のマージの後に着手します。
- 事前実測 P0 (host の `intents/emumet/evidence/2026-12-19-switch-account-checks.md`) で、実 Hydra v2.3.0・Kratos・Emumet `7467e9a` の組み合わせでこの方式が成り立つことを確認済みです (X の `request_url` が絶対 URL で origin と path が公開 endpoint と一致、`prompt=login` を付けて辿ると Y の subject は B、元の state と verifier で確定して sub が B)。

## Current Observed State

調査基準は Emumet origin/main `765d732` です。子は実装開始時の `main` の 40 桁 SHA を PR に記録し、下の観察を確かめてください (違えば親に戻す)。

- **同意の GET** (`application/src/service/link_consent.rs` 461〜556 行付近): `find_attempt` → Hydra の consent request → link 用かの判定 → subject の照合 → 発行条件の検査 → `record_challenge`。`record_challenge` (driver `database/postgres/link_consent.rs` 428〜457 行付近) が upsert するのは `client_id`・`origin`・`expires_at` の 3 列だけで、`expires_at` から 1 日を過ぎた行は掃除される。
- **選択 POST** (同 service 610〜730 行付近): セッション → `prior` (R1 の 1〜5) → Hydra → subject → 発行条件 → commit。
- **commit** (driver 500〜529 行付近): `pg_try_advisory_xact_lock(hashtextextended('emumet/link-consent/' || digest, 0))` が取れなければ `Busy` で、409 `consent_in_progress` (service 718 行付近、route 138 行付近)。ロックを取った後で `prior_of` を読み直す。拒否は submissions に記録され、attempts に入るのは committed と verified だけ。
- **`prior_of`** (driver 275〜334 行付近): attempt と submission を **1 つの SQL (同一スナップショット)** で読む。記録される拒否には 422 `profile_unavailable` もある (driver 619〜628 行付近、route 125〜127 行付近)。
- **`session_subject`** は `Option` を返す。cookie がない・無効・Kratos の障害は、どれも None で区別できない (`service/login_consent/login.rs` 22〜45 行付近)。
- **分離レベル**は既定の READ COMMITTED。試験用の停止点 `stop::arm/at` (driver `database/postgres/link_consent.rs` 1076〜1108 行付近、`cfg(test)`) があり、`prior_between`・`before_membership`・`after_membership` の 3 か所。
- **`WireConsentRequest`** (driver `hydra.rs` 301〜310 行付近) に `request_url` がない。Hydra の consent request は `request_url` を返す (P0-1 で確認)。
- **`HYDRA_ISSUER_URL`** は `server/src/auth.rs` 32〜36 行付近で読まれる (既定 `http://localhost:4444`) が、AppModule にはない (`server/src/handler.rs` 490 行付近は `public_base_url` だけ)。U3 の e2e では Emumet の `HYDRA_ISSUER_URL` が `http://127.0.0.1:14444/`。
- **route と facade**: route は `State<OAuth2Api>` を受け、`server/src/api/oauth2.rs` の facade (44〜75 行付近。AppModule の use case を呼ぶ) 経由で処理する。発行・引換のメソッドはまだない。
- **DB の job** (`.github/workflows/home-links.yml` 37〜43 行付近): 2 つのフィルタで絞る (artifact `home-links-db`)。driver は `cargo test -p driver post_relay::tests::consent` (ログ `home-link-consent-driver.log`)、route は `cargo test -p server --bin server link_consent` (ログ `home-link-consent-server.log`)。各ログに passed 1 件以上と ignored 0 を求める。既存の競合試験は `driver/src/database/postgres/post_relay/tests/consent.rs` (1790〜1915 行付近) で `link_consent::stop::arm` を使う。

## Accepted Baseline You May Assume

- D121・契約 (README と E11)・P0 の実測は確定済みです。ただし、BFF 側 (U8) の Kratos の logout の実装方針だけは未決です (clarifications C6)。**この単位には影響しません** (Emumet は Kratos の logout を行わない)。
- U1 (`link-consent-server`)・U5・U7B のマージ済みの挙動 (E1〜E10、R1 の 1〜6、`resume_token`、booskiff を含む通常の同意) は変えません。
- 足りないものに気づいたら、黙って範囲を広げず、親に戻してください。

## Target Repo / Path / Part

Repository: `ShuttlePub/Emumet`

- Target paths:
  - `migrations/<新>_link_consent_switch_ticket.sql`
  - kernel: `kernel/src/login_consent.rs` (`request_url`、`serde(default)`)、`kernel/src/link_consent.rs` (store の trait、`Prior::Abandoned`)、`kernel/src/config.rs` (authorize endpoint の Depend trait)
  - driver: `driver/src/hydra.rs`、`driver/src/database/postgres/link_consent.rs` (`prior_of`・発行・引換と、停止点の定義)、**`driver/src/database/postgres/post_relay/tests/consent.rs`** (DR-1〜10 の置き場。既存の DB ジョブのフィルタの対象)
  - application: `application/src/service/link_consent.rs`
  - server: **`server/src/api/oauth2.rs`** (`OAuth2Api` に発行・引換の 2 メソッド)、`server/src/handler.rs` (AppModule)、`server/src/route/oauth2/{mod,link_consent,link_consent_tests}.rs`、`server/src/schema/oauth2.rs`、`server/src/openapi.rs`、`server/tests/e2e_post_relay/{link_consent,ory}.rs`、試験用 module への trait の追加 (機械的)
  - その他: `openapi.json` (再生成)、`docs/home-links.md` の「Link consent (U1)」の節、`docs/contracts/link-consent-api/**` (契約の写し)、既存の試験の `ConsentRequest` のリテラル (機械的)

Target part: 引換券の発行・引換、G2・5′・`Prior::Abandoned`、4 列の migration、再開の URL の導出、順序付きの競合試験、契約の写し。

## In Scope

- **migration** (新しい 1 本。既存の migration は変えない): `link_consent_challenges` に 4 列を足す。
  - `switch_ticket_digest text CHECK (length = 64)`、`switch_ticket_expires_at timestamptz`、`switch_ticket_used_at timestamptz`、`switch_subject text`
  - CHECK: digest と期限、digest と `switch_subject` は「両方ある」か「両方ない」か。`used_at` は digest があるときだけ入る。
- **状態と確定点** (契約の「状態とロック」): 未発行・発行済み・引換済み (終了)・確定済み (終了)。発行・再発行・引換・確定は、同じキーの `pg_try_advisory_xact_lock` を同じ transaction の中で取る。取れなければ 409 `consent_in_progress` で、券は無効にしない。Kratos・Hydra・URL の導出はロックの外で済ませ、ロックを持つ間は DB だけを扱う。
  - **発行**: ロックの下で attempt を読み直し、あれば 422。そのあと 1 文の upsert (`INSERT … ON CONFLICT DO UPDATE SET` で券の digest と期限、`switch_subject = COALESCE(既存, EXCLUDED)`、`WHERE switch_ticket_used_at IS NULL`)。0 行なら 410。行がない場合は `client_id`・`origin`・`expires_at = now + 30 分` を GET と同じ規則で入れる。
  - **引換**: ロックの下で、`switch_ticket_digest` 一致・未使用・DB の時刻 (`clock_timestamp()`) で期限内・`client_id` 一致・`switch_subject` 一致・attempt なし、の行だけを `switch_ticket_used_at = clock_timestamp()` にする条件付き UPDATE。ちょうど 1 行なら commit、0 行なら 409 `switch_ticket_invalid`。
  - **GET の記録**: `record_challenge` が設定する列は今の 3 列だけのまま。券の列・`switch_subject`・`used_at` には触れない。
  - **停止点** (`cfg(test)`) を 2 つ足す: `switch_issue_locked` (発行で、ロックを取った後、書く前)、`switch_redeem_locked` (引換で、ロックを取った後、UPDATE の前)。
- **R1 と引換済みの同一スナップショットの照合 (K1)**: 既存の `prior_of` の 1 つの SQL に `link_consent_challenges` の `switch_ticket_used_at` と `switch_subject` を LEFT JOIN で足し、attempt・submission・引換済みを**同じスナップショット**で読む (別の読み取りを足さない)。判定は R1 の 1〜5 → 5′ の順で、記録済みの提出 (拒否の 409・403・422 `profile_unavailable`、確定した提出) と確定済みが引換済みに**優先**する。どれにも当たらず引換済みなら新しい `Prior::Abandoned { switch_subject }`、それ以外は Fresh。事前照合 (service の `prior`) とロック下の再照合 (`commit` の中の `prior_of`) は同じ関数にし、ロック下で `Abandoned` なら既存の `CommitOutcome::Prior` で返して業務の読み書きには進まない (attempt・submission・link・監査・accept は作らない)。service は `Abandoned` を、S = O なら 410 `consent_expired {return_origin}`、それ以外は 403 にする。
- **応答の優先順位** (契約の表 R): 発行 T1〜T9、引換 X1〜X9、GET の G2 (引換済み: S = O なら 410、それ以外は 403。Hydra には問い合わせない)、選択 POST の 5′。`resume_token` は変えない。
- **再開の URL の導出と検査**: 純関数 `derive_resume_url(request_url, client_id, authorize_endpoint)` (T6 と X6 で同じ関数)。`authorize_endpoint` は、既存の `HYDRA_ISSUER_URL` の origin に path (末尾の `/` を除く) と `/oauth2/auth` をつないだもの。新しい環境変数は足さず、AppModule に `auth.rs` と同じ既定値で読む項目と Depend trait (kernel の `config.rs`) を足す。`request_url` が絶対 URL・http(s)・userinfo なし・origin と path が endpoint と**完全に一致**・`client_id` がちょうど 1 つで Hydra の client と一致、を確かめ、`prompt` をすべて除いて `prompt=login` を 1 つ付ける (ほかは順序を保ち、fragment は落とす)。`WireConsentRequest` に `request_url` を足す (`serde(default)`。既存の試験の `ConsentRequest` のリテラルは機械的に更新)。
- **公開の経路** (K3): 発行と引換の route は、既存の route と同じく `State<OAuth2Api>` を受け、`server/src/api/oauth2.rs` の facade に足す 2 つのメソッドを通して use case を呼ぶ。route から AppModule や DB に直接触れない。応答の型は `schema/oauth2.rs`、`openapi.rs` に登録し、`openapi.json` を再生成する。
- **契約の写し**: `docs/contracts/link-consent-api/**` を host の README と `examples/E1〜E11` の逐語の写しに更新する (`SOURCE.md` に host の commit を記す)。`docs/home-links.md` の「Link consent (U1)」の節に、発行・引換・G2・5′・状態とロックを足す。
- **試験**: SA-1〜SA-8、DR-1〜10 (下)。DR の試験は `driver/src/database/postgres/post_relay/tests/consent.rs` に置く (K4)。route の試験は `server/src/route/oauth2/link_consent_tests.rs` に置き、名前に表 R の行 ID を入れる。

## Out Of Scope

- frontends の実装 (BFF・画面・認証世代・cookie・実 E2E) は `link-consent-switch-account-web` (U8)。この PR は触らない。画面・文言・モックは作らない・host にも置かない。
- Emumet が Kratos の logout を行うこと、`id_token_hint`・`login_hint` の扱い (既知の制限 L-2)、Hydra の front-channel logout とログインの記憶の消去、同じ client の二重認可の CSRF。
- E1〜E10、R1 の 1〜6、`resume_token`、booskiff を含む通常の同意の変更。足すのは G2・5′・`Abandoned` だけ。
- ワークフロー (`.github/workflows/home-links.yml`) の変更 (既存のフィルタの対象に試験を置く)。
- 範囲外で見つけた問題は直さず、PR 本文と報告に書いてください。

## Standalone Child Issue Contract

この issue の子 PR は、Emumet で、(1) `link_consent_challenges` に 4 列を足す migration、(2) 引換券の発行・引換 API (`POST /oauth2/consent/link/switch/{ticket,redeem}`、`OAuth2Api` の facade 経由)、(3) 同じ challenge の advisory lock の下で発行・再発行・引換・確定を直列化し、引換済みを終了状態にする確定点 (同意の GET の G2、選択 POST の 5′、`prior_of` を 1 つの SQL で引換済みまで読む `Prior::Abandoned`)、(4) 契約 `link-consent-api` (host の README と E1〜E11) の写し、(5) 順序付きの競合試験 (DR-1〜10、既存の DB ジョブのフィルタの対象に置く) と route の試験・実 Hydra v2.3.0 の試験、を届ける。表 R の優先順位と URL の完全一致の検査を守り、E1〜E10 と通常の同意は変えない。受入は下の SA・DR で、どれも実際に実行した結果で示す。

## Acceptance Criteria

試験は route (wiremock。Hydra への accept の PUT を数える)、DB (別接続と停止点)、実 Hydra の 3 種類。表 R に当たる試験は名前に行 ID を入れる。

- **SA-1 発行**: A が未確定の X に発行 → 200。digest、約 30 分の期限、`switch_subject` = A が入り、`used` は NULL。accept の PUT は 0 回。再発行すると前の券は X2 で 409 になり、新しい券だけ有効。
- **SA-2 発行の負例** (行は変わらず、PUT は 0 回):
  - (a) T1〜T8 を 1 行につき 1 ケース以上。T1 は cookie なしと whoami 500。T2 は、S = attempt の subject で 422、B で 403。T3 は、A で 410、B で 403。T7 は停止点で起こす。
  - (b) 引換済みの X を A が発行しても、`used_at` は変わらない。
  - (c) URL の負例 → 422 (ログアウト前に除外): origin 違い、path `/x/oauth2/auth`、scheme 違い、userinfo、相対 URL、`client_id` の重複・不一致、`request_url` なし。
- **SA-3 引換**: B が正しい券で引換 → 200。`redirect_to` は E11 の導出とパラメータの組で一致し、`used_at` が入る。`prompt` なし・`consent`・`none`・複数、fragment ありの 5 つで確かめる。
- **SA-4 引換の負例** (消費しない):
  - (a) X1〜X8 を 1 行につき 1 ケース以上。X2 は、使用済み・期限切れ (SQL)・改変・別の challenge Z の券・確定済み。X3 は、A と有効な券。X5 は、別の client。
  - (b) 別の challenge の券を拒否した後でも、X と X の券の組なら 200。
  - (c) Hydra が 5xx → 5xx。復旧した後は 200。
  - (d) X7 になった後、ロックが外れてから再試行すると 200。
  - (e) commit の後に応答を捨てる → その後の再試行は X2 で 409。URL は出し直さない。
  - (f) A の whoami が 500 → 403 で消費しない。復旧した後、A の GET は 200 で一覧が出る。
- **SA-5 引換済みの X** (K1): GET は A で 410、B・未認証で 403 (Hydra の GET は 0 回)。選択 POST は、A の未記録の提出で 410、B で 403。引換の前に記録した拒否 (409 `collection_moved`・`selection_stale`、403、422 `profile_unavailable`) を同じ本文で送り直すと、元の結果。同じ ID で本文が違うと 422 `submission_mismatch` (`profile_unavailable` とは `code` で区別する)。どれも attempt・link・監査・PUT は 0。同一スナップショットと、拒否の記録と引換が重なる順序は DR-9・DR-10 で固定する。
- **DR-1 引換が先**: 引換を commit した後に確定 (Fresh) すると `Abandoned` になり、attempt・submission・link・監査はすべて 0 行。route の試験でも、照合を通った選択 POST が後から届くと 410 になり、PUT は 0 回。
- **DR-2 確定が先**: 確定を `after_membership` で止める。別接続の引換は `Busy` (409 `consent_in_progress`) で、`used_at` は NULL のまま。確定の完了後に引換えると X2 で 409。`resume_token` での再開は 200 で、確定内容は変わらない。
- **DR-3 再発行**: T1 を発行し、T1 の事前検査を通した後に、T2 の再発行を commit する。T1 の消費は 0 行で 409、T2 の消費は 1 行。
- **DR-4 遅れて届く発行**: 引換を commit した後に、事前検査を通っていた発行がロックを取る → 410。`used_at`・digest・`switch_subject` は変わらない。
- **DR-5 発行中**: 発行を `switch_issue_locked` で止めると、確定も引換も `Busy` になる。発行を再開した後は、どちらも正しく進む。
- **DR-6 同時の引換**: 1 本目を `switch_redeem_locked` で止めると、2 本目は `Busy`。1 本目は 1 行を消費し、2 本目を再試行すると 409。消費は 1 回だけ。
- **DR-7 遅れて届く GET**: 発行済みや引換済みの行に `record_challenge` を行っても、券の 3 列と `switch_subject` は変わらない。
- **DR-8 期限**: DB の時刻で期限が切れた券は 0 行。
- **DR-9 同一スナップショット (K1)**: A の提出 s1 の事前照合 (`prior`) を `prior_between` で止める。別の接続で s1 の拒否 (422 `profile_unavailable`) を記録し、引換を commit してから続ける → `Recorded(ProfileUnavailable)` で、410 (`Abandoned`) にはならない。同じ状態で、s1 の本文違いは `BodyMismatch`、未記録の s2 は `Abandoned`。
- **DR-10 拒否の記録と引換が重なる (K1)**: s1 の確定 (停止中の Profile で `profile_unavailable` になる) を `after_membership` で止める。別接続の引換は `Busy` で、`used_at` は NULL のまま。確定を続けて拒否が記録された後、引換の再試行は 1 行を消費する。その後、s1 の同じ本文の再送は 422 `profile_unavailable`、s1 の本文違いは 422 `submission_mismatch`、A の未記録の s2 は 410、B は 403 (route の試験でも同じ)。
- **SA-7 実 Hydra v2.3.0** (`server/tests/e2e_post_relay/link_consent.rs`。jar は 1 つ): ① A が PKCE・state・nonce を付けて C を認可し、X が出る。② 発行する。③ Kratos を B に替えると、X は 403。④ 引換えて URL をたどると、Y の subject は B で、Profile は B のものだけ。⑤ 確定すると、state は元のまま、元の verifier で交換でき、sub は B。link は B に付き、A は変わらない。⑥ 引換済みの X は、A なら 410、B なら 403。対照 (別の jar): 元の `request_url` (`prompt` なし) を B でたどると、subject は A。
- **SA-8 回帰と契約と CI** (K4・C-A15):
  - E1〜E10 と U1 の試験が通る。`openapi.json` を再生成して差分が出ない (CI の「Check openapi.json is up-to-date」)。
  - `diff -r` で、`docs/contracts/link-consent-api/**` と host の契約の差は `SOURCE.md` だけ。
  - DB の job は skip 0 で、`cargo fmt --check`・`cargo clippy`・`cargo test --workspace` が通る。
  - **ワークフローは変えない**。DR-1〜10 は既存のフィルタ `cargo test -p driver post_relay::tests::consent` で、route の試験は `cargo test -p server --bin server link_consent` で実行する。PR の CI の artifact `home-links-db` の `home-link-consent-driver.log` と `home-link-consent-server.log` に、**新しい試験名 (DR-1〜10 と、表 R の行 ID を含む route の試験) が `ok` で載り、ignored が 0** であること。PR 本文にその抜粋を貼る。
- **境界 (C-A12)**: 範囲外のことは直さず PR に書く。host に画面・モックは置かない。

**守る制約 (plan-review の確定制約のうち、この単位に関わるもの。緩めない)**:

- C-A2: 再開の URL は、引換のときに取り直した `request_url` からだけ導く。ブラウザ・画面・`return_to` は使わない。
- C-A3: 発行・再発行・引換・確定は同じ advisory lock の下で読み直す。消費は上の条件付き UPDATE が 1 行のときだけ。終了状態 (引換済み・確定済み) は排他。外部 I/O (Kratos・Hydra・URL の導出) はロックの外。
- C-A9: 契約を先に変え (host で済)、写しをバイト単位で一致させる。
- C-A10: 順序と担当。U7A は `server/src/api/oauth2.rs` と `post_relay/tests/consent.rs` を含め、route は `OAuth2Api` 経由で呼ぶ。
- C-A11: 通常の同意、booskiff、E1〜E10、R1 の 1〜6、`resume_token` は変えない。足すのは G2・5′・`Abandoned` だけ。R1 の 1〜5 と 5′ は同一スナップショットで判定し、記録済みの拒否は 409・403・422 を含めて元の結果を返す。
- C-A12: 範囲外のことは直さず PR に書く。host に UI の仕様もモックも置かない。
- C-A13: 表 R の優先順位に従う。別の subject を許すのは、元と違う有効なセッションを確かめた引換だけ。
- C-A14: URL は origin と path の完全一致で検査する (Emumet 側は `HYDRA_ISSUER_URL` 由来)。
- C-A15: 競合の試験と route の試験は、既存の DB ジョブのフィルタの対象に置く。新しい試験名がジョブログに `ok` で載り、ignored は 0。

## Verification

- 上の SA・DR の試験と、`cargo fmt --check`・`cargo clippy --workspace --all-targets`・`cargo test --workspace` (DB を使う試験は実 PostgreSQL と実 Hydra v2.3.0 で skip 0)。
- `cargo test -p server write_openapi_spec_to_file -- --ignored` で `openapi.json` を再生成し、差分がないこと。
- `diff -r <host の契約> docs/contracts/link-consent-api` で、差が `SOURCE.md` だけであること。
- PR の CI の `home-links-db` artifact のログで、新しい試験名が `ok` で載り、ignored が 0 であること。
- `git diff --check`。

## Related Links

- 決定: host `intents/shuttlepub/decisions/2026-12-15-emumet-link-consent-flow.md` の D121 (D102・D111 の補足)
- 契約: host `intents/emumet/contracts/link-consent-api/README.md` の「別のアカウントでの続け方 (D121)」と `examples/E11.json`
- 事前実測: host `intents/emumet/evidence/2026-12-19-switch-account-checks.md`
- backlog: `intents/emumet/packets/backlog.md` の `link-consent-flow` (RE-04)
- 後続: `link-consent-switch-account-web` (U8、frontends。この PR のマージ後)

## Knowledge Maintenance

- Intent placement: `intents/emumet/features/shuttlepub-link/overview.md`。新しい node は不要。
- ADR candidate: なし (決定は D121 に記録済み)。
- Diagram candidate: なし。
- Docs update: `docs/home-links.md` の「Link consent (U1)」の節、`docs/contracts/link-consent-api/**`、`openapi.json`。
- Closeout writeback expected: yes (マージ SHA、実測した競合試験の結果を host の D121 の追記と backlog に記録)。

## Guide Reachability (G645)

この slice は API の追加で、role-facing の画面・案内を足さない。no role-facing surface。

## Base Branch Policy

Policy: `direct-main`
Expected PR base branch: `main`

Open all child PRs against `main` directly.
