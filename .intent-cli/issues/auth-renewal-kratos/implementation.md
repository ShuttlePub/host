# auth-renewal-kratos Implementation Packet (E3 認証方式の切替)

## Goal

フロー C の実装単位 E3 (R-E3)。Emumet の認証を Kratos のメールのコードと passkey へ一括で切り替える。製品の Kratos 設定と render 契約、E4 の受け口へ向ける courier.jsonnet、登録の hook v2、canary のコード経路、旧 email-challenges の削除、試験の stack の移行、suite ごとの実行確認と結果の集計、配備要件の文書を含む。

## Why

実装順序は E4 → E3 → F2a。E4 (4f7f138) と E1 (83bb478) がマージ済みで着手できる。F2a と単位 A はこの切替が前提。計画 (R-E3 改訂 7) と審査 (確定制約 E3-C1〜C16) は承認済み。

## Scope

github-body.md の In Scope と Acceptance Criteria (E3-0〜E3-11) のとおり。PR は 1 本で、commit は段 S0〜S5 に分ける。

## Out of scope

E4 のコード (可視性を除く)、E5・E6a・E6b・BFF・frontends、UI と上限の数値、hydra・keto の設定、CI の短縮 (別の lane)、試験用の値を隠す仕組み、registration-guard の再実行。

## 着手時の注意

- 計画の基準は `8a3e4dd`。行番号と件数は開始時の main で取り直す。
- E1 が足した E2E (AP の key rotation、post-relay の非公開実行の case) は計画の期待集合にない。runner の置き換えの前に扱いを lane に確認する。
- workflow を変える段に入る前に lane (親) へ知らせる (CI 最適化 lane との順序を lead が調整する)。
- E4 の接点の照合で食い違いがあれば lane に戻す。

## Verification

github-body.md の Verification のとおり (fmt・clippy -D warnings・workspace の試験・tools の試験・openapi の差分・CI の各 job・`git diff --check`)。

## Knowledge Maintenance (G461, optional)

- Intent placement: `registration-readiness-gate` の延長。新しい node は不要。
- ADR candidate: none
- Diagram candidate: none
- Docs update: github-body.md の 9 の文書。
- Closeout learning: F2a・A が参照する接点の実装結果と実測値。`write_back_required: false`。

- Guide reachability (G645): `no_role_facing_surface: true`。
