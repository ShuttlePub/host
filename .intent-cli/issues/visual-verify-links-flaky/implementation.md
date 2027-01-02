# visual-verify-links-flaky Implementation Packet

## Goal

check「Components and application screens」の `verifyLinks` で、説明ボタンが Space で閉じずに失敗する不安定を直す。

## Why

F2b の PR と main の両方で起き、変更と関係なく visual の check を落とす。ユーザー決定 question-149bf05d535260ffc61b9dc00cc19ed8-0「1+3」の (1) により、別の小さな単位として先に直す。失敗の記録と原因は github-body.md にある。

## Scope

- `verifyLinks` の中で、タップの後に続けてキーボードで操作する部分を直し、失敗しないようにする。
- 繰り返しの実行と CI の visual で確かめる。
- 修正は PR #78（branch `fix/visual-verify-links-flaky`）で進行中。

## Out of scope

- 製品（`apps/emumet-web`）の変更。
- `.github/workflows` の変更。
- `verifyLinks` のほかの検査と、ほかの画面の検査の変更。
- F2b（#76）の変更と、visual の check をマージ条件から外す一時措置。

## Verification

- `emumet-verify.ts` の対象の検査を繰り返し、回数と結果を PR 本文に書く。
- `emumet-verify.ts` 全体、`bun test`、`bunx --no-install tsc --noEmit -p visual/tsconfig.json` を実行する（`apps/ui-catalog`）。
- PR の head で、CI の check がすべて成功することを確かめる。
- `git diff --check` を実行する。

## Knowledge Maintenance (G461)

- Intent placement: 既存の `intents/emumet/features/shuttlepub-link/`。新しい node は作らない。
- ADR candidate: none.
- Diagram candidate: none.
- Docs update: none.
- Closeout writeback: no.
- Guide reachability (G645): no role-facing surface is added.
