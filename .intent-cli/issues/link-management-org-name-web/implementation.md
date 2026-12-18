# link-management-org-name-web Implementation Packet

## Goal

連携の管理画面の組織の Profile の一覧 (b1) と詳細 (b3) に、Emumet の `viewer.org_name` の組織名を表示する (個人には出さない)。決定は host の `intents/shuttlepub/decisions/2026-12-15-emumet-link-management-flow.md` の「モック B v3 との照合からの追記」が正で、画面の位置はモック B v3 (host に保存されない。親が着手時に渡す) と github-body.md の OW-3 が持つ。

## Why

モック照合の差異 D3 をユーザーが実施すると判断した。D3 が解消するまでフロー B の受入は終わらない。着手は `link-management-web` (U6、frontends PR #61) と `link-management-org-name-server` (U7B) のマージ後 (公開は親がマージを確かめてから)。

## Scope

- producer の pin を U7B の squash commit に更新し、BFF・GraphQL・PureScript・mock・SSR fixture に `orgName` を通す。b1・b3 に組織名を表示する。visual の組織の 4 状態を撮り直し、モック B v3 との照合表を PR に付ける。

## Out of scope

- U6 の範囲 (D1・D2・J1〜J3) と U6 の PR ブランチの編集、フロー A、新しい文言キー・要素 (D3 の 2 か所を除く)、組織名の検査規則、組織コンテキストの切り替え。

## Verification

github-body.md の Verification のとおり (bun test、tsc、spago、codegen:check、emumet-verify、visual、CI)。`git diff --check`。

## Knowledge Maintenance (G461, optional)

- Intent placement: intents/emumet/features/shuttlepub-link/overview.md。新しい node は不要。
- ADR candidate: なし。
- Diagram candidate: なし。
- Docs update: なし。
- Closeout learning: D3 の解消結果、B の受入の完了、照合資料を載せた PR への参照。write_back_required: true。
- Guide reachability (G645): no_role_facing_surface: true。
