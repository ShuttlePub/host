## Goal

shuttlepub-frontends に、**Profile 詳細の連携の管理画面** (フロー B) を実装します。本人 (組織の Profile では Owner/Admin。Member は閲覧のみ) が、自分の Profile につながっているサービスの一覧 (b1)、連携先の詳細 (b3)、解除の確認 (b5) を見て、非公開の受け取りを切り替え、連携を解除できます。引き渡すのは画面だけでなく、BFF の GraphQL (一覧・非公開の切り替え・解除) と Emumet のエラーの `extensions.code` への写像、状態を持つ mock と mock 専用の scenario、visual の登録と照合、producer の pin の更新です。

決定は host の `intents/shuttlepub/decisions/2026-12-15-emumet-link-management-flow.md` (D112〜D116) が正です。サーバーの API の形は `link-management-server` (U5) の issue 本文とマージ後の Emumet の `openapi.json` が正で、画面の見た目のモック (モック B v3) は host に保存せず親が保持します。この本文は範囲・完了条件を示し、決定を複製しません (食い違いは決定が正)。

## Why This Slice Exists Now

- フロー A (同意) が link を作るようになると、作った連携を本人が確かめ、非公開の受け取りを変え、解除する入口が要ります。入口は Profile 詳細だけで、連携は各サービスから始めます (D112)。
- 依存と順序: サーバー側 (`link-management-server`、Emumet) のマージ (producer の pin に必要) と、同意の画面 (`link-consent-web`、frontends) のマージの**後**に公開します (同じファイルを触るため)。mock でのローカルの準備は `link-consent-web` のマージ後から始められます。
- フロー B の実環境 E2E は範囲外です (API の試験は U5、BFF・画面の試験は本単位)。組織の状態は、実データでは当面確かめられないので、mock と visual で確かめます。

## Current Observed State

調査基準: shuttlepub-frontends origin/main `a950e2d06ddfde25923cd4385b965c926ba83591` (`link-consent-web` のマージ前)。子は実装開始時の `main` の 40 桁 SHA を PR に記録し、`link-consent-web` のマージ後の状態で下の観察を確かめてください (違えば親に戻す)。

- `/accounts/:id` は `AccountDetail` で、連携欄はない。組織コンテキストの切り替えの導線もない (後続のフロー)。
- 使える部品: `Client/Dialog.js` (modal の focus 管理)、管理画面のトースト、GraphQL の `extensions.code`。
- ui-catalog: `apps/ui-catalog/visual/screens/{cases,features,emumet-verify}.ts`。mock の scenario と scenario の probe で機能を判定する前例がある (`bff/emumet/mock.ts`、`index.ts`)。撮影は 1280x900 と 390x844。
- producer の pin は `apps/emumet-web/openapi/producer.lock.json` で Emumet `7843ccb`。更新は、`link-consent-server`・`link-management-server` などの API の変更への追従を伴う (過去の pin の更新と同じ互換移行)。
- Emumet の `trust_mode` と `/links` の参照はない。real の BFF は `X-Organization-Id` を送らない。
- **モック**: モック B v3 (b1・b3・b5、組織、停止、解除済み、結果の状態) は host に保存されず、親が保持しています。受け取った時点で基準にしてください。受け取っていない間は、この本文の受入と決定で実装し、画面の細部は親の照合で確定します。

## Accepted Baseline You May Assume

- 決定 D112〜D116 は確定済みで、open item はありません。「要求なし」の表示、保存の失敗の扱い、補足のタップ表示、結果ごとの表示 (LV-04・LV-05) は確定済みです。
- U5 のマージ後の Emumet の API: 一覧に `viewer`・`collection`・`items` (`status`・`relink_available`・`permissions`・`private_requested`・`service_name`・`official` ほか)、`PATCH` で `receive_private` の切り替え、`DELETE` の 409 `link_already_unlinked`、problem+json の `code`。
- 同意の画面 (`link-consent-web`) は先にマージ済みで、この単位は変えません。

## Target Repo / Path / Part

Repository: `ShuttlePub/shuttlepub-frontends`

- Target paths: `apps/emumet-web/, packages/auth-core/, apps/ui-catalog/`

Target part: Profile 詳細の連携の管理 (b1・b3・b5)、BFF の GraphQL と code の写像、状態を持つ mock と scenario、visual の登録、producer の pin の更新。

## In Scope

