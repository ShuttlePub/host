# 0003: ShuttlePub 発の投稿は Emumet が代理署名する(配送・コンテンツは ShuttlePub)

- Status: Accepted (2026-07-22 interview で確認)
- Amended 2026-08-24 (1回目): 配送責務を ShuttlePub へ修正
- Amended 2026-08-24 (2回目): 薄型境界へ再構成。「署名時の投稿記録と Emumet による
  outbox 提供」(1回目 amend で追加)を**撤回**し、コンテンツ保持・配布も ShuttlePub
  に委譲する delegated serving モデルに変更
- Deciders: operator

## Context

ActivityPub のサーバー間配送には HTTP Signature が必要で、署名鍵は AP actor
(= Profile、ADR 0002 amended)に紐づく。投稿データは ShuttlePub 本体が持つが、
秘密鍵は Emumet が管理する。

operator のプロダクト vision(2026-08-24 確認): Emumet は Google Workspace のような
サービス横断アカウント基盤であり、ActivityPub の責務は最大限 ShuttlePub に寄せる。
署名だけが Emumet 側に残る折衷点。

外部制約として、Mastodon / Misskey 現行 main のソース調査(2026-08-24)で以下を確認済み:

- 配信元ホスト/IP と署名者ドメインの照合は存在しない(未登録リレーからの配送も受理)
- Note object の `id` ホストは actor ホストと一致必須(Misskey は activity `id` ホストと
  `attributedTo` 完全一致も要求)。チェックはホストのみでパスは見ない
- object の再取得は request URL == final URL == document `id` の同一ホストを要求
  (Misskey strict)。**302 リダイレクトによる委譲は不可**
- 署名は配送試行・ターゲットごとの動的生成が必須(Misskey は Date ±300秒で拒否、
  署名 `host` は受信側ドメイン)
- Misskey の inbox ペイロード上限は 64KiB

## Decision (現行)

### 鍵と署名

- 署名用秘密鍵は Emumet が Profile ごとに生成・暗号化保管する
  (実装済み: `driver/src/crypto/rsa.rs`)
- ShuttlePub 発の投稿は Emumet が代理で署名する。署名済みリクエストの
  **配送(ファンアウト・送信・再送・配送状態管理)は ShuttlePub がハンドリングする**
- 署名 API は「任意バイト列への署名」ではなく、**狭い形に限定する**:
  - 入力: profile 指定 + 配送先 URL + 送信する正確な body バイト列
    (→ 2026-11-29 の訂正を参照: profile と link はトークンの claim が正。要求は `{body, inboxes, scheme?}`)
  - Emumet が `Date` / `Digest` / `Host` / `keyId` / 署名対象ヘッダリストを生成し、
    署名済みヘッダを返す。呼び出し側に署名文字列の構築を許さない
    (→ 2026-11-29 の訂正を参照: 応答の `headers` は `Host` を除く全ヘッダ。`Host` は署名した URL から ShuttlePub が決める)
  - **配送試行ごと・ターゲットごとに呼ぶ**(事前署名の使い回しは不可)
  - wire contract: ShuttlePub は返却された body/ヘッダを byte-exact で送信する。
    外向きペイロードは 64KiB 上限(Misskey 互換 + DoS 防止)
- 認可は **Profile スコープの link capability**(shuttlepub-link 参照):
  - リンク時に `sign:post` 等の scope を付与。unlink で即時失効
    (→ 2026-11-29 の訂正を参照: scope 名は D71 の許可名 (`emumet:sign` など)。unlink で止まるのは Delete・Undo 以外 (D91))
  - request-time の構造検証は最小限: capability 有効性 / POST・HTTPS・canonical URL /
    body は JSON Activity で `actor` が対象 Profile に一致 / Create・Update では
    `attributedTo` 一致・ID が当該 link の namespace 内 / MVP で許可する Activity type
    のみ受理
  - 事前登録・digest 照合・履歴管理・内容の意味検証は行わない
    (→ 2026-11-29 の訂正を参照: 追加したのは、証拠用の台帳 (本文なし。digest・時刻などだけ) へ同期で記録することだけ (D88)。事前登録や、過去の digest との照合を署名の条件にするものではない。台帳と deletion marker 以外の履歴管理と事前照合は追加しない。内容の意味検証は行わない点も変わらない)
    (=「capability を持つ ShuttlePub はその Profile として投稿できる」という
    信頼委譲を明示的に受け入れる。operator 判断 2026-08-24)
