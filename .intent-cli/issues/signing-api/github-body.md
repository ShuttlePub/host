## Goal

Emumet に、ShuttlePub が Profile として配送するための**署名 API `POST /internal/emumet/sign`** を実装します。ShuttlePub は本文 (Activity) と宛先 inbox の一覧を渡し、Emumet は宛先ごとに、その inbox への 1 回の POST を有効にする送信用ヘッダ (`Date`・`Digest`・`Content-Type`・`Signature`) を返します。Emumet は Profile の秘密鍵を持つ唯一の署名者で、宛先には接続しません。引き渡すのは endpoint だけではなく、次のすべてです: JWT の検証と毎回の DB 照合による認可、Activity と inbox の検査、Cavage rsa-sha256 の署名、RFC 9457 のエラー、共有バケットのレート制限、署名した Activity の台帳、deletion marker、監査、旧 Account 署名の 410 ルートの削除、契約 (host 正本) の写しと適合試験、負荷試験での暫定値の確定、運用文書。

契約の正本は host の `intents/shuttlepub/contracts/emumet-signing-api/` (`spec.md`・`fixtures/`、基準 host commit `4654d8e`) です。通信の細部は `spec.md` が唯一の規範で、この本文はそれを実装する範囲・完了条件・手順を示します (食い違いは `spec.md` が正)。

## Why This Slice Exists Now