- BFF の GraphQL (`Query.profileLinks`、`Mutation.setProfileLinkPrivate`、`Mutation.unlinkProfileLink`) と code の写像、producer の pin の更新 (LV-01)。
- b1・b3・b5 の画面 (URL を変えない画面の切り替え、`Dialog.js`)、組織の表示 (LV-02・LV-03)。
- 補足のタップ表示、結果ごとの表示、取り直し (LV-04〜LV-06)。
- 状態を持つ mock と mock 専用の scenario (LV-07)。
- bun・spago の試験、visual の登録と `emumet-verify.ts` (LV-08・LV-09)。

## Out Of Scope

- Emumet のサーバー側 (一覧の拡張・PATCH・DELETE の意味の変更・失効)。`link-management-server`。同意の API と画面 (`link-consent-server`・`link-consent-web`)。
- 組織コンテキストの切り替えの導線 (後続のフロー)。`Route.purs` への管理画面用の URL の追加。
- 運営による切断の書き込み (`unlink_reason = 'operator'` を書く処理)、object-proxy、同意画面での見え方のプレビュー (emumet-web には実装しない)。
- ドメイン移管の通知、Hydra の失効の画面表示 (失効は画面に出さない)、非公開以外の許可の変更、Emumet の側からの連携の入口。
- フロー B の実環境 E2E。画面の文言とモックを host に保存すること。

## Standalone Child Issue Contract

この issue の子 PR は、shuttlepub-frontends で、`link-management-server` と `link-consent-web` のマージ後に、(1) producer の pin を U5 を含む Emumet の `main` に更新し、BFF の GraphQL と Emumet の code から `extensions.code` への写像を実装すること、(2) Profile 詳細に、モック B v3 の範囲だけの一覧 (b1)・連携先の詳細 (b3)・解除の確認 (b5) を、URL を変えない画面の切り替えで作り、組織の Owner/Admin と Member を `viewer` の値だけで描き分けること、(3) 非公開の切り替えと解除の各結果 (成功、保存の失敗、既に解除済み、解除の障害、権限・対象・要求の変化) を決められた表示にし、補足をタップで開く aria 付きの表示にし、一覧を決められたタイミングで取り直すこと、(4) 状態を持つ mock と mock 専用の scenario、visual (desktop と mobile) と `emumet-verify.ts` の確認を整えることを示します。サーバー側、同意の画面、組織コンテキストの切り替え、実環境 E2E は含みません。

## Acceptance Criteria