- 鍵運用モデル: 起動時に KEK/マスターシークレットで unlock し、復号鍵はプロセス内の
  bounded キャッシュ(TTL・上限付き)に保持。署名要求ごとの KDF 復号は
  fan-out × retry で CPU 枯渇するため採用しない
  (→ 2026-11-29 の訂正を参照: 既存の `sign_as_profile` は毎回 KDF で復号しており、この方針と矛盾する。Profile 鍵のキャッシュで置き換える (D89)。置き換えは K2 の範囲 (D92)。→ 2026-11-29 の key-lifecycle の追記も参照)

### ID とコンテンツ配布

- Activity / Note の `id` は Emumet ドメイン上の **リンクごとの名前空間**:
  `https://emumet.example/objects/<link-id>/<local-id>`
  - `link-id` は Emumet 発行の opaque ID。再利用禁止・発行時に Profile に固定
  - `local-id` は ShuttlePub が採番(衝突は名前空間分離で構造的に防止)
  - `local-id` は URL-safe な opaque segment に制限(path traversal / normalization 差異対策)
- **投稿コンテンツは Emumet に保存しない**(1回目 amend の「署名時記録」を撤回)。
  (→ 2026-11-29 の訂正を参照: 本文は保存しないまま、署名した Activity の台帳 (digest のみ) を残す (D88))
  object / outbox の GET は Emumet ドメインの URL から発行元 ShuttlePub へ
  **透過リバースプロキシ**で配布する(302 は Misskey strict fetch で不可のため)
  - プロキシは document `id` と要求 URL の完全一致、および `attributedTo` の
    正当性を確認する。upstream のリダイレクトは拒否
  - ShuttlePub 障害時は 502 を返す(operator 判断 2026-08-24。キャッシュは将来拡張)
  - **コレクション URL のホスト制約は検証済み(2026-08-24)**: Misskey は actor 検証時に
    outbox/followers/following の異ホスト URL を**アクター文書ごと拒否**する
    (`ApPersonService.validateActor`)。したがってコレクション URL を ShuttlePub ホストに
    直貼りする選択肢は**なし**。outbox もプロキシ配布で確定
    - 補足: Mastodon はリモート outbox のコンテンツを一切 pull しない(push 型)ため、
      outbox プロキシの実負荷は小さい。Misskey は followers/following の文書を
      公開判定のため1回 fetch する(`isPublicCollection`)ので、プロキシは
      コレクション文書を正しく返せる必要がある
    - Mastodon/Misskey のコレクション GET はデフォルトでインスタンス/システム
      アクター署名付き。upstream(ShuttlePub)は署名付き GET を受け付けること
      (署名必須化は不要)
- **deletion marker のみ Emumet に保持する**(operator 判断 2026-08-24):
  署名した Delete について `object_id / profile_id / link_id / deleted_at` を記録し、
  削除済み object の URL には upstream より優先して Tombstone または 410 を返す
  (旧 ShuttlePub による削除済み投稿の復活防止)

## Consequences

- 秘密鍵が ShuttlePub 本体側に出ない
- マスターキーパスワード(KEK)による鍵暗号化が運用要件になる(実装済み)。
  加えて unlock 状態管理・キャッシュ運用・HA での unlock 手段が運用契約に必要
- 配送のリトライ・配送状態の記録は ShuttlePub 側の設計事項
- Emumet 側の外向き投稿受け口 API は不要(署名 API のみで足りる)
- **Emumet 障害は全 ShuttlePub の配送を同時停止させる**(署名が配送の前提のため)。
  ShuttlePub は未署名の配送ジョブを durable queue に保持し、指数 backoff で再試行する。
  署名をキャッシュして持ち越すことは時刻・ターゲット束縛のため不可
- 旧 ShuttlePub の停止・消滅により旧投稿は dereference 不可になる
  (ADR 0002 の保証外として受容。export による移行は将来機能)
- dereference の可用性は常に「Emumet AND 発行元 ShuttlePub」に依存する
- equivocation(同一 ID に別内容)は委譲先 ShuttlePub を信頼するモデルの前提として受容

## Amended 2026-11-18: reset ADR §5 との関係、バッチ化、link の分け方

shuttlepub domain の decisions/2026-11-18-service-concept-and-cross-service-p0.md
(D27・D31・D32・D33) による追記。

