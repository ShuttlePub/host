## Goal

shuttlepub-frontends に、Emumet の連携同意 API を使う**同意の BFF と画面**を実装します。client (接続元サービス) が Emumet に連携を求めたとき、本人が自分の Profile (個人、または同意できる組織) を選び、必須の 3 許可と (client が求めたときだけ) 非公開の受け取りを確認して、接続元へ戻れること、競合・再送・障害・期限切れがそれぞれ決められた表示になること、Profile を作ってから同じタブで同意に戻れること (emumet-web の `return_to`) を引き渡します。あわせて、mock と mock 専用の scenario、visual の登録、利用者に見える Ratcap の表記の Emumet への統一を含みます。

通信の細部と応答の分類は host の契約 `intents/emumet/contracts/link-consent-api/` (基準 host commit `9dec69d`) が正で、決定は `intents/shuttlepub/decisions/2026-12-15-emumet-link-consent-flow.md` (D102〜D111) です。この本文は範囲・完了条件を示し、契約と決定を複製しません (食い違いは契約と決定が正)。

## Why This Slice Exists Now

- Emumet は link を OAuth の同意フローでだけ作る方針 (D82・D83) に移ります。サーバー側 (`link-consent-server`) と画面側は、契約の例を共有することで**並行して**進められます (WIP の上限を超える並行は承認済み)。
- 基準版の BFF の同意は汎用の scope 一覧だけで、Profile の選択も、競合・再開・期限切れの扱いもありません。
- 本物の BFF・Emumet・Hydra・Kratos を通した往復は `link-consent-real-e2e` が確かめます。この単位は BFF・画面・mock・visual までで、同じタブの往復を確かめたとは数えません。
- フロー B (Profile 詳細の連携の管理) の画面 (`link-management-web`) は、この単位のマージ後に進みます (同じファイルを触るため)。

## Current Observed State

調査基準: shuttlepub-frontends origin/main `a950e2d06ddfde25923cd4385b965c926ba83591`。子は実装開始時の `main` の 40 桁 SHA を PR に記録し、下の観察が変わっていないか確かめてください (変わっていれば親に戻す)。

- **BFF の同意**: `packages/auth-bun/src/consent.ts`。Emumet の `GET /oauth2/consent` を呼び、302 は転送、200 は scope の一覧の同意画面を描く。link 用の GET・POST、Profile の選択、提出 ID、再開の経路はない。
- **emumet-web のログイン後の戻り先**: `apps/emumet-web/src/Client/Update.purs` の `LoginSuccess` が `/auth/oauth/start?return_to=/` に固定 (184-193 行付近)。`/accounts/new` は `return_to` を受け取らない。
- **表記**: 利用者に見える箇所に Ratcap が残る (`App/View/Layout.purs`、`Server.purs` の document 名など)。内部の識別子 (localStorage のキー、`AppId`) は変えない。
- **ui-catalog**: `apps/ui-catalog/visual/screens/{cases,features,emumet-verify}.ts`。機能は scenario の probe で判定する前例がある。撮影は 1280x900 と 390x844。
- **mock の位置づけ**: link の同意は mock で fixture を描画する (oauth2-consent の D5 への 2026-12-15 の訂正参照。D10 は変えない)。
- **モック**: 画面の見た目のモック (v7、受け取りの行の見え方を示すモック B v3) は host に保存されず、親が保持しています。受け取った時点で基準にしてください。受け取っていない間は、契約の例とこの本文の受入で実装し、画面の細部は親の照合で確定します。

## Accepted Baseline You May Assume

- 決定 D102〜D111 と契約 `link-consent-api` (E1〜E10) は確定済みで、open item はありません。同じタブの往復 (V0-B) は未観測で、`link-consent-real-e2e` が確かめます (D102)。
- Emumet 側の同意 API (`link-consent-server`) は並行して進みます。契約の例が正で、実際の GET の応答は U1 のマージ後に取り込みます。
- フロー B の画面とサーバー (`link-management-*`) は後続で、この単位の対象ではありません。

## Target Repo / Path / Part

Repository: `ShuttlePub/shuttlepub-frontends`

- Target paths: `packages/auth-core/, packages/auth-bun/, apps/emumet-web/, apps/ui-catalog/`

Target part: 同意の BFF と画面、emumet-web の `return_to`、表記の統一、mock と scenario、visual の登録。

## In Scope

