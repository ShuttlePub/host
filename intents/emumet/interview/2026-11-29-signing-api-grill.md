# Interview: signing-api grill (2026-11-29)

chat-first の grill セッションで記録。CLI セッション記録:
`intents/emumet/interviews/signing-api.json` (P0-backcompat、P1-prerelease、Q1〜Q21。Q6b は削除、Q2 は取り消し)。
この文書は、人が読むための整理である。**正は json の回答 (訂正の節を含む)**。食い違いがあれば json が正。

対象: ShuttlePub 向けの代理署名 API (Emumet が、link を持つ ShuttlePub の求めに応じて、Profile の鍵で
HTTP 署名を作って返す API)。ADR [0003](../decisions/0003-delegated-signing.md) で決まっていることは聞き直さず、
未決の点だけを聞いた。

この grill で決めたことを反映する先 (D77〜、ADR の訂正、契約、feature、backlog) は、
[2026-11-29-emumet-signing-api.md](../../shuttlepub/decisions/2026-11-29-emumet-signing-api.md) にまとめた。

## 全体の前提 (P0・P1)

### P0-backcompat

開発中で利用者がいないので、後方互換は容赦なく切り捨てる。互換のための残置物 (移行期間・旧経路・互換シム) は
見つけ次第切る。旧 Account 署名 API (`/internal/v1/accounts/{id}/sign` と `.../public-key`) の 410 ルートは、
新しい署名 API の実装時に削除する。

### P1-prerelease = A

サービス全体の本番公開 (ロードマップ P4 の、リリース前 QA・相互運用確認を経た本番デプロイ) までは、次のとおりにする。

- 経路には unstable も版番号も付けない (例: `/internal/emumet/sign`)。
- 契約は、host の正本と fixture・署名ベクトルを 1 つにまとめる仕組み (D61) だけ残す。互換が崩れる変更をしてもよく、
  その場合は正本と両方の実装を同時に直す。
- D72 の unstable 指定と、契約の snapshot rule の「v1 不変・互換が崩れたら新しい版」は、この決定で上書きする。
- 版付けは、本番公開のときに初めて行う。
- Emumet の初回リリース (CalVer タグ・GHCR 公開) は開発用の配布物で、互換性維持の起点ではない。
- 残す方針: D61 の正本・fixture と、D68 の `POST_RELAY_INBOX_ENABLED` 既定オフ。
- **判断保留**: 写しに commit・checksum を記録する手順。
- 削除済み AP オブジェクトの 410・Tombstone は、プロトコル上の正しい挙動なので対象外。

## Q1: 署名の許可の根拠は何か?

**Answer**: A. 既存の `profile_links` を根拠にする。有効なホーム link (trust_mode 3) を持つ origin だけが、その Profile
として署名できる。照合は 3 点: (1) 呼び出し元の origin と link の origin の一致、(2) link が active、
(3) Profile と所有者が停止・BAN 中でない。unlink すると署名はすぐ止まる。D71 の許可の細かい区別 (`emumet:sign` など)
と参加 link は後続。静的な設定表は、ユーザー主権 (本人が link を許可・解除する) を満たさないので採らない。

注: 「unlink で署名はすぐ止まる」には、Q21 により Delete と Undo の例外がある。

## Q2: link を問い合わせる API を作るか?

**Answer**: 当初は A (作る)。Q6a=C1 で見直しになり、**Q8=A で取り消し**。問い合わせ API は作らない。
ADR 0003 の `sign:post` 表記と features/shuttlepub-link の解除時の挙動の記述が D71 (8) と食い違っている点は、
この grill の終了時にまとめて直す (W4・W7)。

## Q3: 契約の正本はどこに置くか?

**Answer**: P1-prerelease の帰結 (個別には聞いていない)。正本は host の `intents/shuttlepub/contracts/` 配下に置く
(D61 と同じ形式で、本文・schema・fixture・署名ベクトル)。経路に unstable・版は付けない。ShuttlePub のモックと
Emumet の実装は、同じ fixture を通る適合テストを持つ。(訂正: 「link 問い合わせ API」は Q8 で取り消された)

## Q4: 版付けと互換性維持は、いつ始めるか?

**Answer**: A. 運営者が「本番公開の宣言」を host に決定記録として commit した時点。前提条件は 6 つ:

