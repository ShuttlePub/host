# auth-mailer Implementation Packet (E4 認証メールの配信)

## Goal

フロー C の実装単位 E4 (R-E4)。Kratos の courier からコード付きメールを受ける内部専用の受け口と permit、outbox と送信 worker (再送・lease・fencing・開始期限)、`enqueue_auth_code`・`take_captured_code`、掃除、4 用途のテンプレート、公開送信の失敗の Email readiness への記録を Emumet に実装する。E3 (Kratos 側の切替) と A (BFF)・E6b はこの内部契約を使うだけにする。

## Why

実装順序は E4 → E3 → F2a。E3 が courier をこの受け口に向けるより前に、permit・outbox・送信の契約を固定して提供する必要がある。計画 (R-E4 改訂 2) と審査 (確定制約 E4-C1〜C17) は承認済みで、U1 (警告文のホスト名は専用設定 `AUTH_MAIL_SITE_HOST`) も決定済み。

## Scope

github-body.md の In Scope と Acceptance Criteria (E4-1〜E4-8) のとおり。計画の 4 つの段 (A: kernel・migration・driver、B: SMTP adapter、C: use case・テンプレート、D: server・配線・docs・CI) に沿う。

## Out of scope

`ory/**`、`openapi.json`、公開 API、依存、BFF、frontends の E2E、通知メール、UI、E6b の照合状態。E2E・CI のテスト用の値を隠す仕組み (ユーザー決定) は作らない。

## Verification

github-body.md の Verification のとおり (fmt・clippy -D warnings・4 crate の auth_mail 試験・起動順序の試験・回帰・差分の確認・`git diff --check`)。

## Knowledge Maintenance (G461, optional)

- Intent placement: `registration-readiness-gate` の延長。新しい node は不要。
- ADR candidate: none
- Diagram candidate: none
- Docs update: Emumet の `docs/auth-mail.md` (新設)、`docs/container-runtime.md`。
- Closeout learning: 内部契約の実装結果と E1 とのマージ順で直した箇所。`write_back_required: false`。

- Guide reachability (G645): `no_role_facing_surface: true`。