- **reset ADR §5 との関係**: [profile-federation-in-place-reset.md](profile-federation-in-place-reset.md)
  §5 の「汎用 Profile 署名 REST API を代替として追加しない」が禁じるのは、任意の入力に
  署名する汎用 API。本 ADR の狭い署名 API (capability で認可し、配送先 URL と送る
  body に対して宛先ごとに署名する) は別物で、追加してよい。
- **バッチ化**: 1 回の呼び出しで inbox URL の並びを受け、宛先ごとの署名済みヘッダを
  まとめて返す形を認める。「署名は配送試行・宛先ごと」「使い回し不可」は変えない
  (Date ±300 秒の制約があるので、バッチは今から送る分だけにする)。
  宛先は相手の sharedInbox を優先し、なければ個別の inbox とし、inbox URL で重複を除く
  (sharedInbox を持たない実装があるため)。
- **link**: 認可の根拠になる link は「ホーム」と「参加」に分かれ、参加の link も
  信頼モード① (署名のみ) 以上で `sign:post` を持つ (ADR 0002 の 2026-11-18 追記)。
  ID の名前空間は引き続き link ごと。
- **サービス間認証**: Hydra を使っている間は DCR。Emumet は client_id と ShuttlePub の
  origin の対応を持つ (将来 OpenID Federation へ移る際の付け替えに使う)。
  → 同日の shuttlepub D36-D41 で、対応表を Emumet と Stellar のどちらが持つかは未決に戻した。
- **方針のみ・要確認**: Mastodon / Misskey 以外の実装が「署名者 = Emumet、送信元 =
  ShuttlePub」を受理するかは未確認。ShuttlePub の実装が進み次第、連合 E2E で確かめる。
  SLO (p99 100ms) は負荷試験で確かめる。

## Links

- [features/post-relay](../features/post-relay/overview.md)
- [features/shuttlepub-link](../features/shuttlepub-link/overview.md)
- [0002](0002-account-address-on-emumet-domain.md)

## Amended 2026-11-21: 内向き転送の一時保管 (限定例外)

shuttlepub domain の decisions/2026-11-21-emumet-p1-open-items.md (D61-D66) と、契約
`intents/shuttlepub/contracts/emumet-post-relay/v1.md` による追記。

- 「投稿コンテンツは Emumet に保存しない」は、外向きの配布 (object / outbox のプロキシ) について維持する。
- **限定例外 (operator 判断 2026-11-21)**: 内向き転送の**恒久失敗**と、受信から **72 時間の打ち切り**だけ、
  受信した元の Activity (envelope の raw bytes) を終端から **30 日間**、復旧用に隔離して保持する。
  運営者が同じ envelope・receipt・宛先のまま人手で再配送できる。本文なしの要約 1 件も同じ 30 日残す。
- 成功と取消 (link 解除・退会) では、job・試行履歴・本文を消し、配送ごとの行を残さない。link 解除・退会では
  隔離中の本文も消す。
- 隔離した本文は投稿の保存・検索・通常の配信に使わない。受付済みの本文を、新着の受付のために 30 日より前に
  自動で破棄しない (容量が足りないときは新着を拒否する)。
- 2026-08-25 の「72h で打ち切り、監査記録は 30 日保管」は、監査記録に加えて本文もこの例外で 30 日保持する形に具体化する。

## Amended 2026-11-29: 署名 API の grill (session `signing-api`) による訂正

[shuttlepub の decisions/2026-11-29-emumet-signing-api.md](../../shuttlepub/decisions/2026-11-29-emumet-signing-api.md) (D77-D91) と、
`intents/emumet/interviews/signing-api.json` による追記・訂正。上の本文は 2026-11-29 より前の記録として残し、
食い違う箇所には「→ 2026-11-29 の訂正を参照」の注記を入れた。

- **scope 名** (Q1、Q6a、Q7。D81・D82): 上の `sign:post` 表記は、D71 の許可名 (`emumet:sign` など) に読み替える。最初は `trust_mode=3` の束を付与し、許可の細かい区別と参加 link は後続。
  認可の根拠は `profile_links`。照合は、呼び出し元の origin と link の origin の一致、link が active、Profile と所有者が停止・BAN 中でない、の 3 点。
  (→ 2026-12-15 の訂正を参照: [D102・D103・D104・D110](../../shuttlepub/decisions/2026-12-15-emumet-link-consent-flow.md)。「最初は `trust_mode=3` の束」は、署名・受け取り・コレクションの許可の列と、非公開の設定に改めた (旧 trust_mode=3 の link は非公開オフで移す)。
  Profile の選び方と再同意は D102・D104。トークンに `grant_id` を足し、署名 API が照合する。再同意では (subject, client) の Hydra 一括失効をしない (D110))
