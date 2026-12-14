# link-consent-server Implementation Packet

## Goal

Emumet に link の同意フローの側 (同意 API、link の列と旧 trust_mode の移行、grant_id、確定の方式、受付後の配送での非公開、フロー B と共有する基盤、POST /links の削除) を実装する。通信の細部は host の契約 `intents/emumet/contracts/link-consent-api/` (基準 host commit 9dec69d) と決定 D102〜D111 が正で、この packet は範囲と完了条件だけを持つ。

## Why

D82・D83 の「link は同意フローでだけ作る」を実装に入れる最初の単位。署名 API とフロー B が使う列・監査表・port・helper を一度に用意する。

## Scope

- 同意 API (GET・POST /oauth2/consent/link)、link 用の challenge の分離、付与と発行条件の検査。
- profile_links の列・制約・旧行の移行、grant_id、確定・再送・再開、snapshot、audience_private、監査表、port・helper。
- POST /links の削除と E2E の置き換え。契約の写し。

## Out of scope

- 同意の BFF と画面 (link-consent-web)、本物の BFF を通す往復 (link-consent-real-e2e)、署名までの通し (link-consent-signing-e2e)、署名 API 本体 (signing-api)。
- フロー B の API (PATCH、DELETE の意味の変更、一覧の拡張、解除時の Hydra の失効)、operator の書き込み。

## Verification

github-body.md の Verification のとおり (DB 試験は skip 0 件、故障注入は実 Hydra v2.3.0、契約の写しの diff -r、migration の前後の件数)。`git diff --check`。

## Knowledge Maintenance (G461, optional)

- Intent placement: intents/emumet/features/shuttlepub-link/overview.md。新しい node は不要。
- ADR candidate: なし。
- Diagram candidate: なし。
- Docs update: docs/home-links.md、docs/contracts/link-consent-api/ (写し)、openapi.json。
- Closeout learning: Hydra の timeout の実測値、旧 link の件数、直列化の方式、audience_private の分類件数。write_back_required: true。
- Guide reachability (G645): no_role_facing_surface: true。
