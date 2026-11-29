## Goal

Emumet の Profile 鍵と instance 鍵について、**更新と失効の状態を、署名・actor 文書・配送・運営操作で一致させます** (K2 本体)。引き渡すのは鍵テーブルだけではありません。次のすべてです: 鍵モデルと既存 `sign_as_profile` の置き換え、Profile のロック型ローテーション、instance の事前公開型ローテーション、RSA 処理の aws-lc-rs への移行と RSA-3072、運営向けの管理 API、自動テスト、連合 E2E、計測、インシデント対応の手順書。後続の署名 API はこの鍵選択と署名不可の契約を使うだけで、復号・ローテーションを再実装しません。

## Why This Slice Exists Now

- 入れ替えた鍵を相手に伝えられないと、ローテーションも失効も漏えい対策として機能しません。Mastodon は相手の鍵を保存し、検証に成功している間は取り直しません。鍵の変更を安全に取り込ませるには、どの実装でも旧鍵で署名した Update(Person) が必要です (Q4 の調査、ソースを読んだ上での推論)。ところが Emumet が配送できるのは Follow・Accept・Reject・Undo・Block の 5 種だけです。
- 基準版では、Profile 鍵の keyId は `#main-key` 固定で、`sign_as_profile` は署名のたびに Argon2 で鍵を復号します (委任署名の方針 ADR 0003 は「署名要求ごとの KDF 復号は採用しない」)。失効と、復号済み鍵のキャッシュの無効化は、1 つの単位で設計・試験する必要があります。
- 後続の署名 API は、K2 本体の鍵選択・署名不可の契約・キャッシュを前提に作ります。本番公開の宣言の前提条件 (D79 の 6) には、K2 本体と K2 運営画面の両方の完了が必要です。この単位は前者で、`event-store-revision-integrity` と互いに独立しており、並行してよいものとして計画されています (`dependencies: []`)。

## Current Observed State

調査基準: Emumet origin/main `439f7470990afbb79f286824fd59bb2b413a943a`。子は実装開始時の `main` の 40 桁 SHA を PR に記録してください。K1・P1 post-relay は統合済みです。

- **Profile 鍵**: keyId は `#main-key` 固定。未失効鍵の部分 unique index (`profile_signing_keys_one_active_per_profile`) はあるが `key_id_uri` 自体は一意でない。`revoke` は `revoked_at` を入れるだけで retired の状態はない。`application/src/profile_signing_key.rs` の `sign_as_profile` は毎回 KDF で復号する。`ensure_profile_signing_keys` は起動時の一回限りの生成の名残。通常の Profile 配送に鍵変更の Update(Person) はない。
- **instance 鍵**: `/ap/instance` は既に `publicKey` 配列を返す。`application/src/instance_identity.rs` は復号済み `PreparedSigner` (上限 2、TTL 15 分) を持つが、鍵が `SigningAlgorithm::Rsa2048` でなければ `UnsupportedAlgorithm` として拒否する (RSA-3072 にするには直す必要がある)。**これは既存の RSA-2048 の鍵にも及びます** (コードを読んだ結論で、実行による観測ではありません。`application/src/instance_identity.rs:88-114,403-440`): `ensure_instance_identity` (:403-440) は、既存の identity があれば `select_active_key` (:88-114) で active 鍵を検証して再利用し、鍵を生成しません (:419-421。生成するのは identity も鍵もない初回だけ、:426-)。したがって、検証を RSA-3072 に固定するだけでは、既存の正常な 2048 の active 鍵が `UnsupportedAlgorithm` (:111-113) で拒否され、その環境は起動を拒否される経路になります。起動時は、復号できない・壊れた instance 鍵を再生成せず起動を拒否する。
- **Profile 配送の分類 (基準観測)**: `kernel/src/entity/profile_graph/delivery_policy.rs:71-74` の `classify` は、**408 を Transient、429 を Transient**、500〜599 を Transient、それ以外の 400〜499 (**401 を含む**) を Permanent にしている。401 だけがこの分類を変える対象で、408・429 はすでに Transient であり、変えない。
- **暗号依存**: 本番の `rsa` crate は `driver/Cargo.toml:24` (ルートの `Cargo.toml` にはない)。`server/Cargo.toml` の `rsa` は dev-dependencies (試験用)。
- **RSA-3072 の既存 PoC**: Mastodon v4.6.2 と Iceshrimp v2026.5.1 が RSA-3072 の鍵を取り込んだ証拠 (相手 actor の鍵は test-mode で注入) です。**切替後の配送と keyId の更新を確認する K-Q15 の E2E ではありません。** Misskey・GoToSocial は実機で未確認です。
- DB を使う試験は `DATABASE_URL` 不在で skip されます。汎用の `check` (共有 workflow `check.yml`) は `cargo test` を DB なしで実行し、DB 付きなのは汎用の `check-driver` (`test-psql.yml`) だけです。application・server の DB 試験は、専用の job で skip 0 件を検査しない限り CI で走りません。既存の専用 job の例は `home-links.yml:20-38` (application と server の DB 試験を実行し、passed 1 件以上・ignored 0 件を検査している) です。対象のテストが実際に走ったことを、名前と件数で示してください。
- **認証の現状**: `server/src/auth.rs:54-62` の `AuthClaims` は `iss`・`sub`・`aud`・`exp` だけを取り込み、`auth_time` を取り込んでいません (`server/src`・`application/src` に `auth_time` の参照はありません)。Q8 の直前再認証 (`max_age` と `auth_time` の検証) は、このままでは検証できません (下の未決・未確認の表)。
- **契約の写し**: Emumet の `docs/contracts/` の写しは host `b068e16` (v1 revision 3) のスナップショットで、RSA-3072 と未知 keyId の取り直しの追記を含みません (In Scope の「契約の写し」)。

