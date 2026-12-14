# link-management-server Implementation Packet

## Goal

Emumet に連携 (link) の管理のサーバー側 (一覧 GET の拡張、非公開を切り替える PATCH の新設、DELETE の意味の変更 (解除済みは 409)、組織の Owner/Admin の権限、監査、一覧に出す行を決める 1 つの関数、解除時の Hydra の best effort の失効) を実装する。決定は host の `intents/shuttlepub/decisions/2026-12-15-emumet-link-management-flow.md` (D112〜D116) が正で、API の形は github-body.md の LM-01 に書く。

## Why

フロー A (link-consent-server) が link を同意で作るようになった後に、本人が連携を確かめ、非公開を変え、解除する入口が要る。着手は link-consent-server (U1) のマージ後 (U1 の列・監査表・port・helper を使い、migration を重ねない)。

## Scope

- GET・PATCH・DELETE /api/v1/profiles/{profile_nanoid}/links の拡張と openapi.json・docs/home-links.md の更新。
- 組織の Owner/Admin の権限と role の競合、解除の 1 回成立、非公開の切り替えと取り消し、解除時の失効の判定と順序付け、一覧に出す行と relink_available。

## Out of scope

- 画面と BFF (link-management-web)、同意 API・列・port・helper の作成 (link-consent-server)。
- operator の書き込み、object-proxy 本体、署名 API 本体、api-error-problem-json。

## Verification

github-body.md の Verification のとおり (DB 試験は skip 0 件、権限の組み合わせ表、role の競合と失効の順序付き試験、回帰)。`git diff --check`。

## Knowledge Maintenance (G461, optional)

- Intent placement: intents/emumet/features/shuttlepub-link/overview.md。新しい node は不要。
- ADR candidate: なし。
- Diagram candidate: なし。
- Docs update: docs/home-links.md、openapi.json。
- Closeout learning: 失効の判定と順序付けの実装方式、U1 の基盤で足りなかった点。write_back_required: true。
- Guide reachability (G645): no_role_facing_surface: true。
