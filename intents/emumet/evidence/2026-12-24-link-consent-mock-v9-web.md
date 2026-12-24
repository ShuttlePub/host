# 2026-12-24 link-consent-mock-v9-web (MX) closeout evidence

出どころ: shuttlepub-frontends PR #70 (issue #69、head `99242654b3bae9267151cf65d51ef7b0a65ed5a7`、squash `e8e2bd3c09db09b6d0fad5c56879f0cd19e06661`)。PR は `MERGED`、issue #69 は `CLOSED`、frontends `origin/main` の先頭は squash SHA。host closeout commit は `9efcb5ccfd322e7ca464bb63f4d31583bcbaadcb`、claim release commit は `fea0e537f0b066b4d83a2c458f8ba79bf3da51f8`。

## レビューと検証

- 最終レビュー R3 (reviewer run `run-01mahtp7vdr0rkc0mvt6pkw20z`) は上記 head で合格。
- merge 前に確認した GitHub checks は 8 checks すべて pass: `Components and application screens`、`booskiff-web-kratos-logout`、`build`、`e2e (mock)`、`e2e (real)`、`emumet-web-link-consent-real-e2e`、`shuttlepub-cookie-isolation`、`shuttlepub-real-e2e`。
- 実 Kratos E2E (run 51370010812): phase 1 が 34 passed、phase 2 が 3 passed、skip 0。
- PR のローカル検証報告: `packages/auth-bun` は 144 pass、`apps/ui-catalog` は 59 pass、`apps/emumet-web` は 485 pass / 1 fail (生成物同期試験が `purs-tidy` 取得時の DNS 失敗)。`tsc --noEmit` は 0 errors、`emumet-verify.ts` は全項目 OK、`git diff --check` は OK。CI の `build` は pass。
- base `8a5cd7976efe168c434067ff2cd325caa7cba2f9` から 16 files changed、1,037 insertions、107 deletions。差分の一覧と詳しい結果は PR #70 に記録されている。

## 挙動・決定との整合

- D104 の判定は必須の 3 許可を基準にし、非公開の選択値を判定に混ぜない。受け取りの E2E では非公開をオフにしたとき `receive_private=false` となることを確認した。
- D109 B の扱い (Profile がない、または全件選択できない場合) を受け入れた。
- 障害時の E-1 は、一覧を inert に保ち、再送を同じ提出 ID・同じ本文で行う挙動。最終レビューを通った結果として記録する。
- Bot 印の対応は未実装のまま。D104・D109・E11 の決定や契約は変更していない。
- C6 の Kratos logout 経路、D121 の switch-ticket 発行・引換には変更なし。U4 は signing-api (#131) とフロー C E1 待ちの状態を維持し、signing-api の依存欄も変更していない。
- host には mock または UI の仕様を記録していない。

## host の記録

- closeout commit `9efcb5ccfd322e7ca464bb63f4d31583bcbaadcb`
- claim release commit `fea0e537f0b066b4d83a2c458f8ba79bf3da51f8`
- write-back commit `1a2f7d7`。orchestrator receipt は `.intent-cli/knowledge-writebacks/link-consent-mock-v9-web/records/orchestrator.json` に記録する。
