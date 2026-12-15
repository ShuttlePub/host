# link-consent-real-e2e Implementation Packet

## Goal

本物の BFF・Emumet・Hydra v2.3.0・Kratos を通した連携同意の往復を、shuttlepub-frontends の実 E2E として作る。対象は、通常の同意、競合と障害の区別、Profile を作って同じタブで同意に戻る動き (V0-B)、別アカウントでログインするアイコンの往復の 4 つ。あわせて、契約 (link-consent-api の発行条件、E9) と食い違う BFF の処理 (GET の 400 応答に redirect_to があるのに常に失敗画面を出す) を直す。通信の細部は host の契約 `intents/emumet/contracts/link-consent-api/` と決定 D102〜D111 が正で、この packet は範囲と完了条件だけを持つ。

## Why

U1 (link-consent-server)、U2 (link-consent-web)、U5 (link-management-server) がマージされ、サーバーと画面の両方が揃った。mock や Hydra 単体の観測では、同じタブの往復 (V0-B) と、本物の経路での競合・障害の区別を証明できない (D102 の未観測の項目)。この単位がそれを閉じる。署名までの通し (link-consent-signing-e2e) はこの単位の後。

## Scope

- 実 E2E: 通常の同意 (new と skip)、競合と障害 (契約 E10 の (a)〜(d))、Profile を作って同じタブで戻る、別アカウント、拒否、期限切れ。
- V0-B の実測 (再 GET の可否、実効 TTL、CSRF の cookie、期限切れの案内)。
- E9 の修正 (`packages/auth-bun/src/link-consent.ts`) と、単体試験・実 E2E。
- 既存の実 E2E の基盤の再利用と、Emumet のリビジョンの固定の更新。実行できない部分の、利用者の環境で実行する手順。

## Out of scope

- 署名 API との通し (link-consent-signing-e2e)、新しい画面、新しい機能。
- フロー B (連携の管理) の画面とサーバー。通常の同意 (`show_consent`) と booskiff の変更。
- 契約・決定・Emumet の挙動の修正 (問題があれば直さず親に戻す)。

## Verification

github-body.md の Verification のとおり (bun test、tsc、spago、E9 の単体試験、実 E2E の結果と実測値、実行できなかった部分の手順、CI がすべて pass)。`git diff --check`。

## Knowledge Maintenance (G461, optional)

- Intent placement: intents/emumet/features/shuttlepub-link/overview.md。新しい node は不要。
- ADR candidate: なし。
- Diagram candidate: なし。
- Docs update: なし (実行手順は PR 本文と置き場所の README)。
- Closeout learning: 同じタブの往復 (V0-B) の実測、E9 の修正の結果、利用者の環境で実行する手順。write_back_required: true。
- Guide reachability (G645): no_role_facing_surface: true。
