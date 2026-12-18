# 2026-11-28 Emumet Protocol・代理投稿の最小の流れ・Emumet のモック (D72-D76, D117-D120)

2026-11-27〜28 に operator (ShuttlePub 本体の担当) と設計席の間で確定した決定。
[2026-11-22-shared-inbox-and-link-permissions.md](2026-11-22-shared-inbox-and-link-permissions.md) (D71) の続きで、番号を引き継ぐ。

## きっかけ

`shuttlepub-producer-intake` (PR #35) を `dev` に merge したあと、D70 に従って次の単位を切るために、
Emumet の転送の契約と実装を調べた (2026-11-27、Emumet `main` = `439f747`)。分かったこと:

- 契約 v1 (revision 3) と Emumet の送信側は一致している。D71 (宛先一覧、Shared Inbox) は、契約・fixture・
  Emumet のコードのどこにも反映されていない。
- Emumet に署名 API はない (旧 `/internal/v1/accounts/{id}/sign` は 410 で廃止済み。backlog では P2/P3)。
- nitinol 0.9.0 (2026-11-25) で、集約と Projector の idle timeout の指定と、止まった Projector を
  追記で起こし直す仕組みが入った。

operator の整理: 作るべきは「代理投稿」と「代理受信」で、代理投稿の途中に「送る本体への Emumet の代理署名」が
要る。Emumet 側の実装を待たずに確かめられる形で、最小限から進める。

## 決定

| # | 決定 | 内容 | 状態 |
|---|------|------|------|
| D72 | 呼び方と unstable の印 | Emumet と ShuttlePub の間の転送部分を「Emumet Protocol」と呼ぶ (それまでの「内向き転送」「post-relay」)。D71 を反映する改訂は v2 として起こさず、unstable と明示する。ShuttlePub が Emumet に求める新しい API は、経路に `unstable` を入れる (`/internal/unstable/emumet/...`)。既存の契約 v1 (`contracts/emumet-post-relay/`) の本文と経路は、この決定では変えない。受信側に同じ印をどう付けるかは、受信の単位で決める | 確定 (→ 2026-11-29 の訂正を参照: 署名 API は、本番公開までは unstable も版も付けない。[D78](2026-11-29-emumet-signing-api.md)) |
| D73 | 代理投稿から始める | D70 (4) の「P1 の最初の実行単位は ③ の受け口」より前に、代理投稿 (この ShuttlePub の利用者の投稿を、Emumet の代理署名を付けて相手の inbox へ届ける) を最小の形で通す。代理受信 (Emumet Protocol の受け口) はその次。D70 のほかの部分 (リレーを初期の範囲から外す、system.actor、Global TL) は変えない | 確定 |
| D74 | 代理投稿の最小の流れ | (1) 投稿の集約が「投稿した」を記録し、利用者への応答は配送を待たない。(2) Projector がその出来事を読み、Activity を 1 回だけ JSON にする。(3) 送る直前に、本体と宛先の inbox URL を Emumet に渡して署名を頼む。(4) 返ってきたヘッダと本体を変えずに POST する。(5) 結果を出来事として記録する。別のキュー製品は使わず、nitinol のイベントストアと Projector の位置をキューとして使う。署名は保存せず、失敗したら (3) からやり直す。最小版で削るもの: 認証は OAuth を使わず、ShuttlePub が自分の鍵で要求に HTTP 署名し、Emumet は設定で許可した origin か確かめる。宛先は Activity の `to`・`cc` から決まる相手だけ (フォロワーへの配送は後)。再試行はその場の数回だけで、だめなら「届かなかった」と記録して次へ進む。署名は宛先 1 件ずつ頼む。型は Create (Note) だけ。投稿の入口には利用者の認証を置かず、設定で決めた 1 つの Profile として投稿する | 確定 (→ 2026-11-29 の訂正を参照: 署名 API の契約としては、認証・経路・要求と応答の形・エラーの形は [D78・D82・D84-D86](2026-11-29-emumet-signing-api.md) が現行の決定。この行と下の「代理署名の API」の草案は 2026-11-28 時点の記録で、署名 API の契約の基準ではない。ShuttlePub 側の導入手順は、この grill の対象外) |
| D75 | Emumet のモック | ShuttlePub のリポジトリに、Emumet が提供すべき API を ShuttlePub 自身でまねる専用の crate (`shuttlepub-emumet-mock`、lib と bin) を置く。本番の 5 crate からは依存せず、`server` のテストが dev-dependency として使う。モックを使うかどうかは Emumet の URL の設定だけで決まり、本番のコードに `cfg` を入れない。cargo の feature にしないのは、品質ゲートが `--all-features` で動くので「付けたときだけ有効」を検査で区別できないため (D49 の補足と同じ理由)。最初にまねるのは、代理署名 (`POST /internal/unstable/emumet/sign`) と Profile の actor 文書 (`GET /ap/profiles/{id}`)。受信側 (Emumet Protocol で転送してくる役) は代理投稿が通ってから足す | 確定 (→ 2026-11-29 の訂正を参照: モックが再現する署名 API は、現行の契約 ([D78・D82・D84〜D86](2026-11-29-emumet-signing-api.md)) を参照する。D74 の草案ではない。モックが同じ fixture を通ること (D78) は、この grill で決めた) |
| D76 | 実行単位の順 | (1) 土台の更新: nitinol 0.9.0、idle timeout、テストの PostgreSQL をプロセスをまたいで共有する。(2) 代理投稿: モックの crate、代理署名の口 (`port`) と実装 (`driver`)、投稿の入口、投稿の集約、配送の Projector。リレー用の部分 (`POST /inbox`、供給元の集約、Accept の配送) は (2) で外す。先に外すと、署名の検証と投稿の集約が呼び出し元のないコードになるため | 確定 |

## 代理署名の API (unstable、草案)

> **→ 2026-11-29 の訂正を参照**: [2026-11-29-emumet-signing-api.md](2026-11-29-emumet-signing-api.md) (D77-D91、grill session `signing-api`)。
> 署名 API の現行の契約は、経路 (`unstable` を付けない: D78)、認証 (HTTP 署名ではなく Hydra OAuth の link 単位の JWT: D82)、要求の形 (`profile_actor` と `link_id` を持たない: D85)、
> 応答の形 (`headers` に `Content-Type` を含み、`scheme`・`key_id`・`valid_until` を持つ: D84)、エラーの形 (RFC 9457: D86) で、下の草案と異なる。
> この節は 2026-11-28 時点の記録として残し、署名 API の契約の基準にしない。ShuttlePub 側の導入手順は、この grill の対象外 (D78〜D91 は Emumet 側の署名 API の契約だけを決めた)。

Emumet 側の実装の基準になる。(2) の単位の設計で契約として `contracts/` に置く。

```
POST {emumet}/internal/unstable/emumet/sign
認証: ShuttlePub の鍵による HTTP 署名

要求
{
  "profile_actor": "https://emumet.example/ap/profiles/abc",
  "link_id": "lnk_...",
  "body": "<送る Activity のバイト列を Base64>",
  "inboxes": ["https://remote.example/inbox"]
}

応答 200
{
  "results": [
    { "inbox": "https://remote.example/inbox",
      "headers": [ {"name": "Date", "value": "..."},
                   {"name": "Digest", "value": "..."},
                   {"name": "Signature", "value": "..."} ] },
    { "inbox": "https://other.example/inbox", "error": "inbox_not_allowed" }
  ]
}
```

- ShuttlePub は `headers` を解釈せず、そのまま付けて送る。署名方式 (署名対象の組など) は Emumet が決める。
- 要求全体の拒否 (認証の失敗、`actor` の不一致、許可外の型) は 4xx で、配送を打ち切る。5xx は再試行。
- 宛先は配列。最小版は 1 件ずつ呼ぶが、まとめるときに形を変えない (D57)。
- モックが確かめるのは、`actor` が `profile_actor` と一致することと、`id` が `link_id` の名前空間にあること (ADR 0003)。

## 2026-12-16 の補足 (D117)

(1) の単位 (`shuttlepub-foundation-refresh`、Issue #36) は、実装と品質ゲートまで進んだところで、レビュー用の
プロバイダの利用上限に当たって止まっていた (2026-11-28)。その間に nitinol が 0.10.0 (2026-12-03) と
0.11.0 (2026-12-15) を出した。operator の指示で、計画を次のように改める。

| # | 決定 | 内容 | 状態 |
|---|------|------|------|
| D117 | (1) の対象を nitinol 0.11.0 に改め、niti を入れる | D76 (1) の「nitinol 0.9.0」を「0.11.0」に読み替える。0.9.0 のままレビューに通すと、すぐ書き換えるコードを審査することになるため。同じ単位に、出来事の形を固定する検査ツール `niti` (0.1.0) の導入を加え、0.11.0 に上げた直後に `.nitinol/lock/` を作る。niti は ShuttlePub の `flake.nix` の input (`github:HalsekiRaika/nitinol?dir=tools/niti`) から開発用の shell に入れる (`dev` の `18dfbfe`)。`niti lock check` は専用の script (`scripts/ci/schema-lock-check.sh`) に置き、CI が実行する `structural-checks.sh` には足さない。CI に niti がなく、足すと `dev` 向けの PR の CI が落ちるため。終了のときの `Shutdown` もこの単位に入れる。単位の順 (D76) は変えない | 確定 |

0.10.0・0.11.0 で ShuttlePub に関わる変更:

- 0.10.0: 失敗は `ctx.fail` で宣言する (`Receive::Error` は監督の方針に届かない)。`Shutdown` で System のプロセスを
  すべて止めて待てる。offset を読めなかった Projector は、poll の間隔のあとに起こし直される。
- 0.11.0: codec は content type を名乗る (`Format`)。保存する行は content type と revision を持ち、宣言と違う行は
  復号の前に止まる。`EventType` は `&'static EventType`。`nitinol-sqlx` の migration 5 は行のある journal では
  失敗する (ShuttlePub に残すべきデータはないので、開発用のデータベースは作り直す)。

## 2026-12-18 の補足 (D118-D120)

(2) の単位 (代理投稿) の設計を始めるにあたり、operator が次を決めた。Emumet 側の署名 API (`signing-api`) は
この時点で queued で、本物はまだない。モックから始める方針 (D75) は変えない。

| # | 決定 | 内容 | 状態 |
|---|------|------|------|
| D118 | 投稿の入口は `/api/v0` に置く | フロントエンドがまだなく、投稿の入口の形を予想できない。契約の `/api/v1` には足さず、不安定な API として `/api/v0` に置く。`/api/v0` は互換を保証しない。設計席の読み: `openapi/shuttlepub.json` (`/api/v1` の生成 OpenAPI) には載せず、差分を出さない (D19 を維持) | 確定 |
| D119 | (2) を 2 つの単位に割る | 前半: モックの crate、代理署名の口 (`port`) と実装 (`driver`)、契約の fixture との適合。後半: 投稿の入口、投稿の集約、配送、リレー用の部分の削除。1 つの PR が大きいとレビューの指摘が収束しないため (PR #37 の経験)。D76 の「リレー用の部分は (2) で外す」は、後半で行う | 確定 |
| D120 | セキュリティに関わる部分は後から opt-in で入れる | モックと ShuttlePub 側の呼び出しでは、認証 (JWT の検証、`grant_id`)、レート制限、台帳などセキュリティに関わる部分を今は扱わない。後から、起動時の設定で有効にできる形にしておく (cargo の feature にはしない: D75 と同じ理由)。既定はオフで、`link_id` と Profile の actor はモックの設定から取る。本物の Emumet を呼ぶときのトークンは設定から渡し、同意と refresh は後の単位。D78 の「モックも同じ fixture を通る」は、最初は認証に関わらないケース (Create の正例と、要求の形・宛先の基本の拒否) に限る。残りのケースは opt-in を入れる単位で通す | 確定 (D78 からの範囲の差は、署名 API の担当と共有する) |

## 今回の決定に含めないもの (未決)

- **時間を置いた再試行**。Projector は出来事を順に処理するので、1 件の再試行を長く続けると後ろの配送が止まる。
  配送 1 件ごとに状態を持つ仕組みが要る (`nitinol-saga` が候補。中身は未確認)。
- **フォロワーへの配送**。宛先の一覧は Emumet が正本で、その API (D58) は未実装。
- **link の ID の入手**。投稿の `id` に入れる `link-id` を、設定値で渡すか Emumet に問い合わせるか。(2) の単位で決める。(→ 2026-11-29 の訂正を参照: 問い合わせ API は作らず、OAuth のトークンの claim から知る。[D81・D82](2026-11-29-emumet-signing-api.md))
- **Emumet Protocol の受信側の改訂** (D71)。宛先一覧の形、Shared Inbox のときの扱い、unstable の印の付け方。
- **CI での niti**。CI に niti (nightly 2026-10-30 が要る) を入れて `schema-lock-check.sh` を実行させる。(1) には含めない。
- **代理投稿の配送を Projector と saga のどちらで作るか**。`nitinol-saga` 0.9.0 は、インスタンスごとの状態と
  期限 (deadline) を持てる。配送 1 件を saga の 1 インスタンスにできれば、上の「時間を置いた再試行」が解ける。
  ただし saga の delivery host が運ぶのは集約への命令で、HTTP の送信をどこに置くかは未確認。(2) の設計の最初に調べる。
- **Emumet 側の実装**。署名 API と、D71 の反映。Emumet の担当と調整する。

## 過去の決定との関係

- **D70 (4)** (P1 の最初の実行単位は ③ の受け口): D73 で、代理投稿をその前に置く。受け口はその次。
- **D71** (転送の契約を P1 のうちに改める): 改め方は D72 で「v2 ではなく unstable」とした。中身は未決のまま。
- **D27・D33・D57、emumet ADR 0003** (署名は Emumet、配送は ShuttlePub、宛先ごと・試行ごとに署名): 維持。
  D74 はその最小の形。ADR 0003 の link capability (`sign:post`) と DCR による認可は、最小版では使わない。
- **D49 の補足** (ストアを切り替える feature を作らない): D75 は同じ理由でモックを feature にしない。
- **D51** (Emumet → ShuttlePub はサーバー鍵の署名): D74 の認証は、逆向きに同じ考え方を使う。

## 作業の記録

- `shuttlepub-producer-intake` (PR #35、Issue #34) は 2026-11-23 に `dev` へ merge し、closeout した
  (`dev` = `efb5bfc`)。D70 の「packet は queued (未公開) のまま」は、記録の時点で実際の状態とずれていた
  ([00-map.md](../intent-tree/00-map.md) に補足)。
- Emumet の調査の要点: 外側の署名は draft-cavage の `rsa-sha256` で、署名対象は
  `(request-target) host date digest` の 4 つちょうど。instance actor (`/ap/instance`) は `inbox` がなく
  `publicKey` が配列。ShuttlePub の既存の検証器 (5 つの署名対象が必須) と actor の取得 (`inbox` が必須) は、
  そのままでは使えない。受信の単位の設計で扱う。