- **認証** (Q6a、Q7、Q9。D82): Hydra の OAuth (authorization code) の同意で link を作り、トークンは link 単位の JWT。claim は `link_id`、Profile の actor URL、scope。
  署名 API は JWKS でローカル検証し、毎回 DB で link の状態を照合する。リプレイ対策は置かない (Q6b)。
- **要求と応答の形** (Q12、Q12b、Q13。D84・D85): 要求は `{body, inboxes, scheme?}`。応答の宛先ごとに `inbox`・`scheme`・`key_id`・`valid_until`・`headers` (`Host` 以外の全ヘッダ)。
  当面は Cavage `rsa-sha256` で、署名対象は `(request-target) host date digest` ちょうど。全 type (Create・Update・Delete・Like・EmojiReact・Announce・Undo) を許可する。
- **バッチ** (Q16。D87): 上の 2026-11-18 の追記の「バッチ化」を、最初の単位から実装する (暫定の上限 20)。宛先の検査は文法と方針だけ (Q14。D85)。
- **deletion marker** (Q13、Q18。D85・D88): 署名した Delete について、署名の前に同期で記録する (冪等、期限なし)。object プロキシが読む。
- **台帳** (Q18。D88): 本文は保存しないまま、署名した Activity の台帳 (activity_id、type、link_id、profile_id、本文の digest (SHA-256)、最初に署名した時刻、宛先数 (累計)) を、証拠用に同期で記録する。
  上の「事前登録・digest 照合・履歴管理は行わない」の訂正の対象は、この台帳への記録だけ。台帳は証拠として残すもので、事前登録や過去の digest との照合を署名の条件にしない。
  台帳と deletion marker (Q13) 以外の履歴管理と事前照合は、追加しない。「内容の意味検証は行わない」は変えない。
  保管は、既定 90 日 (設定値。開いている通報が参照する行は通報が閉じるまで)。Account や投稿を削除したあとも、保管期間内は証拠として残す。この点は、プライバシーの説明に記載する。
  「投稿コンテンツは Emumet に保存しない」は、この台帳が本文を含まないので維持する (deletion marker と、2026-11-21 の隔離の限定例外はそのまま)。
- **unlink・停止の後** (Q21。D91): link の解除後、および Profile や所有者の停止・BAN 中でも、Delete と Undo だけは署名する (対象はトークンの claim の `link_id` の名前空間内)。
- **サービス間認証** (Q10、Q11。D83): 上の 2026-11-18 の追記の「Emumet は client_id と ShuttlePub の origin の対応を持つ」は、暫定では Hydra の client の `metadata.origin` が正本
  (運営者が管理 API で登録)。最終形では Stellar が受付口と対応表を持つ。link は同意フローでのみ作る。
- **鍵** (Q19、Q20b。D89): 既存の `sign_as_profile` の毎回 KDF の復号は、上の「鍵運用モデル」と矛盾している。Profile 鍵のキャッシュ (`PreparedSigner`、有界、TTL) で置き換える。
  鍵の更新・失効の操作 (K2) は別単位で、範囲を Profile 鍵にも広げる。暗号実装は aws-lc-rs に移行する (範囲は K2 の grill (`key-lifecycle`) と署名 API の単位で決める)。
- **互換** (P1-prerelease、Q4、Q5。D78-D80): 本番公開 (運営者の宣言) までは、署名 API に版も unstable も付けず、互換を維持しない。
- **エラー** (Q15。D86): RFC 9457 (`application/problem+json`)。所有者の停止の詳細は外に出さず、`profile_unavailable` に一本化する。
- **SLO** (Q16、Q16b、Q17、Q20。D87・D90): 上の 2026-11-18 の「SLO (p99 100ms) は負荷試験で確かめる」を、要求あたりで測る形に具体化した。レート制限は署名 1 件を 1 単位とする。

## Amended 2026-11-29: 鍵の更新・失効 K2 の grill (session `key-lifecycle`) による追記

[shuttlepub の decisions/2026-11-29-emumet-key-lifecycle.md](../../shuttlepub/decisions/2026-11-29-emumet-key-lifecycle.md) (D92-D101) と、
`intents/emumet/interviews/key-lifecycle.json` による追記。上の本文は書き換えていない。細部は json の該当回答を正とする。

