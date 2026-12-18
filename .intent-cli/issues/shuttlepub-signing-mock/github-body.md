## Goal

代理投稿の前半として、Emumet の署名 API をまねるモックと、ShuttlePub が署名を頼む側の部品を作る。

- Emumet の署名 API (`POST /internal/emumet/sign`) と Profile の actor 文書をまねる crate `shuttlepub-emumet-mock` (lib と bin) を足す。
- 署名を頼む口を `port` に、Emumet を HTTP で呼ぶ実装を `driver` に足す。結果と失敗を表す型は `kernel` に置く。
- モックと `driver` の実装が、契約の fixture (`contracts/emumet-signing-api/fixtures/`) のうち下の規則で選んだケースを通る。

この単位では、署名を頼む部品を `server` に組み込まない。投稿の入口・配送・リレー用の部分の削除は次の単位で行う。

## Why This Slice Exists Now

この ShuttlePub の利用者の投稿は、Emumet が Profile の鍵で署名したヘッダを付けて相手の inbox へ届ける。Emumet 側の署名 API はまだ実装されていないので、契約に合わせたモックを先に作り、その上で配送を作る。1 つの PR が大きいとレビューが収束しないので、モックと署名を頼む部品を先に切り出す。

## Current Observed State

基点は `dev` の `__BASE__`。

- workspace は `kernel` / `port` / `application` / `driver` / `server` の 5 crate。nitinol 0.12.0、jiff 1 系。
- `contracts/emumet-signing-api/` に、署名 API の契約 (`spec.md`、英語、唯一の規範) と `fixtures/` の写しがある。正本は別のリポジトリにあり、この写しは編集しない。
- `port/src/delivery.rs` には Accept を届ける口 (`ActivityDelivery`) があり、`driver/src/delivery/` がこの ShuttlePub 自身の鍵で署名して送る。これはリレー用で、次の単位で外す。この単位では触らない。
- `driver` は `reqwest` 0.12、`rsa` 0.9、`sha2`、`base64` を使っている。

## Accepted Baseline You May Assume

- `port` には抽象 (trait と `DependOn*`) だけを置く。具象は `driver`。データの型は `kernel`。
- ストアの型引数も、実装を切り替える cargo の feature も作らない。品質ゲートが `--all-features` で動くため、「付けたときだけ有効」を検査で区別できない。
- 時計の抽象は置かない。「今」は使う場所で読み、判定する関数へ引数で渡す。
- `/api/v1` の契約 (`openapi/shuttlepub.json`) には差分を出さない。
- コード、テスト名、コメント、rustdoc、`docs/` に、この issue・PR・fixture の決定の ID (`Q13`、`D85` など) を書かない。fixture のケースは、ファイルの中の `id` (例: `act-create-note`) で指してよい。区切り線の banner コメントを残さない。

## Target Repo / Path / Part

Repository: `ShuttlePub/ShuttlePub`

- Target paths: `Cargo.toml`, `Cargo.lock`, `mocks/emumet/`, `kernel/`, `port/`, `driver/`, `scripts/ci/structural-checks.sh`, `docs/`

Target part: Emumet の署名 API のモック、署名を頼む口と実装。`server`、`application`、`/api/v1` の契約、`contracts/`、`.nitinol/lock/` は変更対象外

## In Scope

- crate `shuttlepub-emumet-mock` (ディレクトリ `mocks/emumet/`、lib と bin)。`mocks/` は、外のサービスをまねる crate を置く場所で、workspace の member として足す
- `kernel` の、署名の依頼と結果を表す型
- `port` の、署名を頼む口
- `driver` の、Emumet を呼ぶ実装
- fixture を読んで上の 2 つに当てるテスト
- `scripts/ci/structural-checks.sh` に、本番の 5 crate がモックに依存しないことの検査
- `docs/` に、モックの起動の仕方と設定、通している fixture の範囲

## Out Of Scope

- 認証と認可: `Authorization` の検証 (JWT、`grant_id`、scope)、link・Profile・所有者の状態、client の照合。モックは `Authorization` を読まない。後の単位で、起動時の設定で有効にする形で足す。cargo の feature や `cfg` で切り替える口は、今も後も作らない
- レート制限、台帳、deletion marker、鍵の状態、障害の注入
- gzip と、大きさの上限 (契約 4.3)
- トークンの refresh。`driver` は「refresh してから 1 回やり直す」という分類を返すところまでで、refresh はしない
- 再試行の間隔 (契約 7.4) と、実際の再試行
- `server` と `application` への組み込み、環境変数からの設定の読み取り、相手の inbox への POST
- `POST /inbox`、供給元の集約、Accept の配送の削除
- `contracts/` の編集

## Standalone Child Issue Contract

