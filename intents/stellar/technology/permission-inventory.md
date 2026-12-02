# 権限の棚卸し (Emumet・ShuttlePub)

2026-11-30 に、Emumet と ShuttlePub のコードと host の決定から拾った一覧。認可方式を決めるための材料で、
設計ではない。決定は [../decisions/2026-12-02-authorization-model.md](../decisions/2026-12-02-authorization-model.md) (S8-S14)。

- 権限の名前は `<service>:<feature-name>` (S9)。host の決定に既にあるのは `emumet:sign` と
  `emumet:receive.inbox` だけで、ほかは棚卸しで付けた仮の名前。
- 「今の判定」は調査時点のコードの事実 (Emumet は HEAD `439f747`、ShuttlePub は `dev`)。
- ShuttlePub は目に見える PoC を優先しており、認証・認可を省いて実装している。ShuttlePub の行は、
  契約 (`/api/v1` の OpenAPI) から読み取れる将来の要件。

## 前提

- OAuth の scope は、今どこでも検査されていない。Emumet は JWT の `iss`・`aud`・`exp` だけを見る。
  ShuttlePub には利用者向けの認証がなく、`/api/v1` の 15 ルートはすべて 501 を返すスタブ。
- Emumet の判定は Keto と DB が混在している。Account の閲覧・編集・無効化と運営の権限は Keto、
  Profile・link・組織は DB。
- 署名 API は現在 410 (廃止状態)。shuttlepub D81-D91 は決定済みで未実装。

## Emumet: 利用者が自分のものを操作する

「所有者」は、個人なら本人の Account、組織なら組織の Active なメンバー。

| 権限 | 対象 | 今の判定 |
|---|---|---|
| `emumet:account.create` | — | ログインのみ |
| `emumet:account.read` | Account | Keto: owners / editors / signers |
| `emumet:account.write` | Account | Keto: owners / editors。Account が Active |
| `emumet:account.deactivate` | Account | Keto: owners |
| `emumet:account.reactivate` | Account | 過去に紐づいていた本人 (DB) |
| `emumet:media.upload` | — | ログインのみ |
| `emumet:profile.read` | Profile | 所有者 |
| `emumet:profile.create` | 組織 | 組織のメンバー |
| `emumet:profile.username` | Profile | 所有者。Account が Active |
| `emumet:profile.transfer` | Profile、組織 | 所有者かつ移管先のメンバー。承認・拒否は移管先の Owner / Admin |
| `emumet:follow.read` | Profile | 所有者 |
| `emumet:follow.write` | Profile | 所有者。開始は Account が Active |
| `emumet:block.read` / `emumet:block.write` | Profile | 所有者 |
| `emumet:mute.read` / `emumet:mute.write` | Profile | 所有者 |
| `emumet:domain-control.read` / `emumet:domain-control.write` | Profile | 所有者 |
| `emumet:link.read` | Profile | 所有者 |
| `emumet:link.write` | Profile | 所有者。登録は Account が Active、origin が許可リストにある、同時に 1 つ |
| `emumet:report.create` | — | Account を 1 つ以上持つ |
| `emumet:me.read` | — | ログインのみ |

## Emumet: 組織

| 権限 | 今の判定 |
|---|---|
| `emumet:organization.create` | 個人の Account を持つ |
| `emumet:organization.read` | Active なメンバー |
| `emumet:organization.invite` | Owner / Admin |
| `emumet:organization.member.remove` | Owner / Admin、または本人の退会 |
| `emumet:organization.member.role` | Owner |

## Emumet: client が利用者の代理で行う (決定済み・未実装)

| 権限 | 対象 | 条件 |
|---|---|---|
| `emumet:sign` | Profile | link が active、Profile と所有者が停止・BAN 中でない、Activity の種類、ドメインブロック。Delete と Undo は解除後・停止中も可 (shuttlepub D91) |
| `emumet:receive.inbox` | Profile | link が active、停止・BAN 中でない |
| `emumet:collection` | Profile | `emumet:sign` が前提。Profile ごとに 1 つの client だけ |

## Emumet: 運営

| 権限 | 今の判定 |
|---|---|
| `emumet:admin.moderate` (警告、停止、BAN) | Keto: moderator / admin |
| `emumet:admin.report` (通報の一覧と処理) | Keto: moderator / admin |
| `emumet:admin.role` (役割の付与・剥奪) | Keto: admin |
| `emumet:admin.registration` (登録ゲート、webhook、保護設定) | Keto: admin |

## ShuttlePub (契約にあるが未実装)

対象はすべて Profile。契約上の要件は「この Profile として操作できる」。

| 権限 | 追加の条件 |
|---|---|
| `shuttlepub:timeline.read` | — |
| `shuttlepub:notification.read` | — |
| `shuttlepub:note.read` | 閲覧権 (公開範囲) |
| `shuttlepub:note.search` | — |
| `shuttlepub:note.reveal` | 閲覧権 |
| `shuttlepub:note.create` | 契約には未追加 (shuttlepub D34 で追加予定) |
| `shuttlepub:note.reply` / `shuttlepub:note.quote` / `shuttlepub:note.repost` / `shuttlepub:note.like` | ドメインブロック |
| `shuttlepub:reaction.read` / `shuttlepub:reaction.write` | 書き込みはドメインブロック |
| `shuttlepub:quick-reaction.read` / `shuttlepub:quick-reaction.write` | — |

## 利用者の token を使わないもの

| 機能 | 今の認証 |
|---|---|
| Emumet → ShuttlePub の転送 | Emumet のサーバー鍵での HTTP 署名 (shuttlepub D51) |
| 外部サーバー → inbox | 相手の actor の鍵での HTTP 署名 |
| Kratos → 登録フック | 接続元 IP の許可リストと共有シークレット |
| 運用 CLI | DB に接続できること (操作者の認証なし) |

## 見えたこと

- 対象は Instance、Account、組織、Profile の 4 つ。ShuttlePub 側にコミュニティと投稿が加わる見込み。
- 主体には包含がある: 利用者 → (組織のメンバー) → Account → Profile の所有 → client への許可。
- 権限にも包含がある (S10)。ShuttlePub の書き込み系 (`note.create`・`note.reply`・`note.quote`・
  `note.repost`・`note.like`・`reaction.write`) は `emumet:sign` を含む。`timeline.read` と
  `notification.read` の中身は `emumet:receive.inbox` で届いたもの。
- 条件は、所有 Account の状態 (停止・BAN・無効化)、link の状態、数の上限、Activity の種類による例外、
  ドメインブロック。後ろの 2 つは要求の中身を見る判定で、リソースを持つ側でしか行えない。
- 所有者だけが使う権限と、client に渡せる権限が混ざっている。

## 移行時に扱いが要る現状 (事実の記録。是正の指示ではない)

- `/oauth2/consent` に認証がなく、同意の要求 ID を知っていれば承認できる。
- `skip_consent` の client には、要求した scope がそのまま付与される。
- 組織の文脈では役割を見ておらず、Member でも Account の編集や Profile の操作ができる。
- 停止・BAN の確認が付いている操作は一部だけ。
- 最初の admin を作る手段がコードにない。
- ShuttlePub には、コミュニティの管理者やモデレーターの概念がまだない。
- サードパーティー製アプリケーションに許したい機能は、コードにも決定にも材料がない。
