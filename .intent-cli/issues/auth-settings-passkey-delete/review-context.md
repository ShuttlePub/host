# auth-settings-passkey-delete Review Context

フロー C 単位 S 第 2 部の E6a-2a（passkey の側）が、github-body.md に写した計画 版 5 の範囲・受入条件（SS-1a・2a・3・4a・5a・6a・9a）と、確定制約 S2-C* を満たすことを確かめる。

Flag findings if the implementation:

- SS-* のどれかを、実行した試験の名前と結果で示していない;
- 操作の許可を、計画 §3.2 の純関数の外で決めている、または事前判定と保存前 hook で別の関数を使っている;
- 既存の試験の期待を、計画 §5.1 の移行の表のほかで弱めている;
- E6a-2b・frontends・E6b の範囲、または CI の workflow を変えている;
- PR 本文に、計画 §6.3 の実測（追加した E2E の所要、push から全 check の完了まで）がない;
- widens scope beyond the issue contract;
- launches AI providers from `intent-cli`;
- mutates GitHub or parent state when the issue is read-only;
- skips required contract sections.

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

If the packet's `closeout_learning.write_back_required` is `true`, confirm the
expected intent-tree / ADR / diagram / docs writeback landed in this PR or was
captured as a follow-up packet. If the packet declined all knowledge maintenance,
that is acceptable — note it rather than blocking.