- **鍵運用モデル** (Q1。D92): 復号済みの鍵を持つキャッシュ (`PreparedSigner`、無効化を含む) と、`sign_as_profile` の置き換えは、K2 の範囲。署名 API は K2 の成果を使うだけ。
- **暗号実装と鍵長** (Q12、Q13。D100): RSA の処理は aws-lc-rs に移し、Profile 鍵と instance 鍵は RSA-3072。上の「署名用秘密鍵は … `driver/src/crypto/rsa.rs`」の実装は、この方針で置き換わる。
- **鍵の状態と keyId** (Q2、Q3。D93): active / retired / revoked と revision。keyId は鍵ごとに `{actor}#key-{opaque}` で、再利用しない。
- **鍵の公開形式** (Q4、Q16。D94): Profile actor は `publicKey` に active な RSA 鍵 1 本、retired などは `assertionMethod`。instance actor は `publicKey` の配列。
- **ローテーション** (Q5、Q6、Q16。D95・D96): Profile 鍵はロック型、instance 鍵は事前公開型。

## Amended 2026-12-19: 鍵の管理・管理者認証・認証刷新 (フロー C) の確定による追記

[shuttlepub の decisions/2026-12-19-emumet-key-admin-auth-flow.md](../../shuttlepub/decisions/2026-12-19-emumet-key-admin-auth-flow.md) (D122-D132) による追記。上の本文と、上の Amended 節は書き換えていない。食い違うときは、2026-12-19 の決定が優先する。

- **一括ローテーションと旧鍵の保持** (D122): 旧鍵は約 1 日後に失効させる (Profile 鍵と instance 鍵)。
- **すぐ失効** (D123): 「すぐ失効」を選んだときと、鍵を作り直したときは、旧鍵をすぐに失効させる。
- **/admin と本人確認** (D125、D126): /admin の全画面で 2 段階認証を必須にする。admin でない人には 404 を返す。重要な操作の前の本人確認は、直前 15 分以内に確認済みなら省く。
- **認証刷新** (D127、D128): パスワードを廃止する。新規登録とログインは passkey かメールの一時コードで行い、2 段目は認証アプリ (TOTP) かリカバリーコード。
- **NIST** (D132): 製品上の 2 段階認証と、NIST の AAL は分けて書く。「メール＋TOTP」を NIST AAL2 と書かない。

## Amended 2027-01-02: E1 (`key-lifecycle-k2`) の実装結果による追記

Emumet PR #141 (squash `83bb478`、2026-12-25 マージ) の実装結果。決定は変えていない。上の本文と、上の Amended 節は書き換えていない。
計測と連合 E2E の結果は [evidence](../evidence/2026-12-25-key-lifecycle-k2.md) にある。

- **署名要求ごとの KDF 復号はしない**: 「鍵運用モデル」のとおりになった。復号した鍵は、プロセス内の cache に `(key id, revision)` ごとに持つ (TTL 15 分、上限 1024 件。同じ鍵の同時の読み込みは 1 回にまとめる)。
- **`sign_as_profile` の置き換え**: 名前は残り、中身が `select_signing_key` で鍵を選ぶ形に替わった。Profile の配送も同じ選び方を使う。
- **`PreparedSigner` を使うのは instance 鍵だけ**: 2026-11-29 の追記は Profile 鍵のキャッシュを `PreparedSigner` としていたが、実装の Profile 鍵は、復号済みの PEM を cache に持ち、署名のたびに parse する (KDF は走らない)。
- **判定の順序と失効**: 署名のたびに、cache より先に DB の状態を見る。active な鍵がない、縮退中、ロック中、復号不能の印がある、のどれかなら、cache に鍵があっても署名しない。失効の commit の後に始まる判定は、その鍵を返さない。判定を終えた後に完了する署名と送信は、保証の外。
- **縮退**: 使える active の鍵が 1 本もないプロセスは縮退する。署名・配送・自己修復を止め、鍵を作り直さない。配送は試行に数えない。起動は止めず、復旧の操作を受け付ける。
- **暗号実装**: RSA は aws-lc-rs 1.18.1 (FIPS なし) に移り、本番の依存から `rsa` crate が外れた。新しい鍵は RSA-3072。実装は `driver/src/crypto/rsa.rs` と `aws_rsa.rs`。
- **まだないもの**: ShuttlePub 向けの署名 API の endpoint (`signing-api`)。この鍵の選び方を使う側として、後で作る。