1. ロードマップ P4 の QA (D41) が完了している
2. 連合 E2E がすべて通っている
3. 本番デプロイが完了している
4. 互換規則 (Q5) が確定している
5. object プロキシ (`/objects/<link-id>/…` への GET への応答と、deletion marker の読み出し) が完成している (Q13 由来)
6. K2 (Profile 鍵を含む、鍵の更新・失効) が完成している (Q19 由来)

Emumet の初回リリースノートに「本番公開前の版は互換性を保証しない」と書く。「P4」は、ロードマップ P4 と、
Emumet の `profile-federation-in-place-cutover` の P4 で名前が衝突しているので、判定では必ず出典を付ける。

## Q5: 互換規則の骨子

**Answer**: B. 骨子を今確定し、併存期間・廃止手順は暫定値を置いて、本番公開の直前に確定する。

- 判断の基準: 「古い実装の相手が、そのまま動き続けるか」。判断が割れる変更は、壊す変更として扱う。
- 壊す変更 (6 項目): 経路・フィールドの削除、フィールドの意味の変更、署名対象ヘッダの変更、必須フィールドの追加、
  再試行の分類が変わるエラーの意味の変更、body の byte-exact な扱いの変更。
- 壊さない変更 (2 項目): 任意フィールドの追加、受け手が既知の分類 (4xx・5xx) で扱える新しいエラーコードの追加。
- 暫定値 (ユーザー指定): 新旧併存は最短 1 ヶ月。廃止は 3 段階 (非推奨化 → 410 Gone → 削除)、各段階は最短 1 ヶ月。
- 版の表し方: エンドポイントの版は経路 (例: `/internal/v1/emumet/sign`、`/api/v1/...`)。本文の形の版 (post-relay
  envelope の `version` など) は本文のフィールド。ヘッダでの版指定は使わない。この規則は本番公開 (Q4) の後に適用する。
- 対象範囲: 署名 API、転送契約 (post-relay)、Emumet の `/api/v1` (shuttlepub-frontends が OpenAPI を pin して使う)。
  (訂正: 「link 問い合わせ API」は Q8 で取り消された)
- 非推奨の警告: `deprecated: true` に加え、`Deprecation` (RFC 9745)、`Sunset` (RFC 8594)、
  `Link: <移行案内>; rel="deprecation"`。`Warning` は使わない (RFC 9111 で廃止)。

## Q6a: 呼び出し元の認証は何か?

**Answer**: C のうち C1。Hydra OAuth + DCR で、link 登録を OAuth の同意 (authorization code) として扱う。
流れは、ShuttlePub が接続を要求 → 本人が Emumet の同意画面 (D31) で許可 → `profile_links` に link が作られる →
ShuttlePub は link に結び付いたトークンを受け取る (scope は D71 の許可名)。署名 API は scope と link の状態を確認する。
Q1 は維持する。ユーザーの判断: 「Ory が止まると署名も止まる」は短所にならない (Ory が止まればログインもできない)。
(訂正: 「unlink するとトークンは失効する」は誤り。Q9 が正)

## Q6b: (削除)

Q6a=C1 で、呼び出し元の認証が HTTP 署名からベアラートークンに変わったので、リプレイ対策 (Date 窓・重複拒否) の質問は
前提を失った。ベアラートークンと TLS で守る。DPoP・mTLS は、公開後に必要になれば Q5 の規則で足す。
(訂正: 署名 API は台帳・marker・バケットに書くが、どれも冪等か、再送の影響がトークンの消費に限られる。結論は変わらない)

## Q7: トークンの単位と、link の特定

**Answer**: A. link 単位の JWT。同意 1 回につき link 1 つとトークン 1 組。accept 時に `session.access_token` で
`link_id`、Profile の actor URL、scope (D71 の許可名) の claim を付ける。署名 API は JWKS でローカル検証し、
毎回 DB で link の状態を照合する (Q1 の 3 点)。Hydra の consent の revoke は (subject, client) 単位か subject 単位で、
link 単位の失効はできないので、unlink の即時反映には毎回の DB 照合が要る (Hydra v2.3.0 のソースで確認)。
実装時の確認: remembered consent (link の同意は remember=false にする設計が必要と思われる)。

## Q8: ShuttlePub は link_id をどう知るか?

**Answer**: A. access token の claim から知る。問い合わせ API は作らない (Q2 は取り消し)。link の ID は解除まで変わらず、
解除すると新しい同意で新しい link_id になるので、世代の追跡は不要。解除の検知は署名 API のエラー (link が非 active) で足りる。
訂正: 当初の「unlink 時の Hydra revoke で refresh も失敗する」は誤り。revoke は (subject, client) 単位で、
他の link に波及する。結論 A は変わらない。