## Accepted Baseline You May Assume

- 細部は key-lifecycle の記録 (Q1〜Q16b) が決定済みです。この本文に書かれていない決定を足さないでください。「推奨 (記録にない)」と付いた項目は、記録にない親の提案で、必須の仕様ではありません。
- **K2 本体と K2 運営画面の 2 段**です。運営画面 (emumet-web の `/admin` の鍵管理画面と admin の MFA (AAL2) の必須化) と認証刷新は別単位で、`auth-renewal-mfa` の後です。署名 API は K2 本体を待ちますが、運営画面は待ちません。
- 暫定値は **すべて暫定**です。Profile の余裕 2 分・上限 30 分・retired 保持 7 日・通常操作間隔 24 時間・401 再送 3 回は K2-10 で測って決め直します。再認証 5 分 (Q8) と instance の待ち 15 分・保持 7 日 (Q16) は別の暫定値です。
- instance 鍵の ShuttlePub 側の取り直し (知らない keyId を受けたら instance actor 文書を取り直す) の実装と細則は、ShuttlePub repo の別単位が担当します (key-lifecycle Q16b)。**15 分・7 日の決め直しは K2 本体の完了条件に含みません。**
- 相手の actor・鍵の取得 (署名付き GET、相手鍵のキャッシュ、検証失敗時の再取得、受信 Update(Person) の取り込み) は別の 1 つの単位です (Q14)。ただし**相手の `publicKey` が単体でも配列でも解決できること**は K2 本体の仕事です (Q4)。

## Target Repo / Path / Part

Repository: `ShuttlePub/Emumet`

- Target paths: `kernel/, application/, driver/, server/, migrations/, Cargo.toml, Cargo.lock, docs/, e2e/, compose.ap-e2e.yml, flake.nix, openapi.json, .github/workflows/`

Target part: 鍵・配送・管理の接点。crate 全体を宣言しても、編集目的は次に限ります。

| 面 | 含める接点 |
|---|---|
| 暗号・保存 | `driver/Cargo.toml` の本番 `rsa` 依存と workspace の Cargo ファイル、`driver/src/crypto/`、`driver/src/http_signing/`、`driver/src/database/postgres.rs` と `postgres/` 以下の鍵ストア、鍵の migration。`server/` 等の試験用依存と本番依存グラフを区別する |
| 利用側・配送 | `application/src/profile_signing_key.rs`、`application/src/instance_identity.rs`、`application/src/service/profile_relationship/delivery.rs`、`kernel/src/activitypub.rs`、`kernel/src/entity/profile_graph/delivery_policy.rs`、`application/src/service/activitypub/remote_actor.rs`、`server/src/route/activitypub/{profile_actor,instance_actor}.rs`、起動時処理と配送 worker |
| 管理・試験 | `server/` の管理 API・認証・ルータ・DI・API 試験。公開 API 記述に変更が生じる場合の生成物 `openapi.json`。運用手順書と契約の写しは `docs/`、連合試験は `server/tests/`・`e2e/`・`compose.ap-e2e.yml`。`flake.nix` は `nix develop` ビルドに必要な場合だけ。試験を通すために不要な環境変更までは求めない |
| CI | DB 試験が既定の CI では skip されるため、専用の job (skip 0 件を検査する) を `.github/workflows/` に追加・更新してよい |

**宣言外のパスが必要になったら、黙って触らず親に戻してください。** DB 試験が既定の CI で skip されるため、CI が通っていても宣言外の変更は検査されていない可能性があります (例: `CLAUDE.md` の Master Key Password の節に記述変更が必要になった場合は、親に戻す)。

## In Scope

以下は**担当面であって PR 内の実装順ではありません**。ただし、Profile と instance それぞれの鍵切替の順は仕様です (Q5・Q16)。

