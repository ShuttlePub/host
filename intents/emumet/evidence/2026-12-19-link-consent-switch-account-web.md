# 2026-12-19 link-consent-switch-account-web (U8) closeout evidence

出どころ: shuttlepub-frontends PR #67 (issue #66、head `821fa98da9289bb79959bd8ddb5228e131a94eb7`、squash `209281b2469917e1d0237656b0452ea2bd8093b8`)。GitHub で PR は `MERGED`、issue #66 は `CLOSED`、`origin/main` の先頭は squash SHA と確認した。PR 本文には `Closes #66` がある。U6 の squash `4efa0fd5d672ac70ed3dbc0dc66430c9a3ee1aff` からの差分は 23 files changed、3,340 insertions、333 deletions。

## レビューと CI

- 最終レビュー R2 (reviewer run `run-01ma6xv7nqstajcy1e213mzm0w`) は上記 head で合格。R1 の must 3 件はすべて解消し、新しい must はなし (closeout 依頼時に提示された結果)。
- merge 前に確認した GitHub checks は 7 job すべて pass: `Components and application screens`、`build`、`e2e (mock)`、`e2e (real)`、`emumet-web-link-consent-real-e2e`、`shuttlepub-cookie-isolation`、`shuttlepub-real-e2e`。visual job は変更と無関係な揺れで失敗した job を一度再実行し pass。
- R2 の visual 比較ではフロー A の desktop/mobile 58 枚が base/head でバイト一致。ジョブ全体の差分 5 件は今回変更していない画面。R2 reviewer は対象4ファイルの bun 試験も独立再実行し 114 pass / 0 fail と報告した。
- PR 本文の実 Kratos v1.3.1・Hydra v2.3.0・Emumet・実 BFF の E2E は phase 1 が 33 passed、expiry の phase 2 が 3 passed、skipped 0。LO-1〜LO-3 と SW-1 を含む。host で frontends の試験を再実行したものではない。

## 実装・受入結果

- RE-04 の切替で、券の発行と Kratos logout の成功を確認してから局所 session 等を消し、別 subject で接続元の新しい challenge を継続する。SW-1〜SW-3 と SW-F1〜SW-F5、SW-N1〜SW-N6、SW-R1〜SW-R4 は PR 本文で pass と報告。
- 通常の `/auth/logout` も同じ `logoutKratos` を使う実装にし、実 Kratos E2E の LO-1〜LO-3 で session 失効・ログインし直し・既に失効した場合を確認したと報告。認証世代の回帰 B-G1〜B-G4、logout の B-L1〜B-L4 と切替の B-S1〜B-S7 も PR 本文で pass。
- PR 本文の回帰報告は `bun test` (auth-bun 128 pass、booskiff-web bff 134 pass、emumet-web 482 pass・1 fail)。その1件はローカル環境に `purs-tidy` がないことによる `graphql-codegen.test.ts` の環境失敗とされ、CI の build job は pass。PureScript の変更はない。
- host には UI 仕様や mock を保存していない。

## 非ブロッキングの観察と境界

- R2 の任意指摘: SW-F3a-1 の検査時刻は proxy が fault rule を有効化した時刻ではなく、test が 204 を受け取った時刻のため、ブラウザ要求イベントとの到着順によって誤検知しうる。今回 CI の reset/5xx 実測は通過しており、試験の誤検知に限る非 must の観察。
- L-7: booskiff-web の `apps/booskiff-web/bff/auth-real.ts:284–290` に同型の Kratos logout 欠陥が疑われる。未実測・U8 範囲外で、この PR では修正していない。
- U8 により RE-04 は完了。U4 (`link-consent-signing-e2e`) は未完了のため、フロー A 全体は引き続き進行中。

## host の記録

- closeout commit `1ddb184651b4c6a245f94dbe16518f1cb35e1535`
- claim release commit `4c093070a86e81719cbb028f6f025b3250c176e3`
- write-back commit `70b21d27000fac4bbfbc56ce1381ba43479232e7`
- receipt commit はこの evidence と `.intent-cli/knowledge-writebacks/link-consent-switch-account-web/records/` の記録を含む。