## Q9: トークンの寿命と失効

**Answer**: A. access token は短寿命 (現行の dev 設定は 1h)、refresh はスライド式、絶対上限は設けない。
失効は毎回の DB 照合で担保する。BAN・停止は link を保留にするだけで、ID と世代は変えない (解除で署名も再開)。
Account の Deactivated は link を無効にし、再有効化しても復活しない (再同意が要る)。Hydra の revoke は、
その (subject, client) の最後の active link を解除したときだけ best-effort で行う。Ory 停止中は、有効な access token の間は署名できる。
実装時の確認: 並行 refresh の競合、JWKS の初回取得 (再起動直後に Hydra が止まっている場合)、remembered consent。

## Q10: client の登録と origin の対応表

**Answer**: A (暫定と最終形を分ける)。

- 暫定 (Stellar ができるまで): 運営者が Hydra の管理 API で client を登録する。署名用の client の要件は、運営者だけが登録する、scope は固定、
  `skip_consent=false`、grant は authorization_code と refresh_token の 2 つだけ、`metadata.origin` は必須。
  既存の `register-hydra-client.ts` は `skip_consent: true` なので、参考にするのは管理 API の呼び方だけで、設定の値は同じにしない。
  対応表の正本は client の `metadata.origin`。受付口は作らない。
- 最終形: Stellar が open registration の受付口と対応表を持つ。Emumet は「検証済みの origin」として受け取るだけ (D52)。
- `POST_RELAY_ALLOWED_ORIGINS` の「link 登録の許可」という用途は廃止する。SSRF・DNS の適格性検証は残す。
  転送の許可を `emumet:receive.inbox` に置き換える作業は別単位。
- Stellar の設計に引き継ぐリスク 5 点: 似た origin による同意フィッシング、大量登録と使われない client の掃除、
  `redirect_uris` の正規化の検証漏れ、悪意ある client への対処が事後になること、(対策案) origin の主表示・
  同一 origin の複数 client・受付口のレート制限。

## Q11: link の作り方

**Answer**: A. link は同意フロー (authorization code) でのみ作る。`POST /api/v1/profiles/{nanoid}/links` は削除し、
`GET` (一覧) と `DELETE` (解除) は本人 API として残す。承認時に同じ transaction で link を作り、Q7 の claim を付ける。
origin は client の `metadata.origin` (Q10) から決める。同意画面で Profile を選ぶ。link の同意は remember=false。
最初は `trust_mode=3` の束を付与する (D71 の許可の分割は後続)。すでに active なホームを持つ Profile は選択できないか、エラー。
E2E は Hydra 上のテスト client に書き換える。FE (emumet-web) の Profile 選択の作業は、実装単位を分けるとき含める。
実装時の確認: コード未交換の link の扱い、同意画面の変更範囲。

## Q12: 署名方式

**Answer**: A. 当面は Cavage `rsa-sha256` だけ。署名対象は `(request-target) host date digest` ちょうど。
Digest (`SHA-256=<base64>`) は Emumet が計算する。方式を差し替えられる契約にする (宛先ごとの `scheme`、要求で方式を指定する余地、
鍵は Profile ごとに複数持てる前提)。ML-DSA・Ed25519 は、広く受理されるようになったら FEP-521a (assertionMethod) で足す。
各実装 (Mastodon・Iceshrimp・GoToSocial・Akkoma・Misskey・Sharkey) の対応状況は json に記録した。未確定の項目は D41 の QA で確認する。

## Q12b: 応答の形

**Answer**: A. 応答の宛先ごとに `inbox`、`scheme`、`key_id`、`valid_until`、`headers` (`Host` 以外の全ヘッダ)。
`inbox` は要求の canonical な URL を同じ文字列で返し、ShuttlePub はその URL にそのまま POST する。
ShuttlePub は `headers` を解釈せずそのまま付け、`scheme` と `key_id` を意味づけに使わない。
`valid_until` は Emumet が決める送信期限で、ShuttlePub は期限を過ぎたら再署名する (この義務は確定)。期限の長さ (現行は署名から 60 秒) は
暫定の提案値で、契約の定数として確定する (義務とは別)。要求に省略可の `scheme`
(未対応は宛先ごとに `scheme_not_supported`)。`Date` は宛先ごとの署名時点の時刻 (NTP は Emumet の運用要件)。
`Host` の導出の差異 (ポートの省略・IDN・末尾のドット) は、fixture の導出ベクトルで押さえる (Q20)。
方式追加時に直す点: Emumet の既存の RFC 9421 の署名処理 (`driver/src/http_signing/signer.rs`) は本文 digest を束縛していない
(D41 の QA の確認項目)。