`dev` を基点にした 1 つの PR で、(1) 署名 API の契約 (`contracts/emumet-signing-api/spec.md` の 4〜7 章のうち、認証・レート制限・圧縮・大きさの上限を除く部分) に従うモックの crate、(2) 署名を頼む口 (`port`) と Emumet を呼ぶ実装 (`driver`)、その結果を表す型 (`kernel`)、(3) fixture から規則で選んだケースをモックと実装に当てるテスト、を足す。既存の挙動と `/api/v1` の契約は変えない。

## Design

### まとまりと、切り分けの根拠

責務を書き出して近いものを寄せると、5 つのまとまりになる。「何が変わったときに直すか」が違うものを分けた。

| まとまり | 置き場所 | 中身 | 直すとき |
|---|---|---|---|
| 契約の写し | `contracts/emumet-signing-api/` (既存) | 本文と fixture | 正本が変わったとき (この単位では触らない) |
| 署名の依頼の言葉 | `kernel` | 依頼、宛先ごとの結果、失敗と「送り手がすること」、送ってよいかの判定 | 送り手の義務 (契約 6.5、7 章) が変わったとき |
| 署名を頼む口 | `port` | trait と `DependOn*` | 頼み方の形が変わったとき |
| Emumet を呼ぶ実装 | `driver` | HTTP の呼び出し、応答の読み取り、status と `code` から言葉への対応 | 通信の形 (契約 4 章、6.4、7 章) が変わったとき |
| Emumet をまねるもの | `mocks/emumet` | 要求の読み取り、Activity の検査、宛先の検査、署名、応答と problem、actor 文書、設定、bin、fixture を読む部品 | Emumet の振る舞い (契約 4〜6 章) が変わったとき |

fixture を読む部品 (ケースの読み込み、preset の合成、下の規則での選別) は、モックの crate の公開 module に 1 つだけ置く。`driver` のテストは、モックの crate を dev-dependency として使う。本番の 5 crate は、通常の依存としてモックに依存しない。

### 署名の依頼の言葉 (`kernel`)

I/O を持たない。名前は目安で、既存の命名に合わせてよい。

- 依頼: 送る Activity の JSON テキスト (バイト列をそのまま保つ) と、宛先の inbox の並び。
- 宛先ごとの結果: 署名済み (`inbox`、付けるヘッダの組、`valid_until`) か、問題 (その宛先をやめる / その宛先をやり直す)。
- 依頼全体の失敗: 送り手がすることで表す。やめる、やり直す (待つ時間の下限があれば持つ)、refresh してから 1 回やり直す、その link の仕事をやめる、やめて再同意を求める、分けて頼み直す。
- 送ってよいかの判定: 「送り始める時刻」と `valid_until` を引数に取り、時刻が `valid_until` より前なら送る、同じか後なら頼み直す。
- ヘッダは解釈しない。`scheme` と `key_id` に意味を持たせない。

### 署名を頼む口 (`port`) と実装 (`driver`)

- 口は、依頼を受け取り、宛先ごとの結果の並び (入力と同じ順) か、依頼全体の失敗を返す。
- 実装は、Emumet の URL と、任意の Bearer トークンを受け取って作る。トークンがあれば `Authorization: Bearer` を付け、なければ付けない。環境変数は読まない。
- 要求は `{"body": <JSON テキストを文字列として>, "inboxes": [...]}`。`scheme`、`link_id`、`profile_actor` は送らない。`Content-Type` は `application/json`。
- 応答 200 は `results` を読む。`results` の長さと `inbox` が依頼と合わなければ、依頼全体の失敗 (やり直す) にする。ヘッダの名前は大文字小文字を区別せずに読む。`valid_until` は `Z` と `+00:00` のどちらも同じ時刻として読む。
- 200 以外は、problem (`application/problem+json`) の `status` と `code` だけで分類する。`title` と `detail` はなくてもよく、中身で分岐しない。知らない `code` は status で分類する (4xx はやめる、5xx はやり直す、401 は refresh してから 1 回やり直す、429 はやり直す)。problem でない応答 (500、502、504、タイムアウト、接続の失敗) はやり直す。
- 429 と 503 の `Retry-After` (1 以上の整数、秒) は、待つ時間の下限として結果に持たせる。
- 分類は、HTTP を通さずに呼べる関数にする (fixture のケースを当てるため)。

### Emumet をまねるもの (`mocks/emumet`)

