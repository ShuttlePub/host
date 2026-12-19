# link-consent-switch-account-server Implementation Packet

## Goal

Emumet の連携同意 API に、別のアカウントで続ける (D121) のサーバー側を足す。引換券の発行・引換 (`POST /oauth2/consent/link/switch/{ticket,redeem}`)、同じ challenge の advisory lock の下での発行・再発行・引換・確定の直列化 (引換済みを終了状態にする。同意の GET の G2、選択 POST の 5′、`Prior::Abandoned`)、再開の URL の導出、4 列の migration、契約の写し、順序付きの競合試験。決定は host の `intents/shuttlepub/decisions/2026-12-15-emumet-link-consent-flow.md` の D121、契約は `intents/emumet/contracts/link-consent-api/` (README と E11) が正で、API の形と受入は github-body.md の SA・DR に書く。

## Why

連携同意の画面の「別のアカウントでログイン」は、別アカウントでは元の challenge が 403 になって続けられない (U3 の実測)。ユーザーは「押した時点でログアウトして、別のアカウントで同じ接続元の同意を始め直す」ことを決めた (D121)。BFF (frontends の `link-consent-switch-account-web`、U8) が使う API を先に出す。

## Scope

- migration (4 列)、kernel の型・trait、driver の発行・引換・`prior_of`・停止点・`WireConsentRequest.request_url`、application の service、server の `OAuth2Api` の facade・route・schema・openapi・AppModule。
- 契約の写し (`docs/contracts/link-consent-api/**`)、`docs/home-links.md`、`openapi.json` の再生成。
- DR-1〜10 は `driver/src/database/postgres/post_relay/tests/consent.rs`、route の試験は `server/src/route/oauth2/link_consent_tests.rs`、実 Hydra の試験は `server/tests/e2e_post_relay/link_consent.rs`。

## Out of scope

- frontends (U8)、画面・文言・モック、Emumet が Kratos の logout を行うこと、`id_token_hint`・`login_hint`、E1〜E10・R1 の 1〜6・`resume_token`・通常の同意の変更、ワークフローの変更。

## Verification

github-body.md の Verification のとおり (DB 試験は skip 0 件、openapi の再生成差分なし、契約の写しは `diff -r` で `SOURCE.md` 以外一致、CI の `home-links-db` のログに新しい試験名が `ok`、ignored 0)。`git diff --check`。

## Knowledge Maintenance (G461, optional)

- Intent placement: intents/emumet/features/shuttlepub-link/overview.md。新しい node は不要。
- ADR candidate: なし (D121 に記録済み)。
- Diagram candidate: なし。
- Docs update: docs/home-links.md、docs/contracts/link-consent-api/、openapi.json。
- Closeout learning: 引換券の API と確定との排他の完了、マージ SHA、競合試験の結果。U8 が残る。write_back_required: true。
- Guide reachability (G645): no_role_facing_surface: true。