## Q13: 許可する Activity type と検証

**Answer**: A. 最初の単位で、Create・Update・Delete・Like・EmojiReact・Announce・Undo の全 type を許可する。
引用は、引用フィールドを持つ Create(Note)。Delete は署名時に deletion marker (`object_id / profile_id / link_id / deleted_at`、冪等) を記録する。
marker を読む object プロキシは別単位 (Q4 の前提条件 5)。共通の検証: 64KiB 以下の JSON オブジェクト、`actor` とトークンの claim の一致、
`id` が `https://{emumet}/objects/{link_id}/{local-id}` で `link_id` が claim と一致し、すべての Activity で `local-id` が URL-safe な単一のセグメント、type の許可リスト。
Create・Update は、`object.id` が同じ link の名前空間に属し、`attributedTo` が `actor` と一致すること。内容の意味は検証しない (ADR 0003)。要求は `{body, inboxes, scheme?}` で、`profile_actor` と `link_id` は持たない
(トークンの claim が正)。実装時の確認: JSON の重複キー、`object.type` の範囲、EmojiReact と Like の shape (Misskey 互換)。

## Q14: 宛先 URL の検査

**Answer**: A. 文法と方針だけを検査する (I/O なし。DNS は解決しない)。`https` のみ、canonical な形、IP リテラルと `localhost` の拒否。
Profile の domain block に当たる inbox の host は `inbox_not_allowed`。ただし Delete と Undo は常に署名する。Emumet 自身の host は許可。
宛先ごとのコードは `inbox_invalid`、`inbox_not_allowed`、`scheme_not_supported`、`signing_unavailable`。
ユーザーの判断: 署名させられるのは、ユーザーが許可したサーバーでの投稿の署名なので、inbox の偽装を理由にした DNS 検証は筋違い。
実装時の確認: sharedInbox の host とのずれ、URL の長さの上限とポートの範囲。

## Q15: エラーの形と再試行の分類

**Answer**: RFC 9457 (`application/problem+json`、拡張メンバー `code`)。署名 API に加え、Emumet の API 全体 (`/api/v1` を含む) に
そろえる (shuttlepub-frontends の BFF の修正も含める。互換は持たない)。再試行の分類表は、要求全体 12 行・宛先ごと 4 行
(json の Q15 を参照。Q16・Q20・Q21 による訂正を含む)。所有者の停止の詳細は外に出さず、`profile_unavailable` に一本化する。
停止中の投稿は、解除後も配送しない。実装時の確認: ShuttlePub 側のタイムアウトと SLO、`profile_unavailable` の打ち切り。
経緯: 親が当初推した独自の `{error, message}` を、ユーザーの指摘で RFC 9457 に改めた。

## Q16: バッチ

**Answer**: A. 最初の単位からバッチに対応する。上限は設定値で、暫定は 20 件 (負荷試験で確定)。超過は RFC 9457 の 422 + `code: too_many_inboxes`。
SLO (p99 100ms、エラー率 0.1% 未満) は要求あたりで測る (宛先数が上限以内の要求が対象)。エラー率の分子は 5xx と宛先ごとの
`signing_unavailable`、分母は処理した署名要求の総数。4xx と 429 は分子に含めない。測定区間は Q16 を参照する。上限を下げる変更は互換を壊す変更 (Q5。確定済み)。
未確定なのは、暫定 20 件の最終値だけで、負荷試験で決める (Q20)。

## Q16b: 認可の照合の方式

**Answer**: A. 非同期の projection と反映済みの revision を読み、差分のイベントだけ読み足して追いつく。不足は fail closed。
署名 API、S1 の送信許可、link の登録・解除・移管の全件再構成の経路をすべて置き換える。性質テストで projection と再構成の一致を担保する。
前提: 先行単位「イベントストアの revision 整合性の修正」(`stream_revision`、`applied_revision`、同じスナップショットでの照合。
対象集約は Account・Profile・Metadata・AccountReport・ProfileTransferRequest)。origin/main `439f747` の調査で、I2 (連番性)・I3 (集約内の
コミット順)・I5 が崩れていると分かった (根拠は json の Q16b)。

