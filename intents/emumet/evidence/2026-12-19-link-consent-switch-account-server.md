# 2026-12-19 link-consent-switch-account-server (U7A) closeout evidence

出どころ: Emumet PR #139 (issue #138、head `fd541095377406b53e58ca27db7f3dc496109fa3`、squash `8a3e4dd55439c0848751bd880ff6f42e1d93b507`)。GitHub で PR は `MERGED`、issue #138 は `CLOSED`、`origin/main` の先頭は squash SHA と確認した。PR 本文には `Closes #138` がある。指定 base `765d7320afe789ab9f4c153941108870f08205b8` からの差分は 25 files changed、3,545 insertions、47 deletions。

## レビューと CI

- 最終レビュー R2 (reviewer run `run-01ma6k7mk6m9tp3sqspmt1v5e3`) は head `fd541095377406b53e58ca27db7f3dc496109fa3` で合格。R1 の must 5 件は解消し、新しい must はなし (最終レビュー結果として依頼時に提示された内容)。
- merge 前に確認した PR checks は 22 件すべて success。`home-links-db`、PostgreSQL driver、Rust kernel/application/server、real Kratos/Hydra E2E、coverage、OpenAPI、container/workflow checks を含む。
- PR 本文にある実装・試験の報告を転記したもので、host で Emumet の試験を再実行したものではない。

## 実装・受入結果

- **SA-1〜SA-2 発行**: 元 subject だけが確定前の challenge に一回限りの券を発行・再発行でき、DB には digest 等を保存。T1〜T9 の負例と、引換済み状態への不変性を報告。
- **SA-3〜SA-4 引換**: 別の有効な session で引換えたとき、Hydra から取り直した request URL を検査し `prompt=login` だけの再開 URL を返す。Hydra 障害・Busy・応答喪失・元 subject の再訪等の負例を報告。応答喪失後に URL を再発行しない。
- **SA-5 引換済み challenge**: GET の G2、選択 POST の 5′、記録済み拒否の優先を実装し、試験で業務変更・監査・Hydra accept が 0 と報告。
- **DR-1〜DR-10**: 発行・引換・確定の競合、同一 snapshot、拒否記録との順序を PostgreSQL driver tests で確認したと報告。
- **SA-7 実 Hydra**: case49 を含む real Kratos/Hydra E2E case40〜49 が成功。B の新しい challenge で元の state・PKCE・nonce の要求を継続し、B に link が付くこと、引換後の A/B の応答を確認したと報告。
- **SA-8 回帰・契約**: kernel 284、application 389 (ignored 3)、driver 520 (ignored 2)、server 349 (ignored 3) 等の回帰、OpenAPI・契約写し・format/clippy の成功を PR 本文で報告。

## 非ブロッキングの観察と境界

- R2 の任意指摘: route 試験の mock 応答遅延への依存、SA-5 の link 内容比較をより強められる点、OpenAPI の 502 説明が広い点。いずれも must ではなく、今回の受入は承認された。
- coverage で一度出た `registration_guard` の無関係な `RowNotFound` は、この PR の変更に起因しない結果として依頼時に共有された。PR の CI checks はすべて success。
- U8 (shuttlepub-frontends) は別単位で未完了。U7A の完了のみを記録し、RE-04 とフロー A 全体は U8 closeout まで完了扱いにしない。画面仕様・mock fixture は host に保存していない。
- host の closeout commit `d47e475a0607a4ffd127e5536b9ec59d5ab5b0d6`、release commit `44e272c9c11349278e603094a09512f84d32447d`、write-back commit `cb4d655e493d7b7839ba0f3bfd12d7fb2916642e`。

## 後片付け

- clean な U7A worktree `.worktrees/link-consent-switch-account-server` と local branch `feat/link-consent-switch-account-server` を削除した。worktree 内に残っていた ignored `target/`、post-relay のログ、`server/master-key-password` も当該 worktree の一部として削除された。remote branch は操作していない。
- `127.0.0.1:55432` の listener と matching PostgreSQL process はなかった。Docker に当該 RE-04 試験由来と特定できる container はなく、他用途と識別できた Emumet の PostgreSQL container 等は削除せず残した。
