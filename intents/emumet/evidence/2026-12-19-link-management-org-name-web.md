# 2026-12-19 link-management-org-name-web (U9) closeout evidence

出どころ: shuttlepub-frontends PR #65 (issue #64、head `e47b56519da947b4d6640f5cbe9d82f3f2ecedc8`、squash `4efa0fd5d672ac70ed3dbc0dc66430c9a3ee1aff`)。GitHub で PR は `MERGED`、issue #64 は `CLOSED`、`origin/main` の先頭は squash SHA と確認した。U6 の squash `b8e296d6285641462f2f906b6c8adef06de265fc` からの差分は 19 files changed、141 insertions、43 deletions。

## 実装・受入結果

- 最終レビュー R1 (reviewer run `run-01ma6c68hvk10ety50j19t059c`) は head `e47b56519da947b4d6640f5cbe9d82f3f2ecedc8` で合格し、must はなし (closeout 依頼時に提示された結果)。
- GitHub CI は head の 7 checks がすべて success (`build`、frontend visual comparison、drive-web-e2e 5 件)。
- PR 本文の受入結果では、producer pin、BFF・GraphQL・PureScript・mock・SSR fixture、visual、回帰試験の OW-1〜OW-6 が完了。PR 本文には `bun test` (emumet-web 445 pass、ui-catalog 57 pass)、`spago build`・`spago test`、tsc、purs-tidy、codegen checks、hydration 検査の成功が記録されている。これらのローカル試験を host で再実行したものではない。
- PR 本文のモック B v3 との照合結果は D3 解消 (差異なし)。照合表・比較画像の本体は PR に残し、host には保存していない。
- 確定制約 C-B9 により、U9 closeout の時点でフロー B 全体の受入が完了した。

## 非ブロッキングの残課題

- R1 の任意指摘: 空白のない長い組織名が幅 390px で右端を越える可能性がある。must ではなく、今回の受入を妨げない。
