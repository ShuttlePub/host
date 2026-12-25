# auth-mailer Review Context (E4 認証メールの配信)

Review that this slice moves operation toward the documented intent without widening scope. 規則の正本は、親が添付する計画 (R-E4 改訂 2) の確定制約 E4-C1〜C17 と R0-01〜R0-26。github-body.md の Confirmed Constraints は要点で、食い違えば添付の確定制約が正。

Flag findings if the implementation:

- widens scope beyond the issue contract (`ory/**`・公開 API・`openapi.json`・依存・UI・E6b の照合状態に触れる);
- 警告文のホスト名を `AUTH_MAIL_SITE_HOST` 以外 (`PUBLIC_BASE_URL`・`request_url` など) から取る、または未設定でもメールを送る;
- 製品のログ・DB に、コード・permit_id・宛先・secret などを残す (E2E・CI のテスト用の値を隠す仕組みを足すことは求めない。足してもいけない);
- 既存の `send_code`・`probe_connection`・`classify_smtp_failure` の結果を変える;
- E1 と重なるファイルで、起動順序の試験を弱める;
- skips required contract sections.

## AC ↔ 合格を示す証跡

| AC | 合格を示す証跡 |
|---|---|
| E4-1 | テンプレートの snapshot、設定の異常系、`docs/auth-mail.md` の C-52 照合表 |
| E4-2 | listener の境界、5 秒の実試験 (TCP proxy・deferred trigger・pool 枯渇・宛先 lock 待ち)、DATA 1 回 |
| E4-3 | 用途の導出、`enqueue_auth_code` の ttl と 6 桁 |
| E4-4 | 純粋関数・DB・HTTP の判定、`retry_at` の小数秒、`enqueue_auth_code` の transaction |
| E4-5 | 到着の b〜h、反例、掃除、captured、SMTP 分類、lease・fencing・開始期限 |
| E4-6 | LogCapture の経路試験 |
| E4-7 | readiness の表 (記録する・しない) |
| E4-8 | 差分の確認、起動順序の試験、migration の試験、既存の回帰 |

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

`closeout_learning.write_back_required` は `false`。内部契約の実装結果は PR 本文と `docs/auth-mail.md` に残っていればよい。
