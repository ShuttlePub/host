# link-management-org-name-server Implementation Packet

## Goal

Emumet の連携の一覧 API の `viewer` に `org_name` (組織の Profile は組織 Account の name、個人は null。`org_role` と同じ transaction・条件) を足す。決定は host の `intents/shuttlepub/decisions/2026-12-15-emumet-link-management-flow.md` の「モック B v3 との照合からの追記」が正で、API の形は github-body.md の ON-1〜ON-6 に書く。

## Why

連携の管理画面のモック照合の差異 D3 (組織名の表示) をユーザーが実施すると判断した。画面 (`link-management-org-name-web`) が値を取り込めるよう、サーバー側を先に出す。U6・フロー A には依存しない。

## Scope

- `kernel::link_management::LinkViewer`・driver の `Gate`/`open`/`view_of`・server の `ProfileLinkViewer` に `org_name` を足す。`Copy` を外す。
- `openapi.json` の再生成と `docs/home-links.md` の U5 節の更新。既存の試験の期待値の更新と新しい試験 (ON-1・ON-2)。

## Out of scope

- 画面・BFF・producer の pin (`link-management-org-name-web`)、フロー A、PATCH・DELETE・権限・エラーの変更、組織名の検査規則・組織名を変える API。

## Verification

github-body.md の Verification のとおり (DB 試験は skip 0 件、openapi の再生成差分なし、回帰)。`git diff --check`。

## Knowledge Maintenance (G461, optional)

- Intent placement: intents/emumet/features/shuttlepub-link/overview.md。新しい node は不要。
- ADR candidate: なし。
- Diagram candidate: なし。
- Docs update: docs/home-links.md、openapi.json。
- Closeout learning: API と契約の改訂の完了、マージ SHA。B の受入には U9 が残る。write_back_required: true。
- Guide reachability (G645): no_role_facing_surface: true。