- link 用の同意の BFF (`GET` で `show_link_consent` などを受けて描き、`POST /oauth2/consent/link` に選択か再開を送る)。提出 ID、再送、再試行の帯、再開 (`resume_token`)。
- Profile の選択・確認・結果の画面 (A・B・C の導線、E1〜E8 の表示、非公開トグル、競合と障害の表示)。
- 非公開トグルの文言の定義 (`auth-core` の翻訳表の 1 か所)。
- emumet-web の `/accounts/new` の `return_to` と、ログインを挟んだ引き継ぎ。利用者に見える Ratcap の表記の Emumet への統一。
- 契約の例の写しと、BFF の POST を例と比べる試験。
- mock の fixture と mock 専用の `/__mock/consent/scenario`。
- ui-catalog の visual (`emumet-link-consent`)。`bun test`、`tsc`、spago。

## Out Of Scope

- Emumet のサーバー側 (同意 API、列、`grant_id`、配送の非公開)。`link-consent-server`。
- 本物の BFF・Hydra・Kratos を通した往復、Profile を作って戻る動きの実機の観測、別アカウントへの切り替えの実機の確認 (`link-consent-real-e2e`)。署名までの通し (`link-consent-signing-e2e`)。
- Profile 詳細の連携の管理 (一覧・解除・非公開の切り替え・再連携)。組織コンテキストの切り替えの導線。
- 通常の同意 (`show_consent`) と booskiff の変更。BFF から Hydra を直接呼ぶこと。
- 画面の文言とモックを host に保存すること (host には置かない)。承認された範囲と A〜C にない UI。

## Standalone Child Issue Contract

この issue の子 PR は、shuttlepub-frontends で、(1) 契約 `link-consent-api` の例 (E1〜E10) を host の基準 commit から同じ内容で取り込み、例の GET を BFF に流して BFF が作る POST が例の POST と一致すること、(2) link 用の同意の BFF と画面が、Profile の選択・確認・結果、A・B・C の導線、非公開トグル、提出 ID・再送・再開・競合・障害・期限切れの表示を契約の表どおりに行うこと (通常の同意と booskiff は変えない)、(3) emumet-web が `/accounts/new` の `return_to` (同意の URL だけを許す) をログインを挟んでも引き継ぎ、利用者に見える表記が Emumet になっていること、(4) mock と mock 専用の scenario で E1〜E10 と結果の状態を再現でき、visual が desktop と mobile で登録されていることを示します。サーバー側、本物の BFF を通す往復、フロー B の画面は含みません。

## Acceptance Criteria