- **鍵モデル・署名 (Q2・Q3)**: active は署名・公開、retired は公開のみ、revoked は署名も公開もしない。`(所有者, scheme)` ごとに active は最大 1 本 (instance 鍵にも適用)。最初の既存 `#main-key` は保持し、新しい鍵は `{actor}#key-{opaque}` で再利用せず、`key_id_uri` は一意 (UNIQUE)。署名時は DB の active 鍵に基づいて選択し、復号済み `PreparedSigner` は有界・TTL 付きで、keyId と鍵の revision で無効化する。この鍵の revision は `event-store-revision-integrity` の `stream_revision` とは別のもの。`sign_as_profile` を置き換える (署名ごとの Argon2 KDF をやめる)。
- **Profile のロック型ローテーション (Q5・Q6)**: 対象の署名をロックし、署名不可 (`503 signing_unavailable` と `Retry-After` の契約) にし、Emumet 自身の**通常の Profile 配送キュー**を止める (post-relay などは含めない)。新 RSA 鍵を `owner` 付きの単一 `publicKey`、旧鍵を `assertionMethod` に置き、**旧鍵で署名した Update(Person)** をフォロワーとフォロー先だけに配送する。全宛先の 2xx か打切りを待ち、余裕 (暫定 2 分) を置く。ロックの上限は暫定 30 分。新 active・旧 retired の切替は同一 transaction で行い、ロックを解除する。retired の鍵は `assertionMethod` に載せたまま保持期間 (暫定 7 日) を置いて revoked にする。平常時の retired・非 RSA 鍵は FEP-521a の `assertionMethod`、revoked は非公開。有効鍵を欠く失効中の actor は 404 で、削除を意味する 410 にはしない。
- **instance の事前公開型ローテーション (Q16)**: 新しい鍵を `/ap/instance` の `publicKey` 配列に先に加えて公開し (署名には使わない)、受け手のキャッシュ期間 (暫定 15 分) を待って署名鍵を切り替え、旧鍵を retired にし、保持期間 (暫定 7 日) の後に revoked にする。Profile のロック型は使わず、post-relay の配送は止めない。Q7・Q8 の単体の運営操作 (対象 `instance`) でも、Q9 の全鍵一括ローテーションでも、instance 鍵にはこの手順を使います (Q16 の規則)。既存の RSA-2048 の active 鍵を持つ環境も、この切替を通じて RSA-3072 に到達させます (起動時の自動再生成は足しません。K2-13 (7))。
- **暗号移行・回復 (Q12・Q13)**: RSA の生成・署名・`PreparedSigner`・検証を aws-lc-rs 1.18.1 以降 (非 FIPS) に移し、本番依存から `rsa` crate を外す。Profile 鍵・instance 鍵は RSA-3072、公開鍵は SPKI (注意: `public_key().as_ref()` は PKCS#1 で SPKI ではない)、秘密鍵は PKCS#8 で、平文出力を直ちに暗号化して保存する。Ed25519 の検証は変更しない。**aws-lc-rs で読めない既存形式の鍵は変換せず、移行手順で一度だけ作り直す** (Q12)。これは、通常運用で復号に失敗した鍵を自動再生成する許可ではない (Q10)。DB の `algorithm` ラベル (`rsa2048`) と型名 `Rsa2048*` は鍵長に合った表現へ直す。方式と鍵長を替えられる**下地**を作る (Q13): `(所有者, scheme)` ごとの鍵、`assertionMethod`、署名経路での scheme の指定 (未指定は既定の方式)、鍵長のパラメータ化 (既定は RSA-3072)。新しい scheme (署名方式) の追加と、後続の署名 API の endpoint (代理署名) は作らない。K2 の運営向けの管理 API (key-lifecycle Q15 ⑤・K2-12) は範囲内。
- **鍵の自己修復・復号不能・再暗号化 (Q10)**: active な鍵を持たない Profile だけを起動時と定期点検で自動生成する。監査は actor を system とし「自己修復」と記録、admin に通知、Update(Person) は配らない。鍵の行があっても復号できない状態は自動修復せず、署名は `signing_unavailable` として記録し admin に警告する。鍵ごとに「どの版のマスターパスワードで暗号化したか」を記録し、再設定は中断しても再開でき、その間は新旧どちらのパスワードでも開ける。instance 鍵には自己修復を広げない。
- **401 の再送 (Q11)**: Profile 配送の 401 を新たに再送対象に加え、少数回 (暫定 3 回)・指数的な間隔で打ち切る。401 以外の分類は変えない。
- **相手の `publicKey` の配列解決 (Q4)**: `kernel/src/activitypub.rs` の `Actor.public_key` と `application/src/service/activitypub/remote_actor.rs` の受信解決。
- **運営向けの管理 API (Q7〜Q10)**: `administrate` 限定。対象・新旧 keyId・配送先件数・想定ロック時間のプレビューと、状態に結び付けた確認トークン (状態が変わっていれば拒否)、対象識別子 (`@username` または `instance`) の手入力、理由の必須化、直前の再認証 (`max_age` と `auth_time`、暫定 5 分以内) を実行時に API 側で強制する。開始・各段階・中断・完了を操作者付きで監査し、同一対象の操作間隔を制限 (暫定 24 時間) し、実施後に全 admin へ通知する。復旧の道具として、流量を絞った**全鍵一括ローテーション** (instance 鍵には Q16 の事前公開型を使う) と、鍵を変えずに行う**マスターパスワード再設定**を用意する。この 2 操作は間隔制限だけが例外 (その他の防止措置は適用)。復号できない・破損した個別の鍵は、運営者が対象鍵を作り直す操作で直す (Update(Person) は送らない)。この操作も同じ防止措置で守られる管理 API の操作として用意する (Q10 の「運営画面から」を、運営画面が別単位であるため API の操作と読んだもの。**推奨・記録にない**)。対象が `instance` の単体のローテーション (Q7・Q8) も、全鍵一括ローテーション (Q9) の instance 鍵の部分も、Profile のロック型ではなく事前公開型 (Q16) で行う (K2-13 (6))。即時失効の専用経路・CLI のサブコマンドは作らない。
- **テスト・E2E・計測・手順書 (Q15)**: 下の AC のとおり。
- **契約の写し (Q13・Q16)**: post-relay の host 正本には、RSA-3072 と未知 keyId の取り直しが追記済みです。Emumet の `docs/contracts/post-relay-v1.snapshot.json` は host `b068e16` (v1 revision 3) の写しで、**この追記を含みません**。写しを更新する基準の host commit は、`v1.md` に追記が入っている最新の commit **`e3654ab54dc4357806f6f2791717a03f5d671b3d`** です (`v1.md`・`v1.schema.json`・`v1.constants.json`・`fixtures/` は、この commit と host main で同一)。追記の要点 (この本文だけで分かるように再掲): (i) instance 鍵は RSA-3072 (`v1.md` §5 の「RSA-2048 keys」はこれに読み替える)、(ii) 知らない keyId を受け取った受け手は instance actor 文書を取り直す (回数・間隔は未決。既存の失敗応答 401 `unknown_key` は変えない。取り直しの実装は ShuttlePub 側)、(iii) instance 鍵の事前公開型のローテーションに新しい契約項目は要らず、instance actor 文書は `publicKey` を配列のまま保つ。
  - **手順** (C0 `emumet-p1-relay-contract` と同じ。子は host を編集しない): (1) host の checkout を読み取り専用で参照し、commit `e3654ab54dc4357806f6f2791717a03f5d671b3d` の `v1.md` → `post-relay-v1.md`、`v1.schema.json` → `post-relay-v1.schema.json`、`v1.constants.json` → `post-relay-v1.constants.json`、`fixtures/` → `post-relay-v1-fixtures/` を `docs/contracts/` へそのまま写す。(2) `post-relay-v1.snapshot.json` の `host_commit` と各ファイルの `sha256` を更新する (記録する手順そのものは `P1-prerelease` で判断保留。既存の snapshot の形式に従い、新しい手順を決めない)。(3) host の checkout の対応ファイルと `cmp` で一致することを PR に示す。(4) **子が host の checkout を読めない場合は、写しを手で作らず、停止して親に戻す** (親が該当 commit のファイルを渡す)。
  - fixture 一式の再生成は必須にしない (Emumet の fixture 鍵は RSA-2048 の公開鍵のままで、既存の `key_index_is_consistent` 試験はその前提)。**写しの更新と、Emumet の実際の署名・公開鍵の適合試験は別の証跡**です (K2-13)。
- 子は Emumet の実装・手順書・契約の写し・適合試験を担当します。ShuttlePub 側の再取得を Emumet PR の差分にせず、子の試験の成功だけで受け手の実装も完了したとは報告しません。

## Out Of Scope

- emumet-web の `/admin` 画面、admin の MFA (AAL2) の必須化・認証刷新 (別単位。`auth-renewal-mfa` の後)。
- 所有者 (Profile の持ち主) 向けの操作 (運用開始後に判断)、鍵管理の CLI、即時失効の専用経路、署名 API の HTTP endpoint (代理署名。後続の署名 API 単位。K2 の運営向けの管理 API (Q15 ⑤・K2-12) は範囲内で、これに含まない)。
- 相手 actor の署名付き GET、相手鍵のキャッシュ、検証失敗時の再取得、受信 Update(Person) の取り込み (Q14 の別単位)。ただし `publicKey` の単体／配列の受信解決は範囲内。
- ShuttlePub 側の instance actor 文書の取り直し (ShuttlePub repo の別単位。Q16b)。
- instance の待ち 15 分・保持 7 日の決め直し (K2 本体の完了条件に含めない。Q16b)。
- 親の host 状態 (packet・intent・ADR・契約正本・queue) の編集。独立して merge すべき変更が見つかったら、途中の merge を完了と扱わず、親に単位の切り直しを戻す (1 単位は 1 issue・1 完了 PR)。

| 未決・未確認 | 扱い |
|---|---|
| 管理 API が検証する access token に `auth_time` が載るか (供給元・値) | Q8 の `max_age` による直前再認証と `auth_time` の検証は要件。実 token で供給元・値を確かめる。確認できなければ危険な操作を許可せず、親に戻す。MFA の延期を、再認証の延期に読み替えない |
| マスターパスワード再設定の入力方法 (新旧パスワードの渡し方、API か起動時処理か) | 記録にない。実装時に確認し、新しい決定が必要なら親に戻す |
| 既存鍵の保存形式、`algorithm`・`Rsa2048*` の表記、旧鍵で署名できない場合の相手側の回復 | 実データの形式・実装・試験で確認する。破損を形式非対応と推定しない。旧鍵で署名できなければ Update(Person) による相手の回復は保証しない |
| Misskey・GoToSocial の RSA-3072 受理 | 実機未確認。連合 E2E の確認項目に残す。K-Q15 が名指しする Mastodon・Iceshrimp の切替試験とは分ける |
| authorized fetch が必要な相手との連合試験 | 別単位 (Q14) が前提になる場合は、試験の前提として親に報告する。未実行を合格に数えない |

## Standalone Child Issue Contract

この issue の子 PR は、Emumet で、(1) active/retired/revoked と `(所有者, scheme)` ごとの active 最大 1 本・`{actor}#key-{opaque}` の一意で再利用しない keyId を持つ鍵モデルと、`sign_as_profile` を置き換える DB の active 鍵に基づく署名選択・有界 TTL 付き `PreparedSigner` キャッシュ、(2) 署名をロックし通常の Profile 配送キューを止めて旧鍵署名の Update(Person) をフォロワー・フォロー先へ配送する Profile のロック型ローテーションと、事前公開してから切り替える post-relay を止めない instance 鍵のローテーション (単体の運営操作と全鍵一括ローテーションの両方の入口で。既存の RSA-2048 の鍵からの移行を含む)、(3) RSA 処理の aws-lc-rs への移行 (本番依存から `rsa` を除去、RSA-3072、SPKI、PKCS#8 の即時暗号化)、(4) 欠損のみの自己修復・マスターパスワードの版と再開・401 の再送・相手 `publicKey` の配列解決、(5) 防止措置を API 側で強制する `administrate` 限定の管理 API と、全鍵一括ローテーション・マスターパスワード再設定の道具、(6) 自動テスト・Mastodon と Iceshrimp での連合 E2E・計測・インシデント対応手順書を提供します。運営画面・MFA・相手鍵の取得・ShuttlePub 側の取り直しは含みません。この issue を読むだけで実装・検証・closeout 判断ができるよう、前提・範囲・証跡をこの本文に含めています。

## Acceptance Criteria

AC の ID は `packet.yaml` と同じです。**K2-01〜08 が key-lifecycle Q15「1. 自動テスト」の 8 項目に順に対応**し、K2-09〜12 は同回答の完了条件 2〜5、K2-13 は Q16 の instance 固有の条件です。PR 本文では各 AC に、対応する証跡 (テスト名・出力・SHA) を載せてください。

- **K2-01 状態遷移と一意性。** DB 試験で、active は署名・公開、retired は公開のみ、revoked は署名も公開もしないことを検証する。`(所有者, scheme)` ごとに active は最大 1 本、keyId は `{actor}#key-{opaque}` で一意・非再利用 (`key_id_uri` に UNIQUE)。移行で既存の最初の `#main-key` を保持する。Profile 作成と初回鍵生成、切替時の新旧の更新は、それぞれ同一 transaction で原子的に行う。
- **K2-02 Profile ロック型の 4 点。** (1) ロック中は署名不可 (`503 signing_unavailable` と `Retry-After` の契約)、(2) 通常の Profile 配送キューが止まる、(3) 旧鍵で署名した Update(Person) がフォロワー・フォロー先だけに配送される、(4) 宛先の待ちに上限がある、を**別々に** assert する。余裕時間、新 active・旧 retired の同一 transaction での切替と解除、保持期間後の revoked、actor 文書の表現 (`publicKey` は `owner` 付きの単一オブジェクト、旧鍵は `assertionMethod`、revoked は非公開、有効鍵を欠く失効中の actor は 404 で 410 にしない) も検証する。K2 は後続の署名 API の endpoint (代理署名) を作らない (K2 の運営向けの管理 API は K2-12 の範囲内)。
  - **推奨 (記録にない)**: K2 は署名の HTTP endpoint (後続の署名 API 単位) を作らないため、(1) の `503 signing_unavailable`＋`Retry-After` は、後続の署名 API が写す契約として、アプリケーション層 (署名ユースケースのエラーの種別と待ち時間の値) で assert する。HTTP 層の 503 の assert は署名 API 単位で行う。
  - **推奨 (記録にない)**: ロック状態は、再起動や複数プロセスをまたいで一貫すること (DB 上の状態として保持し、別プロセスからも署名不可と配送停止が観測できる) も試験する。
- **K2-03 復号済みキャッシュの無効化。** `sign_as_profile` を置き換え、署名ごとの Argon2 KDF をなくす。`PreparedSigner` は有界・TTL 付きで、キャッシュを温めた後も DB の active 選択を尊重し、keyId と鍵の revision の変更・失効後に古い signer を再利用しない。
- **K2-04 欠損のみ自己修復。** `ensure_profile_signing_keys` を置き換え、active 鍵を持たない **Profile のみ**を起動時・定期に生成する。system 監査と admin 通知を行い、**Update(Person) は配送しない**。既存行が復号不能なら再生成せず `signing_unavailable` と admin 警告。instance 鍵に広げない。
- **K2-05 再暗号化の版と再開。** 鍵ごとにマスターパスワードの版を記録する。再設定の中断後、混在する新旧の版を読み分け、鍵・keyId を変えずに再開・完了できる。途中状態を破損扱いして鍵を捨てない。
- **K2-06 401 の再送分類。** Profile 配送の **401 を新たに再送対象に加える** (少数回・指数的な間隔で打ち切る)。**408・429 を含め、401 以外の現行の分類は変えない。** 基準観測: `kernel/src/entity/profile_graph/delivery_policy.rs:71-74` で 408 と 429 はすでに Transient、それ以外の 4xx は Permanent。成功・上限到達・401 以外の 4xx を区別する配送試験を置く。
- **K2-07 相手の `publicKey` の配列解決。** 同じ受信経路で、単一オブジェクトと配列の両方を解決できる。送信側は Profile で `owner` 付き単体、instance で配列を維持し、相手の実装名で出し分けない。
- **K2-08 RSA 移行の相互検証・出力・長さ。** aws-lc-rs と OpenSSL の**双方向**の署名検証、**SPKI 出力、Profile・instance の RSA-3072** を確認する。鍵入出力の往復、PKCS#8 の即時暗号化、読めない既存形式の一度限りの再生成、本番依存からの `rsa` crate の除去 (依存グラフで確認)、`nix develop` でのビルドも確認する。**方式と鍵長を替えられる下地** (Q13) として、`(所有者, scheme)` ごとの鍵 (K2-01)、`assertionMethod` (K2-02)、署名経路での scheme の指定 (未指定は既定の方式)、鍵長のパラメータ化 (既定は RSA-3072) があることを示す。新しい scheme (署名方式) の追加と、後続の署名 API の endpoint (代理署名) は作らない。K2 の運営向けの管理 API (key-lifecycle Q15 ⑤・K2-12) は範囲内。DB の `algorithm` ラベルと型名 `Rsa2048*` は鍵長に合った表現へ直す。
- **K2-09 連合 E2E (K2 の E2E)。** Mastodon **と** Iceshrimp のそれぞれで実際にローテーションし、**切替後の Follow と Create の成功、相手側の新 keyId** を確認する。少数の Profile と instance 鍵を含めて、Q9 の全鍵一括ローテーションを通す。instance 鍵の事前公開型 (Q16) についての証跡は K2-13 (6) を参照し、ここでは重複して求めない (instance 鍵の受け手は連合 E2E の相手ではなく ShuttlePub)。Mastodon の tombstone と D85 の削除整合性への影響を観測・記録する。この E2E は K2 の E2E であり、D79 の前提条件 (2)「連合 E2E の全通過」とは別。Mastodon と Iceshrimp の試験が未実行なら合格に数えない。**推奨 (記録にない)**: 相手 actor の取得を扱う別単位 (Q14) の完了を待たずに実施できる、という整理。
- **K2-10 計測と暫定値の再決定。** ロック時間と一括ローテーションの所要時間・配送停止時間を実測する。Profile の**余裕 2 分、上限 30 分、retired 保持 7 日、通常操作間隔 24 時間、401 再送 3 回**はすべて暫定で、維持・変更の根拠を残す。Q8 の再認証 5 分も暫定だが、この 5 項目とは別。
  - **推奨 (記録にない)**: 計測前に Profile 数、宛先数、相手の版、並行度、成功・打切りの構成、計測の始終点を固定し、暫定値を再評価できる形にする。少数 Profile の一括試験から本番の停止時間を断定しない。
- **K2-11 インシデント対応手順書。** 手順書で、再構築後の全鍵一括ローテーション、鍵を変えないマスターパスワード再設定、復号不能時の切り分けを追える。全体の設定誤り・再暗号化の中断・個別破損を区別し、設定復旧や再開で済む鍵を再生成しない。次の **2 つの手動の復旧経路**を載せる (Q10): (i) パスワードを失い控えもないときの、**全鍵の一括ローテーション**、(ii) 本当に破損したときの、**運営者による対象鍵の作り直し**。どちらも旧鍵で署名できないため Update(Person) は送れず、**旧鍵で署名できない場合、Update(Person) で相手側が回復することは保証できない** (相手側の回復は実装しだい)と明記する。禁止するのは自動での作り直しだけで、これらの手動の経路は禁止しない。
- **K2-12 管理 API の防止措置。** Q8 のうち MFA の検証以外を API 側で強制する。権限不足、古い再認証、確認トークンの欠落・状態変更、対象不一致、理由欠落、通常操作の間隔違反が拒否されること、操作者付き監査・全 admin 通知、Q9 の間隔制限の例外 (全鍵一括ローテーションとマスターパスワード再設定だけ) を検証する。対象が `instance` の単体の操作 (Q7・Q8) と、全鍵一括ローテーション (Q9) の instance 鍵の部分は、事前公開型 (Q16) の手順に入る。この 2 つの入口が事前公開型になることの証跡は K2-13 (6) に置く。
- **K2-13 instance の無停止切替。** (1) 事前公開の間 (新しい鍵を `publicKey` 配列に加えた後、切替前) は新しい鍵で署名しない、(2) 切替中も post-relay を止めない、(3) 旧鍵が retired から revoked へ遷移する、(4) 待ち時間と保持期間を設定値にする、(5) 契約の写しと整合している、(6) 運営操作の 2 つの入口の両方が事前公開型である、(7) 既存の RSA-2048 の instance 鍵から RSA-3072 へ移行できる、を検証する。(6)(7) は下の子項目に示す。(5) は次の **2 つを別々の証跡**として示す: **(5a) 再 snapshot**: `docs/contracts/` を host commit `e3654ab54dc4357806f6f2791717a03f5d671b3d` に合わせて写し直し、`post-relay-v1.snapshot.json` の `host_commit` と各 `sha256` を更新し、host の checkout の対応ファイルと `cmp` で一致することを示す。**(5b) 適合試験**: Emumet の**実際の**外側署名と公開鍵が新しい契約に適合することを試験する (instance 鍵は RSA-3072、keyId は `{origin}/ap/instance#key-{opaque}`、instance actor 文書は `publicKey` の配列、外側署名は Cavage `rsa-sha256` で `(request-target) host date digest`。実際の `/ap/instance` の文書と実際の送信署名を使い、keyId で選んだ公開鍵で検証する)。**古い写し (`b068e16`) のままで既存の試験が通っても、K2-13 の証拠にならない。****15 分・7 日の決め直しは K2 本体の完了条件に含めない** (key-lifecycle Q16b)。
  - **(6) 2 つの入口 (Q16 の規則)**: Q16 は、Q7・Q8 の単体の運営操作 (対象 `instance`) でも、Q9 の全鍵一括ローテーションでも、instance 鍵には事前公開型を使うと定めています。**両方の入口から**起動した試験で、それぞれ (i) 新しい鍵が `publicKey` 配列に先に加わり、署名鍵が**その事前公開した鍵に切り替わる** (事前公開の間は新しい鍵で署名しない。(1))、(ii) 切替中も post-relay が止まらない (Profile のロック型を使わない。(2)) ことを示す。どちらか一方の入口だけの証跡では足りません。15 分・7 日の決め直しは足さない (Q16b)。
  - **(7) 既存の RSA-2048 の instance 鍵からの移行**: 新規環境で最初から RSA-3072 が生成される試験とは**別の証跡**として、既存の正常な RSA-2048 の active 鍵を持つ環境 (Current Observed State のとおり、起動時に検証されて再利用される) から出発し、Q16 の切替を通じて active が RSA-3072 に到達すること、**切替後の実際の署名と公開鍵が新しい契約に適合すること** ((5b) と同じ項目を、移行後の鍵で検証する) を示す。検証を 3072 に固定するだけでは既存の 2048 鍵の環境が起動を拒否される (Current Observed State) ため、既存の 2048 鍵の環境が起動を拒否されずに切替へ到達できることもこの証跡に含める。起動時の自動再生成や、記録にない移行順序は足さない。
  - **推奨 (記録にない)**: 移行の途中の状態 (事前公開の間は active が 2048 のまま、切替後は旧 2048 鍵が retired) での再起動でも、2048 鍵を理由に起動が拒否されないことを試験する。

## Verification

- **自動テスト (K2-01〜08)**: DB を使う試験は `DATABASE_URL` を設定して実行し、passed の件数・failed 0・**ignored (skip) 0** を示してください。`DATABASE_URL` 不在で skip された結果は証拠になりません。actual counts pasted。application・server の DB 試験は、`.github/workflows/` の専用 job (既存例: `lint-and-test.yml`、`post-relay-storage.yml`) で skip 0 件を検査してください。
- **依存グラフ (K2-08)**: `cargo tree` などで、本番 (非 dev) 依存グラフから `rsa` crate が除かれていること、aws-lc-rs が 1.18.1 以降・非 FIPS であることを示してください。actual output pasted。
- **連合 E2E (K2-09)**: 相手のバージョン、実行手順、切替前後の Follow・Create の結果、相手側の新 keyId の確認、Mastodon の tombstone の観測を記録します。実行できなかった項目は未実行と書き、合格に数えないでください。
- **計測 (K2-10)**: 測定条件と値を PR に載せます。暫定値を維持するか変更するかの結論と根拠を書きます。実測のない値を推定で書かないでください。
- **契約の写し (K2-13)**: (5a) 再 snapshot (host commit `e3654ab54dc4357806f6f2791717a03f5d671b3d`、`cmp` の結果、`nix develop -c cargo test -p server --test post_relay_contract` が新しい `snapshot.json` で通ること) と、(5b) Emumet の実際の署名・公開鍵の適合試験 (RSA-3072 の instance 鍵、keyId、`publicKey` 配列、外側署名の検証) を、別々に提示してください。古い写しのまま既存の試験が通っただけでは、K2-13 の証拠になりません。
- **instance 鍵の入口と移行 (K2-13 の (6)(7))**: 単体の運営操作と全鍵一括ローテーションのそれぞれで、事前公開した鍵への切替と post-relay の継続を示してください。既存の RSA-2048 の鍵を持つ環境からの移行は、新規生成の試験とは別に、切替後の実署名と公開鍵の適合まで示してください。
- **検証の境界**: DB migration 前後の試験、署名・配送・管理の自動試験、依存グラフ、連合 E2E、計測結果は別々に提示します。
- 全体: `cargo fmt --check`、`cargo clippy`、`cargo test` (ワークスペース全体)、`git diff --check`。

## Related Links

この本文だけで実装できるよう要点を再掲しています。次は由来の追跡用で、host の記録は子が読む必要はありません。

- key-lifecycle Q1〜Q16b (host `intents/emumet/interviews/key-lifecycle.json`)。決定の索引 D92〜D101 (host `intents/shuttlepub/decisions/2026-11-29-emumet-key-lifecycle.md`)。
- Q13 の既存 PoC とその限界 (host `intents/emumet/evidence/key-lifecycle/README.md`)。
- post-relay 契約の追記 (RSA-3072、未知 keyId の取り直し) (host `intents/shuttlepub/contracts/emumet-post-relay/README.md`)。
- ADR 0003 (委任署名) (host `intents/emumet/decisions/0003-delegated-signing.md`)。signing-api Q19・Q20b (署名 API が K2 に求める契約)。
- 並行してよい単位: `event-store-revision-integrity`。後続: `signing-api` (この単位と revision 整合性の後)。別単位: K2 運営画面 (`auth-renewal-mfa` の後)、相手の actor・鍵の取得 (Q14)、ShuttlePub 側の instance 鍵の取り直し (ShuttlePub repo)。

## Knowledge Maintenance

- Intent placement: 鍵の更新・失効の intent node が domain にまだない (`new_intent_needed: true`: closeout 後に、親が鍵運用の node を新設するか既存 node へ統合するかを決める、という意味)。ADR 0003 (委任署名) は参照先であり、書き戻し先の候補でもある。
- ADR candidate: ADR 0003 の「署名要求ごとの KDF 復号は採用しない」と、K2 の実装結果 (`sign_as_profile` の置き換え、`PreparedSigner` のキャッシュと失効) の整合の追記が必要 (親が closeout 時に行う)。決定そのものは D92〜D101 に記録済み。
- Diagram candidate: なし。
- Docs update: 必要。インシデント対応の手順書を `docs/` に新設し、`docs/instance-identity.md` を RSA-3072・事前公開型の切替に合わせて更新する。契約の写し (`docs/contracts/`) は再 snapshot で合わせる。
- Closeout writeback expected: yes。親が、E2E と計測の結果、暫定値の結論、Misskey・GoToSocial の未確認事項、鍵運用の intent を、決定索引・backlog・契約正本に書き戻す。

## Guide Reachability (G645)

intent-cli のロール向けの新しい導線は追加しません (no role-facing surface)。これは運営向けの手順書を不要にする指定ではありません。インシデント対応の手順書 (K2-11) は `docs/` に置いて引き渡します。

## Base Branch Policy

Policy: `direct-main`
Expected PR base branch: `main`

子 PR は Emumet の `main` に向けて開きます。PR 本文には `Closes #<この issue の番号>` を含め、実装開始時の `main` の 40 桁 SHA を記録してください。`event-store-revision-integrity` と並行する場合の**推奨 (記録にない)**: イベント表と鍵表の migration を別ファイルにして番号を調整し、後から統合する側が最新 `main` 上の両方の接点 (`driver/src/database/postgres.rs`、migration、DI、Profile 鍵の試験内のイベント fixture、post-relay の回帰) を再試験する。これは依存関係や PR の順序を強制するものではありません。

## Additional Required Guidance

- 実装は `ShuttlePub/Emumet` だけで行い、host の packet・intent・queue・runs・契約正本を子リポジトリから編集しないでください。
- 宣言外のパスが必要になった場合は、黙って触らず、親に戻してください。
- 記録にない決定を足さないでください。判断が必要な点は、親に戻してください。暫定値を確定値として書かないでください。
- 運営画面・MFA・相手鍵の取得・ShuttlePub 側の取り直しに広げないでください。連合 E2E で未実行の項目を合格に数えないでください。
- 復号に失敗した鍵を**自動で**作り直さないでください (Q10 の自動修復の対象は、active な鍵を持たない Profile の欠損だけです)。読めない既存形式の鍵を変換せず移行手順で一度だけ作り直す (Q12) のは、Q10 の自動修復の規則とは別の扱いで、この移行を自動で行うかどうかは記録になく、この issue では断定しません。運営者が手動で行う復旧 (全鍵の一括ローテーション、対象鍵の作り直し) は禁止ではなく、K2-11 の手順書に載せます。
- intent-cli から AI プロバイダを起動しないでください。ワークフローのラベル遷移は intent-cli で行い、手でラベルを編集しないでください。