- lib は、設定と鍵を受け取って axum の `Router` を返す。bin はそれを起動する。
- 設定: Emumet の origin、`link_id`、Profile の actor の URL、鍵の ID、block している domain の並び、宛先の数の上限 (既定 20)。bin は環境変数から読み、すべてに既定値がある。鍵 (RSA-3072) は bin が起動時に作る。
- `POST /internal/emumet/sign` は、契約の 4.1・4.2・4.4・4.5、5 章、6.1〜6.4、7 章の problem の形に従う。`actor` と `link_id` は、トークンの claim の代わりに設定の値と比べる。
- 検査の順は、依頼全体 (読めるか → Activity → 宛先の数と重複) のあと、宛先ごと (inbox の文法 → block → scheme)。依頼全体の検査に通らなければ、署名を 1 つも返さない。
- 署名に使う時刻は、署名する関数が引数で受け取る。`Router` は要求を受けた時刻を渡す。
- Profile の actor 文書を、設定した actor の URL のパスで `GET` に返す。`id`、`type`、`publicKey` (`id` は鍵の ID、`owner`、`publicKeyPem`) を持つ。Emumet の実際の actor 文書と細部を合わせることは、この単位では求めない。
- 返さない code: `invalid_token`、`insufficient_scope`、`origin_mismatch`、`link_inactive`、`profile_unavailable`、`body_too_large`、`request_too_large`、`rate_limited`、`signing_unavailable`。
- テストで鍵を作るのは、プロセスごとに 1 回までにする (RSA-3072 の生成は遅い)。

### fixture のケースの選び方

モックに当てるケースは、`fixtures/cases/` の全ファイルから、次をすべて満たすものを機械的に選ぶ。手で一覧を持たない。

- `checks` に `api` がある
- `preconditions.preset` が `base` で、`override` のキーが `config` だけか、`override` がない
- `request.http.authorization` が `token:valid-basic`
- `request` が `outer` か `outer_text` を持つ
- `request.http` に `content_encoding` も `gzip_corruption` もない

現在の fixture では 433 件のうち 238 件が当たる。期待する結果は、200 (署名済みと、宛先ごとの `inbox_invalid`・`inbox_not_allowed`・`scheme_not_supported`)、400 `invalid_request`、422 の `activity_invalid`・`type_not_allowed`・`too_many_inboxes`・`duplicate_inbox` だけである。

`expect` は書かれているものだけを確かめる。確かめるのは `http.status`、`problem.code`、`signatures_returned`、`results[]` の `outcome`・`inbox`・`scheme`・`key_id`・`host`・`request_target`・`problem` (`code` と `status`)、`vector`。`effects` は確かめない。モックの設定は preset (`emumet_origin`、`link`、`domain_blocks`、`keys[0].key_id`、`config.max_inboxes`) から作り、時刻は preset の `clock` を使う。ケースの形 (`outer` の `$activity`・`$generate`、`outer_text`、preset と `override` の合成) は `fixtures/README.md` に従う。

`driver` の実装に当てるケースは、`checks` に `sender` があるもの (`cases/problems/` の 32 件) と `dispatch` があるもの (`cases/wire/dispatch.json` の 7 件)。`sender` は、ケースの status と `code` (と、宛先ごとか全体か、タイムアウトか) から「送り手がすること」を導き、`expect.sender.action` と比べる。入力は、ケースに `response` があればそれ、なければ `expect.http.status` と `expect.body` から取る。`dispatch` は、送ってよいかの判定、`valid_until` の 2 つの書き方、ヘッダ名の読み方を確かめる。`schedule` のケースは次の単位で扱う。

### 確認項目

