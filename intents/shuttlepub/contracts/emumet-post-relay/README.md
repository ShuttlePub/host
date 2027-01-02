# emumet-post-relay 契約 (v1, revision 3)

Emumet が Profile の inbox で受けた Activity を、ホーム link の ShuttlePub へ転送するときの契約。
**この directory が正本** (D61)。Emumet 側 (`ShuttlePub/Emumet` の `docs/contracts/post-relay-v1*`) は、
この directory の commit・版・checksum を記録した写しで、独立に編集しない。

| ファイル | 内容 |
|---|---|
| [v1.md](v1.md) | 契約の本文 (英語): 転送先、envelope、外側署名、再送で変わるもの・変わらないもの、受け手の検証 (P1 は link 台帳なし)、inbox の読み取りと振り分け、lifecycle、定数の表、写しの規則 |
| [v1.schema.json](v1.schema.json) | envelope の JSON Schema (2020-12) |
| [v1.constants.json](v1.constants.json) | 定数 (文書の表・schema・fixture と一致させる) |
| [fixtures/](fixtures/README.md) | P1 の fixture、P2 の fixture (事前状態を明記して分離)、再送、署名ベクトル、inbox 読み取り、公開鍵 |
| [tools/](tools/) | fixture の生成 script (`node` だけで動く)。再生成すると鍵と署名がすべて変わる |

## 置き場所の根拠

- 計画 (第 3 版) §10.1 の第一候補。代替 (`intents/emumet/features/post-relay/contract-v1.*`) は使わない。
- `intent-cli guide host-ownership`: design の役割は `intents/<domain>/**` に書ける。契約は ShuttlePub が受け手で、
  envelope の決定 (D54) も shuttlepub domain にあるため、shuttlepub domain に置く。
- `intent-cli intent lint-layout --domain shuttlepub` は、この directory の追加で新しい警告を出さない
  (既存の `MISSING-FEATURE-OVERVIEW` のみ)。
- emumet domain の `features/post-relay` からは参照 (links.md・decisions.md) だけにして、正本を 1 つに保つ。

## 検証

host には CI がない。契約の検証は Emumet の `server/tests/post_relay_contract.rs` (CI の `Check server` で実行) が行う:
写しの checksum、定数の一致、schema、P1 の fixture (link 台帳なしの参照受け手)、署名ベクトル、再送、
inbox の読み取り。契約を変えるときは、この directory を変えて commit し、写しを作り直す (v1.md §12)。

## 決定との対応

D61 (置き場所)・D62 (解除と送信開始)・D63 (除外条件)・D64 (30 日隔離)・D65 (移管・再有効化)・D66 (P1/P2)・D67 (revision 2 のレビュー反映)
— [../../decisions/2026-11-21-emumet-p1-open-items.md](../../decisions/2026-11-21-emumet-p1-open-items.md)。

## 追記 (2026-11-29): 署名 API の grill による訂正

決定: [../../decisions/2026-11-29-emumet-signing-api.md](../../decisions/2026-11-29-emumet-signing-api.md) (D77-D91。grill session `signing-api`、質問 `P1-prerelease`・`Q3`)。

- **snapshot rule の上書き** (D78): v1.md の「12. Snapshot rule」にある「互換が崩れる変更は新しい版」は、サービス全体の本番公開 (運営者の宣言: D79) までは適用しない。
  互換が崩れる変更をしてもよく、その場合は正本と両方の実装を同時に直す。版付けは本番公開のときに初めて行う (互換規則は D80)。
  v1.md の末尾に、同じ内容の注記を入れた (revision 3 の項目・経路・規則は変えていない)。
- **D72 の unstable 指定**: 署名 API については上書きされた (本番公開までは unstable も版も付けない)。この契約 (post-relay、v1 revision 3) の経路 `/internal/v1/emumet/activities` は、この決定では変えない。
- **残す方針**: D61 の正本・fixture・署名ベクトルの仕組み、D68 (`POST_RELAY_INBOX_ENABLED` 既定オフ)。
- **判断保留**: 写しに commit・checksum を記録する手順 (D78)。本番公開の宣言までに決める。それまで、上の「検証」の記述 (写しの checksum を Emumet の CI が確かめる) は現状のまま。
- **署名 API の契約の置き場所** (Q3): host の [`intents/shuttlepub/contracts/emumet-signing-api/`](../emumet-signing-api/) に、この契約と同じ形式 (本文・schema・fixture・署名ベクトル) で作成済み。ShuttlePub のモックと Emumet の実装は、同じ fixture を通る適合テストを持つ (D90)。

## 追記 (2026-11-29): 鍵の更新・失効 K2 の grill による追記

決定: [../../decisions/2026-11-29-emumet-key-lifecycle.md](../../decisions/2026-11-29-emumet-key-lifecycle.md) (D92-D101。grill session `key-lifecycle`、質問 `Q13`・`Q16`)。

- **instance 鍵の鍵長** (D100、Q13): instance 鍵は RSA-3072 にする。v1.md の「5. Outer signature」にある「RSA-2048 keys」は、これに合わせて直す。
  v1.md の末尾に、同じ内容の注記を入れた (旧本文・項目・経路は維持し、鍵長 (Q13) と受け手の規則 (未知 keyId の取り直し、Q16) は追記で変更した)。
- **知らない keyId の扱い** (D96、Q16): 知らない keyId を受け取ったら、instance actor 文書を取り直す。ShuttlePub 側にも実装する。詳細な規則は未決 (v1.md の注記を参照)。
- **触れていないもの**: Emumet 側にある契約の写しと checksum。写しに commit・checksum を記録する手順は、判断保留のまま (上の 2026-11-29 の追記を参照)。fixture と署名ベクトルの鍵長も、この追記では確認していない。

## 追記 (2027-01-02): E1 (`key-lifecycle-k2`) の実装結果

Emumet PR #141 (squash `83bb478`) で、上の追記のうち Emumet 側が実装された。v1.md・schema・定数・fixture は変えていない。
根拠は [emumet の evidence](../../../emumet/evidence/2026-12-25-key-lifecycle-k2.md)。

- **instance 鍵**: RSA-3072。keyId は `{origin}/ap/instance#key-{opaque}`。instance actor の `publicKey` は配列で、active・published (事前公開中)・retired の鍵を載せる。
- **切替**: 新しい鍵を事前公開し (既定 15 分)、その間は新しい鍵で署名しない。切替の約 1 日後に、旧い鍵を公開から外す。即時の切替では、旧い鍵をすぐに外す。
- **写し**: Emumet の写しを host `e3654ab` から作り直した。65 ファイルが一致する。
- **適合試験**: 実際の外側署名と公開鍵を、この契約と照合する試験が Emumet の CI にある (`key-relay-conformance`)。
- **fixture の鍵長**: RSA-2048 のまま。RSA-3072 は上の適合試験が確かめる。
- **未実装**: 知らない keyId を受けたときの取り直し (ShuttlePub 側。`shuttlepub-instance-keyid-refetch` (仮))。
