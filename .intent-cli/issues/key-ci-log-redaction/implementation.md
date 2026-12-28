# key-ci-log-redaction Implementation Packet

## Goal

Emumet の鍵関連の非公開 CI job (Key lifecycle) で、試験の生の出力が公開ログに出る2経路を塞ぐ。

## Why

この2経路は host backlog の記録と Emumet main の調査で確認された。範囲を限定し、試験サーバーのログ全文と `result.log` の末尾が公開されることを防ぐ。

## Scope

- `.github/workflows/key-lifecycle.yml` の Key conformance 5b step で、失敗時に `tail -n 40 "$private/t1/result.log" | cut -c1-600` によりログ末尾を公開する処理をやめる。既存の `failed_check` と集計の公開は残す。
- `server/tests/key_ops_multiprocess.rs` の HTTP 成功失敗時の assertion (140-158行付近) から `self.logs()` 全文を失敗メッセージに含める処理をやめ、固定の分類と HTTP status などに限る。

## Out of scope

- coverage、通常の check、DB job、PostgreSQL service logs、artifact (backlog の修正候補 3〜5)。
- E3 (`auth-renewal-kratos`, Emumet#144) の範囲。
- 試験の追加・削除・改名。

## Verification

`server/tests/key_ops_required.txt` の内容と required 試験件数が変わらないことを確認し、該当する Key lifecycle CI が成功することを確認する。差分を確認し `git diff --check` を実行する。

## Knowledge Maintenance (G461, optional)

- Intent placement: existing backlog item; no intent-tree change or new node.
- ADR candidate: none.
- Diagram candidate: none.
- Docs update: none.
- Closeout learning: record acceptance and CI result; no host intent writeback required.
- Guide reachability (G645): no role-facing surface is added.

## Coordination

The CI optimization lane measures Key lifecycle duration. Coordinate PR opening and merge timing with the lead.