- LW-01 画面の状態 (D102・D104・D109): 契約の GET の応答 (show_link_consent。groups の中に profiles。トップレベルの profiles は持たない) から、Profile の選択・確認・結果を描く。表示の対象は E1〜E8 (確認の必須 3 行、E2 と E4 の「別の client から移す」、E3 と E6 の確認を出さない成功、E7 の選べない理由、E8 の旧 link の保持者)。A 初期選択: サーバーの順序で先頭の選べる Profile を初期選択し、409 collection_moved の後は未選択にする。B: Profile がないとき、全件が選べないときは「Profile を作成」の導線だけを出す (前の段へ戻る操作と、押せない次の段への操作は、導線に数えない)。C: 期限切れ (410 consent_expired) は、return_origin があるときだけ接続元へ戻る導線を出し (表記は `backToClient` と `placeText`)、なければ Emumet のホームへの導線だけにする (ブラウザが送った値は使わない)。組織の Profile はグループとして表示し、Member の行は選べない理由を示す。skip の成功は 3 つ目の点を省略表示する。show_consent (通常の同意) と booskiff は変えない。
- LW-02 提出・再送・再開・競合 (D105・D111、契約の POST の表): Profile 選択画面を描くたびに新しい提出 ID (128 bit 以上の乱数) を作ってフォームに隠して持ち、その画面の POST に付ける。BFF の再送と再試行の帯は同じ提出 ID と同じ本文で送り、一覧を取り直して描いた画面は新しい提出 ID にする。応答の表示は契約の表どおり: 200 は成功 ({redirect_to, mode} で接続元へ)、409 collection_moved は同じ challenge を GET し直して未選択の一覧と承認どおりの帯 (「別のサービスと連携されました」はこのときだけ)、409 selection_stale は GET し直して Profile 選択へ (帯なし)、403 not_permitted と 422 profile_unavailable は失敗、422 submission_mismatch は失敗 (BFF の不具合として記録)、409 consent_committed と GET の link_consent_committed は障害の状態 (確定した選択の名前を表示し、resume_token での再試行だけ有効)、409 consent_in_progress と 5xx は再試行の帯、410 consent_expired は期限切れの画面 (C)、410 consent_restart_required は既存の結果画面に接続元からのやり直しの案内 (`restartTitle`・`restartBody`。D111 の決定 2。このときだけ)。再試行は resume_token で送り、Profile を表示名から推定しない。「再試行」で新しい challenge を取り直さない。試験: 元の POST を持たない GET (別タブ・再読み込み) と、別の選択で 409 を受けたタブの両方から再試行できる。別の subject では再開情報を出さない。元の POST を持たない再開でも new と skip がそれぞれ正しい成功表示になる (確定時の mode を使う)。E10 の (e) の selection_stale では帯を出さず Profile 選択へ戻る。
- LW-03 非公開トグル (D103・D104): client が c2 (emumet:receive.inbox.private) を要求したとき (requested.private) だけ、受け取りの行の下に非公開の受け取りの切り替え (`includePrivate`) を出す。初期値は private_initial (new でオン、required で保存値)。skip では確認を出さないのでトグルも出さない。D104 の説明は本人が求めたとき (押す・キーボードでフォーカスする) に示す。この文言は auth-core の翻訳表の 1 か所 (linkConsent.includePrivate・linkConsent.includePrivateTerm・linkConsent.includePrivateHelp) だけで定義し、試験と visual の期待値もその定数を参照する (同じ文字列を複数の場所に書かない)。include_private は new と required のときだけ POST に入れる。受け取りの行の見え方はモック B v3 の同意画面での見え方を基準にする。
- LW-04 emumet-web の return_to (D102): /accounts/new は return_to を受け取り、Profile を作った後に同じタブで同意に戻る。return_to は同意の URL (consent_challenge を持つもの) だけを許し、それ以外は受け付けない。challenge の文字種は A-Z a-z 0-9 _ - = で、長さに固定値を使わない (V0 の観測は 1,388〜1,416 文字で上限は未検証)。正規表現の細部は U2 の契約として PR に書く。ログインを挟んでも引き継ぐ (LoginSuccess の /auth/oauth/start?return_to=/ の固定を、検査済みの return_to に置き換える)。負例: 同意の URL でない値、別 origin、外部 URL、challenge の文字種に反する値。利用者に見える Ratcap の表記をすべて Emumet にする (内部の識別子は変えない)。
- LW-05 契約の例からの試験: 契約の examples (E1〜E10) を、host の基準 commit から同じ内容・同じ階層で取り込み (手で編集しない。置き場所は既存の fixture の流儀に合わせて PR に書く。PR に基準 commit と host の checkout との diff -r の結果を示す)、例の GET を BFF に流し、BFF が作る POST が例の POST と一致することを確かめる。比較値が古い例 (stale) は 409 の分類どおりに表示する。U1 のマージ後は、U1 が記録した実際の GET の応答でも同じ試験を通す (ID を正規化して比べる)。
- LW-06 mock: fixture と mock 専用の /__mock/consent/scenario で、E1〜E10 と結果の状態 (成功、skip の成功、中止、期限切れ (origin あり/ホームだけ)、失敗、collection_moved の帯、再試行の帯、確定済みで再試行だけが有効、consent_restart_required) を再現できるようにする (D5 の範囲。D10 は変えない)。scenario の endpoint は mock 専用で、本番のビルドに含まれない。
- LW-07 visual (requires: emumet-link-consent。後から足した機能の probe を使う case はその requires を加える。desktop 1280x900 と mobile 390x844): 接続要求 (公式 (タップ後)、公式でない)、選択 (初期選択、5 件以下 (理由つき)、6 件以上 (畳んだ状態と開いた状態)、E3 の ✓、E4 の ✓ と 🔗、E2 の 🔗、E7 の 🔒 (タップ後)、Profile なし、全件選べない (作成だけ))、確認 (E1、E2 の ⇄、E4 の ⇄ で戻す、E5 の付け直しで非公開の初期値オフ、組織、非公開の説明を求めて開いた状態)、結果 (通常の成功、skip の成功 (E3 と E6)、中止、期限切れ (origin あり/ホームだけ)、失敗、collection_moved の帯 (未選択)、再試行の帯、確定済みで再試行だけが有効な状態、consent_restart_required の結果画面)。非公開トグルの期待値は LW-03 の定数から作る。既存の case は Emumet 表記に変わる。素の HTML でも、共通のスタイルと design-tokens を使う (難しければ親に相談する)。visual はモックの全状態と照合できる case を持つ (対応は PR)。モックとの照合は親が行う。B の主要状態の visual は link-management-web が登録する。
- LW-08 境界 (C-08): Profile 詳細の連携欄 (一覧・解除・非公開の切り替え) は作らない (link-management-web)。同意の API は Emumet の契約のとおりに呼ぶだけで、BFF から Hydra を直接呼ばない。組織コンテキストの切り替えの導線を作らない。
- LW-09 検証: bun test、tsc、spago のビルドと試験、ui-catalog の visual の既存 case の回帰 (Emumet 表記以外の差分が出ないこと)。契約の例からの試験と mock の scenario の試験は skip 0 件。

