# auth-renewal-kratos Review Context (E3 認証方式の切替)

Review that this slice moves operation toward the documented intent without widening scope. 規則の正本は、親が添付する計画 (R-E3 改訂 7) と確定制約 E3-C1〜C16 (C6 は欠番)、R0-01〜R0-26。github-body.md の Confirmed Constraints は要点で、食い違えば添付の確定制約が正。

Flag findings if the implementation:

- widens scope beyond the issue contract (E4 のコード、BFF・frontends、UI・上限の数値、hydra・keto の設定に触れる);
- 製品の設定に password・recovery・verification の経路が残る、または Kratos public を外部へ直接公開する;
- 意図しない latch を消して試験を合格にする、製品の周期・期限・上限を試験のために変える;
- runner が 0 件・欠落・余り・重複・ignored・矛盾する集計・異常終了を成功にする、部分実行を全件の証拠にする;
- 製品の既存の漏えい試験 (log_leak、case30) の対象を減らす。試験用の値を隠す仕組みを足すことは求めない。足してもいけない;
- 本物の長期の資格情報を E2E や成果物に使う;
- E1 の key-lifecycle.yml の job を壊す、または E1 で増えた E2E の扱いを lane の確認なしに決める;
- skips required contract sections.

## AC ↔ 合格を示す証跡

| AC | 合格を示す証跡 |
|---|---|
| E3-0・1 | 起動と flow 作成の記録 (RESULTS.md の X1〜X3)、render の tools 試験 |
| E3-2a〜2c | T1〜T4、hook の単体、log_leak、`within`・`intact` を通した判定 |
| E3-3 | T1、probe_worker_tests、application の probe の試験 |
| E3-4・5・8 | 実 Kratos の拒否、404 と `to_regclass`、openapi の差分、check_no_kratos_password.py |
| E3-6・10 | runner の要約行、test_suite_runner.py、postgres の container ID と identity 数 |
| E3-7 | support の差分、mail_code の単体 |
| E3-9 | 文書の差分 |
| E3-11 | stack_check.py、case30、CI の AP の記録 |

## Facet context

<!-- BEGIN GENERATED FACET CONTEXT (G530) -->
### vocabulary
- (none overlapping this packet's intent_references)
### invariant
- (none overlapping this packet's intent_references)
### decider
- (none overlapping this packet's intent_references)
### acceptance-property
- (none overlapping this packet's intent_references)
<!-- END GENERATED FACET CONTEXT (G530) -->

## Knowledge Writeback Expectation (G461)

`closeout_learning.write_back_required` は `false`。実装結果と実測値は PR 本文と Emumet の RESULTS.md に残っていればよい。