## Q17: レート制限

**Answer**: A (改訂あり)。署名 1 件 (宛先 1 つ) を 1 単位とするトークンバケット。link 単位と全体の 2 段。バッチは宛先数ぶんを一括で消費し、
足りなければ要求全体を 429 `rate_limited` + `Retry-After` で拒否する。暫定値は、全体が 1,000 署名/秒/コア (Q20b。aws-lc-rs を前提に維持する)、
link 単位が持続 100 署名/秒・バースト 1,000 署名 (単位は署名数で、コア当たりかどうかは記録にない)。共有バケットへの値の設定方法と最終値は、負荷試験で決める (Q20)。**改訂**: 状態の置き場所を、プロセス内から、既存の post-relay の PostgreSQL 共有トークンバケットの再利用に変更した
(DB の更新は 1 要求につき 1 回)。当初の「プロセス内」は、既存の共有バケットの見落としだった。

## Q18: 監査

**Answer**: A'. 成功は (link, 1 時間, Activity type) ごとの集計だけ。拒否は集計と、セキュリティ上意味のあるものだけ本文なしの事象行。
集計はプロセス内に溜めて数秒ごとにまとめて書く (最善努力)。deletion marker は同期で書き、期限なし。読み出しは運営者用コマンド。
**追加 (A')**: 署名した Activity の台帳 (Activity 1 件につき 1 行: activity_id、type、link_id、profile_id、本文の digest (SHA-256)、最初に署名した時刻、宛先数)。
要求ごとに `ON CONFLICT` で upsert し、同期で書く (宛先数は累計)。D64 の「件数比例の行を残さない」からの意図した逸脱。
台帳の保管は、既定 90 日 (設定値。開いている通報が参照する行は通報が閉じるまで)。Account や投稿を削除したあとも、保管期間内は証拠として残す。
この点は、プライバシーの説明に記載する。集計と事象行は 30 日。ユーザーの判断: HTTP 署名は配送時だけのもので、
言い分が食い違ったとき、取得して照合するだけでは真偽を決められない。中立な記録を持てるのは署名者の Emumet だけ。
(訂正: 「DB の書き込みを足さない」は集計に限る)

## Q19: K2 (鍵の更新・失効) との境界

**Answer**: A. Profile 鍵の更新・失効の操作は別単位 (K2)。署名 API は契約 5 点を持つ: (1) `scheme` に合う失効していない鍵を選び、`key_id` は
鍵の行の値 (決め打ちしない)、(2) 失効した鍵は使わない (毎回 DB で active の key id を決める)、(3) 復号済みの鍵は Profile 鍵のキャッシュ
(`PreparedSigner`、有界、TTL) に持ち、KDF は署名の経路で回さない、(4) 有効な鍵がなければ宛先ごとに `signing_unavailable`、
(5) 発行済みの署名は `valid_until` で自然に失効する。加えて、K2 の範囲を instance 鍵から Profile 鍵にも広げ、詳細は別の grill
(`key-lifecycle`) で決める。実装の順序は、先行単位「revision 整合性の修正」と「K2」(互いに独立なので並行) → 署名 API。
既存の `sign_as_profile` (毎回 KDF) の置き換えをどちらの単位に置くかは、K2 の grill で決める。

## Q20: 検証 (受け入れ)

**Answer**: A. 測定の項目は「測定してから値を決める」ゲートに置く。完了条件は、自動テスト (Host の導出の fixture、全 type の fixture、
モックとの適合テスト、方式追加の適合テスト、性質テスト、失効と壊れた鍵の挙動) と、負荷試験での SLO の達成。RFC 9421 の digest と
Misskey・Sharkey・Akkoma の受信対応は本番公開前の QA (D41)、object プロキシは別単位、「写しの記録手順」は判断保留。
計測は 3 回 (今のマイクロベンチ、revision 整合性の単位での p99 比較、署名 API の完了時の負荷試験)。台帳の同期書き込みが失敗したら、署名を拒否して
`signing_unavailable`。参考値 (Ryzen 9 7900、1 コア固定): RSA-2048 の署名 p50 は rsa 0.9.10 が 1.40ms、ring 0.17.14 が 0.50ms、
aws-lc-rs 1.18.0 が 0.21ms。本番の SLO を認定するものではない。

### Q20b: 暗号実装

**Answer**: A. aws-lc-rs に移行する (最速、blinding、ML-DSA に対応、rsa crate には RUSTSEC-2023-0071 (Marvin))。
全体上限 1,000 署名/秒/コアは aws-lc-rs を前提に維持する。移行の範囲 (Profile 鍵・instance 鍵・post-relay の外側署名の全部か) と
`sign_as_profile` の置き換えとの関係は、K2 の grill (`key-lifecycle`) と署名 API の単位で決める。

### Q20c: 共有バケットの天井

**Answer**: 当面は今の設計のまま。共有バケットのグローバル行のロック (約 1,200〜2,000 tx/s で直列化。実測したロック保持時間 0.5〜0.8ms からの推定値で、同時実行・ロック競合は未計測) への対策 (更新を最後の文にする、
トークンをまとめて貸し出す、行を分割する) は先送りする。1,000 RPS が要るほどの active user は当面いない。再検討の契機は、負荷試験か運用の
監視 (429 率、バケットのロック待ち) で天井に近づいたと分かったとき。
(天井の推定値の説明は D90 を参照。署名/秒の設定値とは別の量。)

## Q21: unlink・停止の後の Delete と Undo

**Answer**: A. link の解除後、および Profile や所有者の停止・BAN 中でも、Delete と Undo だけは署名する。対象はトークンの claim の
`link_id` の名前空間 (`/objects/{link_id}/…`) 内の object に限る (actor 自体の Delete は受け付けない)。トークンが検証に通り、link が存在し、
`link_id` が一致することを照合する (active かどうかは問わない)。レート制限 (Q17) を適用し、台帳 (Q18) に記録する。deletion marker (Q13) は、署名した Delete の対象にだけ書く (Undo は台帳とレート制限の対象だが marker は書かない。Q21 の整合のための注記)。
運営切断の後は client が削除されて refresh できず、残っている access token の有効期間 (1h) が上限。`link_inactive` と `profile_unavailable` の
拒否は、Create・Update・Like・EmojiReact・Announce に限る。Q1 の「unlink で署名は止まる」への例外。

### 実装時の確認事項として持ち越す 2 点 (推奨の扱い)

1. Delete と Undo でも、呼び出し元の origin と link の origin の一致 (Q1 の 1 点目) を照合する。ただし、運営切断で client が削除された後は
   client の `metadata.origin` を引けない場合がある。その場合の照合の方法は、**未決**。
2. 「停止・BAN 中」に、Account の Deactivated (link は無効になり、再有効化しても復活しない) を含める。

## 残っている未決・保留

- 「写しに commit・checksum を記録する手順」(P1-prerelease の判断保留。Q4 の本番公開の宣言までに決める)。
- Q5 の暫定値 (併存期間・廃止手順) は、本番公開の直前に確定する。上限を下げる変更が互換を壊す変更であることは、確定済み (Q5・Q16)。未確定なのは、暫定 20 件の最終値だけで、負荷試験で決める (Q16・Q20)。
- `sign_as_profile` の置き換えの帰属 (K2 の grill `key-lifecycle`。Q19)。
- 暗号実装 (aws-lc-rs) の移行範囲 (K2 の grill と署名 API の単位で決める。Q20b)。
- body の転送表現 (JSON オブジェクトか base64 か)。json に明示がない。契約の正本を書く単位で確定する。
- Q21 の実装時の確認事項 1 の、client 削除後の origin の照合の方法。
- Stellar の open registration の詳細設計 (Q10 の最終形。Stellar 側で行う。Emumet の単位ではない)。
- 転送の許可を `emumet:receive.inbox` に置き換える作業 (別単位。設計は未決)。
- 実装時の確認事項 (各回答に記載): remembered consent、並行 refresh、JWKS の初回取得、コード未交換の link、同意画面の変更範囲、
  JSON の重複キー、`object.type` の範囲、EmojiReact と Like の shape、sharedInbox の host、URL の長さ・ポート、ShuttlePub 側のタイムアウト、
  キャッシュの上限・TTL、台帳の保管 90 日の行数、拒否の事象行の上限。

## Rediscovery (終了時)

- 全回答の見直しで見つかった食い違い (Q6a・Q3・Q5・Q6b・Q15・Q18) は、json に「訂正」の節として追記した。Q21 は、その見直しで見つかった
  新しい質問で、回答済み。
- 見直しで見つかった持ち越しの 2 点 (Q21 の実装時の確認事項) は、新規質問にはしなかった。
- 追加の質問はない (「今のところ追加質問はありません」)。
