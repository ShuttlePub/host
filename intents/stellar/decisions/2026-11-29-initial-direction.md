# 2026-11-29 Stellar の大まかな方針 (S1-S7)

2026-11-29 に operator と行った方針決めの記録。`stellar` domain の最初の決定で、
番号は `stellar` domain 内の通し番号 (S) とする。shuttlepub domain の D 番号とは別。

聞き取り (grill) に入る前に、土台になる方針だけを先に決めた。細部は後続の grill と
検証で詰める。

## 決定

| # | 決定 | 内容 | 状態 |
|---|------|------|------|
| S1 | 作り直し | 凍結していたフルスクラッチの認証システムはやめ、Ory 製品 (Kratos / Hydra) を使った構成に切り替える。内部は CQRS+ES の補助ライブラリ nitinol を使い、既存の実装はすべて変更する | 確定 |
| S2 | 進める順序 | Stellar は ShuttlePub と並行して進める。ShuttlePub は Emumet への投稿の代理署名で止まっており、そこで機能への認可が必要になっている。いずれ Stellar へ分離する機能を Emumet 側で作り込むと、分離のときに作業が増える。それを避けるために先に着手する | 確定 |
| S3 | 第一の目標 | 「クロスインスタンスログインが可能な、スタンドアロンの認証認可アプリケーション」。Stellar は ShuttlePub サービス群の一部だが、Emumet も ShuttlePub も Stellar から見ればクライアントの 1 つとして扱う | 確定 |
| S4 | 範囲 | Emumet が今担っている認証・認可を、そのまま移せる移行先を作る。登録やログイン・同意だけを先に移す段階移行ではなく、認可の判断までを範囲に置く。「一旦の位置付け」であり、Emumet との具体的な境界は後続で決める | 確定 (境界は未決) |
| S5 | クロスインスタンスログインの意味 | ある運営者の client (ShuttlePub やサードパーティー製アプリケーション) が、事前に個別の登録をしていない別の運営者の Stellar で認証された利用者を受け入れられること。Stellar 同士が連合するのではなく、client が複数の Stellar を相手にする。Stellar は認証の発行元として運営者ごとに立つ | 確定 |
| S6 | client 登録の段階 | まず Dynamic Client Registration (DCR) から入る。Hydra が標準で持つ機能を使い、Stellar が受付を仲介する。OpenID Federation は採用例が少なくコストが見えないため、将来の候補として未決のまま残す。client の登録は、OIDC の動的クライアント登録と、将来の OpenID Federation のクライアント登録の範囲で考える。Client ID Metadata Document (CIMD) は採用しない (2026-11-30 改訂) | 確定 (OIDF は未決) |
| S7 | 最初は壊してよい | 開発の初期は互換を保たない。S6 の段階を進める際 (DCR → OIDF) も含め、契約や内部構造を壊す変更をしてよい。shuttlepub D77 (開発中の後方互換は切り捨てる) と同じ考え方 | 確定 |

S5 は、operator の「host の記録から導けないか」という依頼を受けて、shuttlepub の D23
(部分的なセルフホスト。Emumet だけを自分で立てて公式の ShuttlePub に参加できる)、
コンセプトの柱 3 (1 つのアカウントで多数の ShuttlePub を渡り歩く)、D32 (将来は
OpenID Federation で client_id が Entity ID になる) から導き、operator が確認した。

## 2026-11-30 改訂: CIMD を取り下げる

S6 は当初「CIMD は検証項目に入れる」としていたが、operator が仕様を調べたうえで取り下げた。

- 理由: このプロジェクトはサードパーティー製アプリケーションが乱立しやすく、CIMD は
  セキュリティホールになりやすいと判断した。OIDC / OpenID Federation の動的クライアント
  登録を使うほうがまだよい。
- 影響: S6 と S7 から CIMD を外し、「検証すること」から Hydra の CIMD 対応を削った。
  段階は DCR → OIDF の 2 つになる。

## 検証すること

- **機能のスコープを DCR で登録できるか**。ShuttlePub サービスはサードパーティー製
  アプリケーション (SNS でよくある診断サービスのようなもの) も受け付けたい。運営者が
  事前に知らない client が、後から機能への許可を求めてくる。これが成り立つかを確かめる。
- **認可の仕組み**。Stellar で Ory Keto を使うかどうかは決めていない。Keto は静的である
  ことが懸念で、上のスコープの検証の結果を見て決める。
- **Hydra の DCR の制約**。client の `metadata` フィールドは管理 API 専用で、DCR 経由では
  設定も読み出しもできない (Hydra のドキュメントによる。実機では未確認)。shuttlepub D83 は
  `metadata.origin` を対応表の正本としているので、Stellar が受付を仲介して管理 API から
  書くか、対応表を Hydra の外に持つかを決める必要がある。

## 今回の決定に含めないもの (未決)

- **Emumet との境界**。何を Stellar へ移し、何を Emumet に残すか。Stellar のログイン主体と
  Emumet の Account の対応。認可の根拠になっている Emumet の `profile_links`
  (shuttlepub D81) を Stellar からどう扱うか。
- **配置の残り**。1 つの Stellar が、同じ運営者の複数の Emumet を受け持てるようにするか。
- **OpenID Federation の trust anchor** を誰が持つか。S6 のとおり OIDF 自体が未決。
- **client_id と ShuttlePub の origin の対応表**の持ち方 (上の「Hydra の DCR の制約」)。
- **nitinol で CQRS+ES にする範囲**と、内部のパッケージの切り分け。
- **外部公開後に変えにくい契約** (URL・issuer・subject) の決め方。
- **PR の base ブランチ**。Stellar のリポジトリには `main` しかない。

## 既存の決定との関係

他 domain の決定は書き換えていない。以下は、Stellar 側から見た関係の記録。注記を入れるか
どうかは、それぞれの domain の担当が決める。

- **shuttlepub D36** (Stellar の切り出しは P1 の連携が通った後): S2 は「並行」とするので、
  D36 の順序と食い違う。
- **shuttlepub D37** (Stellar は Ory の上に載る薄い認証サービス、機能の追加は最小限) と
  **emumet ADR 0001 の 2026-11-18 追記**: S3・S4 はこれより広い。認可サーバーを自前で作る
  旧構想に戻すものではない点は同じ (S1)。
- **shuttlepub D38・D52** (ログイン・同意と DCR の境界を分けておく): S4 の移行先はこの
  境界を受け取る側になる。D52 の「認証のまとまりに DCR の受付と対応表を置く」は S6 と合う。
- **shuttlepub D32** (サービス間認証は DCR、将来は OpenID Federation): S6 と同じ向き。
  OIDF の時期と採否は未決。
- **shuttlepub D82・D83** (2026-11-29 の署名 API。認証は Hydra OAuth + DCR、client の登録は
  「Stellar ができるまで」運営者が手作業): S2 の狙いは、この暫定の作り込みを減らすこと。
  D83 が Stellar に引き継ぐとした open registration の受付口、対応表、リスク 5 点は、
  Stellar の設計で扱う。
- **shuttlepub D77** (開発中の後方互換は切り捨てる): S7 は同じ考え方を Stellar に適用する。
