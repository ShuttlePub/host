# link-consent-switch-account-web Implementation Packet

## Goal

shuttlepub-frontends の連携同意の画面で「別のアカウントでログイン」を押した時点でログアウトし、別のアカウントで同じ接続元の同意を始め直せるようにする (D121)。BFF の切替の route (`POST /oauth2/consent/switch`)・引換券の cookie・引換 (403 のときだけ。最初の GET の障害を含む)・URL の検査・emumet-web の実モードの認証世代・SPA の oauth/start のいつもの `prompt=login`・契約の写し・bun の試験と実 E2E。決定は host の `intents/shuttlepub/decisions/2026-12-15-emumet-link-consent-flow.md` の D121、契約は `intents/emumet/contracts/link-consent-api/` (README の BFF の扱いと E11) が正で、受入は github-body.md の SW・B に書く。画面・文言は変えない。

## Why

U3 の実測で、別のアカウントでは元の challenge が 403 になって続けられない。ユーザーは「押した時点でログアウトして、別のアカウントで同じ接続元の同意を始め直す」ことを決めた (D121)。Emumet の API は `link-consent-switch-account-server` (U7A) が出す。この単位は U7A と U6 のマージ後の main で行う。

## Scope

- `packages/auth-bun` (consent・link-consent-view・link-consent-switch (新)・契約の写し・試験) と `apps/emumet-web` (`bff/auth-generation.ts`・`bff/logout.ts`・`index.ts` の共有の例外 (a)〜(e)・e2e)。
- Kratos の logout の実装 (cookie を付けて成否を判定する) と、通常の `/auth/logout` を同じ実装に直すかどうかは、clarifications C6 の決定に従う。着手前に lane がユーザーに確認する。この packet は決め打ちしていない。

## Out of scope

- Emumet の実装 (U7A)、画面・文言・新しい画面・visual の基準画像、`CONSENT_RETURN_TO_PATTERN`・`ReturnTo.purs`・`safeReturnTo`・PureScript・auth-core、U6・U9 の担当のファイル、`id_token_hint`・`login_hint`、Hydra の front-channel logout、mock での切替。

## Verification

github-body.md の Verification のとおり (bun test・tsc・spago test・visual、実 E2E は skip 0、契約の写しは `diff -r` で一致)。`git diff --check`。

## Knowledge Maintenance (G461, optional)

- Intent placement: intents/emumet/features/shuttlepub-link/overview.md。新しい node は不要。
- ADR candidate: なし (D121 に記録済み)。
- Diagram candidate: なし。
- Docs update: なし。
- Closeout learning: BFF の切替・引換・認証世代の完了、マージ SHA、実 E2E の結果、Kratos の logout の決定。write_back_required: true。
- Guide reachability (G645): no_role_facing_surface: true。
