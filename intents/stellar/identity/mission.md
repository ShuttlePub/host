---
# Optional semantic facets (G529) — closed set, one line each:
#   vocabulary            — event/command vocabulary: what counts as a fact
#   invariant              — invariants and consistency boundaries
#   decider                — decider judgments: what a command decides
#   acceptance-property    — what must not break
# Uncomment and edit to annotate this node, e.g.:
# facets: [vocabulary]
---

# Mission

> Ask intent-cli for guidance before editing:
> `intent-cli guide intent-work setup --kind tree-layout --domain stellar --format markdown`

## Mission statement

クロスインスタンスログインが可能な、スタンドアロンの認証認可アプリケーション。
ShuttlePub サービス群の一部だが、Emumet も ShuttlePub も Stellar から見ればクライアントの
1 つとして扱う。Emumet が担っている認証・認可を引き受け、Emumet が ActivityPub 上の
Identity Plane に集中できるようにする。

2026-11-29 記録 ([../decisions/2026-11-29-initial-direction.md](../decisions/2026-11-29-initial-direction.md) の S1-S7)。

## Vision

- ある運営者の client (ShuttlePub やサードパーティー製アプリケーション) が、事前に個別の
  登録をしていない別の運営者の Stellar で認証された利用者を受け入れられる (S5)。
- Emumet の認証・認可を、そのまま Stellar へ移せる (S4)。

## Values / principles

- 認証・認可は Ory 製品 (Kratos / Hydra) の上に作り、認可サーバーを自前では作らない (S1)。
- 内部は nitinol を使った CQRS+ES にする (S1)。
- 特定のクライアントを特別扱いしない (S3)。
- 開発の初期は互換を保たず、壊す変更をしてよい (S7)。

## Glossary

- **クロスインスタンスログイン**: Vision の 1 点目を指す。Stellar 同士の連合ではなく、
  client が複数の Stellar を相手にすること (S5)。