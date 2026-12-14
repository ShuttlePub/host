# link-management-web Implementation Packet

## Goal

shuttlepub-frontends に、Profile 詳細の連携の管理画面 (一覧 b1・連携先の詳細 b3・解除の確認 b5)、BFF の GraphQL と Emumet のエラーの extensions.code への写像、状態を持つ mock と mock 専用の scenario、visual、producer の pin の更新を実装する。決定は host の `intents/shuttlepub/decisions/2026-12-15-emumet-link-management-flow.md` (D112〜D116) が正。

## Why

フロー A が作った連携を本人が確かめ、非公開を変え、解除する入口。公開 (着手可能にすること) は link-management-server (U5) と link-consent-web (U2) のマージ後 (pin と同じファイルのため)。

## Scope

- BFF の GraphQL (profileLinks・setProfileLinkPrivate・unlinkProfileLink)、code の写像、pin の更新。
- b1・b3・b5 (URL を変えない画面の切り替え)、組織の表示、補足のタップ表示、結果ごとの表示、取り直し。
- mock・scenario・visual・emumet-verify。

## Out of scope

- Emumet のサーバー側 (link-management-server)、同意の画面 (link-consent-web)。
- 組織コンテキストの切り替え、operator の書き込み、object-proxy、実環境 E2E。

## Verification

github-body.md の Verification のとおり (bun test、tsc、spago の UpdateSpec は skip 0 件、補足の開閉と aria、visual の登録)。`git diff --check`。

## Knowledge Maintenance (G461, optional)

- Intent placement: intents/emumet/features/shuttlepub-link/overview.md。新しい node は不要。
- ADR candidate: なし。
- Diagram candidate: なし。
- Docs update: なし。
- Closeout learning: モックとの照合の差異と判断、pin の更新で追従した API の変更。write_back_required: true。
- Guide reachability (G645): no_role_facing_surface: true。
