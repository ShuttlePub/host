---
facets: [invariant, vocabulary]
---

# key-management — overview

## Goals

Emumet が預かる署名鍵 (Profile 鍵と instance 鍵) を、配送への影響を抑えて更新・失効・復旧できるようにする。

この文書は要約。決定の正本は [D92〜D101](../../../shuttlepub/decisions/2026-11-29-emumet-key-lifecycle.md) と
[フロー C の D122〜D149](../../../shuttlepub/decisions/2026-12-19-emumet-key-admin-auth-flow.md) で、食い違うときは後者が優先する。

## 鍵の状態

鍵は所有者 (Profile または instance) ごとに持つ。keyId は `{actor}#key-{opaque}` で、再利用しない。

| 状態 | 署名 | 公開 |
|---|---|---|
| prepared (準備済み) | しない | しない |
| published (事前公開) | しない | する |
| active | する | する |
| retired | しない | する |
| revoked | しない | しない |

- active は、所有者と署名方式ごとに 1 本まで。
- 秘密鍵の暗号文は、retired か revoked になるときに消す。鍵の行は消さない。

## ローテーション

| 種類 | 進み方 | 旧鍵 |
|---|---|---|
| 通常 | Profile 鍵: 署名を止め、旧鍵で署名した知らせを配ってから切り替える (待つ上限 30 分、余裕 2 分)。instance 鍵: 新しい鍵を事前公開し (既定 15 分)、署名を止めずに切り替える | retired になり、約 1 日後に revoked |
| 即時 (すぐ失効) | 待たずに切り替え、未着の知らせは切替後も配り続ける | すぐ revoked |
| 一括 | 全 Profile を 50 件ずつ順に処理し、instance は並行する。通常と即時のどちらでも行える | 選んだ方と同じ |

即時は、Mastodon への配送がしばらく 401 になることがある。急がない失効には通常を使う。

## 再暗号化と復旧

- **再暗号化**: マスターパスワードを替えるとき、鍵の暗号文を新しいパスワードで書き直す。鍵と keyId は変わらない。中断しても再開できる。
- **紛失の宣言**: パスワードを失ったときに行う。失ったパスワードでしか開けない鍵だけを、作り直しの対象にする。
- **作り直し**: 復号できない鍵を、運用者の操作で新しい鍵に替える。自動では行わない。旧鍵で署名できないので相手に知らせを送れず、相手側の回復は保証しない。
- **自己修復**: active な鍵がない Profile にだけ、自動で鍵を作る。復号できない鍵には行わない。

## 縮退

使える active の鍵が 1 本もないプロセスは、起動を続けたまま縮退する。署名・配送・自己修復を止め、復旧の操作は受け付ける。使える鍵ができれば元に戻る。

## 範囲と状態

| 単位 | 内容 | 状態 |
|---|---|---|
| E1 `key-lifecycle-k2` | 上の内部処理、署名経路、監査と通知の記録、運用手順書 | 完了 (Emumet PR #141) |
| E2 `key-lifecycle-k2-admin-api` | 管理 API、確認 token、通知の送信 | 未着手 |
| E7a | 緊急用 CLI | 未着手 |
| F5 | 運営画面 (emumet-web の鍵管理) | 未着手 |

## Links

- 署名経路と cache: [ADR 0003](../../decisions/0003-delegated-signing.md)
- instance 鍵の外側署名の契約: [emumet-post-relay](../../../shuttlepub/contracts/emumet-post-relay/README.md)
- 計測と連合 E2E の結果: [evidence](../../evidence/2026-12-25-key-lifecycle-k2.md)
- 残課題と次の単位: [backlog](../../packets/backlog.md)
- 操作の手順: Emumet の `docs/key-operations-runbook.md`、`docs/instance-identity.md`
