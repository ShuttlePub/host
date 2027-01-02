# registration-probe-tick-drift Implementation Packet

## Goal

登録 gate の probe が、tick の数ミリ秒のずれで 1 回飛び、gate が `enforcement_lost_latch` で停止に固定される欠陥を直す。

## Why

F2b（ShuttlePub/shuttlepub-frontends#76）の E2E で、製品の既定値（30 秒）のまま起こることが分かった。管理者が開け直すまで登録できない。ユーザー決定 question-8250916049769f75c11b568fdcacab62-0「(1) 別の単位で先に直す」により、単位 S 第 2 部とは別に先に直す。

## Scope

- `begin_cycle` と、それを呼ぶ worker の tick の周期判定を直し、tick が少しずれても probe が飛ばないようにする。
- 既定値（30 秒）で tick がずれても latch しないことを、時間に頼らない試験（時計の注入など）で示す。
- 本当に probe が止まり、証跡の期限を過ぎたときは latch することを試験で示す。

実装の前に、github-body.md の「コードから読めること」に書いた原因をコードで確かめる。

## Out of scope

- 新しい設定、依存、仕組みの追加。CI の workflow の変更。
- 登録 gate の判定、latch の解除の条件、通知の変更。
- 単位 S 第 2 部。
- F2b の E2E の回避策（`REGISTRATION_ENFORCEMENT_PROBE_PERIOD_SECS=300` と専用の phase）を外すこと。この修正のマージ後に F2b 側で行う。

## Verification

- 上の試験と、既存の登録 gate・probe の試験を実行する。
- `git diff --check` を実行する。
- PR の CI がすべて成功することを確かめる。

## Knowledge Maintenance (G461)

- Intent placement: 既存の `intents/emumet/features/registration-readiness-gate/`。新しい node は作らない。
- ADR candidate: none.
- Diagram candidate: none.
- Docs update: none.
- Closeout writeback: no.
- Guide reachability (G645): no role-facing surface is added.
