# 2026-12-19 link-management-org-name-server (U7B) closeout evidence

出どころ: Emumet PR #137 (issue #136、head `8764faa60d9cf36468a5bc7686602ac893201632`、squash `765d7320afe789ab9f4c153941108870f08205b8`)。受入内容は PR 本文に記録された検証結果、CI は 2026-12-19 に確認した `gh pr checks 137 --repo ShuttlePub/Emumet` の結果を転記した。host でこれらの子リポジトリ試験を再実行したものではない。

## 実装・受入結果

- **ON-1**: 個人 Profile は `org_name` と `org_role` がともに null、組織 Profile は Owner・Admin・Member の各行で Account の name と role が対応する。既存の `account_snapshot` を使い、同じ gate / transaction で読み、追加 query と lock-order 変更はない。
- **ON-2**: `Example Org` の組織について、同じ subject の同意 API `list_choices` と一覧 `viewer.org_name` が一致する DB 試験を追加。
- **ON-3**: lm02〜lm09 と server HTTP tests で既存の 403 / 404 / 503、PATCH・DELETE、write counts を維持。
- **ON-4**: `ProfileLinkViewer.org_name` を nullable string として `openapi.json` に反映し、`docs/home-links.md` の Link management 節を更新。PR 本文では OpenAPI 再生成後に差分なしと報告。
- **ON-5 / ON-6**: PR 本文では Home links lifecycle DB、workspace tests、`cargo fmt --check`、`cargo clippy`、`cargo build --workspace --tests` を通過と報告。DB lifecycle の該当試験は skip 0。workspace tests は 0 failed で DB tests は skip されていない。Clippy は既存の workspace manifest warnings のみ。
- GitHub の PR checks は表示された全項目が pass。`Check openapi.json is up-to-date`、`home-links-db`、PostgreSQL driver tests、E2E、各 build / test checks を含む。

## 制約・未完了

- PR 本文は、共有 `home_links_test` DB で他の workspace tests の直後に `application projection::tests` が一度失敗したが、新しい DB では 28/28 passed となり CI と同じ結果だった、と記録している。
- 組織名の検証規則は変更していない。画面・BFF・producer pin の変更もこの PR の範囲外。
- U9 (`link-management-org-name-web`) は未完了。フロー B の受入は U9 の完了まで未完了。
