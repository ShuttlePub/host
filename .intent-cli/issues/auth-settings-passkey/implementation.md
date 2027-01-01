# auth-settings-passkey Implementation Packet

## Goal

フローC単位S 第1部 E6a-1（F2bの前提）を、承認済みの計画 v4 と確定制約 S1-C1〜C12 に従って実装する。E5 の Assurance を使った passkey 追加の事前判定と保存前hook、passkey名の保存・一覧、`IdentityAdminJudge`、計画で指定されたD15/renderer/文書を含む。F2b のBFF・SPA実装は含めない。

## Why

S0a の隔離Kratos probeで、設定のpasskey hookが追加・削除の前に呼ばれ、拒否応答で保存されないこと、製品案のjsonnetでsession identityが一致すること、およびKratos credential idとrawIdの対応を確認済みである。E6a-1はF2b設定passkeyの事前判定・名前保存の前提になる。

## Scope

- 計画 v4 §1.1 の範囲、SP-1〜SP-7、F2b契約 §3、および issue body に転記した S1-C1〜C12。
- E6a-1の製品コード、計画指定のrenderer/D15/post-relay設定・試験、OpenAPI、文書。
- 着手条件はS0-1P・S0-1Jの合格（各8/8）とS0-5のID対応確認。合格記録は host evidence `intents/emumet/evidence/2027-01-01-settings-probe/`、commit `aecd3f7`。
- D15構成、`e2e/post-relay/kratos.web.yml`、F2b PRの§6.3はS-L5回答まで変更しない。製品コードはこの判断で停止しないが、計画§1.3どおりE6a-1 PRは回答後でないと完了しない。

## Out of scope

issue body「第2部に送るもの」に列挙した項目だけを第2部へ送る。第2部の設計・新要件は追加しない。特にBFF・SPA/F2bの実装、削除経路、TOTP/lookup、凍結、E5のport・`admin_entry`変更はこのunitに含めない。

## Verification

SP-1〜SP-7を計画記載の手段で検証する（SP-5/6/7のS-L5待ちを含む）。E5のEA-*を変更せず回帰させ、OpenAPI差分とfixture移行で既存の成功・拒否期待を弱めない。最終的に対象repoでの実行結果と `git diff --check` を記録する。

## Knowledge Maintenance (G461, optional)

Captured while the design context is fresh:

- Intent placement: `intents/shuttlepub/decisions/2026-12-19-emumet-key-admin-auth-flow.md`; no new intent node.
- ADR candidate: none; decisions are already recorded in the referenced intent.
- Diagram candidate: none.
- Docs update: required, exactly the four files listed in packet.yaml.
- Closeout learning: record validation and plan deltas; no separate writeback required.

- Guide reachability (G645): for every role-facing surface, name the guide surface, routing role,
  and target surface; if none is added, explicitly set `no_role_facing_surface: true`. A blank
  declaration is not a decision. This backend unit adds no role-facing surface (`no_role_facing_surface: true`).

`improve` (G456 / G460) is the later safety net; packet-time maintenance is the normal path.
