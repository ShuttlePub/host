## Goal

Emumet に、**link を OAuth の同意フローでだけ作る**ための側を実装します。同意 API (`GET`・`POST /oauth2/consent/link`) で、Hydra の consent request の subject・client・要求を確かめ、本人が Profile を選び、1 回の DB コミットで link の作成か再利用・`grant_id` の切り替え・コレクションの移動・非公開の設定・監査を確定し、そのコミットの後に保存した内容だけで Hydra へ accept します。引き渡すのは endpoint だけではなく、次のすべてです: link の列と旧 `trust_mode` の移行、`grant_id` の claim、確定・再送・再開の方式、受付後の配送での非公開 (`audience_private`)、フロー B と共有する基盤 (監査の表・非公開の変更の port・組織の権限の helper・problem+json の helper・同意で link を作る試験の helper)、`POST /api/v1/profiles/{nanoid}/links` の削除と E2E の置き換え。

通信の細部は host の契約 `intents/emumet/contracts/link-consent-api/` (基準 host commit `9dec69d`) が正で、決定は `intents/shuttlepub/decisions/2026-12-15-emumet-link-consent-flow.md` (D102〜D111) です。この本文は範囲・完了条件・手順を示し、契約と決定の内容を複製しません (食い違いは契約と決定が正)。

## Why This Slice Exists Now

- D82・D83 は「link は同意フローでだけ作る」と決めましたが、基準版の Emumet は `POST /links` で link を作り、同意の API には Profile の選択も `grant_id` もありません。署名 API (`signing-api`) は link の許可・`client_id`・`grant_id` を前提にするので、この単位が先に必要です (`signing-api` の packet は未公開で、この単位を先に進めます)。
- 同じ列・監査表・port・helper は、後続のフロー B (連携の確認・解除・非公開の切り替え。`link-management-server`) も使います。B は migration を重ねないので、この単位が基盤を一度に用意します。
- 同意の画面と BFF は別の単位 (`link-consent-web`) が、本物の BFF・Hydra・Kratos を通す往復は `link-consent-real-e2e` が、署名までの通しは `link-consent-signing-e2e` が担当します。この単位だけが通っても、通しで完了とは数えません (L-5)。

## Current Observed State

調査基準: Emumet origin/main `439f7470990afbb79f286824fd59bb2b413a943a`。子は実装開始時の `main` の 40 桁 SHA を PR に記録し、下の観察が変わっていないか確かめてください (変わっていれば親に戻す)。

- **link の行**: `migrations/20261122000200_home_links.sql`。`trust_mode` は CHECK で 3 のみ、`state` は `active`/`unlinked`、`unlink_reason` に値の CHECK はなく、書く値は `owner` と `account_deactivated` だけ。Profile ごとの active 1 つの部分 unique は `trust_mode = 3` に掛かる。`client_id`・許可の列・`grant_*`・snapshot の列はない。
- **link の作り方**: `POST /api/v1/profiles/{nanoid}/links` (`register_link`)。post-relay の E2E は準備にこれを使う (`server/tests/e2e_post_relay/world.rs:111,130`、`lifecycle.rs:180`)。所有者の移管は `driver/src/database/postgres/home_link.rs` の `transfer_owner`。
- **同意**: `server/src/route/oauth2/consent.rs` の汎用の `GET`・`POST /oauth2/consent` だけ。link 用の経路、Profile の選択、`grant_id`、Hydra の失効の呼び出し、problem+json の helper はない。
- **配送**: `post_relay_bodies` に公開・非公開の列がない。dead letter もこの行を参照する (`migrations/20261122000300_post_relay_storage.sql`)。生存判定は `driver/src/database/postgres/post_relay.rs` の `Job::live`。
- **組織の権限**: `organization_membership` の `find` はロックを取らず、`update_role`・`update_status`・`delete` と直列にならない。
- **Hydra の観測 (V0、v2.3.0)**: 受付の有効期間は約 30 分。管理 API の GET は未処理と処理済みを判別できない。同じ内容の PUT accept は処理済みでも 200 で毎回別の verifier を返す。consent 単位の失効はなく、refresh で得た access にも accept で付けた `ext.grant_id` が残る。詳細は host の `intents/emumet/evidence/2026-12-15-hydra-consent-checks.md`。
- **未観測 (この単位の対象外)**: 本物の BFF・Kratos・emumet-web を通した同じタブの往復 (V0-B) は `link-consent-real-e2e` で確かめます。