- LV-01 BFF と pin (D112〜D116): producer の pin を、U5 を含む Emumet の main に更新し、U1・U5 などの API の変更に追従する。BFF の GraphQL に Query.profileLinks(profileId)、Mutation.setProfileLinkPrivate(profileId, linkId, enabled)、Mutation.unlinkProfileLink(profileId, linkId) を足す。Emumet の problem+json の code を extensions.code に写す: FORBIDDEN (403)、NOT_FOUND (404)、LINK_ALREADY_UNLINKED (409)、PRIVATE_NOT_REQUESTED (422)、TEMPORARILY_UNAVAILABLE (503 とネットワーク断。retryable=true)、INVALID_UPSTREAM_RESPONSE、UPSTREAM_ERROR。real の BFF は X-Organization-Id を送らない。権限と可否の表示は、サーバーが返す値 (viewer.can_manage、viewer.org_role、status、relink_available、private_requested、permissions) だけで決め、クライアントで再計算しない。
- LV-02 画面 (モック B v3 どおり。追加しない): 入口は Profile 詳細だけ。一覧 b1 → 連携先の詳細 b3 → 解除の確認 b5 は、URL を変えずにページ内の状態で切り替える (Route.purs は触らない)。b5 は role=dialog のオーバーレイで Client/Dialog.js を使い、「戻る」は一つ前の画面に戻る。b1: 1 行に 1 サービス、許可アイコン 16px、非公開は ✉👥🔒 (オフと「要求なし」は同じ薄い斜線)、停止の行は赤い「停止」チップ、解除済みは折りたたんで「解除済み N」と各行に解除日、再連携 ↗ は relink_available のときだけ、「連携は各サービスから始めます」の 1 行、ドメイン表示はすべて別タブで開き外部リンクの印を付ける (rel=noopener noreferrer)、Profile が停止中 (または所有者が BAN 中) なら帯「この Profile は停止中です」を出し行を薄くする。b3: サービス名・origin・公式印・連携日・3 許可の状態、非公開トグル (private_requested が false なら無効で「要求なし」)、📚 の行は詳細を開いた link が active でコレクションを持っていないときだけ (内容は「投稿一覧: <現在の保持サービスの origin> ↗」、保持者がいなければ「投稿一覧: なし」。保持者自身にはこの行を出さず、コレクションを持っていることは 3 許可の状態で示す)、「変更 ↗」は can_manage の人にだけ (行き先は詳細を開いたサービス自身の connect_url、なければトップ。Member には出さない)、「連携を解除」。解除済みの詳細は「<日付> に解除」と過去の投稿は表示され続ける旨、停止の詳細は帯「運営により切断されました」と過去の投稿は表示されない旨。b5: 列見出し「今」「後」、変わる項目 (署名、受け取り (非公開がオンなら「受け取り (非公開を含む)」)、保持していれば「コレクション」。「後」の列は ×「解除後は止まる」)、変わらない項目 (削除・取り消し、過去の投稿、アドレス・フォロワー)、保持していれば「投稿一覧が空になります」、× は目立たない灰色、主ボタンは赤い「解除する」。「投稿一覧: <ドメイン> ↗」は現在の保持サービスの origin。
- LV-03 組織の表示 (L-B1): 組織の Profile では viewer.org_role で描き分ける。owner と admin は「管理者」、member は「メンバー」。member は閲覧のみのアイコンと「Owner/Admin のみ変更できます」を出し、トグルを無効にし、解除・変更・再連携は出さない。個人の Profile では org_role が null。組織コンテキストの切り替えの導線を作らない。組織の状態は mock と visual だけで確かめる (実環境では当面確かめられない)。
- LV-04 補足の出し方 (L-B3・L-B12): モックで title だけで示している補足 (停止帯の補足「連携先からの投稿・反応は止まっています」、解除確認の補足「<サービス名> は過去の投稿を削除・取り消しできます」「URL はそのまま。<サービス名> が応答する限り表示されます」、「要求なし」など) は、タップ・クリック・キーボードで開閉する短い表示にし、トリガーに aria-expanded と aria-controls を付けて開いた表示と対応づける。title だけには頼らない。モックで補足のない項目に説明を新しく作らない。「要求なし」の文言は 1 か所の定数にする。
- LV-05 結果ごとの表示 (L-B10・L-B14): トグル・元に戻す・再試行の成功はトースト「<サービス>: 非公開 オン/オフ」と「元に戻す」。リトライできる失敗 (503、ネットワーク断、UPSTREAM_ERROR) はトグルを元の値に戻し、同じトーストの位置に「<サービス>: 保存できませんでした」と「再試行」を出す。LINK_ALREADY_UNLINKED は一覧に戻って取り直し、帯「この連携は解除済みです」を出す (トグルでも解除でも)。解除の成功は一覧に戻ってトースト。解除のリトライできる失敗はダイアログに留まり、「一時的な障害で解除できませんでした」と「再試行」を出し、「解除する」を無効にする。FORBIDDEN・NOT_FOUND・PRIVATE_NOT_REQUESTED は一覧を取り直すだけで、新しい文言は足さない。送信中はそのトグルとボタンを無効にする。「元に戻す」と「再試行」は目標の値で同じ mutation を送るだけ。
- LV-06 取り直し: 一覧は b1 と b3 を開いたとき、結果を受け取ったとき、window の focus と visibilitychange (visible) のときに取り直す。送信中は取り直さない。取り直してもダイアログは閉じない。
- LV-07 mock: 状態を持つ mock と mock 専用の POST /__mock/links/scenario (本番のビルドに含めない) で、b1 (none・one・multi・cut (停止と閉じた解除済み)・susp・orgAdmin・orgMember)、結果 (unlinked のトースト、gone の帯)、b3 の各状態、b5 を再現できるようにする。組織の状態も mock の Profile で再現する。
- LV-08 試験: bun test (code の写像: 409・503・403・404・422・ネットワーク断、mock の状態遷移、scenario)。spago の UpdateSpec: トグル → トースト → 元に戻す、保存の失敗 → 元の値に戻る → 再試行で成功、409 → 取り直しと帯、解除の障害 → 再試行だけが出る、focus での取り直し、補足 (停止帯・解除確認・要求なし) の開閉と aria-expanded の切り替えと aria-controls、member の表示、再連携の有無、戻るで一つ前の画面に戻ること。tsc と spago のビルド。skip 0 件。
- LV-09 visual (requires: emumet-link-management、desktop 1280x900 と mobile 390x844。機能は scenario の probe で判定): 最低限、b1 (none・one・multi、cut と cut を開いた状態 (解除日と再連携。同じサービスの連携中と解除済みが 2 行並ぶ)、susp と susp で帯の補足を開いた状態、orgAdmin、orgMember、結果 unlinked のトーストと gone の帯)、b3 (one: 保持者自身なので 📚 の行は出ない / multi の署名と受け取りだけの行: 📚 に現在の保持者のドメインと「変更」/ 保持者なし: 「投稿一覧: なし」と「変更」/ orgMember の保持していない行: 📚 の参照先は出るが「変更」は出ない / saved (トーストと元に戻す) / 保存の失敗 / 要求なしで表示を開いた状態 / 停止 / 解除済み)、b5 (通常 / 補足を開いた状態 / 保持している場合 / outage)。モックにある他の組み合わせは足し、減らさない。emumet-verify.ts で確かめる: SSR の再開で DOM が変わらない (b1)、b3 と b5 への遷移と戻る、ダイアログのキーボード操作、focus での取り直し、外部リンクの属性、補足が mobile (390 幅) でタップして開閉でき aria-expanded・aria-controls が付くこと。モックとの照合 (状態×結果×幅の表と操作) は親が行い、モックの desktop は 1100 幅・ui-catalog は 1280 幅で、幅だけが原因の差は差異として扱わない。
- LV-10 境界 (C-08): モック B v3 の範囲だけを作る。入口を追加しない。Route.purs に管理画面用の URL を足さない。同意画面での見え方のプレビューは emumet-web に実装しない。同意の画面 (link-consent-web) を変えない。画面の文言とモックを host に保存しない。フロー B の実環境 E2E は範囲外。

