# auth-renewal-frontend-admin-gate Implementation Packet

## Goal

フローC単位AのF1-Aとして、shuttlepub-frontends の `apps/emumet-web` に、`/admin` の入場の判定 (SSR・SPA) と、本人確認 C-42〜C-45 の部品と BFF を実装する。

## Why

F2b がマージ済みで、単位Aの依存順では F1 が次の段。F1 は F1-A と F1-S の2つの PR に分ける (S2-L2)。

## Scope

契約の全文は `github-body.md` にある (API、cookie、送信と提出、SPA の遷移表、/admin の入場、画面、境界、受入、確定制約)。計画の節との対応は次のとおり。

| 内容 | 出典 |
|---|---|
| 手続きの cookie、送信、提出、2段目 | 版6 §2.1〜2.3 |
| BFF の API | 版6 §2.7 |
| 本人確認 | 版6 §2.9 |
| SPA の画面と帯 | 版6 §2.10 (唯一の遷移表) |
| passkey と UV | 版6 §2.11 |
| /admin の入場 | 版6 §2.12、版2 §2.9 |
| 受入 | 版6 §6.4、版2 §6.4 (GA-6・7)・§6.5 (実 TOTP) |
| F1-S との境界 | 版8 §1・§2・§5.3・§11.3 |

## 段の順序 (版6 §4)

G-0〜G-4: 入場 (SSR・SPA)、本人確認 (版6 §2.9、§2.10 の本人確認・E の行)。

## Out of Scope

F1-S (C-40 の操作、C-46・C-47・C-75・C-76、C-55→C-76、`bff/auth-settings.ts`、emumet-revision の更新)、F3a、Emumet の変更。GA-3 は F1-S へ移す。

## Stop conditions

- 実 TOTP を行えない場合、この unit は完了にしない。実行審査の拒否は迂回せず、手順書を用意する (D145)。
- メールの間隔を外す試験の許可の一覧を広げる必要が出た場合は、親に確認する (S2-C10)。
- 計画にない画面・状態・保証が必要になった場合は、追加せず親に報告する。

## Verification

`github-body.md` の Verification と Acceptance Criteria に従う。
