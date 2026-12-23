# admin-not-found-web Implementation Packet

## Goal

emumet-web の SSR が /admin の範囲で、ADMIN と確かめられた人にだけ実在する管理画面を 200 で返し、未ログイン・admin でない人 (moderator を含む)・確かめられない場合は 404 の NotFound にする。admin の Route から /login へ送らない。Route にならない URL を HTTP 404 にし、emumet-web の NotFound を「404」「ページが見つかりません」にそろえる。

## Why

D125 は admin でない人 (moderator を含む) に 404 を返すと決めている。フロー C の後続の単位 (F2a・F2b・F1) が同じ判定の上に積めるよう、先に F0 で状態の決め方を固定する。

## Scope

- BFF の SSR の状態 (`bff/admin-ssr.ts`、`index.ts` の SSR の節)、PureScript の判定 (`isAdminPagePath`・`isKnownPath`)、NotFound の文言、SPA の admin の Route と `ViewerLoaded` の境界。
- bun・spago・visual・実 E2E (GA-2) の試験と、`check.yml` の emumet-web の d.ts の 1 手順。

## Out of scope

- C-40、C-42〜C-47、15 分、2 段階認証、新しい画面・状態、nav の差、`packages/ui`、SSR より前の処理、Emumet。
- PR のマージと closeout、claim の release は、MX (#69) のマージと最終レビューの後に別に行う。

## Verification

github-body.md の Verification のとおり (bun test、tsc、spago、purs-tidy、visual、実 E2E の skip 0、HT-2b・3、C-41 の照合表、`git diff --check`)。

## Knowledge Maintenance (G461, optional)

- Intent placement: intents/emumet/features/registration-readiness-gate/overview.md。新しい node は不要。
- ADR candidate: なし (決定は変えない)。
- Diagram candidate: なし。
- Docs update: なし (PR 本文に記録)。
- Closeout learning: write_back_required: false。
- Guide reachability (G645): no_role_facing_surface: true。