## Accepted Baseline You May Assume

- 決定 D102〜D116 と契約 `link-consent-api` (E1〜E10) は確定済みで、open item はありません。Hydra v2.3.0 の観測は D105・D110 に反映済みです。
- `link-consent-web` (BFF と画面) は並行して進みます。BFF は契約の例を相手に実装するので、この単位の応答の形は契約のとおりにしてください (例からずらさない)。
- 署名 API の契約 (host `intents/shuttlepub/contracts/emumet-signing-api/`) は別の契約です。`ext.grant_id` の照合 (欠落・不一致は 401) と許可の検証は `signing-api` が行い、この単位は `grant_id` を link の行と accept の claim に載せます。
- Emumet の既存の配送・権限の試験 (post-relay の E2E、`home-links.yml`) は通っている前提です。

## Target Repo / Path / Part

Repository: `ShuttlePub/Emumet`

- Target paths: `kernel/, application/, driver/, server/, migrations/, docs/, openapi.json, .github/workflows/`

Target part: 同意 API、`profile_links` の列と旧 `trust_mode` の移行、`grant_id`、確定の方式、受付後の配送での非公開、フロー B と共有する基盤、`POST /links` の削除と E2E の置き換え。

## In Scope

- 同意 API の `GET` と `POST /oauth2/consent/link` (選択と再開)。link 用の challenge の分離 (自動 accept なし、汎用 accept は 400 `link_consent_required`)。付与の判断と refresh の発行条件の検査 (LC-03)。
- `profile_links` の列と制約、旧 `trust_mode = 3` の移行 (署名・受け取り・コレクションを許可、非公開はオフ、c2 の要求なし)、`unlink_reason` の CHECK (`operator` は予約のみ)。
- `grant_id` の claim と確定での切り替え。再同意で Hydra の一括失効を呼ばない。
- 確定・再送・再開・競合の方式 (`link_consent_attempts`・`link_consent_submissions`・`link_consent_challenges`)、`return_origin`。
- 確定時の snapshot (`connect_url`・`client_name`・`client_official`・`private_requested`)。
- 受付後の配送での非公開 (`audience_private`、受付・配送・再試行・手動の再送)。
- フロー B と共有する基盤: 非公開の変更の port、組織の権限の helper、監査の表、problem+json の helper、同意で link を作る試験の helper。
- `POST /api/v1/profiles/{nanoid}/links` の削除、E2E の準備の置き換え、`openapi.json` と `docs/home-links.md` の更新、契約の写し。

## Out Of Scope

