# shuttlepub-link — open questions

> See [../../clarifications/open.md](../../clarifications/open.md) for domain-level open questions.

## Open questions blocking this feature

- 信頼モード② (受信の転送) を複数の link が持つとき、ダイレクトなどをどの link へ
  転送するか
- 信頼モードの正確な scope の割り当てと、モード変更・ホーム切替 (③ の付け替え) の手順
  (既存の relink 手順との関係)
- client_id と ShuttlePub の origin の対応表 (shuttlepub D32) を Emumet と Stellar の
  どちらが持つか (2026-11-18 の D36-D41 で未決に戻した)
  (→ 2026-11-29 の訂正を参照: 暫定は Hydra の client の `metadata.origin` が正本、最終形は Stellar が持つ (D83))

## Resolved

- ~~連携先との認証方式~~ → **確定 (2026-11-18)**: Hydra を使っている間は DCR
  (shuttlepub D32)。「Emumet が client_id と origin の対応を持つ」は同日の D36-D41 で
  未決に戻した (上の open question)
- ~~1 アカウントが複数の ShuttlePub サービスと連携できるのか、1 つだけか~~
  → **確定 (2026-11-18)**: ホームの link (信頼モード③) は同時に 1 つ、参加の link は
  複数 (shuttlepub D31、ADR 0002 の 2026-11-18 追記)
- ~~連携先の登録は誰が行うか~~ → **確定 (2026-11-18)**: 本人が UI の認可確認画面で行う
  (shuttlepub D31)

## 追記 (2026-11-29): 署名 API の grill (session `signing-api`)

決定: [2026-11-29-emumet-signing-api.md](../../../shuttlepub/decisions/2026-11-29-emumet-signing-api.md) (D77-D91)。

### Resolved

- ~~client_id と ShuttlePub の origin の対応表を、Emumet と Stellar のどちらが持つか~~ → **確定 (2026-11-29、Q10。D83)**:
  暫定 (Stellar ができるまで) は、運営者が Hydra の管理 API で client を登録し、`metadata.origin` が対応表の正本。受付口は作らない。
  最終形は、Stellar が open registration の受付口と対応表を持ち、Emumet は「検証済みの origin」として受け取るだけ (D52)。
  最終形の詳細設計と、引き継ぐリスク 5 点は Stellar 側 (決定記録に記載)。
- ~~連携先との認証方式~~ (DCR) → **具体化 (2026-11-29、Q6a・Q7。D82)**: Hydra の OAuth (authorization code) + DCR。トークンは link 単位の JWT。

### Open (実装時の確認事項。記録にあるもの)

- 承認後にコードが交換されないときに残る link の扱い (一覧から本人が解除できる前提で、自動の掃除は後続とするか)。
- 同意画面 (emumet-web) に Profile 選択を足す変更の範囲。
- remembered consent (link の同意は remember=false にする設計)、並行 refresh の競合、JWKS の初回取得。
- Delete・Undo でも origin の一致を照合する場合の、client 削除後の origin の引き方 (Q21。未決)。
- 信頼モード② の転送先と、信頼モードの正確な scope の割り当て (上の Open questions のとおり。この grill では扱っていない)。
