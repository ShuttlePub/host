# shuttlepub-signing-mock Implementation Packet

## Goal

代理投稿 (D73・D74) の前半 (D119)。Emumet の署名 API をまねるモックの crate と、ShuttlePub が署名を頼む口 (`port`) と実装 (`driver`) を作り、契約の fixture のうち認証に関わらないケースを通す。

## Why

Emumet 側の `signing-api` は queued で、本物はまだない (2026-12-18)。D75 のとおりモックから始める。(2) を 1 つの PR にするとレビューが収束しないので 2 つに割った (D119)。

## Scope

- crate `shuttlepub-emumet-mock` (lib と bin): `POST /internal/emumet/sign` と Profile の actor 文書
- `kernel` の署名の依頼と結果の型、`port` の口、`driver` の実装
- fixture から規則で選んだケース (モック 238 件、送り手 32 + 7 件) を当てるテスト
- `scripts/ci/structural-checks.sh` の検査の追加、`docs/` の説明

## Out of scope

- 認証・認可・レート制限・台帳・marker・鍵の状態 (D120。後から起動時の設定で有効にする)
- gzip と大きさの上限
- `server`・`application` への組み込み、配送、投稿の入口 (`/api/v0`、D118)、リレー用の部分の削除 (後半の単位)

## Design notes

### KJ法で得たまとまり

責務を書き出して寄せた結果と、切り分けの根拠 (「何が変わったときに直すか」) は github-body.md の「まとまりと、切り分けの根拠」の表のとおり。5 つ: 契約の写し / 署名の依頼の言葉 (`kernel`) / 署名を頼む口 (`port`) / Emumet を呼ぶ実装 (`driver`) / Emumet をまねるもの (`mocks/emumet`)。

fixture を読む部品は「Emumet をまねるもの」に寄せた。契約の振る舞いを知っている側に 1 つだけ置き、`driver` のテストは dev-dependency で借りる。

### fixture の範囲 (D78 との差)

D78 は「モックも同じ fixture を通る」とする。この単位では、規則 (`api`、preset `base`、`override` は `config` だけ、`token:valid-basic`、`outer`/`outer_text`、圧縮なし) で選んだ 238/433 件に限る。外れるのは、認証 (`authorization/` の大半)、状態の `override` を持つケース、`accounting` の大半、圧縮と大きさ。残りは opt-in を入れる単位で通す (D120)。

### 契約の写し

`contracts/emumet-signing-api/` は、host の `intents/shuttlepub/contracts/emumet-signing-api/` の `spec.md` と `fixtures/` を同じ内容・同じ階層で写したもの (host = `f3df42f` の時点)。TAKT の作業ツリーからは host を読めないので、設計席が実装の前に `dev` へ置く。

### 後半の単位への申し送り (nitinol-saga の調査、2026-12-18)

- 配送を `nitinol-saga` で作るか、失敗を記録して先へ進む Projector で作るかは未決 (2026-12-18)。どちらでも、HTTP で送る部分は `port` の口にし、呼ぶ側だけを差し替えられるようにする。
- 判断の材料: Projector は順に処理し、失敗すると後ろが止まり、時間を置く仕組みがない。契約 7.4 の再送の間隔 (30 秒から倍、上限 1 時間、72 時間で打ち切り) と、429・503 の `Retry-After` を守るには、時間を置いてやり直す仕組みが要る。
- saga の `dispatch` が運ぶのは集約への命令だけ。HTTP の呼び出しは `Saga::handle` の deadline の枝に置く (観測した出来事の枝に置くと manager 全体を待たせる)。
- deadline は saga 自身の stream に残り、再起動後も戻る。発火は at-least-once。
- 配送 1 件 = saga 1 インスタンスにするには、`correlate` が出来事 1 件につき 1 インスタンスなので、投稿ごとの saga から配送の集約へ fan-out する 2 段か、投稿ごとの saga に宛先ごとの timer を持たせるかを選ぶ。
- 未確認: `handle` の呼び出しに timeout があるか、deadline の索引が件数の多い journal でどう振る舞うか。

## Verification

github-body.md の Verification のとおり。

## Knowledge Maintenance (G461)

- Intent placement: `intents/shuttlepub/intent-tree/00-map.md`。新しいノードは不要
- ADR candidate: なし (D118-D120 に記録済み)
- Diagram candidate: なし
- Docs update: `intents/shuttlepub/technology/overview.md` に、モックの crate と署名を頼む口を反映する
- Closeout learning: fixture を Rust から読む手間、契約の本文で読み取りにくかった箇所、モックの検査の規模。write_back_required: true
- Guide reachability (G645): guide surface `guide workflow task implementation-loop`、role `implementation`、target surface は `ShuttlePub/ShuttlePub` リポジトリ
