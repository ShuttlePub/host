# auth-settings-passkey-delete Implementation Packet

## Goal

フロー C 単位 S 第 2 部の E6a-2a（passkey の側）を、確定計画 版 5 と確定制約 S2-C* に従って実装する。admin の初回の passkey の登録（C-40）と最後の passkey の削除、初回登録の記録 R と保存後 hook、E5 の入場の順序、凍結の表と読み取り、文書の修正を含む。

## Why

E6a-1（Emumet#159、PR #160、squash `2bb3795`）で、passkey の追加の事前判定・名前・保存前 hook ができた。第 2 部の詳細計画は、版 4 の条件付き承認の 2 条件を反映した版 5 で確定した。E6a-2a は 2 段目の側（E6a-2b）と frontends（F1-S・F3a）の前提になる。起票の許可はユーザー回答 question-10ede69fbd64165030d112fb8f3aa0df-0。

## Scope

`ShuttlePub/Emumet` の main に対する 1 つの PR で、E6a-2a を実装する。規則は計画 §3.2 の純関数に置き、事前判定と保存前 hook で共用する。下の SS-1a・2a・3・4a・5a・6a・9a を満たし、既存の試験の期待を弱めない。2 段目の側（`totp_add`・`recovery_codes`・2 段目の削除、totp・lookup_secret の hook）と frontends は含めない。

範囲・規則・受入条件・確定制約は、計画 版 5 と審査 §6 の原文を写した github-body.md を正とする。

- 着手の条件: 計画の承認（満たしている）。S0b を待たない。Emumet に push する前に lead へ連絡する。

## Out of scope

- E6a-2b（unit `auth-settings-second-factor`）の範囲: `totp_add`・`recovery_codes`・2 段目の削除、totp・lookup_secret の保存前 hook、totp の保存後 hook、一覧の TOTP の登録日。
- frontends の F1-S・F3a（計画 §3.6・§3.7）。
- 凍結の表への書き込み（E6b）。
- 計画 §1.2 の項目。

## Verification

- SS-1a・SS-2a・SS-3・SS-4a・SS-5a・SS-6a・SS-9a を、github-body.md の入力と観測する結果のとおりに確かめる。
- 計画 §6.3 の実測（追加した E2E の所要、push から全 check の完了まで）と、繰り返しの回数を PR 本文に書く。
- `git diff --check` を実行する。

## Knowledge Maintenance (G461)

- Intent placement: `intents/shuttlepub/decisions/2026-12-19-emumet-key-admin-auth-flow.md`; no new intent node.
- ADR candidate: none.
- Diagram candidate: none.
- Docs update: required（Emumet の PR に含める）; exactly the files listed in packet.yaml.
- Closeout learning: 検証結果と計画との差分を記録する。別の writeback は不要。
- Guide reachability (G645): no role-facing surface is added (`no_role_facing_surface: true`).
