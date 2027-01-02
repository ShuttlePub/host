# auth-settings-second-factor Implementation Packet

## Goal

フロー C 単位 S 第 2 部の E6a-2b（2 段目の側）を、確定計画（版 5 ＋ 版 7 の差分）と確定制約 S2-C* に従って実装する。認証アプリ（TOTP）の登録、リカバリーコードの作成と確定、一般ユーザーの 2 段目の削除の、事前判定・hook・経路を含む。

## Why

E6a-2a（unit `auth-settings-passkey-delete`、ShuttlePub/Emumet#168）で作る規則・初回登録の記録 R・保存後 hook の上に、2 段目の側を足す。frontends の F1-S の前提になる。起票の許可はユーザー回答 question-10ede69fbd64165030d112fb8f3aa0df-0（E6a-2a と同時に起票し、実装は S0b が合格してから始める）。

## Scope

S0b の合格と E6a-2a のマージの後に、`ShuttlePub/Emumet` の main に対する 1 つの PR で、E6a-2b を実装する。規則は E6a-2a と同じ純関数（計画 §3.2）に足し、事前判定と保存前 hook で共用する。下の SS-1b・4b・5b・6b・8・9b を満たし、既存の試験の期待を弱めない。認可の規則は試験に合わせて緩めない。frontends は含めない。

範囲・規則・受入条件・確定制約は、計画（版 5 ＋ 版 7 の差分）と、版 6 の審査 §6 の原文を写した github-body.md を正とする。

- 着手の条件: **E6a-2a がマージされるまで着手しない**（計画 §2）。S0b（S2-C12）は合格した。Emumet に push する前に lead へ連絡する。
- **注記（再発行の前提は S0b で確認済み。host `d4521fa`・`ad4b7ce`・`0a719f4`）**: リカバリーコードが登録済みの settings の flow には `lookup_secret_regenerate` の node がないが、reveal せずに regenerate を送ると Kratos v1.3.1 は受け付け、確定で新しい 12 個に入れ替わる。確定の前は前の世代のまま。確定すると session は aal2 になり、そのままでは `?aal=aal2` が 400 になるので、SS-6b (2) はコードでログインし直してから本人確認する。S0b で確かめたのは Kratos の動きで、確定の後の Emumet の判定は SS-4b・SS-6b で確かめる。

## Out of scope

- E6a-2a（unit `auth-settings-passkey-delete`）の範囲。文書の K9・K10 の修正も E6a-2a で行う。
- S0b の追加の確認と記録（host の evidence）。
- frontends の F1-S・F3a（計画 §3.6・§3.7）。
- 計画 §1.2 の項目。

## Verification

- SS-1b・SS-4b・SS-5b・SS-6b・SS-8・SS-9b を、github-body.md の入力と観測する結果のとおりに確かめる。
- 計画 §6.3 の実測（追加した E2E の所要、push から全 check の完了まで）と、繰り返しの回数を PR 本文に書く。
- `git diff --check` を実行する。

## Knowledge Maintenance (G461)

- Intent placement: `intents/shuttlepub/decisions/2026-12-19-emumet-key-admin-auth-flow.md`; no new intent node.
- ADR candidate: none.
- Diagram candidate: none.
- Docs update: required（Emumet の PR に含める）; exactly the files listed in packet.yaml.
- Closeout learning: 検証結果と計画との差分を記録する。別の writeback は不要。
- Guide reachability (G645): no role-facing surface is added (`no_role_facing_surface: true`).