- 同意の BFF と画面、emumet-web の `return_to`、mock と visual (`link-consent-web`)。画面の文言・モックは host にもこの repo にも置かない。
- 本物の BFF・Hydra・Kratos を通す往復と同じタブの観測 (`link-consent-real-e2e`)、署名までの通し (`link-consent-signing-e2e`)。
- 署名 API 本体 (`signing-api`)。着手は event-store-revision-integrity (#131) と `key-lifecycle-k2` (#140) のマージ後。`grant_id` の照合は作らない。
- フロー B の API: 一覧の拡張、PATCH、DELETE の意味の変更、解除の実装 (保持者の解除で移さない動作・解除時の Hydra の失効を含む)、解除済みの表示期限。`unlink_reason = 'operator'` を書く経路 (後続の運営向けの単位)。
- `object-proxy`、`api-error-problem-json` (API 全体の RFC 9457 化)、origin の移転、`post-relay-receive-scope`、複数 link への転送、他の管理者への通知、承認された範囲にない UI。
- 追加の migration の要求はありません (フロー B の単位は migration を重ねません)。足りない列に気づいたら、黙って足さず親に戻してください。

## Standalone Child Issue Contract

この issue の子 PR は、Emumet で、(1) 契約 `link-consent-api` を host の基準 commit から同じ内容で `docs/contracts/link-consent-api/` に取り込み、E1〜E10 の GET・POST・最終の許可が一致すること、(2) link 用の challenge を自動 accept せず、`POST /oauth2/consent/link` で選択と再開を受けて、1 回の DB コミットで link の作成か再利用・`grant_id` の切り替え・コレクションの移動・非公開の設定・監査・提出の記録を確定し、その後に保存した内容だけで Hydra へ accept し、確定前の競合・再送・再開・停止からの復旧が契約の順序どおりに動くこと (実 Hydra v2.3.0 での故障注入を含む)、(3) `profile_links` の列・制約・旧行の移行・`unlink_reason` の CHECK・監査表・`audience_private` を migration で整え、受付後の配送で非公開を自動の配送・再試行・手動の再送のすべてで守ること、(4) フロー B が使う非公開の変更の port・組織の権限の helper・problem+json の helper・同意で link を作る試験の helper を提供し、E2E の `register_link` を置き換えて `POST /links` を削除し、既存の回帰を skip 0 件で通すことを示します。署名 API、画面、フロー B の API、本物の BFF を通す往復は含みません。

## Acceptance Criteria

- LC-01 migration (D103・D106・D107): profile_links に client_id、origin、connect_url、client_name、client_official、private_requested、4 つの許可 (署名・受け取り・非公開 perm_receive_private・コレクション perm_collection) とその CHECK、grant_id・grant_seq・grant_subject・grant_consent_id を足し、部分 unique を 2 つ (同じ Profile の同じ client の active は 1 つ。同じ Profile の active でコレクションを持つものは 1 つ) にする。trust_mode と trust_mode = 3 の部分 unique を廃止する。既存の trust_mode = 3 の行は (解除済みを含めて消さず) 署名・受け取り・コレクションを true、perm_receive_private = false、private_requested = false で移す。同じ migration で、その link の移行前から未送信の非公開・未分類の本文を取り消す。unlink_reason に owner・account_deactivated・operator の CHECK を足す (operator は予約だけで、書く経路は作らない)。監査の表 (種別の CHECK は link_consented・link_unlinked・link_private_changed。列は link・Profile・行為者・行為者の role (個人の Profile は null)・変更前後の値・時刻)、link_consent_attempts、link_consent_submissions、link_consent_challenges、post_relay_bodies.audience_private を足す。移行の前に、既存の行が新しい CHECK を満たすこと、trust_mode = 3 の行数 (active・解除済み)、client_id のない active 行の数、audience_private の分類ごとの件数 (移行の前後) を数えて PR に書く。client_id のない旧 active 行は origin が同じでも同じ client とみなさない (署名は 503 のまま)。空の DB と、移行前のスキーマ (旧行入り) の両方で migration を試験する。
- LC-02 契約の例との一致: 契約 link-consent-api (README.md と examples/E1〜E10.json) を、host の基準 commit から同じ内容・同じ階層で Emumet の docs/contracts/link-consent-api/ に写し (手で編集しない。PR に基準 commit と host の checkout との diff -r の結果を示す)、E1〜E10 の GET・POST・最終の許可が写しの例と一致することを試験で示す。実際の GET の応答を、ID を正規化して例と比べる。GET の応答の形は契約のとおり (groups の中に profiles。トップレベルの profiles は持たない)。mode は必須の 3 許可だけを見る 1 つの関数で決める (非公開の設定は使わない)。
- LC-03 同意の経路と付与 (D105 の 5、契約の「同意の経路の分離」「発行条件」): link 用の challenge (Hydra の信頼済みの要求 scope に emumet:* を含むもの) は GET で自動 accept せず、汎用の POST /oauth2/consent の accept: true は 400 link_consent_required (Hydra に何も送らない)。拒否と link 用でない通常の同意 (booskiff を含む) は変えない。付与はサーバーが Hydra で確かめた subject・client・要求 scope・要求 audience・現在の組織の権限・link に保存した許可から決め、FE から受け取るのは Profile・比較値・include_private だけ。署名用の audience が要求されていなければ付け足さず 400 invalid_request、必須の 3 許可が要求されていなければ 400 invalid_scope。refresh の発行条件 (client の登録に refresh_token の grant type、今回の要求に offline_access、accept での offline_access の付与) を登録と今回の要求の両方で確かめ、満たさない要求は GET では選択を出さず、POST でも確定の前に 400 invalid_scope で reject し、link・grant (再同意なら旧 grant)・コレクション・監査を変えない (E9)。非公開のオンとオフで付与される scope は同じ。負例: c2 を要求していないのに include_private=true、E6 で true、Member が送る、一覧の後に降格、link 用の challenge に汎用の accept、skip 付きの link 用 challenge、audience を要求していない、登録上は refresh を許すが今回の要求が発行条件を満たさない (新規と再同意。GET も POST も reject)、通常の同意の回帰。C の負例として、未知の challenge と GET を通っていない challenge では return_origin が null。
- LC-04 grant_id の切り替え (D110): 確定のコミットで link の grant_id を新しい値に切り替え、accept で session.access_token に {link_id, profile_actor, grant_id} を付ける (refresh で得た access にも同じ grant_id が付く)。非公開の設定はトークンに入れず、scope の c2 は設定の値で変えず要求どおりに付与する。切り替え (確定のコミット) は新しい対を得られる時点より前。再同意で Hydra の (subject, client) 単位の失効を呼ばない (Hydra への失効の呼び出し記録が 0 件)。兄弟 Profile の link と、組織で前回別の管理者が付与した他の link の refresh が成功する。古い refresh の交換が成功しても、得た access の grant_id は古い値のまま (署名での 401 は signing-api と U4 の担当)。consent 単位の Hydra 失効は使わない (D110: V0 で不可と確認済み)。
- LC-05 確定・再送・再開 (D105・D111、契約の「応答を決める順序 (R1)」「accept の続け方」): 業務の変更 (link の作成か再利用と snapshot の上書き、grant_id の切り替え、コレクションの移動、非公開の設定、監査 1 件) は challenge ごとに 1 回の DB コミットでだけ確定し、accept はコミットの後に保存した内容だけで行う。確定後は戻さない。状態は 行なし→committed→verified の 3 つだけで、verified は保存済みの {redirect_to, mode} を返す (Hydra を呼ばず、上書きしない)。committed の再送・再開・確定直後は、Hydra の状態を判別せず常に保存した内容で accept をやり直す (200 なら redirect_to を空のときに 1 回だけ保存して verified、401 request_unauthorized なら 410 consent_restart_required、それ以外は 5xx で committed のまま。410 はこのときだけ)。同じ提出と同じ challenge の accept は同時に 1 つだけ (取れなければ 409 consent_in_progress)。確定前の判定結果 (409 collection_moved・selection_stale、403、422 profile_unavailable) は提出 ID ごとに記録し、同じ提出の再送には判定し直さず記録した結果を返す (challenge がその後に別の提出で確定していても同じ)。異本文は 422 submission_mismatch。未記録の提出で確定済みなら 409 consent_committed {profile_name, include_private, resume_token}。resume_token は subject が一致するときの GET の link_consent_committed と POST の 409 だけが発行し、再開の POST は {consent_challenge, resume_token} だけを受ける。subject が一致しなければどの経路でも 403 not_permitted で確定内容・resume_token・verifier を渡さない。collection_moved は保持者が実際に別の client の link に移ったとき (X→Y、none→Y) だけ、other(X)→none などその他の比較の不一致は selection_stale。故障注入の試験 (実 Hydra v2.3.0 でも): 確定の前、コミット後で accept の前、accept の応答喪失、accept 成功後で保存の前、保存後で応答の前、同じ提出の並行した二重送信、遅れて届く失敗応答、確定後の別サービスの移動 (後続の移動として成功)、降格。どの場合も移動・grant の切り替え・監査は challenge ごとに 1 回で、verified と redirect_to は上書きされず、別の提出では何も変わらず、accept の内容は保存した内容と同じ。E10 の (a)〜(f) を通す。accept の間の接続の占有時間 (Hydra の timeout) を測り、短い値を設定して PR に記録する。
- LC-06 確認を省略する条件と非公開の保存 (D103・D104): 同じ client の active link が必須の 3 許可を全部持てば skip、欠けていれば required、link がなければ new。非公開の設定は判定に使わない。非公開の保存値: client が c2 を要求していなければオフ、skip では保存値のまま (FE の値は無視し、オフをオンにしない)、new と required では本人の選択。private_initial は new でオン、required で保存値、skip で null。コレクションが他の client (client_id のない旧 link を含む) の link にあれば移す (旧 link は再利用しない)。mode は確定時に保存し、成功の応答 {redirect_to, mode} で返す。
- LC-07 組織の権限 (D102・D107、C-14): 同意できるのは Owner と Admin だけ (一覧と確定のコミットの両方)。根拠にした active membership を、照合からコミットまで update_role・update_status・delete と直列にする (方法は実装に任せ、保証する性質で試験する)。Member は selectable=false (reason=org_role)、確定では 403 not_permitted。試験用の停止点 (本番ビルドに入れない) で、照合とコミットの間に別の接続から降格・状態の変更・除籍を同時に実行し、「変更が先に確定したのに付与が後でコミットされる」が繰り返しても 0 件 (変更が先なら not_permitted で何も書かない) を示す。
- LC-08 受付後の配送での非公開 (D103、S1): to と cc に Public がない Activity は、perm_receive_private が true の link にだけ転送する (コレクションを持っていてもオフなら転送しない。オンの link がどこにもなければどこにも届かず、保存もしない)。relay.rs の受付時に分類して audience_private に保存し、転送先の非公開がオフで本文が非公開なら relay の受付をしない (受信の処理は続ける)。移行時は既存の本文 (再試行中・隔離中を含む) を envelope の activity.raw_body (base64) を復号した to と cc で分類し、解析できない行は null (未分類) のままにする。送ってよい条件 (audience_private = false、または link が perm_receive_private を持つ。未分類は非公開として扱う) を Job::live に入れ、自動の配送・自動の再試行・手動の再送 (Redeliver) のすべてに効かせる。試験: 非公開がオフの連携にはコレクション保持の有無によらず転送されない。移行前に受け付けた非公開の本文 (再試行中・隔離中) がオフ後に自動でも手動でも送られない。オンで受け付けた後にオフにすると送られない。公開の本文は送られる。
- LC-09 フロー B と共有する基盤 (D106・D107・D113・D115): (1) 非公開の変更の port (kernel の trait と driver の実装。同意に依存しない 1 つ。呼び出し側の transaction の中で、配送と同じロック順 (Account gate → Profile gate → link の ID の昇順) でロックを取った後に呼ぶ。オフにするときは同じ transaction でその link の未送信の非公開・未分類の本文を取り消す。private_requested = false の link のオンは拒否の結果を返す。トークン・grant_id・Hydra は変えず、相手にも通知しない)。(2) 組織の権限の helper (同意に限らない。呼び出し側の transaction の中で active な membership を読み直して role を返し、そのロックをコミットまで持つ。Member と非メンバーは管理できない)。(3) 監査の表と同意の監査 (link_consented を確定と同じ transaction で 1 件。再送・拒否では増やさない)。(4) code 付きの problem+json の helper。(5) 同意で link を作る試験の helper (LC-11)。(6) 同意時の snapshot: 確定のたびに (skip を含む)、Hydra で確かめた client の現在の値で connect_url・client_name・client_official・private_requested を上書きする (client が削除されても link の値は残る。旧行は connect_url と client_name が null、client_official と private_requested が false)。connect_url は https で、登録済みの origin と同じ origin のときだけ保存し、それ以外 (別 origin・http・欠落) は null。port と helper は同意を通らない呼び出しでも試験する (port: オフで取り消し、private_requested = false のオンは拒否して何も変えない。helper: 降格と直列)。
- LC-10 旧 link の移行の試験 (D103): trust_mode = 3 の行 (active と解除済み) と、移行前から未送信の非公開・未分類・公開の本文を入れて移行し、3 許可が true、非公開と private_requested が false、非公開・未分類の本文は自動でも手動でも送られず、公開の本文は送られることを示す。実環境の旧 link の件数が 0 でも試験を省かない。
- LC-11 POST /links の削除と E2E の置き換え: world.rs:111,130 と lifecycle.rs:180 の register_link を、同意で link を作る helper (E2E の Hydra で home ごとに metadata.origin 付きの client を登録 → Kratos セッションで認可フロー → Emumet の /oauth2/consent を GET → /oauth2/consent/link に POST) に置き換える。POST_RELAY_ALLOWED_ORIGINS はそのまま。転送先は perm_collection で選ぶ。POST /api/v1/profiles/{nanoid}/links を削除し、openapi.json と docs/home-links.md を更新する。実 Hydra v2.3.0 での統合試験。既存の配送と権限の回帰 (post-relay の E2E、home-links.yml) を skip 0 件で通す。
- LC-12 フロー B との境界 (C-08): DELETE の意味は変えず (解除済みへの 204 も今のまま)、PATCH は足さない。一覧 GET の応答は trust_mode を除く変更だけにする (frontends に trust_mode と /links の参照はない)。解除の実装、一覧の拡張、operator の書き込み、Hydra の失効 (解除時) は作らない (U5 など)。

## Confirmed Constraints (plan-review 確定。追加も緩和もしない)

| ID | 内容 | 検証 |
|---|---|---|
| C-02 | 許可 (非公開を含む) の正本は link の行。c2 を要求していなければオフ。トグルの値で scope を増減しない。署名に必要な `emumet:sign` の検証は残す (署名 API 側) | 同じ要求でオンとオフの scope の比較、単体試験 |
| C-03 | 最初に照合を通った選択・実効設定・`mode`・grant の切り替え・移動・取り消し・監査・提出・accept の内容を、challenge ごとに 1 回のコミットで確定する。accept はその後に保存した内容でのみ行う。障害で戻さず、後続の移動を元の操作の競合にしない。正常な `redirect_to` は一度だけ保存する | 停止点別の故障注入、並行送信 (LC-05) |
| C-04 | 同じ client の active link を再利用する。必須 3 許可が揃う場合だけ `skip`、不足なら確認して付け直す。c2 は `mode` の判定に使わない。要求時の `new` はオン、`required` は保存値、`skip` で FE の入力から拡張しない。他 client からのコレクションの移動は確認に出す | 共通の `mode` 関数、E1〜E8 (特に E4〜E6) |
| C-05 | 期限切れの戻り先は、当該 challenge に結び付いた登録 origin だけで、なければ null (ブラウザが送った値は使わない) | 未知・GET を通っていない challenge の負例 |
| C-06 | 通常の `show_consent` と booskiff の挙動を変えない | 回帰試験 |
| C-07 | 1 Profile の active なコレクション保持者は最大 1 件。移動は同意の確定の中だけ。保持者の解除で自動移譲しない | DB の一意性、移動の試験 |
| C-08 | 承認範囲を増やさない。DELETE の意味を変えず PATCH を足さない。一覧 GET は `trust_mode` の廃止に伴う変更だけ。`operator` の書き込み・object-proxy 本体は作らない | レビュー、LC-12 |
| C-09 | 非公開は DM とフォロワー限定。コレクションの有無によらずオフなら転送せず、未分類も非公開扱い。受付・送信許可・自動再試行・手動再送で守る。オフ時に未送信分を同一 transaction で取り消し、再オンで復活させない。送信許可が確定した分との境界は unlink と同じ | 保持あり/なし、旧本文・隔離・再試行・再オン・公開本文の対照試験 (LC-08) |
| C-10 | 再同意で `(subject, client)` の一括失効をしない。旧 refresh の交換が成功しても、その access は署名で拒否される (`grant_id` が古い)。兄弟 Profile と前回の付与者の他の link は維持する (署名の照合は signing-api と U4) | LC-04 |
| C-11 | link 用 challenge を自動 accept・汎用 accept しない。必須 scope・audience・refresh の発行条件を、登録と今回の信頼済みの要求から検証する。不成立なら旧 grant・業務状態を変えず reject する | LC-03、E9 |
| C-13 | 確定前の競合では Hydra に何も送らず challenge を消費しない。「再試行」で新しい challenge を取り直して業務の変更をやり直さない | LC-05 |
| C-14 | 組織の管理操作は Owner/Admin だけ (一覧と確定のコミットの両方)。管理判断に使った active membership をコミットまで降格・状態変更・除籍と直列にする。非公開の変更の port と組織の権限の helper は同意に依存せず、フロー B も使う | LC-07、LC-09 |
| C-15 | 確定前の判定は提出 ID ごとに記録し、challenge が後で確定しても同じ提出には同じ結果。異本文は 422。選び直しは新しい提出 ID。確定前の 5xx は固定しない | LC-05 |
| C-16 | `resume_token` は challenge・attempt・subject に結び付け、発行時と使用時に subject を照合する。別の subject に確定情報・token・verifier を渡さない。名前から Profile を推定しない | LC-05 |
| C-17 | `verified` は保存済みの応答を使う。`committed` は常に保存した内容で accept をやり直し (D105)、410 `consent_restart_required` は Hydra が 401 `request_unauthorized` (受付期限切れ) を返したときだけ。停止・不明は 5xx | LC-05 |
| AB-01 | U1 が `connect_url`・`client_name`・`client_official`・`private_requested` を所有。`skip` を含む確定ごとに検証した client の値で更新し、client の削除後も保持する。`connect_url` は登録 origin と同一の https でなければ null。旧行の 3 許可は維持し、c2 はオフ | LC-09、LC-10 |
| AB-02 | U1 が監査の表と種別を定義する (A は `link_consented`、B は `link_unlinked`・`link_private_changed`)。link・Profile・行為者・role・前後値・時刻を業務変更と一緒に記録し、再送・拒否で水増ししない | LC-01、LC-09 |
| C-18 | 工程: 公開は host の手順 (`automation issue-publish` はラベル遷移の唯一の経路)。U1 と U2 は並行して進めてよく、U5 は U1 のマージ後、U6 は U5 と U2 のマージ後。署名本体は #131 と K2 のマージ後 | PR とマージの証跡 |

## Verification

- **自動試験**: DB を使う試験は `DATABASE_URL` を設定して実行し、passed の件数・failed 0・**ignored (skip) 0** を示してください (actual output pasted)。`DATABASE_URL` 不在で skip された結果は証拠になりません。新しい DB 試験は、`.github/workflows/` の専用 job (既存例 `home-links.yml`) で skip 0 件を検査してください。
- **契約の写し (LC-02)**: PR 本文に、基準にした host commit と、host の checkout との `diff -r` の結果 (`README.md` と `examples/` が同一) を示します。manifest・checksum のファイルは作りません。実際の GET の応答と例の比較は、ID を正規化した結果を示します。
- **migration (LC-01・LC-10)**: 空の DB と旧スキーマ (旧行入り) の両方で実行した結果、移行の前後の件数 (旧 link、`client_id` のない active 行、`audience_private` の分類)。
- **故障注入 (LC-05)**: 止める地点ごとの結果表 (業務変更・監査・grant の切り替えの回数、accept の送信回数、応答)。実 Hydra v2.3.0 の統合試験で、Hydra 停止中の 5xx と復旧後の再試行、期限切れの 410 を示します。accept の接続占有時間の実測と設定した timeout を載せます。
- **並行・直列化 (LC-07・LC-09)**: 試験用の停止点 (本番ビルドに含めない) を使った降格・除籍の同時実行を繰り返した結果 (失敗 0)。
- **回帰 (LC-11)**: post-relay の E2E と `home-links.yml` を skip 0 件で。`cargo fmt --check`、`cargo clippy`、`cargo test` (ワークスペース全体)、`git diff --check`。
- **未実行の扱い**: 本物の BFF・Kratos を通す往復、署名までの通し、ShuttlePub モックの適合は、この単位の範囲外で、未実行を合格に数えません。

## Related Links

この本文だけで範囲と完了条件が分かるように要点を再掲しています。次は由来の追跡用の host の記録です (契約を取り込むときだけ host の checkout を読み取り専用で参照します)。

- 決定 D102〜D111 (host `intents/shuttlepub/decisions/2026-12-15-emumet-link-consent-flow.md`)。フロー B の決定 D112〜D116 (同 `2026-12-15-emumet-link-management-flow.md`。この単位が基盤を用意する相手)。
- 契約の正本 (host `intents/emumet/contracts/link-consent-api/` の `README.md`・`examples/E1〜E10.json`、基準 host commit `9dec69d`)。
- Hydra v2.3.0 の実機観測 (host `intents/emumet/evidence/2026-12-15-hydra-consent-checks.md`)。
- 署名 API の決定 D77〜D91 と契約 (host `intents/shuttlepub/decisions/2026-11-29-emumet-signing-api.md`、`intents/shuttlepub/contracts/emumet-signing-api/`)。D71 (許可の名前) (host `2026-11-22-shared-inbox-and-link-permissions.md`)。
- 並行・後続の単位: `link-consent-web` (U2)、`link-consent-real-e2e` (U3)、`link-consent-signing-e2e` (U4)、`link-management-server` (U5。この単位のマージ後)、`link-management-web` (U6)、`signing-api` (#131 と K2 の後)。host の `intents/emumet/packets/backlog.md` の `link-consent-flow` と `link-management-*` の節。

## Knowledge Maintenance

- Intent placement: `shuttlepub-link` の overview (link の作り方)。決定は D102〜D116 に記録済みで、新しい node は不要。
- ADR candidate: なし (決定は host の D102〜D116)。
- Diagram candidate: なし。
- Docs update: 必要。`docs/home-links.md` (POST /links の削除、許可の列、同意、`grant_id`、非公開の配送) と、契約の写し `docs/contracts/link-consent-api/` (手で編集しない)、`openapi.json`。
- Closeout writeback expected: yes。親が、Hydra の timeout の実測値と設定、旧 link の件数と移行の結果、確定の直列化・accept の排他・membership の直列化の方式、`audience_private` の分類件数を、backlog と決定に書き戻す。

## Guide Reachability (G645)

intent-cli のロール向けの新しい導線は追加しません (no role-facing surface)。

## Base Branch Policy

Policy: `direct-main`
Expected PR base branch: `main`

子 PR は Emumet の `main` に向けて開きます。PR 本文には `Closes #<この issue の番号>` を含め、実装開始時の `main` の 40 桁 SHA を記録してください。この単位は並行の `link-consent-web` と先後なく進められますが、`link-management-server` (U5) はこの単位のマージ後に着手するため、基盤 (port・helper・監査表・列) の名前と形は PR に明記してください。`signing-api` と同じファイル (link の kernel・driver・service・route・schema、`openapi.json`) を触るので、後からマージする方が rebase します。

## Additional Required Guidance

- 実装は `ShuttlePub/Emumet` だけで行い、host の packet・intent・queue・runs・契約正本を子リポジトリから編集しないでください。契約や決定に誤りや曖昧さを見つけたら、直さず親に戻してください。
- 宣言外のパスが必要になった場合は、黙って触らず、親に戻してください。記録にない決定を足さず、判断が必要な点は親に戻してください。
- 契約の写しの側だけを編集しないでください (変更は host の正本から反映します)。画面の文言・モックを repo や host に保存しないでください。
- 同意と配送の試験は skip させないでください。試験用の停止点を本番のビルドに含めないでください。
- Hydra の consent 単位の失効や (subject, client) の一括失効を再同意で使わないでください (D110)。判別できない Hydra の応答を 410 にしないでください (D105)。
- 署名 API、画面、フロー B の API を、この単位の成功で代用しないでください。
- intent-cli から AI プロバイダを起動しないでください。ワークフローのラベル遷移は intent-cli で行い、手でラベルを編集しないでください。
