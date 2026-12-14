# link-consent-web Implementation Packet

## Goal

shuttlepub-frontends に、Emumet の連携同意 API を使う BFF と画面 (Profile の選択・確認・結果、A・B・C の導線、非公開トグル、競合と障害の表示)、emumet-web の return_to、mock と scenario、visual を実装する。通信の細部は host の契約 `intents/emumet/contracts/link-consent-api/` (基準 host commit 9dec69d) と決定 D102〜D111 が正で、この packet は範囲と完了条件だけを持つ。

## Why

link を同意フローでだけ作る方針 (D82・D83) の画面側。サーバー側 (link-consent-server) と契約の例を共有して並行して進める。

## Scope

- link 用の同意の BFF、提出 ID・再送・再開、画面、非公開トグル (翻訳の定義は 1 か所)。
- emumet-web の return_to と表記の Emumet への統一。
- 契約の例の写しと試験、mock・scenario、visual。

## Out of scope

- Emumet のサーバー側 (link-consent-server)、本物の BFF を通す往復 (link-consent-real-e2e)、署名までの通し (link-consent-signing-e2e)。
- Profile 詳細の連携の管理 (link-management-web)、通常の同意と booskiff の変更。

## Verification

github-body.md の Verification のとおり (bun test、tsc、spago、契約の例からの試験は skip 0 件、契約の写しの diff -r、return_to の許可例と負例)。`git diff --check`。

## Knowledge Maintenance (G461, optional)

- Intent placement: intents/emumet/features/shuttlepub-link/overview.md。新しい node は不要。
- ADR candidate: なし。
- Diagram candidate: なし。
- Docs update: なし (PR 本文に記録)。
- Closeout learning: return_to の正規表現、challenge の長さの扱い、モックとの照合の差異と判断。write_back_required: true。
- Guide reachability (G645): no_role_facing_surface: true。
