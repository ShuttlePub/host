# registration-probe-tick-drift Review Context

登録 gate の probe が、既定の 30 秒で tick が少しずれても飛ばず、`enforcement_lost_latch` に固定されないことを確かめる。本当に probe が止まったときに latch する安全側の挙動が残っていることも確かめる。

Flag findings if the implementation:

- tick が `next_probe_at` の数ミリ秒前に来ると、probe がまだ飛ぶ;
- 証跡の期限を過ぎても latch しない、または probe が回復しただけで latch が解除される;
- 2 つの挙動を示す試験がない、または試験が固定時間の待ちに頼っている（`docs/testing-policy.md`）;
- 新しい設定・依存・仕組みを足す、または CI の workflow を変える;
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