```gherkin
Feature: Emumet の署名 API をまねる

  Scenario: fixture から選んだケースがすべて通る
    Given 上の規則で fixtures/cases/ から選んだケース
    When 各ケースの要求を、preset から作った設定のモックに送る
    Then すべてのケースで、status・code・宛先ごとの結果が expect と一致する
    And 選ばれたケースが 1 件もなければ、テストは失敗する

  Scenario: 署名の対象の文字列が署名ベクトルと一致する
    Given fixtures/vectors/signature-vectors.json の各ベクトルの input
    When input の inbox・Date・鍵の ID・outer の各書き方から、Digest・Host・request target・署名の対象の文字列を導く
    Then expected の値とバイト単位で一致する
    And 同じベクトルの outer の書き方が違っても、同じ値になる

  Scenario: Digest は内側のテキストのバイト列から計算する
    Given fixtures/vectors/body-bytes.json
    When 各入力の Digest を計算する
    Then 書かれている digest と一致する
    And 内側のテキストを読み直して書き出したものからは計算していない

  Scenario: 返した署名を、actor 文書の公開鍵で検証できる
    Given 起動したモック
    When Create(Note) の署名を頼み、actor 文書を GET する
    Then 返った Signature は、actor 文書の publicKeyPem で、返ったヘッダと inbox から組み立てた署名の対象に対して検証に通る
    And Signature の keyId は actor 文書の publicKey.id と同じである
    And valid_until は Date の 60 秒後で、秒までの UTC を Z で書いてある
    And headers の名前は Content-Type・Date・Digest・Signature ちょうどである

  Scenario: Authorization がなくても、あっても、結果は変わらない
    When 同じ要求を、Authorization なしと、任意の Bearer 付きで送る
    Then どちらも同じ status と結果になる

Feature: Emumet に署名を頼む

  Scenario: モックに頼んで、宛先ごとの結果を入力の順で受け取る
    Given 起動したモックと、その URL で作った実装
    When 通る宛先・文法の違う宛先・block された宛先を混ぜて Create(Note) の署名を頼む
    Then 結果は入力と同じ順で、署名済み・その宛先をやめる・その宛先をやめる になる
    And モックが受け取った body は、頼んだ JSON テキストとバイト単位で同じである

  Scenario: トークンを設定したときだけ Authorization を付ける
    When トークンありの実装と、なしの実装で署名を頼む
    Then 受け取った要求の Authorization は、前者が "Bearer <トークン>"、後者はなしである

  Scenario: 失敗の分類が fixture と一致する
    Given checks に sender がある fixture のケース
    When 各ケースの status・code・層から、送り手がすることを導く
    Then expect.sender.action と一致する

  Scenario: 送ってよいかの判定が fixture と一致する
    Given checks に dispatch がある fixture のケース
    When 送り始める時刻と valid_until から判定する
    Then expect.dispatch と一致する
    And valid_until の Z と +00:00 は同じ時刻として読まれる
    And ヘッダ名は大文字小文字が違っても見つかる

  Scenario: problem でない失敗はやり直しになる
    When Emumet が 502 を本文なしで返す、または接続できない
    Then 依頼全体の失敗 (やり直す) になる

Feature: 層の決まりを保つ

  Scenario: 本番の crate はモックに依存しない
    When scripts/ci/structural-checks.sh を実行する
    Then kernel・port・application・driver・server の通常の依存に shuttlepub-emumet-mock がないことを検査して、通る
    And その依存を足すと検査が失敗することを、実装した人が確かめている

  Scenario: 既存の挙動と契約を変えない
    Then openapi/shuttlepub.json は基点とバイト一致し、再生成しても差分が出ない
    And contracts/ と .nitinol/lock/ に差分がない
    And server/ と application/ に差分がない
    And cargo の feature は増えていない
```

## Acceptance Criteria

- 上の Gherkin の Scenario がすべて、テストか、PR の説明に書いた実行結果で確かめられている。テスト名は振る舞いを言葉で表す
- fixture のケースは規則で選ばれ、ケースの一覧をコードに持たない。選ばれた件数を PR の説明に書く
- `port` に具象の型がなく、`kernel` に I/O がない。`cargo tree -p shuttlepub-kernel -e normal` に tokio・`nitinol-runtime`・axum・reqwest・sqlx が出ない
- `docs/` に、モックの起動の仕方、設定、通している fixture の範囲と外したもの (Out Of Scope) が書いてある
- 下の Verification のコマンドがローカルで通る。CI の結果は、この単位の workflow の完了条件に含めない

## Verification

- `cargo fmt --all -- --check`
- `cargo clippy --workspace --all-targets --all-features --locked -- -D warnings`
- `cargo test --workspace --all-features --locked` (Docker か `SHUTTLEPUB_TEST_DATABASE_URL` が使える環境で)
- `cargo build --workspace --locked`
- `git diff --check`
- `scripts/ci/structural-checks.sh`
- `scripts/ci/schema-lock-check.sh`
- `cargo run --locked -p shuttlepub-server --bin openapi` のあと `git diff --exit-code -- openapi/shuttlepub.json`
- `git diff __BASE__ --stat -- contracts .nitinol server application openapi .takt .gitignore flake.nix flake.lock .github` が空

## Related Links

- 契約: `contracts/emumet-signing-api/spec.md`、`contracts/emumet-signing-api/fixtures/README.md`
- 先行する issue: #36 (PR #37)

## Knowledge Maintenance

- Intent placement: host の intent map。新しい intent ノードは不要
- ADR candidate: なし
- Diagram candidate: なし
- Docs update: host 側の closeout で行う。実装リポジトリからは host を編集しない
- Closeout writeback expected: yes

## Guide Reachability (G645)

- guide surface: `guide workflow task implementation-loop`
- role: `implementation`
- target surface: `ShuttlePub/ShuttlePub` リポジトリ (`mocks/emumet/`、`kernel/`、`port/`、`driver/`)

## Base Branch Policy

Policy: `direct-main` (host の既定)
Expected PR base branch: `dev`

子 PR は `dev` を基点に作り、`dev` に向けて開く。