## Confirmed Constraints (plan-review 確定。追加も緩和もしない)

| ID | 内容 | 検証 |
|---|---|---|
| C-04 | 同じ client の active link を再利用する。必須 3 許可が揃う場合だけ `skip` (確認を出さず成功)、不足なら確認する。要求時の `new` はオン、`required` は保存値、`skip` で入力から拡張しない。他 client からのコレクションの移動は確認に出す (表示は契約の `mode` と `collection` に従い、FE で再判定しない) | E1〜E8 (特に E4〜E6) |
| C-05 | 同タブの `return_to` は検査済みの同意の URL だけ。期限切れの戻り先は当該 challenge に結び付いた登録 origin (`return_origin`) だけで、なければホームだけ | 負例、`link-consent-real-e2e` |
| C-06 | 通常の `show_consent` と booskiff の挙動を変えない | 回帰試験 |
| C-08 | 承認範囲を増やさない。Profile 詳細の連携欄は作らない (フロー B の `link-management-web`) | レビュー |
| C-12 | c2 要求時のみ受け取りの行に非公開の受け取りの切り替えを出し、D104 の説明は本人が求めたとき (押す・キーボードでフォーカスする) に示す。文言は `includePrivate`・`includePrivateTerm`・`includePrivateHelp` の 1 か所で定義し、試験・visual もそれを参照する | 定義箇所の grep、要求あり/なしの表示 |
| C-13 | 確定前の競合では challenge を消費しない前提で、`collection_moved` だけが専用の帯・取り直し・未選択。`selection_stale` と障害ではその知らせを出さない。「再試行」で新しい challenge を取り直さない | E10、`UpdateSpec` 相当の試験 |
| C-15 | 選択画面を描くたびに新しい提出 ID。同じ提出の再送は同じ ID・本文、選び直しは新しい ID | E10(b)、BFF の試験 |
| C-16 | 再開は `resume_token` で行い、表示名から Profile を推定しない。別の subject には何も出さない。成功時は確定時の `mode` を使う | E10(d)、元の POST なし・別タブ・別 subject の試験 |
| C-17 | `consent_restart_required` の案内は 410 のときだけ。停止・不明は再試行の帯 | 応答ごとの表示の試験 |
| C-19 | 主要状態を desktop/mobile で visual 登録。A のモック v7 と画面・操作単位で照合し (親が行う)、受け取りの行だけはモック B v3 の同意画面での見え方を基準にする。同じタブの Hydra の挙動の観測は V0-B、完成した作成・復帰・切り替え・拒否・やり直しの導線は `link-consent-real-e2e` | 状態×幅の照合表、差異の判断記録 |
| C-18 | 工程: `link-consent-server` と並行してよい。ラベル遷移は intent-cli のみ。`link-management-web` はこの単位のマージ後 | PR とマージの証跡 |

## Verification

- `bun test`、`tsc`、spago のビルドと試験、`git diff --check`。契約の例からの試験と mock の scenario の試験は **skip 0 件**で、passed の件数を示してください (actual output pasted)。
- **契約の写し (LW-05)**: 基準にした host commit と、host の checkout との `diff -r` の結果を PR に示します。manifest・checksum のファイルは作りません。
- **応答ごとの表示 (LW-02)**: 200・409 (`collection_moved`・`selection_stale`・`consent_committed`・`consent_in_progress`)・403・422・410 (`consent_expired`・`consent_restart_required`)・5xx の各表示を試験で示します。
- **return_to (LW-04)**: 許可する例と負例 (同意の URL でない値、別 origin、外部 URL、文字種の違反) の結果、ログインを挟んだ引き継ぎ。正規表現を PR に書きます。
- **visual (LW-07)**: 登録した case の一覧 (状態と幅)。画像はモックとの照合用に親へ渡します。照合の結果は親が判断します。
- **未実行の扱い**: 本物の BFF・Emumet・Hydra・Kratos での往復、同じタブの観測、署名までの通しは範囲外で、未実行を合格に数えません。

