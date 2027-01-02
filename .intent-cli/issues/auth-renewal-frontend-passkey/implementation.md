# auth-renewal-frontend-passkey Implementation Packet

## Goal

フローC単位AのF2bとして、shuttlepub-frontends の `apps/emumet-web` に passkey のログインと登録、BFF の UP・UV 検査、C-55 の帯、新規登録 C-60〜C-66、登録済みアドレスの BFF 側の分岐 (案C)、E6a を呼ぶ設定の passkey の追加を実装する。

## Why

E5・F2a・`strong_satisfied` の削除・E6a-1 がマージ済みで、単位Aの依存順では F2b が次の段。

## Scope

契約の全文は `github-body.md` にある (cookie、API、送信と提出、passkey と UV、設定の passkey の順序、SPA の遷移表、REG-DUP、E2E の構成、受入、確定制約)。計画の節との対応は次のとおり。

| 内容 | 出典 |
|---|---|
| 手続きの cookie、送信、提出 | 版6 §2.1〜2.3 |
| BFF の API、遷移、旧 session | 版6 §2.7・§2.8 |
| SPA の画面と帯 | 版6 §2.10 (唯一の遷移表) |
| passkey と UV、AU-4 の観測 | 版6 §2.11、版2 §2.8 |
| 登録済みアドレス | 版6 §2.13 |
| 設定の passkey | E6a-1 版4 §3、`docs/auth-settings.md` |
| E2E と CI の構成 | E6a-1 版4 §6.3、版6 §9.2 |

## 段の順序 (版6 §4)

1. B-0: X-A7・X-A8・X-A9・X-A13 と、AU-4 の観測用構成の listener (FB-7 に自己試験を足す)。
2. B-1〜B-5: passkey と UV、登録と OAuth、REG-DUP、2.10 の登録・passkey の行、設定の passkey の追加、E2E。

E6a-1 はマージ済みなので、設定の passkey の着手条件 (S-L8) は満たしている。

## Out of Scope

F1、単位S第2部、Emumet の変更、recovery、外部アカウント、SC-6、旧 FB-8 の機構。

## Stop conditions

- X-A7 で BFF の csrf を持ち回れない場合は lane へ。
- X-A13 が成り立たない場合は lead へ (AU-4 の観測方法を決め直す)。
- AU-3 の real-totp を行えない場合、この unit は完了にしない。実行審査の拒否は迂回せず、手順書を用意する (D145)。
- 計画にない画面・状態・保証が必要になった場合は、追加せず親に報告する。

## Verification

`github-body.md` の Verification と Acceptance Criteria に従う。
