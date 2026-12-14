---
facets: [vocabulary]
---

# shuttlepub-link — overview

## Goals

Profile ごとに「連携先 ShuttlePub サービス」を設定し、自分宛ての投稿の転送先を
決められるようにする。docs の StellarAccount イベント定義の後継にあたる
(2026-07-22 interview: 「メインサービスの保存」ではなく「アカウントごとの連携先
ShuttlePub サービスを設定してそこに自分宛ての投稿を流す」形)。

2026-08-24 の境界改訂(ADR 0002/0003 amended)により、リンクは単なる転送先設定ではなく、
**Profile への content provider 接続 + 署名 capability** として再定義された:

- リンクは **Profile 単位**(Account 単位ではない。ADR 0002 amended)
- リンク時に capability(`profile_id + link_id + scopes`)を発行する。
  最低 scope は `sign:post`(署名要求 = 投稿許可)。この capability が
  署名 API の認可根拠になる(operator 判断 2026-08-24)
  (→ 2026-11-29 の訂正を参照: capability の実体は OAuth の link 単位のトークンで、scope 名は D71 の許可名。認可の根拠は `profile_links` の状態)
- **1 Profile につき active な link は1つ**(operator 判断 2026-08-24)
  → **2026-11-18 に読み替え**: link を「ホーム」と「参加」に分け、参加の link は複数持てる。
  link ごとに信頼モードを選ぶ: ① 署名のみ (`sign:post`) / ② ① + 受信の転送 /
  ③ ② + Profile のコレクション配布。③ は同時に 1 つで、それがホーム。登録は本人が
  UI の認可確認画面で行う (ADR 0002 の 2026-11-18 追記、shuttlepub D31)
- **2026-11-18 (shuttlepub D40)**: link の説明は当面「Profile のアタッチ先」(Profile が
  どの ShuttlePub サーバーにアタッチしているか) で揃える。別のサーバーを閲覧しても
  link は変わらない。ShuttlePub のドメインが変わる場合は、新しいサーバーとして扱う
- `link-id` は Emumet 発行の opaque ID。再利用禁止・発行時に Profile に固定。
  object ID 名前空間(`/objects/<link-id>/...`)の接頭辞でもある

## Background

Stellar システムは凍結され、認可まわりは Ory で代替された(decisions/0001)。
StellarAccount イベント定義(host, client_id, access_token, refresh_token)は
コンセプトとしては有効だが、対象は Stellar ではなく ShuttlePub 本体サービス群になる。

## Scope

- Profile ↔ 連携先 ShuttlePub サービスの紐付け(登録・更新・削除)
- capability の発行・失効(unlink 時は即時失効)
  (→ 2026-11-29 の訂正を参照: unlink で止まるのは Delete・Undo の署名以外)
- relink(本体サービス切替)手順:
  1. 旧 capability を失効
  2. 旧 namespace を read-only 化(新規署名を拒否、既存 object のプロキシは継続)
  3. 新 link / 新 namespace / 新 capability を有効化
  4. inbox 転送先を新 link に切替
  5. Emumet 保持のフォロワーグラフを新 ShuttlePub へ API/export で提供
- post-relay の転送先解決・署名 API の認可に利用されること

## Related

- [requirements.md](requirements.md) / [open-questions.md](open-questions.md) / [packets.md](packets.md)
- [../post-relay/overview.md](../post-relay/overview.md) — 本設定の主たる利用者
- 決定記録: ../../decisions/0002-account-address-on-emumet-domain.md, 0003-delegated-signing.md
- docs: https://docs.shuttle.pub/docs/emumet/data-structure (StellarAccount イベント)

## 訂正 (2026-11-29): 署名 API の grill (session `signing-api`)

決定: [2026-11-29-emumet-signing-api.md](../../../shuttlepub/decisions/2026-11-29-emumet-signing-api.md) (D77-D91)。正: `intents/emumet/interviews/signing-api.json`。上の本文は 2026-11-29 より前の記録として残す。

- **capability の実体と scope** (Q6a、Q7、Q1。D81・D82): link の登録は OAuth の同意 (authorization code) で、トークンは link 単位の JWT (claim は `link_id`、Profile の actor URL、scope)。
  scope 名は D71 の許可名 (`emumet:sign` など) で、上の `sign:post` 表記はこれに読み替える。最初は `trust_mode=3` の束を付与する (許可の細かい区別と参加 link は後続)。
  署名 API は毎回 DB で link の状態を照合する (呼び出し元の origin と link の origin の一致、link が active、Profile と所有者が停止・BAN 中でない)。
- **link の作り方** (Q10、Q11。D83): link は同意フローでのみ作る。`POST /api/v1/profiles/{nanoid}/links` は削除し、`GET` (一覧) と `DELETE` (解除) は本人 API として残す。
  origin は client の `metadata.origin` から決め (運営者が Hydra の管理 API で client を登録する。最終形は Stellar が受付口と対応表を持つ)、同意画面で Profile を選ぶ。
  link の同意は remember=false。すでに active なホームを持つ Profile は、選択できないか、エラー。
  (→ 2026-12-15 の訂正を参照: [D102・D103・D104・D111](../../../shuttlepub/decisions/2026-12-15-emumet-link-consent-flow.md)。Profile の選び方と組織の権限は D102、許可の列と非公開の設定 (上の capability の項の「最初は `trust_mode=3` の束」もこれに読み替える) は D103、
  すでに active な link を持つ場合は同じ client の link を再利用して `mode` で扱う (D104)、確定は 1 回の DB コミット (D111)。「ホーム」の言い方は使わない。)
- **unlink・停止・無効化** (Q9、Q21。D82・D91): unlink で署名は止まる。ただし、link の解除後、および Profile や所有者の停止・BAN 中でも、Delete と Undo だけは署名する
  (対象は `/objects/{link_id}/…` 内の object)。BAN・停止は link を保留にするだけで、ID と世代は変えない (解除されれば署名も再開)。
  Account の Deactivated は link を無効にし、再有効化しても link は復活しない (再度の同意が要る)。Hydra の revoke は、その (subject, client) の最後の active link を解除したときだけ best-effort で行う。
- **D71 (8) との関係**: 「止めるのは署名と転送だけ」と「解除後に消した投稿は Delete は送らない (解除後は署名を使えないため)」のうち、後半の理由は D91 で変わった。
  解除後も Delete と Undo の署名は可能になった。送るかどうかを決めるのは ShuttlePub で、送信の義務は新設しない (D71 の該当箇所に注記を入れた)。「Tombstone を返すだけで Delete は送らない」は、もう一律の送信禁止ではない。
- **relink の手順** (上の Scope の 1〜5): この grill では扱っていない。未決のまま (手順 1 の「旧 capability を失効」は、上の unlink の挙動に合わせて直す必要がある。直し方は未決)。
  (→ 2026-12-15 に解決: [shuttlepub の D112](../../../shuttlepub/decisions/2026-12-15-emumet-link-management-flow.md)。再連携は各サービスから始める同意フロー ([D102〜](../../../shuttlepub/decisions/2026-12-15-emumet-link-consent-flow.md)) で行い、
  Emumet は相手の `connect_url` (なければトップ) を開くだけにする。解除と失効の意味は [D114](../../../shuttlepub/decisions/2026-12-15-emumet-link-management-flow.md) と D110 に従う。)
