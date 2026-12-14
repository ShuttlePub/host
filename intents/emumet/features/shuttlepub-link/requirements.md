# shuttlepub-link — requirements

> See [overview.md](overview.md) for goals. 責務境界の根拠は ADR 0002/0003 (2026-08-24 amended)。

## Functional requirements

- Profile ごとに連携先 ShuttlePub サービス(host 等)を登録・更新・削除できる
- リンク作成時に capability(`profile_id + link_id + scopes`)を発行する
  - 最低 scope: `sign:post`(署名要求 = 投稿許可)
  - (→ 2026-11-29 の訂正を参照: 作成は同意フロー (OAuth) のみ。scope 名は D71 の許可名)
  - scope は段階的に拡張(`sign:follow` 等)。Activity type の許可拡大と連動
- `link-id` は Emumet 発行の opaque ID。再利用禁止・発行時に Profile に固定
  (object ID 名前空間 `/objects/<link-id>/...` の接頭辞として使用)
- 1 Profile につき active な link は1つ(operator 判断 2026-08-24)
- unlink 時の挙動:
  - capability は即時失効(以後の署名要求を拒否)
    (→ 2026-11-29 の訂正を参照: Delete・Undo の署名は、解除後も続けて受け付ける (D91))
  - 旧 namespace は read-only(既存 object のプロキシ配布は継続。遮断条件は
    post-relay の open question)
- relink(本体サービス切替):
  1. 旧 capability 失効 2. 旧 namespace read-only 化 3. 新 link/namespace 有効化
  4. inbox 転送切替 5. フォロワーグラフを新 ShuttlePub へ提供
- フォロワーグラフ(followers/following、Emumet が永続保持)の新 ShuttlePub 向け
  bootstrap/read API または export
- 連携先との認証に必要なクレデンシャル管理(docs の access_token/refresh_token 相当。
  ただし実際の方式は ShuttlePub 本体側の設計次第)
- post-relay が転送先・署名認可を解決するための参照インターフェース
- 永続化方式: 既存の CQRS/ES 方針に従う(Event Sourced entity 候補)

## 訂正 (2026-11-29): 署名 API の grill (session `signing-api`)

決定: [2026-11-29-emumet-signing-api.md](../../../shuttlepub/decisions/2026-11-29-emumet-signing-api.md) (D77-D91)。正: `intents/emumet/interviews/signing-api.json`。

- link は**同意フロー (authorization code) でのみ作る**。`POST /api/v1/profiles/{nanoid}/links` を削除し、`GET` と `DELETE` は残す (Q11。D83)。
  承認時に、同じ transaction で link を作り、claim (`link_id`、Profile の actor URL、scope) を付ける。link の origin は、client の `metadata.origin` から決める (要求や画面の入力からは受け取らない)。
- 同意画面で Profile を選ぶ (個人・組織の切り替えは、現行 API と同じ所有とロールの判定を使う)。link の同意は remember=false。
  すでに active なホームを持つ Profile は、選択できないか、エラー。最初は `trust_mode=3` の束を付与する。
- E2E は、Hydra 上のテスト client (運営者登録と同じ方式) に書き換える。FE (emumet-web) の Profile 選択の作業は、実装単位を分けるとき含める。
- 署名 API の認可は、`profile_links` の状態の毎回の DB 照合 (Q1・Q7。D81・D82)。照合は、projection と差分で行い、全件の再構成を通さない (Q16b。D87)。
- unlink・停止の後も、Delete と Undo だけは署名する (Q21。D91)。
- 「連携先との認証に必要なクレデンシャル管理」(上の要件): 署名 API の呼び出し元の認証は、Hydra の OAuth (Q6a。D82)。
- 実装時の確認事項 (記録にあるもの): 承認後にコードが交換されないときに残る link の扱い、同意画面の変更範囲、remembered consent。
- **2026-12-15 の訂正**: 上の「承認時に、同じ transaction で link を作り」「すでに active なホームを持つ Profile は、選択できないか、エラー」「最初は `trust_mode=3` の束を付与する」は、
  [D102・D103・D104・D111](../../../shuttlepub/decisions/2026-12-15-emumet-link-consent-flow.md) に読み替える。
  Profile の選び方と組織の権限は D102、許可の列と非公開の設定 (旧 trust_mode=3 は非公開オフで移す) は D103、同じ client の再同意と確認を省略する条件は D104、
  確定は 1 回の DB コミットで、その後に accept する (確定後は戻さない) は D111。
