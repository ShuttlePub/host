## Goal

shuttlepub-frontends の連携の管理画面 (`link-management-web`、PR #61) に、**組織の Profile の連携の一覧 (b1) と詳細 (b3) へ組織名を表示する**ことを足します。値は、Emumet の連携の一覧 API の `viewer.org_name` (`link-management-org-name-server`、U7B) です。個人の Profile には組織名も組織アイコンも出しません。

決定は host の `intents/shuttlepub/decisions/2026-12-15-emumet-link-management-flow.md` の「モック B v3 との照合からの追記 (D112・D115 の補足)」が正です。決定が記録するのは判断 (組織の Profile では一覧・詳細に組織名を表示し、個人では表示しない) までで、具体的な配置は画面のモック (モック B v3) と、この issue の受入条件 (OW-3)、PR の照合表が持ちます。

## Why This Slice Exists Now

- U6 のモック B v3 との照合で、組織の Profile に組織名が出ていない差異 D3 が見つかり、ユーザーが「組織名の表示は実施する」と判断しました。D3 が解消するまで、フロー B の受入は終わりません。
- この単位は、**`link-management-web` (U6、PR #61) と `link-management-org-name-server` (U7B) がともにマージされた後に着手**します。U6 の PR ブランチは編集せず、U6 のマージ後の `main` を基準にします。producer の pin は U7B の squash commit にします。
- フロー A (U7A・U8・P0・D121・link-consent-api 契約の改訂) は待たず、その結果でも変わりません。

## Current Observed State

調査基準は U6 修正版 (PR #61 head `66a5afd`)。行番号は U6 の最終版で読み替えてください。

- **b1**: `src/App/View/AccountDetail.purs:173–185` から `L.orgLine` (`src/App/View/Links.purs:286`) を呼ぶ。現状は「🏢 + 役割チップ」。
- **b3**: `src/App/View/Links.purs:505–508` の連携日欄 (`flex flex-wrap gap-2.5`)。
- **型**: `src/App/Links/Types.purs:83` の `Viewer {canManage, orgRole}`。
- **GraphQL**: `bff/schema.graphql` の `ProfileLinkViewer {canManage, orgRole}`。取得は `src/App/Api/ProfileLinks.purs:143–168`。BFF は `bff/emumet/profile-links.ts` の `ProfileLinkViewer`、`profile-links-real.ts` の `toViewer` (171 行付近)、`profile-links-mock.ts`・`profile-links-scenarios.ts` (owner・org-admin・org-member)。
- **SSR fixture**: `src/App/Fixtures.purs:142` (既定 viewer)・`180` (`links-org-member`)。
- **visual の組織の状態**: `links-org-admin`・`links-org-member` (b1)、`links-detail-org-admin`・`links-detail-member` (b3) (`apps/ui-catalog/visual/screens/cases.ts:129–138`)。
- **組織名に空白が入りうる**: 組織作成で `AccountName` の `validate()` が呼ばれないため。例「ShuttlePub Team」。この検査の見直しは範囲外です。

## Accepted Baseline You May Assume

- U7B が返す `viewer.org_name` は、組織の Profile で組織 Account の name、個人の Profile で null です (`org_name` が null ⇔ `org_role` が null)。同意 API の `org_name`、`/api/v1/me/organizations` の `name` と同じ値です。
- 決定 D112〜D116 は確定済みです。D1・D2・J1〜J3 (U6 の範囲) は変えません。
- 画面の見た目のモック (モック B v3) は host に保存されません。着手時に親 (lane) が artifact かパスで渡します。参照位置は b1: `v3.html:517` (admin)・`580` (member)、b3: `v3.html:620`。個人にはどちらも組織名がありません。

## Target Repo / Path / Part

Repository: `ShuttlePub/shuttlepub-frontends`

- Target paths: `apps/emumet-web/`、`apps/ui-catalog/`。担当範囲の一覧は OW-6。

Target part: 連携の一覧 API の `viewer.org_name` の取り込み (pin・BFF・GraphQL・PureScript の型と取得・SSR fixture・mock) と、b1・b3 の組織名の表示、visual の撮り直しとモック B v3 との照合表。

## In Scope

- **pin**: `cd apps/emumet-web && bun run openapi:sync -- --commit <U7B の 40 桁 SHA> --producer-dir <Emumet のパス>` (その clone に U7B の squash commit を fetch しておく。読むのは commit で、作業ツリーは読まれない)。続けて `bun run codegen`、`bun run codegen:check`・`openapi:verify`。
- **BFF**: `bff/emumet/profile-links.ts` の `ProfileLinkViewer` に `orgName: string | null`。`profile-links-real.ts` の `toViewer` で `org_name` を読み、`org_role` が null なら `org_name` も null、`org_role` が null でなければ `org_name` が空でない string であることを検査し、外れたら既存の `invalid` (契約違反) とする。`bff/schema.graphql` の `ProfileLinkViewer` に `"組織の Profile のとき組織名。個人は null" orgName: String` を足し、resolver を直し、`bun scripts/sync-graphql.ts` で `src/Generated/**` を更新する。mock の scenario は owner が `orgName: null`、`org-admin`・`org-member` が `"ShuttlePub Team"`。
- **PureScript**: `Links/Types.purs` の `Viewer` に `orgName :: Maybe String`、`Api/ProfileLinks.purs` の選択と変換。b1: `View/Links.purs` の `orgLine` を「🏢 (既存の `labelled "" Text.orgLabel IBuilding`)＋組織名＋役割チップ」にする (`orgName` が Nothing なら従来どおり)。b3: 連携日の span の次に「🏢＋組織名」の span を足す (`orgName` が Just のときだけ。aria は既存の `Text.orgLabel`)。`Fixtures.purs` の 142 行は `orgName: Nothing`、180 行は `orgName: Just "ShuttlePub Team"`、他の fixture は型に合わせるだけ (個人は Nothing)。
- **visual**: 組織の 4 状態を desktop・mobile で撮り直し、モック B v3 と並べた照合表で D3 の解消を記録する。個人の状態 (`links-multi`・`links-detail-holder` など) は差分 0 を確かめる。

## Out Of Scope

- U6 の範囲 (D1・D2 の反映、J1〜J3)、U6 の PR ブランチの編集。フロー A 全体、署名 API (U4)。
- 新しい画面・文言キー・要素 (例外は下の D3 の 2 か所だけ)。`src/App/Links/Text.purs` に新しい文言キーを足さない。`View/AccountDetail.purs` は `orgLine` の中身で足りれば変えない (配置が合わない場合だけ変更し、理由を PR に書く)。
- 組織名を変える API、組織コンテキストの切り替え (D115)、同意画面の組織名 (既存)、組織名の検査規則の見直し。
- 担当範囲の外に触れる必要が出たら、止めて親に戻してください (リベースで代わりにしない)。範囲外で見つけた問題は直さず PR 本文に書いてください。

## Standalone Child Issue Contract

この issue の子 PR は、U6 (PR #61) と U7B のマージ後の `main` を基準に、producer の pin を U7B の squash commit に更新し、`viewer.org_name` を BFF・GraphQL・PureScript・mock・SSR fixture に通して (組織名と role の不整合、空文字、型違反は契約違反として扱う)、組織の Profile の連携の一覧 (b1) と詳細 (b3) にだけ組織名を表示し (個人には出さない。新しい文言キー・要素は足さない)、組織の 4 状態を desktop・mobile で撮り直して、モック B v3 との照合表で D3 が差異なしになること、個人の状態と D1・D2 の状態が変わらないことを PR に示すこと、だけを届けます。

## Acceptance Criteria

- **OW-1 pin**: `apps/emumet-web/openapi/producer.lock.json` が U7B の squash commit を指し、`codegen:check`・`openapi:verify` が通る。
- **OW-2 BFF の単体試験**: real の応答 `{org_role:"admin", org_name:"ShuttlePub Team"}` → GraphQL の `viewer.orgName = "ShuttlePub Team"`。`{org_role:null, org_name:null}` → null。`{org_role:"member", org_name:null}`・`{org_role:"admin", org_name:""}`・`{org_role:null, org_name:"X"}`・`org_name` が文字列でない → 契約違反 (既存の扱い)。異常系の fixture は、`can_manage` など検査対象外の必須項目を正常値にする (別の必須項目の欠落で同じ例外が出て、空文字検査の欠落を見逃さないため)。mock: org-admin・org-member は「ShuttlePub Team」、owner は null。
- **OW-3 画面** (LinksViewSpec と visual): b1: `links-org-admin`・`links-org-member` で、アカウント表記の下に「🏢 組織名 ＋役割」が出る (モック B v3 の b1 admin・member と一致。位置は U6 修正版の `AccountDetail.purs` の `orgLine` の呼び出し)。b3: `links-detail-org-admin`・`links-detail-member` で、連携日の横に「🏢 組織名」が出る (モック B v3 の b3 と、U6 修正版の連携日欄を並べて照合する)。個人 (`links-multi`・`links-detail-holder` など) には、組織名も組織アイコンも出ない。
- **OW-4 visual**: 差分は、上の 4 状態の b1・b3 の箇所だけ。照合表 (U6 の作り方に合わせる) で D3 が「差異なし」になり、D1・D2 の状態は変わらない。照合表と比較画像は PR に添付し、host には置かない。
- **OW-5 回帰**: `bun test`、`bunx tsc --noEmit`、`spago build`・`spago test`、`bun run codegen:check`、emumet-verify (SSR の hydration 確認)、visual、CI がすべて通る。
- **OW-6 範囲**: 変更したファイルが次の担当範囲に収まり、`Links/Text.purs` に新しい文言キーがない。範囲: `apps/emumet-web/openapi/emumet.json`・`producer.lock.json`、`bff/emumet/generated/**`、`bff/emumet/profile-links*.ts`、`bff/schema.graphql`、`bff/profile-links-resolvers.ts` と対応する `bff/*profile-links*.test.ts`、`src/Generated/**`、`src/App/Api/ProfileLinks.purs`、`src/App/Links/Types.purs`、`src/App/View/Links.purs`、`src/App/Fixtures.purs`、`test/Test/LinksSpec.purs`・`LinksViewSpec.purs`、`apps/ui-catalog/visual/screens/` の links 関係とその基準画像。
- **D3 の例外 (C-B4・C-B5)**: 新しい画面・文言キー・要素は足さない。例外は D3 の 2 か所 (b1 の組織名 (既存の 🏢 と役割の間)、b3 の連携日の横の「🏢＋組織名」)。表示位置はモック B v3 に合わせ、U6 修正版の位置と照合する。

## Verification

- `apps/emumet-web` で `bun test`・`bunx tsc --noEmit`・`spago build`・`spago test`・`bun run codegen:check`。
- ui-catalog の visual ("Components and application screens" job) と emumet-verify。
- PR 本文に、着手時の `main` の 40 桁 SHA、U6・U7B のマージ SHA、OW-1〜OW-6 ごとの結果、照合表と比較画像、範囲外で見つけた問題を書く。`git diff --check`。

## Related Links

- 決定 (host): `intents/shuttlepub/decisions/2026-12-15-emumet-link-management-flow.md` の「モック B v3 との照合からの追記」と D112〜D116。
- backlog (host): `intents/emumet/packets/backlog.md` の `link-management-org-name-web` (U9)・`link-management-org-name-server` (U7B)。
- 先行: `link-management-web` (U6、frontends PR #61)、`link-management-org-name-server` (U7B、Emumet #136)。

## Knowledge Maintenance

Optional (G461). Tells the implementer/reviewer whether intent / ADR / diagram / docs
writeback is expected for this slice. Answer or explicitly decline:

- Intent placement: `intents/emumet/features/shuttlepub-link/overview.md`。新しい node は不要。
- ADR candidate: none
- Diagram candidate: none
- Docs update: none
- Closeout writeback expected: yes (D3 の解消結果とフロー B の受入の完了、照合資料を載せたこの PR への参照を、決定 B の追記と backlog に書き戻す。照合表・比較画像の本体は PR に残し、host には置かない)

## Guide Reachability (G645)

intent-cli のロール向けの新しい導線は追加しません (no role-facing surface)。

## Base Branch Policy

Policy: `direct-main`
Expected PR base branch: `main`

Open all child PRs against `main` directly.