## Confirmed Constraints (plan-review 確定。追加も緩和もしない)

| ID | 内容 | 検証 |
|---|---|---|
| C-08 | 承認範囲を増やさない。管理 API はサーバー側 (U5)、管理画面はこの単位。`operator` の書き込みと object-proxy 本体は作らない | レビュー、LV-10 |
| CB-07 | モック B v3 の範囲だけを作る。入口は Profile 詳細だけ。b1→b3→b5 は URL を変えない画面の切り替えで、戻るは一つ前。外部リンクは別タブで `noopener noreferrer`。再連携と変更は対象サービスの `connect_url` (なければその origin)。現保持者の表示リンクは保持者の origin。📚 の行の表示条件を守る。同意画面での見え方のプレビューは実装しない | 照合表、diff、`UpdateSpec` |
| CB-08 | 成功はトーストと元に戻す。保存の一時失敗は元の値に戻し「<サービス>: 保存できませんでした」と「再試行」。既に解除済みは一覧を更新して帯。解除の障害は確認に留まり再試行だけ。403・404・422 は取り直し、新しい文言は足さない | BFF の code の写像、`UpdateSpec`、各結果の visual |
| CB-09 | 一覧・詳細を開いたとき、操作の結果、focus・visible で取り直す。送信中は操作と競合する取り直しをせず、更新だけで解除確認を閉じない | `UpdateSpec`、`emumet-verify` |
| CB-10 | b1・b3・b5 の主要状態、要求なし・保存の失敗・補足の開閉を desktop と mobile で確認する。scenario は mock 専用。1280x900 と 390x844 で登録し、モックも同幅で比較する (親が行う)。組織の UI は mock と visual で照合し、幅以外の未判断の差異を完了と数えない | visual の登録、状態×結果×幅の表、操作の照合、判断の記録 |
| CB-11 | 「要求なし」は一覧でオフと同じ薄い斜線、詳細は無効。理由は無効な入力そのものに頼らず、タップで開く短い表示と aria で関係と開閉の状態を伝える。停止帯・解除確認などの補足も同じ原則で、title だけにしない。「要求なし」の文言は 1 か所の定数 | mobile での開閉、aria の検査、文言の定義 (grep) |
| CB-12 | 権限は `can_manage`・`org_role`、行の可否は `status`・`relink_available`・`private_requested` などのサーバーの値で描き分ける。Member は閲覧のみ。組織の切り替えの導線を足さない。停止・BAN の帯と操作の可否は別 | Owner/Admin・Member・停止/BAN・解除済みの表示と操作の試験 |
| CB-14 | `link-management-server` と `link-consent-web` のマージ後に進める。`Route.purs` に管理画面用の URL を追加しない。producer の pin は U5 を含む版にする | 依存 PR、producer pin、ルートの差分 |
| C-18 | 工程: ラベル遷移は intent-cli のみ。この issue の公開 (着手可能にすること) は U5 と U2 のマージ後 | PR とマージの証跡 |

