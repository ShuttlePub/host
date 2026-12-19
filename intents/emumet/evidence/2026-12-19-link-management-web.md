# 2026-12-19 link-management-web (U6) closeout evidence

出どころ: shuttlepub-frontends PR #61 (issue #59、head `ca470b5a632ceb538bcf5113a2ad73c600d47f48`、squash `b8e296d6285641462f2f906b6c8adef06de265fc`)。GitHub で PR は `MERGED`、issue #59 は `CLOSED`、`origin/main` の先頭は squash SHA と確認した。merge parent `35c356dce1b088667f117cf7963824fc0d4e88b7` からの差分は 48 files changed、5719 insertions、1331 deletions。

## 実装・受入結果

- Profile 詳細の連携管理 b1・b3・b5、GraphQL の一覧・非公開切り替え・解除、Emumet のエラー code の写像、状態を持つ mock/scenario、visual を実装。producer pin は Emumet `7467e9ab9c07c73e70f1421168f32c8472c7c0c6` (U5 #135 squash) に更新した。
- 最終レビュー R2 (reviewer run `run-01ma66hy8c5gsmecyx0kzhasa4`) は合格し、新しい must はなし。R1 (`run-01ma53x6ttryyz0pprxsepvmnf`) の must は解消済み。これは closeout 依頼時に提示されたレビュー結果。
- GitHub CI は head `ca470b5` の 7 checks がすべて success (`build`、visual comparison、e2e 5 件)。PR 本文では `spago test` 301 ok、`bun test` 437 pass (skip 0)、ui-catalog `bun test` 57 pass、purs-tidy・tsc・codegen checks 成功、`emumet-verify.ts` 4 回成功と報告された。これらは子 repo の PR 本文に記録された結果であり、host で再実行したものではない。
- 組織状態は mock と visual で確認し、実環境の組織データでは確認していない。組織名 D3 は U6 の画面範囲には含めず、U7B の API と U9 の画面で扱う。

## 残課題・未完了

- R2 の任意指摘: J2 の再取得中も `role="alert"` が残る。モバイルの Space で補足を閉じる確認は CI 初回に timeout したが、同じ commit の再実行で pass した。新しい must ではない。
- U9 (`link-management-org-name-web`) は未完了。確定制約 C-B9 により、フロー B 全体の受入は U9 の closeout まで完了扱いにしない。
