## Goal

Emumet に、**連携 (link) の確認・非公開の切り替え・解除のサーバー側** (フロー B) を実装します。Profile の連携の一覧 `GET` を拡張し (閲覧者の権限と組織での role、コレクションの保持者、各行の許可と同意時の snapshot、再連携の可否)、非公開の受け取りだけを切り替える `PATCH` を新設し、`DELETE` の意味を変えます (解除済みへの解除は 409)。組織の Profile では Owner と Admin だけが変更・解除でき、監査を残します。解除で、その (`grant_subject`, `client_id`) の active な link が 1 本から 0 本になったときだけ、コミットの後に Hydra へ best effort の失効を依頼します。

API の形は下の Acceptance Criteria (LM-01) に書いてあります (フロー B の契約は別のファイルを持たず、実装後の正本は Emumet の `openapi.json` と `docs/home-links.md`)。決定は host の `intents/shuttlepub/decisions/2026-12-15-emumet-link-management-flow.md` (D112〜D116) が正で、本文は決定を複製しません (食い違いは決定が正)。

## Why This Slice Exists Now

- フロー A (`link-consent-server`、Emumet #132) が link を同意で作るようになります。作った後に、本人 (組織なら Owner/Admin) が連携を確かめ、非公開の受け取りを変え、解除できる入口が要ります。基準版の API は、解除済みへの解除も 204 を返し、非公開を変える手段も組織の role の判定もありません。
- **着手は `link-consent-server` (U1) のマージ後**です。U1 が列・snapshot・監査表・非公開の変更の port・組織の権限の helper・problem+json の helper・同意で link を作る試験の helper を用意し、この単位は migration を重ねずにそれを使います。U1 と同じファイルを触るため、並行して直しません。
- 画面 (`link-management-web`) は、この単位のマージ (producer の pin) の後に進みます。署名 API (`signing-api`) とは依存関係がなく、同じファイルを触るので、後からマージする方が rebase します。

## Current Observed State

調査基準: Emumet origin/main `439f7470990afbb79f286824fd59bb2b413a943a` (U1 のマージ前)。子は実装開始時の `main` (U1 のマージ後) の 40 桁 SHA を PR に記録し、U1 の結果と照らして下の観察を確かめてください (違えば親に戻す)。

- **link API** (`server/src/route/profile_link.rs`): GET は解除済みの行も返す。DELETE は既に解除済みでも 204 (冪等)。POST は U1 が削除する。
- **解除の処理** (`driver/src/database/postgres/home_link.rs`): `unlink_reason` は `owner` か `account_deactivated`。未送信の取り消しは同じ transaction の `cancel_link_generation`。
- **組織の権限** (`application/src/service/home_link.rs`): `authorize` は組織の一致だけを見て role を見ない。role は `server/src/api/organization_context.rs` の middleware が transaction の外で解決する。U1 の helper が membership を transaction の中で読み直す形で提供される。
- **停止中の操作**: 停止・BAN 中も GET と DELETE は使える (`docs/home-links.md`)。
- **未実装**: Hydra の失効 (解除時)、collection の outbox の委譲、problem+json (U1 が helper を用意する)。
- **署名 API の契約**: 解除後も Delete と Undo は署名する (D91、spec 3.2)。解除時の失効は spec 2.5 (best effort)。client_id と origin は link に保存する (spec 3.4)。
- **frontends**: `trust_mode` と `/links` の参照はない。producer の pin は Emumet `7843ccb` (更新は `link-management-web`)。
- **host の記録**: 運営による切断 (`unlink_reason = 'operator'`) の記録は 2026-08-25 の clarifications にあり、書き込む経路はこの単位の対象外です。

## Accepted Baseline You May Assume

- 決定 D112〜D116 は確定済みで、open item はありません。画面の方針は `link-management-web` が持ちます。
- U1 のマージ後は、次が使える前提です: link の列 (`client_id`・`origin`・`connect_url`・`client_name`・`client_official`・`private_requested`・4 つの許可・`grant_subject` などの `grant_*`)、同意時の snapshot (`skip` を含む確定のたびに更新)、監査の表 (種別 `link_consented`・`link_unlinked`・`link_private_changed`)、非公開の変更の port (オフで未送信の非公開・未分類の本文を同じ transaction で取り消す。`private_requested = false` のオンは拒否の結果を返す)、組織の権限の helper、problem+json の helper、`audience_private` と `Job::live` の送信条件、`unlink_reason` の CHECK (`operator` は予約)、同意で link を作る試験の helper。
- 足りないものに気づいたら、黙って migration を足さず、親に戻してください。

## Target Repo / Path / Part

Repository: `ShuttlePub/Emumet`

- Target paths: `kernel/, application/, driver/, server/, docs/, openapi.json, .github/workflows/`

Target part: 連携の一覧の拡張、非公開の切り替え (PATCH)、解除の意味の変更 (DELETE)、組織の Owner/Admin の権限、監査、一覧に出す行を決める 1 つの関数、解除時の Hydra の失効。

## In Scope

- `GET`・`PATCH`・`DELETE /api/v1/profiles/{profile_nanoid}/links[/{link_id}]` (LM-01)。`openapi.json` の再生成と `docs/home-links.md` の更新。
- 個人の所有者と組織の Owner/Admin の権限、Member の閲覧、停止・BAN 中の操作 (LM-02)。role の競合の直列化 (LM-03)。
- 解除の遷移を 1 回だけにすること、コレクションを自動で移さないこと、監査 (LM-04)。
- 非公開の切り替えと未送信本文の取り消し (LM-05)。
- 解除時の Hydra の失効の判定と順序付け (LM-06)。
- 一覧に出す行を決める関数と `relink_available` (LM-07)。
- 既存の回帰 (`home-links.yml`、post-relay の E2E) と、冪等の 204 を前提にした試験の修正 (LM-08)。

## Out Of Scope

- 画面、BFF、producer の pin の更新、mock、visual (`link-management-web`)。組織コンテキストの切り替えの導線 (後続のフロー)。
- 同意 API、列・migration、`audience_private`、port・helper・監査表の作成 (`link-consent-server`)。この単位は使うだけ。
- `unlink_reason = 'operator'` を書き込む処理 (運営向けの切断。後続の運営向けの単位)。`object-proxy` 本体と、404 になった link を一覧から外す処理 (その単位が、一覧に出す行を決める関数を更新する)。
- 署名 API 本体 (`signing-api`)、`api-error-problem-json` (API 全体の RFC 9457 化)、ドメイン移管の通知、Hydra の失効の画面表示、非公開以外の許可の変更、Emumet の側からの連携の入口。
- フロー B の実環境 E2E (範囲外。API の試験で確かめる)。

## Standalone Child Issue Contract

この issue の子 PR は、Emumet で、U1 のマージ後に、(1) `GET` の拡張・`PATCH` の新設・`DELETE` の意味の変更 (解除済みは 409) を LM-01 の形で実装し、`openapi.json` と `docs/home-links.md` を更新すること、(2) 個人の所有者と組織の Owner/Admin だけが変更・解除でき、Member・非メンバー・他人は 403 で書き込み・監査・取り消しが 0 件で、role の競合 (降格・状態の変更・除籍) が試験で 0 件になること、(3) 解除が 1 回だけ成立し、コレクションを自動で移さず、監査が 1 件だけ残ること、(4) 非公開の切り替えがトークン・`grant_id`・Hydra を変えず、オフで未送信の非公開・未分類の本文を取り消し、要求されていない link のオンを 422 で拒否すること、(5) 解除時の Hydra の失効が、その (`grant_subject`, `client_id`) を 1 本から 0 本にした解除だけで、並行する解除や再連携と重なっても 1 回で後の付与を巻き込まないこと、(6) 一覧に出す行を決める関数と `relink_available` が決定どおりであること、(7) 既存の回帰が skip 0 件で通ることを示します。画面、同意 API、operator の書き込み、object-proxy は含みません。

## Acceptance Criteria

- LM-01 API の形 (D112〜D116): (a) GET /api/v1/profiles/{profile_nanoid}/links を拡張する。200 {viewer: {can_manage, org_role (個人の Profile は null。owner・admin・member)}, collection: null か {link_id, origin}, items: [{id, status (active・stopped・unlinked)、unlink_reason (null・owner・operator・account_deactivated)、client_id (null 可)、service_name (null 可)、official、origin、connect_url (null 可)、linked_at、unlinked_at、permissions {sign, receive, receive_private, collection}、private_requested、relink_available、generation、actor}]}。status は operator → stopped、owner と account_deactivated → unlinked。service_name と official は同意時の snapshot (旧行は null と false)。一覧で Hydra を呼ばない。エラーは 401、403 not_permitted、404 not_found、503 temporarily_unavailable (problem+json で code を付ける)。(b) PATCH /api/v1/profiles/{profile_nanoid}/links/{link_id} (新設)。本文は {receive_private: bool} だけ (未知のフィールドは 400)。200 + 1 行 (同じ値なら何も書かず 200)、400 invalid_request、403 not_permitted (所有者でない・Member・メンバーでない)、404 not_found、409 link_already_unlinked (stopped か unlinked)、422 private_not_requested (オンにしようとしたが private_requested が false か receive がない)、503 temporarily_unavailable。(c) DELETE を同じ形に変える: 204 (この要求で解除した)、409 link_already_unlinked (既に解除済み。以前の「解除済みへの 204」から変更)、403・404、503 (失敗したのに 204 は返さない)。openapi.json を再生成し、docs/home-links.md を更新する。
- LM-02 権限 (D115): 個人の Profile は所有者だけが変更・解除できる。組織の Profile は active なメンバーが閲覧でき、変更と解除は Owner と Admin だけ (Admin は Owner が作った link も扱える。通知はせず監査だけ)。role は PATCH と DELETE の transaction の中で membership を読み直して判定する (U1 の helper。降格・状態の変更・除籍と直列)。Member・非メンバー・所有者でない人の PATCH と DELETE は 403 で、書き込み・監査・取り消しが 0 件。viewer.can_manage と org_role が正しい。Profile の停止・所有者の BAN だけを理由に一覧・PATCH・DELETE を拒まない。画面側 (U6) の BFF は X-Organization-Id を送らない (組織コンテキストの切り替えは後続のフロー)。組織 Profile の閲覧と Owner/Admin の判定が、そのヘッダなしで Profile と membership から行えることを確かめ、行えなければ決めずに親に戻す。権限の組み合わせ試験: 個人の所有者・他人・組織の Owner・Admin・Member・非メンバー × GET・PATCH・DELETE。
- LM-03 role の競合: 照合とコミットの間に試験用の停止点 (本番ビルドに含めない) を置き、別の接続で降格・状態の変更・除籍を実行する。結果は「変更がコミットまで確定しない」か「403 で何も書かない」のどちらかだけで、変更が先に確定したのに操作が後でコミットされることが繰り返しても 0 件。
- LM-04 解除 (D114): active から解除済みへの遷移は 1 回だけ。active な行の DELETE は 204 で generation が +1 され、未送信が取り消される (既存の動き)。もう一度送ると 409 で何も変わらない。並行して 2 回送ると 204 と 409 が 1 回ずつ。operator と account_deactivated の行への DELETE と PATCH は 409。保持者を解除しても他の link にコレクションは付かず、一覧の collection は null になる (outbox は空)。link 行・client_id・origin は残し、解除後の Delete と Undo の署名 (D91) を変えない。保持者 X を解除して誰も引き継がないと、X が保持していることを前提に進んでいた進行中の同意の POST (U1) は selection_stale になる (U1 の契約どおり。この単位で同意の側を変えない)。解除で監査 link_unlinked を 1 件 (行為者・role・前後値)。
- LM-05 非公開の切り替え (D113): PATCH はトークン・grant_id・Hydra を変えず、相手に通知しない。U1 の port を使い、オフにしたときは同じ transaction でその link 宛ての未送信の非公開・未分類の本文を取り消し、オンに戻しても復活させない。オフ後はコレクションを持つ link でも持たない link でも非公開は受け付けられず、送られない。公開の本文は送られる。private_requested が false か receive がない link のオンは 422 で何も変わらない。オフに同じ値を送ると 200 で何も書かない (監査も増やさない)。監査 link_private_changed を変更のときだけ 1 件。同意で作った link (c2 のオン・オフ) を PATCH で変えても grant_id は変わらず Hydra の呼び出しは 0 件。relay の試験は U1 の helper を使う。
- LM-06 Hydra の失効 (D114、B3): 解除でその (grant_subject, client_id) の active な link が 1 本から 0 本になったときだけ、コミットの後に、業務の transaction の外で、best effort で Hydra に失効を依頼する (subject は操作した管理者ではなく link の grant_subject)。最後の 1 本でなければ 0 回、解除済みの旧行の解除でも 0 回。同じ組の link が別の Profile に 2 本あり、両方を並行して解除しても、失効の呼び出しは合わせて 1 回。解除と、同じ組の再連携 (新しい付与) が重なっても、後から作られた付与は失効させない: 「解除のコミット → 同じ組の再連携のコミット → 失効の処理」の順に割り込ませる (試験用の停止点。本番ビルドに含めない) 試験と、逆の順序の試験の両方で、後から作られた付与の refresh が成功する。判定と順序付けを SQL やロックでどう実現するか、consent 単位の Hydra の失効 (D110: V0 で不可と確認済み) を使うかどうかは実装が決める (同意側の協力が要る方式になる場合は親に戻して U1 の担当と調整する)。Hydra が失敗しても 204 を返し、ログが残る。失効は画面に出さない。受け入れ済みの帰結: 最後の link を解除して失効させると、解除済みの link の Delete と Undo を署名できるのは発行済み access token の期限 (dev 設定で 1 時間) までに限られる。
- LM-07 一覧に出す行と再連携 (D112・D116): 連携中と停止の行は常に出す。解除済みの行 (owner と account_deactivated) は object プロキシが 404 になるまで出す (object-proxy が実装されるまで無期限)。どの行を出すかは 1 つの関数で決め、object-proxy の単位が後で更新する。stopped の行は一覧に残り、操作はできない (PATCH・DELETE は 409)。operator は予約された値の読み取りだけで、書き込む経路は作らない。relink_available はサーバーが計算し、出すのは解除済みの行で、その Profile の連携を管理できる人が見ていて、同じ Profile に同じ client の active link がないときだけ (client_id が null の行は origin で比べる。自動解除の行も同じ規則)。試験: 同じ client が active、Member、停止の行、自動解除の行、client_id が null の判定表。解除済みの行にも許可 (非公開を含む) を返す。停止中・BAN 中も GET・PATCH・DELETE が通る。
- LM-08 回帰: home-links.yml と post-relay の E2E を skip 0 件で通す。「解除済みへの DELETE も 204」を前提にしていた試験は 409 に直す。DB を使う新しい試験は専用の job で skip 0 件を検査する。
- LM-09 境界 (C-08): 画面、BFF、producer の pin の更新は link-management-web。同意の API と列・migration・配送の非公開 (audience_private) は U1 の成果物で、この単位は使うだけ。operator を書き込む処理、object-proxy 本体、署名 API 本体、API 全体の problem+json 化 (api-error-problem-json) は作らない。

## Confirmed Constraints (plan-review 確定。追加も緩和もしない)

| ID | 範囲 | 内容 | 検証 |
|---|---|---|---|
| C-02 | U5 | 許可の正本は link の行。トグルで scope を増減せず、切り替えで token・`grant_id`・Hydra・相手への通知を変えない | LM-05 |
| C-07 | U5 | 1 Profile の active なコレクション保持者は最大 1 件。保持者の解除で自動移譲せず、保持者なし・投稿一覧は空の扱い | 解除後の `collection = null` |
| C-08 | U5 | 承認範囲を増やさない。`operator` の書き込み・object-proxy 本体を作らない。管理画面は U6 | LM-09、レビュー |
| C-09 | U5 | 非公開は DM とフォロワー限定。コレクションの有無によらずオフなら転送せず、未分類も非公開扱い。オフ時に未送信分を同一 transaction で取り消し、再オンで復活させない。すでに送信許可が確定した分との境界は unlink と同じ | LM-05 の対照試験 |
| C-14 | U5 | 組織の管理操作は Owner/Admin のみ。操作時に確認し、管理判断に使った active membership をコミットまで降格・状態変更・除籍と直列化する。U1 の helper と port を再利用する | LM-02、LM-03 |
| AB-01 | U5 | U1 が所有する snapshot (`connect_url`・`client_name`・`client_official`・`private_requested`) を一覧が読む。一覧は Hydra を呼ばない | LM-01、LM-07 |
| AB-02 | U5 | 監査 (`link_unlinked`・`link_private_changed`) は link・Profile・行為者・role・前後値・時刻を業務変更と一緒に記録し、再送・拒否・同値の PATCH で水増ししない | LM-04、LM-05 |
| CB-01 | U5 | 変更と解除は、個人の Profile なら所有者、組織なら Owner/Admin だけ。transaction の中で membership を直列にして判定する。Member と権限のない人は 403 で、書き込み・監査・取り消しは 0 件。一覧は active なメンバーに見せ、`can_manage` と `org_role` を返す。Profile の停止・所有者の BAN だけを理由に管理操作を拒まない | LM-02、LM-03 |
| CB-02 | U5 | 変えられるのは `receive_private` だけ。同値は 200 で無書込 | LM-05 |
| CB-03 | U5 | オフにしたら同じ transaction で取り消し、オンに戻しても復活させない。コレクションを持つ link でも、オフなら転送しない。要求されていない (または受け取りの許可がない) オンは 422 | LM-05 |
| CB-04 | U5 | 解除の結果は 204・409・403/404・503 で区別する。失敗に 204 は返さない。自動では移さない。link 行・`client_id`・origin は残す。停止と自動解除の行は 409 | LM-04 |
| CB-05 | U5 | Hydra の失効は best effort で、その (`grant_subject`, `client_id`) を 1 本から 0 本にした解除だけが行う。同じ組の並行した解除でも合わせて 1 回で、後から作られた付与は巻き込まない。I/O はコミットの後、業務の transaction の外で行う。応答と画面には影響させない | LM-06 の順序付き試験 |
| CB-06 | U5 | 一覧に出す行は 1 つの関数で判定する (object-proxy の実装まで解除済み行は無期限)。`account_deactivated` は解除済み、`operator` は操作不可の停止の表示。`relink_available` はサーバーが計算し、旧行は origin で比べる。一覧で Hydra を呼ばない | LM-07 |
| CB-14 | U5 | U1 のマージ後に着手し、U1 の共有基盤を使う。同じ列・監査表の migration を重ねない | PR とマージの証跡、migration の差分 |
| C-18 | 工程 | ラベル遷移は intent-cli のみ。U6 はこの単位 (と U2) のマージ後 | PR とマージの証跡 |

## Verification

- **自動試験**: DB を使う試験は `DATABASE_URL` を設定して実行し、passed の件数・failed 0・**ignored (skip) 0** を示してください (actual output pasted)。`DATABASE_URL` 不在で skip された結果は証拠になりません。新しい DB 試験は専用の job (既存例 `home-links.yml`) で skip 0 件を検査してください。
- **権限の表 (LM-02)**: 個人の所有者・他人・組織の Owner・Admin・Member・非メンバー × GET・PATCH・DELETE の結果表 (status と、書き込み・監査・取り消しの件数)。`viewer.can_manage` と `org_role`。
- **競合 (LM-03、LM-06)**: 試験用の停止点 (本番ビルドに含めない) を使った結果を、繰り返した回数とともに示します。失効の順序付き試験は、「解除のコミット → 再連携のコミット → 失効の処理」と逆の順序の両方で、Hydra の呼び出しの回数と、後から作られた付与の refresh の成否を示します。
- **解除・非公開 (LM-04、LM-05)**: 二重の DELETE と並行した DELETE の結果、保持者の解除後の `collection`、PATCH の各応答 (200・同値の 200・409・422)、取り消された本文と送られた本文の対照。
- **表示の判定表 (LM-07)**: `relink_available` と `status` の判定表の全行。
- **回帰 (LM-08)**: `home-links.yml` と post-relay の E2E を skip 0 件で。`cargo fmt --check`、`cargo clippy`、`cargo test` (ワークスペース全体)、`git diff --check`。
- **未実行の扱い**: 画面での確認、フロー B の実環境 E2E は範囲外で、未実行を合格に数えません。

## Related Links

この本文だけで範囲と完了条件が分かるように要点を再掲しています。次は由来の追跡用の host の記録です。

- 連携管理フローの決定 D112〜D116 (host `intents/shuttlepub/decisions/2026-12-15-emumet-link-management-flow.md`)。フロー A の決定 D102〜D111 (同 `2026-12-15-emumet-link-consent-flow.md`。基盤の出どころ)。
- 署名 API の決定 D77〜D91 と契約 (host `intents/shuttlepub/decisions/2026-11-29-emumet-signing-api.md`、`intents/shuttlepub/contracts/emumet-signing-api/spec.md` の 2.3・2.5・3.2)。
- 運営による切断の記録 (host `intents/emumet/clarifications/open.md`)。backlog (host `intents/emumet/packets/backlog.md` の `link-management-server`・`link-management-web`、運営向け link 切断 (仮)、`object-proxy`)。
- 先行・後続の単位: `link-consent-server` (U1、Emumet #132。この単位の前)、`link-management-web` (U6。この単位の後)、`signing-api` (#131 と K2 の後。同じファイルを触る)。

## Knowledge Maintenance

- Intent placement: `shuttlepub-link` の overview。新しい node は不要。
- ADR candidate: なし (決定は host の D112〜D116)。
- Diagram candidate: なし。
- Docs update: 必要。`docs/home-links.md` と `openapi.json` (「解除済みへの DELETE は 204」の記述の訂正を含む)。
- Closeout writeback expected: yes。親が、失効の判定と順序付けの実装方式、U1 の基盤で足りなかった点、object-proxy の単位が一覧の関数を更新するときの注意を、決定と backlog に書き戻す。

## Guide Reachability (G645)

intent-cli のロール向けの新しい導線は追加しません (no role-facing surface)。

## Base Branch Policy

Policy: `direct-main`
Expected PR base branch: `main`

子 PR は Emumet の `main` に向けて開きます。PR 本文には `Closes #<この issue の番号>` を含め、実装開始時の `main` の 40 桁 SHA を記録してください。**着手は `link-consent-server` (U1、Emumet #132) が `main` に入った後**です (この issue は依存の満了まで着手可能にしません。ラベルの付与は親が intent-cli で行います)。`signing-api` と同時に進む場合は、後からマージする方が rebase してください。

## Additional Required Guidance

- 実装は `ShuttlePub/Emumet` だけで行い、host の packet・intent・queue・runs・決定を子リポジトリから編集しないでください。決定に誤りや曖昧さを見つけたら、直さず親に戻してください。
- 宣言外のパスが必要になった場合は、黙って触らず、親に戻してください。記録にない決定を足さず、判断が必要な点は親に戻してください。
- U1 の migration と関数を並行して直さないでください。U1 で足りないものは、黙って足さず親に戻してください。
- 試験用の停止点を本番のビルドに含めないでください。DB を使う試験を skip させないでください。
- 失効の Hydra の I/O を業務の transaction の中で行わないでください。失効を画面に出さないでください (応答にも出さない)。
- intent-cli から AI プロバイダを起動しないでください。ワークフローのラベル遷移は intent-cli で行い、手でラベルを編集しないでください。