## Verification

- `bun test`、`tsc`、spago のビルドと試験 (`UpdateSpec` を含む)、`git diff --check`。mock・scenario・`UpdateSpec` の試験は **skip 0 件**で、passed の件数を示してください (actual output pasted)。
- **結果ごとの表示 (LV-05)**: 成功・保存の失敗と再試行・既に解除済み・解除の障害・403/404/422 の各表示を試験で示します。
- **補足 (LV-04)**: 停止帯・解除確認・「要求なし」の開閉と `aria-expanded`・`aria-controls` を `UpdateSpec` と `emumet-verify` (mobile 390 幅のタップ) で示します。
- **visual (LV-09)**: 登録した case の一覧 (状態、結果、幅)。画像はモックとの照合用に親へ渡します。照合の結果と未判断の差異は親が判断します。
- **pin (LV-01)**: pin を更新した commit と、追従した API の変更の一覧。
- **未実行の扱い**: 実環境 (本物の Emumet・Hydra) での確認、組織の状態の実データでの確認は範囲外で、未実行を合格に数えません。

## Related Links

この本文だけで範囲と完了条件が分かるように要点を再掲しています。次は由来の追跡用の host の記録です。

- 連携管理フローの決定 D112〜D116 (host `intents/shuttlepub/decisions/2026-12-15-emumet-link-management-flow.md`)。フロー A の決定 D102〜D111 (同 `2026-12-15-emumet-link-consent-flow.md`)。
- oauth2-consent の決定 D5・D10 (host `intents/ratcap/features/oauth2-consent/decisions.md`)。backlog (host `intents/emumet/packets/backlog.md` の `link-management-web`・`link-management-server`・運営向け link 切断 (仮))。
- 先行の単位 (依存): `link-management-server` (U5、Emumet)、`link-consent-web` (U2、frontends #58)。その前提: `link-consent-server` (U1、Emumet #132)。

## Knowledge Maintenance

- Intent placement: `shuttlepub-link` の overview。新しい node は不要。
- ADR candidate: なし。
- Diagram candidate: なし。
- Docs update: なし。
- Closeout writeback expected: yes。親が、モックとの照合で出た差異と判断、pin の更新で追従した API の変更、組織の状態を mock と visual だけで確かめたことを、決定に書き戻す。

## Guide Reachability (G645)

intent-cli のロール向けの新しい導線は追加しません (no role-facing surface)。

## Base Branch Policy

Policy: `direct-main`
Expected PR base branch: `main`

子 PR は shuttlepub-frontends の `main` に向けて開きます。PR 本文には `Closes #<この issue の番号>` を含め、実装開始時の `main` の 40 桁 SHA を記録してください。**着手は `link-management-server` (U5、Emumet) と `link-consent-web` (U2、frontends #58) が `main` に入った後**です (この issue は依存の満了まで着手可能にしません。ラベルの付与は親が intent-cli で行います)。`Update.purs`・`Model.purs`・`Message.purs`・`App/Fixtures.purs`・`index.ts`・`bff/emumet/mock.ts`・`producer.lock.json`、ui-catalog の `cases.ts`・`features.ts`・`emumet-verify.ts` は U2 と同じファイルなので、U2 のマージ後の状態に rebase してください。

## Additional Required Guidance

- 実装は `ShuttlePub/shuttlepub-frontends` だけで行い、host の packet・intent・queue・runs・決定を子リポジトリから編集しないでください。決定に誤りや曖昧さを見つけたら、直さず親に戻してください。
- 宣言外のパスが必要になった場合は、黙って触らず、親に戻してください。記録にない決定を足さず、判断が必要な点は親に戻してください。
- モックで補足のない項目に、説明を新しく作らないでください。モックにない入口・画面・文言を足さないでください。
- 権限・可否・再連携の表示を、サーバーの値からクライアントで再計算しないでください。
- 画面の文言とモックを host に保存しないでください (文言はコードに置きます)。
- scenario の endpoint を本番のビルドに含めないでください。組織の状態を実データで確かめたとは書かないでください。
- intent-cli から AI プロバイダを起動しないでください。ワークフローのラベル遷移は intent-cli で行い、手でラベルを編集しないでください。