## Related Links

この本文だけで範囲と完了条件が分かるように要点を再掲しています。次は由来の追跡用の host の記録です (契約を取り込むときだけ host の checkout を読み取り専用で参照します)。

- 決定 D102〜D111 (host `intents/shuttlepub/decisions/2026-12-15-emumet-link-consent-flow.md`)。
- 契約の正本 (host `intents/emumet/contracts/link-consent-api/` の `README.md`・`examples/E1〜E10.json`、基準 host commit `9dec69d`)。Hydra v2.3.0 の実機観測 (host `intents/emumet/evidence/2026-12-15-hydra-consent-checks.md`)。
- oauth2-consent の決定 D5・D10 (host `intents/ratcap/features/oauth2-consent/decisions.md`)。
- 並行・後続の単位: `link-consent-server` (U1、Emumet)、`link-consent-real-e2e` (U3)、`link-consent-signing-e2e` (U4)、`link-management-web` (U6。この単位のマージ後)。host の `intents/emumet/packets/backlog.md` の `link-consent-flow` の節。

## Knowledge Maintenance

- Intent placement: `shuttlepub-link` の overview。新しい node は不要。
- ADR candidate: なし。
- Diagram candidate: なし。
- Docs update: なし (契約の写しの置き場所と `return_to` の正規表現を PR 本文に記録する)。
- Closeout writeback expected: yes。親が、`return_to` の正規表現と challenge の長さの扱い、モックとの照合で出た差異と判断を、決定に書き戻す。

## Guide Reachability (G645)

intent-cli のロール向けの新しい導線は追加しません (no role-facing surface)。

## Base Branch Policy

Policy: `direct-main`
Expected PR base branch: `main`

子 PR は shuttlepub-frontends の `main` に向けて開きます。PR 本文には `Closes #<この issue の番号>` を含め、実装開始時の `main` の 40 桁 SHA を記録してください。`link-consent-server` とは並行して進めてよく、先後はありません。`link-management-web` はこの単位のマージ後に進むので、`Update.purs`・`Model.purs`・`Message.purs`・`index.ts`・`bff/emumet/mock.ts`・`producer.lock.json`、ui-catalog の `cases.ts`・`features.ts`・`emumet-verify.ts` で追加した名前と形は PR に明記してください。

## Additional Required Guidance

- 実装は `ShuttlePub/shuttlepub-frontends` だけで行い、host の packet・intent・queue・runs・契約正本を子リポジトリから編集しないでください。契約や決定に誤りや曖昧さを見つけたら、直さず親に戻してください。
- 宣言外のパスが必要になった場合は、黙って触らず、親に戻してください。記録にない決定を足さず、判断が必要な点は親に戻してください。
- 契約の例の写しの側だけを編集しないでください。画面の文言・モックを repo の文書や host に保存しないでください (非公開トグルの 3 つの文言は翻訳表の 1 か所だけ)。
- 契約にない応答の分類を FE で作らないでください。`mode`・`collection`・`private_initial` を FE で再計算しないでください。
- 本物の同意フローの往復、同じタブの観測、署名までの通しを、この単位の mock の成功で代用しないでください。
- intent-cli から AI プロバイダを起動しないでください。ワークフローのラベル遷移は intent-cli で行い、手でラベルを編集しないでください。

## 改訂履歴

- 2026-12-23: 単位 `link-consent-mock-v9-web` (MX) による改訂。LW-01 の B と C、LW-02、LW-03、LW-07、C-12、境界の注記の「2 つ」を「3 つ」に直した。挙動と翻訳キーの名前だけを記録し、画面の文言・配置・モックはここに置かない。
- 根拠: ユーザーの決定 qgroup-2d18b023…、qgroup-47bf458c…、qgroup-cd4b47e1…、qgroup-d1b9e2e4… (A v9 の承認)。
- 元の本文の commit: 911e1da。改訂前の本文は remote と一致 (sha256 `3e93a16bfa7b2b7f5e4e7569dcfeada5b36baea917947a063ca43476bc3b7b28`、22116 bytes)。
- #58 の queue の状態は変えない。
