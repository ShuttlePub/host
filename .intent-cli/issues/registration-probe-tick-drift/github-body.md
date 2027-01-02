## Goal

登録 gate の probe が、tick の数ミリ秒のずれで 1 回飛び、gate が `enforcement_lost_latch` で停止に固定される欠陥を直す。

## Why This Slice Exists Now

F2b（ShuttlePub/shuttlepub-frontends#76）の E2E で見つかった。製品の既定値（30 秒）で起こり、いったん固定されると、管理者が gate を開け直すまで誰も登録できない。ユーザー決定 question-8250916049769f75c11b568fdcacab62-0「(1) 別の単位で先に直す」により、単位 S 第 2 部とは別の小さな単位として先に直す。

## Current Observed State

観測（F2b の E2E。Emumet `2bb3795`、`REGISTRATION_ENFORCEMENT_PROBE_PERIOD_SECS` は既定の 30 秒）:

- probe が 60 秒おきになることがある。
- gate の監査で、03:14:07 に open、03:16:02 に `enforcement_lost_latch`。

コードから読めること（Emumet main `1fb0a2e`。該当ファイルは `2bb3795` から変わっていない）:

- `driver/src/database/postgres/registration_enforcement_probe.rs` の `begin_cycle` は、次回を「開始時刻＋周期」として `next_probe_at` に保存し、`next_probe_at <= 今` のときだけ実行する。
- `server/src/registration_guard/probe.rs` の worker は、同じ周期の tick で `begin_cycle` を呼ぶ。次の tick が前回の開始時刻からちょうど周期後よりわずかに早いと、その回は実行されず、次の機会はさらに 1 周期後になる。
- 証跡の期限は「開始時刻＋周期×2」なので、1 回飛ぶと、次の probe が証跡を書く前に期限が切れる。5 秒ごとの freshness がそれを見つけて latch する。

実装の前に、この原因をコードで確かめる。

## Accepted Baseline You May Assume

- `enforcement_lost_latch` は、probe が回復しても自動では解除されない。管理者が開け直す。この仕様は変えない。
- probe の周期は既定 30 秒、証跡の期限は周期の 2 倍（`docs/registration-enforcement.md`）。
- 試験の書き方は、既存の規則 `docs/testing-policy.md` に従う。

## Target Repo / Path / Part

Repository: `ShuttlePub/Emumet`

- Target paths: `driver/src/database/postgres/registration_enforcement_probe.rs`, `application/src/service/registration_enforcement_probe.rs`, `server/src/registration_guard/probe.rs`, これらの試験（必要な範囲だけ）

Target part: 登録 gate の probe の周期判定（`begin_cycle` と、それを呼ぶ worker の tick）。

## In Scope

- tick が少しずれても probe が飛ばないように、周期の判定を直す。
- tick のずれで latch しないことと、probe が本当に止まったときは latch することの試験。

## Out Of Scope

- 新しい設定、依存、仕組みの追加。CI の workflow の変更。
- 登録 gate の判定、latch の解除の条件、通知の変更。
- 単位 S 第 2 部。
- F2b（ShuttlePub/shuttlepub-frontends#76）の E2E の回避策を外すこと。回避策は、`REGISTRATION_ENFORCEMENT_PROBE_PERIOD_SECS=300` と、登録を使う spec を先に流す専用の phase。この修正がマージされた後に、F2b 側で外す。

## Standalone Child Issue Contract

登録 gate の probe を、既定の 30 秒で tick が少しずれても飛ばないように直す。ずれでは `enforcement_lost_latch` にならないことを、時間に頼らない試験で示す。本当に probe が止まり、証跡の期限を過ぎたときは、今までどおり latch することも試験で示す。範囲外の変更はしない。

## Acceptance Criteria

- 既定値（30 秒）で tick が少しずれても（例: worker の tick が `next_probe_at` の数ミリ秒前に来る）、probe が飛ばず、`enforcement_lost_latch` にならない。時間に頼らない試験（時計の注入など）で示す。
- 既存の安全側の挙動を残す。本当に probe が止まったとき（証跡の期限を過ぎたとき）は latch する。試験で示す。
- 範囲外の変更をしない。

## Verification

- 上の 2 つの試験と、既存の登録 gate・probe の試験を実行する。
- `git diff --check` を実行する。
- PR の CI がすべて成功することを確かめる。

## Related Links

- ユーザー決定: question-8250916049769f75c11b568fdcacab62-0「(1) 別の単位で先に直す」（lead 経由）。
- 欠陥を見つけた単位: F2b、[shuttlepub-frontends#76](https://github.com/ShuttlePub/shuttlepub-frontends/issues/76)。E2E の回避策の確認は question-7c31b1cfcc7e351781d4c608c32e068d-0。
- probe を入れた単位: E15d `registration-gate-enforcement`、[Emumet#81](https://github.com/ShuttlePub/Emumet/issues/81)。

## Knowledge Maintenance

- Intent placement: 既存の `intents/emumet/features/registration-readiness-gate/`。新しい node は作らない。
- ADR candidate: none.
- Diagram candidate: none.
- Docs update: none.
- Closeout writeback expected: no.

## Guide Reachability (G645)

No role-facing surface is added.

## Base Branch Policy

Policy: `direct-main`
Expected PR base branch: `main`

Open all child PRs against `main` directly.