- ShuttlePub は Profile の秘密鍵を持たず、配送のたびに Emumet へ署名を頼む設計です (ADR 0003、D74)。基準版の Emumet には、その API がありません (旧 Account の署名は 410 の退役ルートだけ)。
- 契約 (host 正本) は完成しており、記録から決まらない点は 11 章の O-01〜O-15 に未決として分けてあります。実装は、この契約と fixtures を通すことで完了を示せます。
- **着手は 2 つの先行単位の merge 後**です (D89、Q19)。`event-store-revision-integrity` (Emumet #131) が認可状態の共通の読み手を、`key-lifecycle-k2` が鍵モデル・署名経路・`PreparedSigner`・署名不可の契約を作ります。この単位はそれらを使うだけで、再実装しません。そのため packet の `dependencies` に 2 件を列挙し、公開もその 2 件が main に入ってからです。
- `link-consent-flow` (同意フローで link を作り JWT を発行する単位) とは依存関係がなく、並行して進められます (Q23)。この単位は、契約が定める形のテスト用 JWT で単体完了とします。

## Current Observed State

調査基準: Emumet origin/main `439f7470990afbb79f286824fd59bb2b413a943a`。子は実装開始時の `main` の 40 桁 SHA を PR に記録してください。

- **署名 API は存在しない。** 旧 Account の署名 (`POST /internal/v1/accounts/{id}/sign`、`GET .../public-key`) は、`server/src/route/retired.rs` の 410 Gone です。`server/src/root_router.rs:75` で `/internal/v1` の下に置かれ、JWT 認証と組織コンテキストの層の内側にあります。参照する試験は `server/src/route/tests.rs:573-574`、`server/tests/e2e_ap_mock.rs:167,178`、`server/src/openapi/tests.rs:79-80`。D77 は新 API の実装時に消すと決めています。
- **『署名 API は無い』と述べる試験と記述がある**: `server/src/openapi/tests.rs:92-95` は `/internal/` で始まるパスが契約に無いことを assert し、`server/src/route/activitypub/profile_actor.rs:35` と `openapi.json:84` は「there is no signing or key-export API」と書き、`retired.rs` のコメント (:9) も同じです。新 API はこれらと矛盾します。
- **認証層**: `server/src/auth.rs` の `AuthClaims` (:54-62) は `iss`・`sub`・`aud`・`exp` だけを取り込み、`scp`・`client_id`・`ext` を持ちません。`aud` は `EXPECTED_AUDIENCE` (既定 `emumet`) で、契約が求める署名専用の `aud` (`{公開 origin}/internal/emumet/sign`) とは別です。契約は本人用 API と `aud` を共用しないと定めます。JWKS の取得は `OidcConfig`・`JwksCache`、Ory 非依存の運用は `docs/post-relay-operations.md:175-186`。
- **link**: `profile_links` (`migrations/20261122000200_home_links.sql`) は `origin`・`trust_mode` (CHECK で 3 のみ。D103 で許可の列に置き換えます)・`state` (active/unlinked)・`generation` などを持ちますが、**`client_id`・4 つの許可 (署名・受け取り・コレクション・非公開)・`grant_id` の列がありません** (列は U1 `link-consent-server` が足します)。契約は、同意時に検証した client の `client_id` (許可と `grant_id` も同様) と `metadata.origin` を link 行に保存し、署名時に JWT の `client_id` と照合すると定めます (Q22・Q26-14)。この列の追加と保存は、interview 記録の外の割当として `link-consent-flow` が担当し、この単位は読むだけです (下の表。割当の出典は lane の質問 question-9dcd58f9048177e3bf29b162ea6ce626-0 への回答で、後続で記録化予定)。
- **契約の改訂 (host commit 4654d8e)**: spec 11 章 Open items は空で、O-01〜O-15 は interview の Q27〜Q46 で決定済みです (README の対応表、spec の本文、fixtures に反映済み)。この本文の『未決 (O-xx)』『確定値を置かない』『固定しない』は、決定済みの内容が優先する古い記述として読み替えてください。`link-consent-flow` は 2026-12-15 に `link-consent-server` (U1)・`link-consent-web` (U2)・`link-consent-real-e2e` (U3)・`link-consent-signing-e2e` (U4) に分割されました (D102〜D111): この本文の `link-consent-flow` は、link の列の追加と保存・同意での claim の付与では U1、本物の同意から署名までの通し試験では U4 に読み替えます。契約には link の許可 (署名・受け取り・コレクション・非公開) と `ext.grant_id` (同意ごとの値。link 行の値と違う token は 401 `invalid_token`。再同意で Hydra の一括失効はしない) が入りました (D103・D110、spec 2.3・2.4・2.5・3.1)。
- **共有バケット**: post-relay の受付用に PostgreSQL の表 (`migrations/20261122000300_post_relay_storage.sql:10-11,26`) と `driver/src/database/postgres/post_relay/admission.rs` にあり、値は `docs/post-relay-storage.md:175-177` (全体 1000/s・burst 1000、Profile 200/s・burst 200)。Q17 の改訂は、署名 API がこの仕組みを再利用すると決めています。
- **台帳と deletion marker に当たる表は無い。** marker を読む object プロキシは別単位 (`object-proxy`) です。
- **上限**: inbound の Activity 本文の上限は `application/src/inbox_reading.rs:8` の `INBOX_BODY_MAX_BYTES = 1_048_576`。署名 API の内側の本文の上限 (Q13b) はこれにそろえます。
- **運営者向けコマンドの既存例**: `server/src/post_relay_cli.rs` の `server capacity report` (HTTP の管理 API ではない)。
- **Profile の domain block**: 既存の入口は `application/src/service/domain_follow_guard.rs:73` の `domain_blocks_actor`。判定を inbox の host で行うのは、相手の canonical actor URL の host での判定の近似で、sharedInbox が別の host を持つとずれる可能性があります (Q14 の実装時の確認事項)。
- **CI**: DB を使う試験は `DATABASE_URL` 不在で skip されます。汎用の `check` (共有 workflow) は `cargo test` を DB なしで実行し、application・server の DB 試験は、専用の job で skip 0 件を検査しない限り CI で走りません。既存の専用 job の例は `.github/workflows/home-links.yml` (passed 1 件以上・ignored 0 件を検査)。対象のテストが実際に走ったことを、名前と件数で示してください。
- **契約の fixtures の性質**: 契約と fixtures の整合を検査するもので、署名サービスや DB の動作を証明しません (`spec.md` 10 章)。`cases/` の checks のうち `dispatch`・`sender`・`schedule` は送り手 (ShuttlePub) 側の規則で、Emumet の実装試験の対象ではありません。署名ベクトルの秘密鍵は保存されていません (Q26-15)。
- **fixture の状態と Emumet の表の制約**: 契約の fixtures の preset (`fixtures/cases/presets.json`) の link ID `lnk_7f3a` は、`migrations/20261122000200_home_links.sql` の ID 長の制約 (16〜128 文字) を満たしません。`fixtures/cases/presets.json` の link の `grant_id` (`grn_7f3a`) と `permissions` も、基準版の表にない列で、U1 の migration が足します (U1 より前に始めるときは試験用の列で足します)。link ID は JWT と本文にも入り、JWT の秘密鍵は保存されていないため token は作り直せません。fixture をそのまま通す試験は、DB の行を置くだけでは成立しません (SA-02 の (a)(b) の分け方)。

## Accepted Baseline You May Assume

- 細部は signing-api の記録 (Q1〜Q26、追記・訂正を含む) と契約の `spec.md` が決定済みです。この本文に書かれていない決定を足さないでください。「推奨 (記録にない)」と付いた項目は、記録にない親の提案で、必須の仕様ではありません。暫定値は**すべて暫定**と明記します。
- 先行単位の成果を前提にします: `event-store-revision-integrity` の共通の読み手 (確定できなければ拒否する)、`key-lifecycle-k2` の鍵モデル・`PreparedSigner`・scheme 指定の署名経路・aws-lc-rs と RSA-3072・`signing_unavailable` の契約。**署名 API の側で再実装しないでください。** 使えない・足りないときは停止して親に戻します (SA-01)。
- 本番公開までは、経路・要求・応答・ファイル名に版を付けず、unstable も付けません (P1)。互換のための残置物を足しません (P0)。
- `link-consent-flow` が、同意での link の作成、`session.access_token` への `{link_id, profile_actor, grant_id}` の付与、`aud`・`scp` の許可、`remember=false` を担当します。この単位は、同じ形のテスト用 JWT で単体完了とします (Q23)。本物の同意から署名までの通し試験は `link-consent-flow` の完了条件で、この単位の成功をそれと読み替えません。
- Delete と Undo の例外 (Q21・Q25)、通常の署名は署名の許可を持つ link に限ること (D103)、Account の Deactivated は link を無効にし再有効化しても戻らないこと (Q9) は決定済みです。

## Target Repo / Path / Part

Repository: `ShuttlePub/Emumet`

- Target paths: `kernel/, application/, driver/, server/, migrations/, Cargo.toml, Cargo.lock, docs/, openapi.json, .github/workflows/`

Target part: 署名 API の接点。crate 全体を宣言しても、編集目的は次に限ります。

| 面 | 含める接点 |
|---|---|
| 経路・認証・応答 | `server/` のルータと DI (`server/src/root_router.rs`、`route.rs`、`handler.rs`、`main.rs`)、新しい署名ルート、署名専用の JWT 検証 (`server/src/auth.rs` の既存の本人用の層とは別)、problem の生成、gzip の展開。gzip や JWT のために依存の追加が要る場合は `Cargo.toml`・`Cargo.lock` の範囲で |
| 署名・認可・計数 | `application/` の署名ユースケース (K2 の署名経路と、先行単位の共通の読み手を使う)、`driver/` の台帳・marker・共有バケット・監査集計・保管期間の削除の実装、運営者向けコマンド (`server/src/post_relay_cli.rs` の流儀)、`kernel/` の trait と型、`migrations/` の表 (台帳・marker・監査) |
| 旧経路 | `server/src/route/retired.rs`、`route/tests.rs`、`server/tests/e2e_ap_mock.rs`、`server/src/openapi/tests.rs`、`profile_actor.rs`、`openapi.json` の記述 |
| 契約の写し・文書 | `docs/contracts/emumet-signing-api/` に `spec.md` と `fixtures/` を並べて取り込む (置き場は下の表の記録外の割当)、`docs/contracts/README.md` の説明、`docs/` の運用文書 |
| CI | DB 試験が既定の CI では skip されるため、専用の job (skip 0 件を検査する) を `.github/workflows/` に追加・更新してよい。契約の写しの `fixtures/tools/run.sh` を走らせる job も同じ場所 |

**宣言外のパスが必要になったら、黙って触らず親に戻してください。** DB 試験が既定の CI で skip されるため、CI が通っていても宣言外の変更は検査されていない可能性があります。

## In Scope

- **認証 (Q6a・Q7・Q9・Q26-7)**: `POST /internal/emumet/sign`。JWT をローカルで検証 (JWKS、署名・`exp`・`iss`・`aud`・`scp`・`ext.link_id`・`ext.profile_actor`)。要求のたびに Hydra へ問い合わせない。
- **認可 (Q1・Q9・Q16b・Q16c・Q21・Q22・Q25・Q26-6・9・14)**: link 行の毎回の照合、保存済みの `client_id` との一致、`ext.grant_id` と保存済み `grant_id` の照合 (違えば 401)、署名の許可 (`permissions.sign`)、状態の表 (spec 3.2)、Delete・Undo の例外、共通の読み手による fail closed、署名 API 側の性質テスト (projection と差分の判定が全件再構成の判定と一致する。Q16b・Q20 の項目 12)。
- **要求と Activity (Q12b・Q13・Q13b・Q14・Q26-1・5・8〜12)**: body の転送表現と上限、7 type の最小形、名前空間、`local-id`、inbox の文法、domain block、バッチの上限と重複。
- **署名と応答 (Q12・Q12b・Q20b・Q26-2・15・17)**: Cavage rsa-sha256、`valid_until`、結果の形と順序。
- **エラー (Q15・Q26-3・4)**: 署名 API の RFC 9457 の problem と再試行の分類表 (要求全体 14 種・宛先ごと 4 種)。
- **計数・台帳・marker・監査 (Q17・Q18・Q13・Q21・Q26-13)**: 共有バケット、台帳、marker、集計と事象行、保管期間と削除、運営者用コマンド。
- **鍵の契約 (Q19・spec 8.5)**: K2 の API を使う側の試験 (失効の追い越し、壊れた鍵の行)。
- **旧経路の削除と記述の訂正 (D77)**、**契約の写しと適合試験 (Q3・Q20)**、**計測の証跡の確認と負荷試験 (Q16・Q17・Q20)**、**運用文書**。

## Out Of Scope

- **同意フローによる link の作成と JWT の発行** (`link-consent-flow`。Q11・Q23)、旧 `POST /api/v1/profiles/{nanoid}/links` の削除、`POST_RELAY_ALLOWED_ORIGINS` の用途の変更、同意画面の変更。
- **object プロキシ** (`/objects/<link-id>/…` の GET と marker の読み出し。`object-proxy`)。この単位は marker を書くだけです。
- **Emumet の API 全体の RFC 9457 化** (`api-error-problem-json`)。この単位は署名 API の problem だけを作ります。
- **ドメイン移転と運営者の一括移行** (Q22。spec 3.4 の移転申請 API・well-known の形式・猶予期間・通知は未決。この単位には含めない。`link-origin-migration` (仮) などの別単位の候補で、その中身はここでは決めない。割当の出典は lane の質問 question-9dcd58f9048177e3bf29b162ea6ce626-1 への回答で、後続で記録化予定)。
- **承認付き引用 (FEP-044f)** (7 種の外。`quote-authorization` (仮) の候補)。RFC 9421 などの新しい署名方式の追加、Misskey・Sharkey・Akkoma の受信対応の確認 (本番公開前の QA (D41))。
- **ShuttlePub 側のモックと呼び出しの実装・モック側の適合試験** (ShuttlePub repo。下の表)。
- 親の host 状態 (packet・intent・ADR・契約正本・queue) の編集。契約に誤りや曖昧さを見つけたら、直さず親に戻します。独立して merge すべき変更が見つかったら、途中の merge を完了と扱わず、親に単位の切り直しを戻します (1 単位は 1 issue・1 完了 PR)。

| 未決・未確認 | 扱い |
|---|---|
| 契約 11 章 **O-01〜O-15** (O-01 非 JSON・非オブジェクトの body の 400/422、O-02 `valid_until` の `Z`/`+00:00`、O-03 link 行が無い Delete・Undo の code、O-04 後から 503 になった要求のバケットの扱い、O-05 `local-id` 文法の適用範囲と解釈が割れる id、O-06 `title`/`detail` の必須・ヘッダ名の大小・503 の `Retry-After` の形式、O-07 domain block の一致規則・401/429 と未知の code・非対応の `Content-Encoding`/`Content-Type`、O-08 UTF-8 にできない body の code、O-09 内側 JSON の重複キー、O-10 引用の property の置き場所、O-11 `ext`・`scp` が不正な token の分類、O-12 inbox の長さの上限とポート範囲、O-13 外側の未知メンバー、O-14 署名の許可を持たない link の拒否の code (Q33 で決定済み)、O-15 そうした link での Delete・Undo) | **確定値を置かない。** 実装は、決まっている点 (例: 4xx 級の拒否、署名しない) を守り、未決の点に暫定の挙動を選ぶ場合は PR に「暫定・O-xx 未決」と書いて、契約・fixture・試験に固定しません。決定が要る点は親に戻します (親が契約 11 章を更新する) |
| link 行への `client_id` (と検証済み `origin`) の保存・列の追加の担当 | **interview 記録の外の割当** (lane の質問 question-9dcd58f9048177e3bf29b162ea6ce626-0 への回答。後続で記録化予定。Q 番号の決定ではない): `link-consent-flow` (link を作る単位) が列追加の migration と保存を担当し、この単位は**読むだけ**。試験は link 行を直接 INSERT する。基準版には列がないため、この単位の PR が `link-consent-flow` より先に始まる場合、試験用の列の用意の仕方 (例: 試験でだけ列を足す) は子が選ぶが、本番の migration は足さず、必要なら親に戻す |
| 契約の写し (`spec.md` と `fixtures/`) の置き場 | **記録外の割当** (記録 Q26-16 は「同じ階層に並べる」まで。lane の質問 question-9dcd58f9048177e3bf29b162ea6ce626-3 への回答、後続で記録化予定): `docs/contracts/emumet-signing-api/` に `spec.md` と `fixtures/` を並べる。manifest・checksum・snapshot ファイルは作らない (Q4 の保留)。一致は PR 本文に host commit と `diff -r` の結果で示す |
| ShuttlePub のモックと Emumet の実装が同じ fixture を通る適合試験 (Q20 の項目 7) のうち、モック側の担当 | **記録外の割当** (lane の質問 question-9dcd58f9048177e3bf29b162ea6ce626-2 への回答、後続で記録化予定): この単位の完了条件は Emumet 側が fixtures を通るところまで。モック側は ShuttlePub repo の別単位で、担当は後で決める。**Emumet PR の成功をモック適合の成功と報告しない** |
| 計測 (Q20 末尾の合意の 3 回) の割当 | ① 実施済みのマイクロベンチと、② event-store-revision-integrity の置換前後の p99 比較は、既存の証跡を SA-01 で引用するだけ。この単位で新たに測るのは ③ 署名 API 完了時の負荷試験 (SA-12) だけ。合意にない追加の再測定 (K2 後の署名経路での署名 1 件の処理時間など) は**推奨 (記録にない)** で、必須にしない |
| fixture の状態を実装に写す方法 (SA-02) | 記録にない。推奨 (記録にない): (a) 実 DB に直接 INSERT する試験と、(b) 固定 fixture を通すための試験用の状態注入 (認可・鍵の読み手の差し替え) に分ける。fixture の ID (と、U1 の CHECK に入らない許可の値) は本番の表の制約に入らないものがあるため。正本のコピーを改変せず、本番の制約を緩めない。割当 (`client_id` は `link-consent-flow` が保存し、この単位は読むだけ) と Q23 は変えない |
| 開いている通報 (AccountReport) が参照する台帳の行を、通報の終了まで保持する例外 (Q18) の、参照の表現 | 記録にない。期限切れの削除は実装してよいが、この例外の扱いが決まるまで**削除を有効にしない** (推奨・記録にない)。決定が要るため親に戻す |
| 新経路を `openapi.json` に載せるか | 記録にない。載せない場合は `/internal/` 不在の assert を『旧 `/internal/v1/accounts/...` が無い』に絞る。載せる場合は親に戻す |
| JWKS の初回取得 (再起動直後に Hydra が止まっている場合) の挙動と、そのときの応答 (Q9 の実装時の確認 2) | 記録にない。起動時の既存の扱い (`docs/post-relay-operations.md:175-186`) を調べ、署名 API の応答 (401 か 503 か) は決めずに親へ戻す |
| 拒否の事象行の link ごとの上限と行の大きさ、集計の書き込み間隔 (Q18) | 実装時に確定する (post-relay の運営者監査の保護枠 (Profile 1,000 行、各 1,024 bytes) にそろえるのが自然、とだけ記録にある)。値は PR に残す |
| ホームでない link、Profile の domain block と sharedInbox の host のずれ (Q14) | 上の O-14・O-15・O-07 のとおり未決。近似であることを PR に書く |

## Standalone Child Issue Contract

この issue の子 PR は、Emumet で、(1) 契約の `spec.md` と `fixtures/` を host の基準 commit から同じ内容で取り込み、Emumet の実装がその fixtures の cases を実際に通ること、(2) `POST /internal/emumet/sign` で、署名専用の JWT (JWKS 検証、`iss`・`aud`・`scp`・`ext`) と、毎回の DB 照合 (link 行、保存済み `client_id`、`grant_id` の照合、署名の許可、状態の表、Delete・Undo の例外) と、共通の読み手による fail closed の認可を行い、Activity (7 type) と inbox を検査して、K2 の署名経路で宛先ごとの Cavage rsa-sha256 のヘッダを返すこと、(3) RFC 9457 の problem と再試行の分類、link 単位・全体の共有バケット、署名した Activity の台帳 (同期、失敗なら 503)、署名した Delete の marker (署名の前に同期)、集計と事象行の監査、運営者用コマンド、保管期間、(4) 旧 Account 署名の 410 ルートと『署名 API は無い』という試験・記述の訂正、(5) 計測の証跡の確認と負荷試験 (SLO と暫定値の確定)、署名 API 側の性質テスト、運用文書、を過不足なく届けます。先行単位の成果は再実装せず、足りなければ停止して親に戻します。未決の点 (契約 11 章 O-01〜O-15 ほか) に確定値を置かず、記録にない決定を足しません。契約・host 状態は子から編集しません。

## Acceptance Criteria

AC の ID は `packet.yaml` と同じです。PR 本文では各 AC に、対応する証跡 (テスト名・出力・件数・SHA) を載せてください。Q の番号は host の `intents/emumet/interviews/signing-api.json`、`spec N` は契約の `spec.md` の章です。

- **SA-01 着手条件と計測の証跡 (D89、Q19、Q20)。** PR に、実装開始時の Emumet main の 40 桁 SHA と、event-store-revision-integrity (#131) と key-lifecycle-k2 が main に入っていること、共通の読み手と K2 の鍵選択・署名経路 (scheme 指定、PreparedSigner、signing_unavailable) が使えることを記録する。K2 の鍵選択が、署名 API の認可の DB 照合と同じ接続で active 鍵を読める形で渡されること (Q19 の署名 API が守る契約 2) も確認する。使えない・足りない場合は、署名 API の側で再実装せず、停止して親に戻す。計測は Q20 末尾の合意 (3 回) に従う。この時点で PR に引用するのは次の 2 つの既存の証跡: (1) 実施済みのマイクロベンチ (Q20 の計測の節の参考値。署名 1 件の処理時間。本番の SLO の認定ではない)、(2) event-store-revision-integrity が置換前後の p99 を比べた結果 (その PR の R-5 の証跡)。(3) 署名 API の完了時の負荷試験は SA-12。合意にない追加の計測は必須にしない。推奨 (記録にない): K2 の後の署名経路で署名 1 件の処理時間を、実装前に同じ条件 (環境、CPU 制限、件数、鍵長、対象 SHA) で再測定して PR に残してよい。
- **SA-02 契約の写しと適合試験 (Q3、Q20 の項目 5〜8、Q26-16、P1)。** 契約の spec.md と fixtures/ を、host の基準 commit (4654d8e を基準にする。契約が更新されたら、親が基準を更新する) から同じ内容で、同じ階層に並べて Emumet に取り込む。写しの側だけを編集しない。写しの単体で fixtures/tools/run.sh が失敗 0 で通ることを示す (run.sh --mutations も)。それとは別に、Emumet の実装を実際に通す適合試験を置き、cases の各ケースの preconditions を実装の状態 (link 行・Profile と所有者の状態・鍵・バケット・台帳・注入する障害・設定の上限) に写して、expect に書かれたメンバーだけを assert する。対象と対象外は case 単位ではなく check 単位で分ける: api・accounting は実装に通す。problem-body は、case の trigger_case を実装に通し、規範の部分 (status、content type、code、type の URI とアンカー、problem の schema への適合、必要なヘッダ) を検証する。title と detail の文言の完全一致は求めない (O-06 を固定しない)。sender・dispatch・schedule (送り手の規則) と、contract のうち文書内の検査は実装試験の対象外とし、同じ case の sender の check だけを外して、その case の problem-body は実装に通す (spec 7、fixtures/README.md の Checks の表に沿う)。対象にした check と対象外にした check を case の ID と件数で、skip とは別に PR に列挙する。DB を使うケースは skip 0 件で示す (名前と件数)。fixture の状態を実装に写す方法は 2 つに分け、推奨 (記録にない): (a) 実 DB に直接 INSERT する試験は、link 行・鍵・バケット・台帳・marker の実際の SQL の経路を通す。ID と token は試験が自分で作り (試験用の鍵と JWKS)、本番の表の制約 (例: profile_links の ID は 16〜128 文字、U1 の migration が定める許可の CHECK) を満たす値を使う。(b) 固定 fixture を通す適合試験は、認可・鍵の読み手 (と時計・バケット・台帳) を試験用の実装に差し替えて preset の状態を注入し、fixtures/jwt/ の token と JWKS をそのまま使う (秘密鍵がないため token は作り直せない。fixture の ID (例: lnk_7f3a) は JWT と本文に入るので、DB の行だけを置き換えても通らない)。fixture の写しは改変せず、本番の制約も緩めない。DB の表に入らない状態 (例: 短い link ID。許可の値が U1 の CHECK に入らないものがあれば同様) は (b) だけで検証し、その case を PR に列挙する。(a) と (b) の対応づけと、(b) でしか通していない case の一覧を PR に示す。写しに版・snapshot manifest・commit や checksum を記録する手順は作らない (Q4 の保留。一致の証跡は PR 本文に host commit と diff -r の結果で示す)。置き場は docs/contracts/emumet-signing-api/ に spec.md と fixtures/ を並べる (記録外の割当: lane の質問 question-9dcd58f9048177e3bf29b162ea6ce626-3 への回答、後続で記録化予定)。モック側 (ShuttlePub repo) の適合試験はこの単位の範囲外 (記録外の割当: 同 -2。Emumet PR の成功をモック適合の成功と報告しない)。テスト用 JWT の成功を、同意フローや ShuttlePub モックとの適合の成功と読み替えない (Q23)。
- **SA-03 認証 (Q6a、Q7、Q9、Q26-7)。** POST /internal/emumet/sign は TLS 上の Authorization: Bearer と application/json を受ける。JWKS で署名・exp・iss・aud を検証する: iss は設定した Hydra の公開 issuer と文字列で完全一致 (末尾の / を含む)、aud は {公開 origin}/internal/emumet/sign (単一の文字列でも、それを含む配列でもよい。本人用 API の aud と共用しない)、scp は文字列の配列で emumet:sign と完全一致する要素が必要 (部分一致は不可。他の scope が一緒でもよい)、ext.link_id (opaque な文字列)、ext.profile_actor (Profile の絶対 actor URL)、ext.grant_id (その token を発行した同意を表す opaque な文字列。D110) を必須とし、sub を actor の代わりに使わない。scp は link の許可の正本ではなく、許可は link 行から読む (署名に必要な emumet:sign の検証は残す。C-02、spec 2.4)。JWT に origin の claim は足さない。認証の失敗は 401 invalid_token (WWW-Authenticate: Bearer error="invalid_token")、scope 不足は 403 insufficient_scope。ext (link_id・profile_actor・grant_id のどれか)・scp が欠落・型違いの token は署名せず 401 invalid_token で拒否する (Q43、spec 2.4。case jwt-ext-missing・jwt-ext-link-id-not-string・jwt-ext-grant-missing・jwt-scp-string・jwt-scp-mixed-types)。Hydra へ要求のたびに問い合わせない。有効な access token の間は Hydra が止まっていても署名できる (Q9)。試験用の JWKS と token (fixtures/jwt/) は試験の設定にだけ入れ、本番の信頼設定には入れない。既存の本人用の認証層 (AuthClaims) とは別の検証として作る (コードを読んだ結論)。
- **SA-04 認可の状態と fail closed (Q1、Q9、Q16b、Q16c、Q21、Q22、Q25、Q26-6・9・14)。** JWT の ext.link_id で link 行を引き、JWT の client_id と link 行に保存された client_id を完全一致で比べる (不一致は 403 origin_mismatch。保存情報が欠けて判定できなければ 503 signing_unavailable と Retry-After)。HTTP の Origin・inbox の host・actor の host は本人確認に使わない。link 行を引いた後、client_id の比較より前に、JWT の ext.grant_id を link 行に保存された grant_id と比べ、違えば (その token の同意が、後の同意に置き換えられている) どの type でも 401 invalid_token で署名しない (Delete・Undo も。iat が新しくても、古い grant の refresh で得た access でも同じ。spec 3.1 の 2 と 2.5、D110)。再同意では Hydra の (subject, client) 単位の一括失効を呼ばず、grant_id の置き換えだけで古い token を拒否する (兄弟 Profile の link と、組織で前回の付与者の他の link は refresh も署名も続く。Hydra v2.3.0 は consent 単位で旧 consent だけを失効できない)。契約の case state-superseded-grant-create・state-superseded-grant-delete・state-superseded-grant-refreshed (iat が新しくても古い grant は 401) を実装に通す。通常の type (Create・Update・Like・EmojiReact・Announce) は署名の許可 (permissions.sign) を持つ link に限り (持たない link の通常の type は 403 link_inactive、Delete・Undo は許可の中身を見ない。case state-no-sign-permission-*)、状態は spec 3.2 の表どおり: unlink と Account の Deactivated は 403 link_inactive、Profile または所有者の停止・BAN は 403 profile_unavailable (理由は外に出さない)。Delete と Undo は、token が通り、link 行が存在し、link_id と保存済みの client_id が一致すれば、link が active でなくても署名する (レート制限と台帳は適用、domain block だけ免除)。対象は link の名前空間内に限り、外と actor 自体の Delete は 422 activity_invalid。認可状態は event-store-revision-integrity の共通の読み手で読み、確定できなければ要求全体を 503 signing_unavailable と Retry-After にして署名を 1 件も返さない (非 active と確認できた 403 とは区別する)。認可のための全件再構成を、本番の署名経路に新しく作らない (試験が結果を比べるための全件再構成の基準は、試験にだけ置く)。性質テスト (Q16b、Q20 の項目 12。先行単位と署名 API の両方の完了条件): 生成した履歴で、署名 API の認可の判定 (projection と差分で得た link・Profile・所有者の状態から決まる、署名の可否と code) が、全件再構成から求めた判定と完全な履歴では一致し、不足 (欠落・食い違い) のある履歴では 503 signing_unavailable で署名が 0 件になることを示す。先行単位の性質テスト (読み手そのものの試験) の再実行では代用しない。履歴の生成の仕方は子が選ぶ (記録にない)。unlink の即時の反映を損なうキャッシュを置かない (毎回の DB 照合。Q16・Q9)。link 行が無い Delete・Undo は 403 link_inactive (Q30)、署名の許可を持たない link の通常の type は 403 link_inactive (Q33)、その link の Delete・Undo は署名する (Q34)。
- **SA-05 要求・本文・Activity・inbox (Q12b、Q13、Q13b、Q14、Q26-1・5・8〜12)。** 要求は {body, inboxes, scheme?}。Profile や link の識別子を経路にも外側の要求にも入れない。body は配送する本文の JSON テキストを入れた JSON 文字列で、デコードして UTF-8 にしたバイト列を、長さの計測・Activity としての解釈・Digest・配送のすべてに使い、再シリアライズしない。UTF-8 にできない入力 (孤立サロゲートなど) は 400 (code は O-08 で未決)。内側は 1,048,576 bytes (413 body_too_large)、外側は 8,388,608 bytes (受信した流れと展開後の両方、413 request_too_large)、ちょうどは可・+1 は不可。gzip は任意。許可する type は 7 種だけで、他は 422 type_not_allowed。各 type の最小形 (spec 5.2)、actor が ext.profile_actor と一致、id が https://{emumet-origin}/objects/{link_id}/{local-id} で local-id は入力の表記が [A-Za-z0-9._~-]+ (. と .. は不可)、Create・Update の object と Delete の対象と Undo の元は名前空間内、引用は quote・quoteUrl・quoteUri・_misskey_quote のどれをいくつ付けてもよい。内容の意味は審査しない。inbox は https のみ・正規形・IP リテラルと localhost の拒否・末尾ドット/:443/空 path/末尾が ? だけのものは宛先ごとの 422 inbox_invalid、空でない query はそのまま署名、DNS は引かない。Profile の domain block に当たる host は inbox_not_allowed (Delete・Undo は署名する)。inboxes は設定値の上限 (暫定 20) まで (超過は 422 too_many_inboxes)、完全一致の重複は 422 duplicate_inbox。値の確定していない点 (O-01・O-05・O-07・O-09・O-10・O-12・O-13) に固定の期待値を置かない。
- **SA-06 署名と応答 (Q12、Q12b、Q20b、Q26-2・15・17)。** scheme は省略時 cavage-rsa-sha256 で、他の値は宛先ごとの 422 scheme_not_supported。宛先ごとに (request-target) host date digest の 4 行を署名対象とし、digest は SHA-256=<base64>、Date は宛先ごとの署名時刻の IMF-fixdate、署名は Profile の RSA-3072 鍵の RSASSA-PKCS1-v1_5 SHA-256、Signature ヘッダは keyId・algorithm=rsa-sha256・headers・signature。応答の各宛先は inbox (要求の文字列をそのまま。入力の順で長さも同じ)、scheme、key_id (署名した active 鍵の行の値で、#main-key の決め打ちをしない)、valid_until (Date + 60 秒の UTC、RFC 3339、秒精度。Z か +00:00 かは O-02 で未決のため、instant として比べる)、headers (Content-Type: application/activity+json、Date、Digest、Signature だけ。Host は返さない)。署名の暗号は K2 が移行した aws-lc-rs (非 FIPS) を通る。署名ベクトルについて、Emumet の実装が入力から同じ Digest・Host・request target・署名文字列を導出すること、実行時に作る一時鍵 (秘密鍵を repo に置かない。終了時に削除) の署名が OpenSSL で検証でき、aws-lc-rs と OpenSSL の署名がバイト一致することを示す (署名そのものの再現はベクトルの秘密鍵が無いため、比べ方は子が選ぶ。推奨・記録にない)。
- **SA-07 エラーの形と再試行の分類 (Q15、Q26-3・4)。** エラーは application/problem+json (RFC 9457) で type・title・status・detail と拡張メンバー code を持つ。要求全体の code は 14 種 (invalid_request 400、invalid_token 401、insufficient_scope 403、origin_mismatch 403、link_inactive 403、profile_unavailable 403、body_too_large 413、request_too_large 413、activity_invalid 422、type_not_allowed 422、too_many_inboxes 422、duplicate_inbox 422、rate_limited 429、signing_unavailable 503)、宛先ごとは 4 種 (inbox_invalid 422、inbox_not_allowed 403、scheme_not_supported 422、signing_unavailable 503) で、宛先ごとの失敗は HTTP 200 の results[i] の中に入り、全件失敗でも外側は 200。type は https://github.com/ShuttlePub/host/blob/main/intents/shuttlepub/contracts/emumet-signing-api/spec.md#problem-<code> (取得しにいかない)。429 と 503 に Retry-After (429 は max(1, ceil(待ち秒数)) の 10 進の整数秒)。title と detail が必須か・503 の Retry-After の形式は未決 (O-06)。この単位は署名 API の problem だけを作り、Emumet の API 全体の RFC 9457 化は別単位 (api-error-problem-json)。
- **SA-08 共有バケット (Q17、Q26-13)。** 署名 1 件 (宛先 1 つ) を 1 単位として、link 単位と全体の 2 つの PostgreSQL の共有バケットで数える。認証と要求全体の検査を通った要求は inboxes.length の分を両方から 1 回の更新で一括消費し、宛先ごとの problem の分も返金しない。どちらかが足りなければどちらからも消費せず、要求全体を 429 rate_limited と Retry-After にする (両方足りないときは長いほうの待ち)。Delete・Undo も対象。値 (link 単位 持続 100/s・burst 1,000、全体 1,000 署名/秒/コア) は設定値で暫定。後から 503 になった要求が消費したバケットを返すかは未決 (O-04) で、試験で固定しない。
- **SA-09 台帳・deletion marker・監査 (Q13、Q18、Q21、Q26-13)。** 署名を 1 件以上返した Activity ごとに台帳 1 行を同期で upsert する (activity_id、type、link_id、profile_id、本文 (body bytes) の SHA-256、最初に署名した時刻、成功した宛先数の累計。本文は残さない)。全件が problem なら行を作らない。同じ Activity の再要求は新しい成功分だけを足す。台帳の書き込みが失敗したら、署名を返さず 503 signing_unavailable。署名した Delete だけが marker (object_id・profile_id・link_id・deleted_at。期限なし、冪等) を書く。marker は署名より前に同期で書き、失敗なら 503 で署名を返さない。1 件も署名できなかった Delete は marker を残さず、台帳も変えない。Undo は marker を書かない。監査: 集計 (link・1 時間・type ごとの署名数と要求数、拒否の code 別の件数) はプロセス内に溜めて数秒ごとにまとめて書き (署名の経路に DB の書き込みを足さない。最善努力)、セキュリティ上意味のある拒否 (origin_mismatch・insufficient_scope・link_inactive・profile_unavailable・actor 不一致の activity_invalid) だけ本文なしの事象行を link ごとの上限付きで残し、invalid_token と 429 は集計だけ。保管は台帳 90 日 (設定値、暫定)、集計と事象行 30 日。ログに token と本文を出さない。読み出しは運営者用コマンド (HTTP の管理 API ではない)。開いている通報が参照する台帳の行を通報の終了まで保持する例外の参照の表現は記録にない (UNRESOLVED)。
- **SA-10 鍵の契約 (Q19、spec 8.5、Q20 の項目 13)。** 要求ごとに (所有者, scheme) の active 鍵の行を DB で読んで key_id を決める (K2 の API を使う。認可の DB 照合と同じ接続で呼べること。Q19 の契約 2)。retired・revoked の鍵で新しい署名をしない。復号済みの鍵は K2 の PreparedSigner のキャッシュ (有界・TTL、暫定 15 分) を key id で引き、署名経路で KDF を回さない。active 鍵が無い・復号できない場合は宛先ごとに signing_unavailable (503)、復号できない行は監査の事象行に内部の理由を残し、再生成しない。K2 のローテーション中のロックは要求全体の 503 と Retry-After。失効が署名中の鍵を追い越す場合と、壊れた鍵の行の挙動を試験で固定する (署名は完了してよく、その署名は valid_until まで使える)。
- **SA-11 旧経路の削除と記述の訂正 (D77、P0)。** 旧 Account の署名ルート (/internal/v1/accounts/{id}/sign、.../public-key) の 410 の実装と、それを参照する試験 (server/src/route/tests.rs、server/tests/e2e_ap_mock.rs、server/src/openapi/tests.rs) を消す。『署名 API は無い』と述べる試験と記述 (server/src/openapi/tests.rs の /internal/ 不在の assert、profile_actor.rs・openapi.json・retired.rs のコメント) を、新 API に合わせて直す。新経路を openapi.json に載せるかは記録にない (UNRESOLVED)。互換のための残置物は足さない。
- **SA-12 負荷試験と暫定値の確定 (Q16、Q17、Q18、Q19、Q20。Q20 末尾の合意の 3 回目)。** SLO は要求あたり p99 100 ms・エラー率 0.1% 未満 (宛先数が上限以内の要求。Emumet のサーバー側で受信から応答の送出まで。分子は 5xx と宛先ごとの signing_unavailable、分母は処理した署名要求の総数、4xx と 429 は分子に含めない)。負荷試験で SLO を満たすことと、台帳の同期書き込み・共有バケットの DB 更新・鍵のキャッシュが SLO に与える影響を示し、暫定値 (バッチの上限 20、共有バケットの持続・バースト、鍵のキャッシュの上限・TTL、台帳 90 日の行数見積もり) を確定して記録する。全体バケットの値は、計測した 1 インスタンスの飽和スループットの半分以下に設定する (Q17)。環境 (CPU・DB・件数・並行度) を記録し、本番の SLO の認定ではないと書く。SLO に届かない場合の逃げ道 (バッチの上限を下げる、台帳の書き込みを 1 要求 1 文にまとめる。台帳の非同期化は不可) は、そのときユーザーに確認するため、親へ戻す。共有バケットのロックの天井 (Q20c) は先送りで、429 率とロック待ちの観測を記録する。
- **SA-13 運用文書 (Q17、Q18)。** docs/ に署名 API の運用文書を置き、設定値 (暫定値と確定値の区別)、集計の書き込み間隔と停止時の取りこぼしの許容、429 の割合の監視、運営者用コマンドの使い方、Emumet の時刻同期 (NTP) が運用要件であること、台帳・marker・集計・事象行の保管期間を書く。契約の写しを置く docs/contracts/ の README の説明が、新しい写し (manifest を持たない) に合うことを確かめる。

## Verification

- **自動テスト・適合試験 (SA-02〜SA-11)**: DB を使う試験は `DATABASE_URL` を設定して実行し、passed の件数・failed 0・**ignored (skip) 0** を示してください。`DATABASE_URL` 不在で skip された結果は証拠になりません。actual counts pasted。application・server の DB 試験は、`.github/workflows/` の専用 job (既存例: `home-links.yml`、`post-relay-storage.yml`) で skip 0 件を検査してください。
- **契約の写し (SA-02)**: PR 本文に、基準にした host commit と、host の checkout との `diff -r` の結果 (`spec.md` と `fixtures/` が同一) を示します。写しの単体で `fixtures/tools/run.sh` と `fixtures/tools/run.sh --mutations` を実行した結果 (失敗 0) を貼ります。manifest・checksum のファイルは作りません。適合試験は **case ではなく check 単位**で、実装に通した check と対象外にした check (sender・dispatch・schedule、文書内の contract) を case の ID と件数で**別々に**示し、対象外を skip と数えないでください。problem-body は trigger_case を実装に通し、status・content type・code・type の URI とアンカー・schema への適合・必要なヘッダを検証し、title/detail の文言と sender.action は要求しません (O-06 を固定しない)。fixture の状態の写し方は (a) 実 DB への直接 INSERT の試験 (本番の表の制約を満たす ID と、試験が作る token) と、(b) 固定 fixture を通す試験用の状態注入 (認可・鍵の読み手の差し替え。fixtures/jwt/ の token と JWKS をそのまま使う) に分け (推奨・記録にない)、(b) だけで通した case の一覧を示します。fixture の写しを改変せず、本番の制約を緩めません。host の checkout を読めない場合は、写しを手で作らず停止して親に戻します (親が該当 commit のファイルを渡します)。
- **署名 (SA-06)**: 署名ベクトルからの Digest・Host・request target・署名文字列の導出の一致、一時鍵での OpenSSL による検証と aws-lc-rs との署名のバイト一致の結果を示します。秘密鍵・JWT の秘密鍵を repo に置かないこと (`git ls-files` などで確認) も示します。
- **認可 (SA-04)**: link の状態・Profile と所有者の状態ごと、type ごと (通常 / Delete・Undo) の表の全行、origin の不一致、共通の読み手が確定できない場合の 503 (署名 0 件)、unlink の直後の次の要求での拒否、を別々の試験で示します。加えて**署名 API 側の性質テスト** (Q16b・Q20 の項目 12): 生成した履歴で、署名 API の認可の判定が全件再構成から求めた判定と完全な履歴では一致し、不足のある履歴では 503 で署名 0 件になることを示します。全件再構成は試験で比べるためだけに置き、本番の署名経路には入れません。先行単位の性質テストの再実行では代用しません。
- **計測の証跡と負荷試験 (SA-01・SA-12)**: SA-01 では、実施済みのマイクロベンチ (Q20 の計測の節の参考値) と、event-store-revision-integrity の置換前後の p99 比較の結果を PR に引用します (新たな事前計測は必須にしません)。SA-12 の負荷試験は、測定条件 (環境、CPU 制限、DB、件数、並行度、鍵長、対象 SHA) と値を PR に載せ、暫定値を確定した結果と根拠を書きます。実測のない値を推定で書かず、本番の SLO の認定ではないと明記してください。SLO に届かない場合は、逃げ道を自分で選ばず親へ戻します。
- **未実行の扱い**: 本物の同意フローからの通し試験 (`link-consent-flow`)、ShuttlePub モックの適合、連合 E2E、本番公開前の QA は、この単位の範囲外で、未実行を合格に数えません。
- 全体: `cargo fmt --check`、`cargo clippy`、`cargo test` (ワークスペース全体)、`git diff --check`。

## Related Links

この本文だけで実装の範囲と完了条件が分かるように要点を再掲しています。通信の細部は契約の `spec.md` (写し) を正とします。次は由来の追跡用で、host の記録は子が読む必要はありません (契約の写しを取り込むときだけ host の checkout を読み取り専用で参照します)。

- signing-api の記録 (host `intents/emumet/interviews/signing-api.json`。P0・P1・Q1〜Q26。訂正・追記を含む)。決定の索引 D77〜D91 (host `intents/shuttlepub/decisions/2026-11-29-emumet-signing-api.md`)。人が読む整理 (host `intents/emumet/interview/2026-11-29-signing-api-grill.md`)。
- 契約の正本 (host `intents/shuttlepub/contracts/emumet-signing-api/` の `README.md`・`spec.md`・`fixtures/`、基準 host commit `4654d8e`)。11 章 Open items が O-01〜O-15。
- key-lifecycle Q1〜Q16b と D92〜D101 (host `intents/emumet/interviews/key-lifecycle.json`、`intents/shuttlepub/decisions/2026-11-29-emumet-key-lifecycle.md`)。K2 が署名 API に提供する鍵の契約。
- ADR 0003 (委任署名) (host `intents/emumet/decisions/0003-delegated-signing.md`)。
- 先行単位 (依存): `event-store-revision-integrity` (Emumet #131)、`key-lifecycle-k2` (K2 本体)。並行してよい単位: `link-consent-flow` (Q23)。別単位: `object-proxy`、`api-error-problem-json`、`link-origin-migration` (仮)、`quote-authorization` (仮)、ShuttlePub repo のモック側。

## Knowledge Maintenance

- Intent placement: 署名 API の intent node が domain にまだない (`new_intent_needed: true`: closeout 後に、親が署名 API の node を新設するか既存 node (shuttlepub-link、post-relay) へ統合するかを決める、という意味)。ADR 0003 (委任署名) は参照先であり、書き戻し先の候補でもある。
- ADR candidate: ADR 0003 と、署名 API の実装結果 (台帳、deletion marker、署名経路、`PreparedSigner` の利用) の整合の追記が必要 (親が closeout 時に行う)。決定そのものは D77〜D91 に記録済み。
- Diagram candidate: なし。
- Docs update: 必要。署名 API の運用文書を `docs/` に新設し、契約の写しを `docs/contracts/emumet-signing-api/` に取り込む (手で編集しない)。
- Closeout writeback expected: yes。親が、負荷試験で確定した暫定値、SLO の達成状況、契約の未決 O-01〜O-15 の扱い、実装時の確認結果 (Delete・Undo の例外と origin の照合ほか) を、決定索引・backlog・契約正本の 11 章・ADR 0003 に書き戻す。

## Guide Reachability (G645)

intent-cli のロール向けの新しい導線は追加しません (no role-facing surface)。運営者用コマンド (Emumet の `server` の subcommand) は Emumet の運用文書で引き渡す対象で、intent-cli の guide の導線ではありません。

## Base Branch Policy

Policy: `direct-main`
Expected PR base branch: `main`

子 PR は Emumet の `main` に向けて開きます。PR 本文には `Closes #<この issue の番号>` を含め、実装開始時の `main` の 40 桁 SHA を記録してください。この単位は `event-store-revision-integrity` と `key-lifecycle-k2` が `main` に入った後に着手します (D89、Q19)。`link-consent-flow` とは依存関係がなく並行してよい (Q23) ため、`profile_links` の `client_id` の列が `main` にまだ無い場合の扱いは、上の未決の表のとおりです。

## Additional Required Guidance

- 実装は `ShuttlePub/Emumet` だけで行い、host の packet・intent・queue・runs・契約正本を子リポジトリから編集しないでください。契約に誤りや曖昧さを見つけたら、直さず親に戻してください。
- 宣言外のパスが必要になった場合は、黙って触らず、親に戻してください。
- 記録にない決定を足さないでください。判断が必要な点は、親に戻してください。暫定値を確定値として書かないでください。契約 11 章の O-01〜O-15 に確定値を置かないでください。
- 先行単位 (共通の読み手、K2 の鍵モデル・署名経路) を再実装しないでください。足りなければ停止して親に戻してください。認可のための全件再構成を署名経路に新しく作らないでください。
- 台帳の書き込みを非同期にしないでください (証拠なので取りこぼしを許さない。Q18・Q20)。台帳または marker の書き込みが失敗したら署名を返さず 503 `signing_unavailable` にしてください。
- テスト用 JWT の秘密鍵・Profile 鍵の秘密鍵を repo に置かないでください。試験用の JWKS を本番の信頼設定に入れないでください。
- 連合 E2E・同意フローの通し試験・ShuttlePub モックの適合を、この単位の成功で代用しないでください。
- intent-cli から AI プロバイダを起動しないでください。ワークフローのラベル遷移は intent-cli で行い、手でラベルを編集しないでください。
