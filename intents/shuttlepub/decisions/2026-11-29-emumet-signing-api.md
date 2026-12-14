# 2026-11-29 Emumet の署名 API (D77-D91)

2026-11-29 の grill (session `signing-api`) で確定した決定。
[2026-11-28-emumet-protocol-and-proxy-posting.md](2026-11-28-emumet-protocol-and-proxy-posting.md) (D72-D76) の続きで、番号を引き継ぐ。

- 正: `intents/emumet/interviews/signing-api.json` (質問 ID ごとの回答。訂正の節を含む)。この文書は、そこから決定だけを
  番号付きで抜き出したもので、**記録にない決定は足していない**。食い違いがあれば json が正。
  本記録は索引であり、各 D の細部 (通信上の値・検査規則・制限の算出・監査項目など) は signing-api.json の該当回答を正とする。網羅的な通信仕様は作成済みの署名 API 契約の正本 ([intents/shuttlepub/contracts/emumet-signing-api/](../contracts/emumet-signing-api/)) が担う。
- 人が読む整理: [intents/emumet/interview/2026-11-29-signing-api-grill.md](../../emumet/interview/2026-11-29-signing-api-grill.md)
- 対象: ShuttlePub 向けの代理署名 API (D74 の (3): 送る直前に、本体と宛先の inbox URL を Emumet に渡して署名を頼む)。
  ADR [0003](../../emumet/decisions/0003-delegated-signing.md) で決まっていることは聞き直していない。

## きっかけ

D74 は代理署名の API を「unstable、草案」として置き、最小版の認証を「ShuttlePub が自分の鍵で要求に HTTP 署名し、Emumet は設定で許可した
origin か確かめる」とした。Emumet 側の実装を始める前に、認可・認証・契約の形・エラー・SLO・監査・鍵の扱いを grill で詰めた。
その結果、D74 の草案の一部 (経路の unstable、認証、要求の形) は置き換わった。置き換わった点は、「既存の決定との関係」にまとめ、
D72・D74 とその草案の該当箇所には、`→ 2026-11-29 の訂正を参照` の注記を入れた。

## 決定

| # | 決定 | 内容 | 質問 ID | 状態 |
|---|------|------|---------|------|
| D77 | 開発中の後方互換は切り捨てる | 開発中で利用者がいないので、後方互換は考慮しない。互換のための残置物 (移行期間・旧経路・互換シム) は、見つけ次第切る。旧 Account 署名 API (`/internal/v1/accounts/{id}/sign` と `.../public-key`) の 410 ルートは、新しい署名 API の実装時に削除する。削除済み AP オブジェクトの 410・Tombstone はプロトコル上の正しい挙動なので対象外 | P0-backcompat | 確定 |
| D78 | 本番公開までは版も unstable も付けない | サービス全体の本番公開 (ロードマップ P4 の、リリース前 QA・相互運用確認を経た本番デプロイ) までは、経路に unstable も版番号も付けない (例: `/internal/emumet/sign`)。契約は、host の正本と fixture・署名ベクトルを 1 つにまとめる仕組み (D61) だけ残す。互換が崩れる変更をしてもよく、その場合は正本と両方の実装を同時に直す。**D72 の unstable 指定と、契約 v1 の snapshot rule (「v1 不変・互換が崩れたら新しい版」) は、この決定で上書きする**。版付けは本番公開のときに初めて行う。Emumet の初回リリース (CalVer タグ・GHCR 公開) は開発用の配布物で、互換性維持の起点ではない。D68 (`POST_RELAY_INBOX_ENABLED` 既定オフ) は残す。契約の正本は host の `intents/shuttlepub/contracts/` 配下に置き、ShuttlePub のモックと Emumet の実装は同じ fixture を通る適合テストを持つ (Q3 は、P1-prerelease の帰結として記録した)。**判断保留**: 写しに commit・checksum を記録する手順 | P1-prerelease、Q3 | 確定 (保留 1 点) |
| D79 | 本番公開の宣言と前提条件 | 版付けと互換性維持は、運営者が「本番公開の宣言」を host に決定記録として commit した時点から始める。前提条件は 6 つで、すべて満たしていること: (1) ロードマップ P4 の QA (D41) の完了、(2) 連合 E2E の全通過、(3) 本番デプロイの完了、(4) 互換規則 (D80) の確定、(5) object プロキシ (`/objects/<link-id>/…` への GET への応答と、deletion marker の読み出し) の完成 (Q13 由来)、(6) K2 (Profile 鍵を含む、鍵の更新・失効) の完成 (Q19 由来。→ 2026-11-29 の key-lifecycle の訂正を参照: K2 本体と K2 運営画面の両方の完了と読む (D92))。Emumet の初回リリースノートに「本番公開前の版は互換性を保証しない」と書く。「P4」は、ロードマップ P4 と Emumet の `profile-federation-in-place-cutover` の P4 で名前が衝突しているので、判定では必ず出典を付ける | Q4 | 確定 |
| D80 | 互換規則の骨子 | 判断の基準は「古い実装の相手が、そのまま動き続けるか」(割れたら壊す側)。壊す変更: 経路・フィールドの削除、意味の変更、署名対象ヘッダの変更、必須フィールドの追加、再試行の分類が変わるエラーの意味の変更、body の byte-exact な扱いの変更。壊さない変更: 任意フィールドの追加、受け手が既知の分類 (4xx・5xx) で扱える新しいエラーコードの追加。暫定値 (本番公開の直前に確定): 新旧併存は最短 1 ヶ月、廃止は 3 段階 (非推奨化 → 410 Gone → 削除) で各段階は最短 1 ヶ月。版の表し方は、エンドポイントの版は経路、本文の形の版は本文のフィールド、ヘッダでの版指定は使わない (本番公開の後に適用)。対象は、署名 API、転送契約 (post-relay)、Emumet の `/api/v1`。非推奨の警告は `deprecated: true` に加え `Deprecation` (RFC 9745)、`Sunset` (RFC 8594)、`Link: <…>; rel="deprecation"`。`Warning` は使わない | Q5 | 確定 (暫定値あり) |
| D81 | 署名の許可の根拠は `profile_links` | 有効なホーム link (trust_mode 3) を持つ origin だけが、その Profile として署名できる。照合は 3 点: (1) 呼び出し元の origin と link の origin の一致、(2) link が active、(3) Profile と所有者が停止・BAN 中でない。unlink すると署名はすぐ止まる (D91 の例外あり)。D71 の許可の細かい区別と参加 link は後続。link を問い合わせる API は作らない (Q2 は Q8 で取り消し) (→ 2026-12-15 の訂正を参照: [D103](2026-12-15-emumet-link-consent-flow.md)。「ホーム link (trust_mode 3)」は、署名の許可 (`emumet:sign`) を持つ active な link に読み替える) | Q1、Q2 (取り消し)、Q8 | 確定 |
| D82 | 認証は Hydra OAuth + DCR、トークンは link 単位の JWT | link 登録を OAuth の同意 (authorization code) として扱う。同意 1 回につき link 1 つとトークン 1 組。accept 時に `session.access_token` で `link_id`、Profile の actor URL、scope (D71 の許可名) の claim を付ける。署名 API は JWKS でローカル検証し、毎回 DB で link の状態を照合する。ShuttlePub は link_id を claim から知る。access token は短寿命 (現行の dev 設定は 1h)、refresh はスライド式で絶対上限なし。失効は毎回の DB 照合で担保する (BAN・停止は link を保留にするだけ。Account の Deactivated は link を無効にし、再有効化しても復活しない)。Hydra の revoke は、その (subject, client) の最後の active link を解除したときだけ best-effort。Ory 停止中は有効な access token の間は署名できる (ユーザーの判断で許容)。リプレイ対策 (Date 窓・重複拒否) は置かない (Q6b は削除)。DPoP・mTLS は、公開後に必要になれば D80 の規則で足す (→ 2026-12-15 の訂正を参照: [D104・D110・D111](2026-12-15-emumet-link-consent-flow.md)。再同意は同じ client の link を再利用する。claim に `grant_id` を足し、再同意では (subject, client) の Hydra 一括失効をしない。revoke の subject は link の `grant_subject`) | Q6a、Q6b (削除)、Q7、Q8、Q9 | 確定 (実装時の確認あり) |
| D83 | client の登録と、link の作り方 | 暫定 (Stellar ができるまで): 運営者が Hydra の管理 API で client を登録する (`metadata.origin` が対応表の正本。受付口は作らない)。署名用の client の要件: 運営者だけが登録する、`skip_consent=false`、scope は固定、grant は authorization_code と refresh_token の 2 つだけ、`metadata.origin` は必須。既存の `register-hydra-client.ts` は `skip_consent: true` なので、参考にするのは管理 API の呼び方だけで、設定の値は同じにしない。最終形: Stellar が open registration の受付口と対応表を持ち、Emumet は「検証済みの origin」として受け取るだけ (D52)。Stellar に引き継ぐリスク 5 点 (似た origin による同意フィッシング、大量登録と使われない client の掃除、`redirect_uris` の正規化の検証漏れ、悪意ある client への対処が事後になること、対策案)。link は同意フローでのみ作る。`POST /api/v1/profiles/{nanoid}/links` は削除し、`GET` と `DELETE` は残す。origin は client の `metadata.origin` から決め、同意画面で Profile を選ぶ。link の同意は remember=false。最初は `trust_mode=3` の束を付与する。FE (emumet-web) の Profile 選択の作業は、実装単位を分けるとき含める。**`POST_RELAY_ALLOWED_ORIGINS` の「link 登録の許可」という用途は廃止する** (SSRF・DNS の適格性検証は残す)。転送の許可を `emumet:receive.inbox` に置き換える作業は別単位 (→ 2026-12-15 の訂正を参照: [D102・D103・D111](2026-12-15-emumet-link-consent-flow.md)。Profile の選び方、「最初は `trust_mode=3` の束」、「同じ transaction での受理」、「すでに active なホームを持つ Profile」の扱いを改めた) | Q10、Q11 | 確定 (実装時の確認あり) |
| D84 | 署名方式と、応答の形 | 当面は Cavage `rsa-sha256`。署名対象は `(request-target) host date digest` ちょうど。Digest (`SHA-256=<base64>`) は Emumet が計算する。方式を差し替えられる契約にする (鍵は Profile ごとに複数持てる前提、ML-DSA・Ed25519 は FEP-521a で後から足す)。応答の宛先ごとに `inbox`、`scheme`、`key_id`、`valid_until`、`headers` (`Host` 以外の全ヘッダ)。`inbox` は要求の canonical な URL を同じ文字列で返し、ShuttlePub はその URL にそのまま POST する。ShuttlePub は `headers` を解釈せずそのまま付け、`scheme` と `key_id` を意味づけに使わない。`valid_until` は Emumet が決める送信期限で、ShuttlePub は期限を過ぎたら再署名する (この義務は確定)。期限の長さ (現行は署名から 60 秒) は暫定の提案値で、契約の定数として確定する (義務とは別)。要求に省略可の `scheme` (未対応は宛先ごとに `scheme_not_supported`)。`Date` は宛先ごとの署名時点の時刻 (NTP は Emumet の運用要件)。`Host` の導出の差異は fixture の導出ベクトルで押さえる。方式追加時に直す点: Emumet の既存の RFC 9421 の署名処理は本文 digest を束縛していない (D41 の QA の確認項目)。細部は Q12b・Q15 を正とする | Q12、Q12b | 確定 |
| D85 | 許可する Activity type と、宛先の検査 | 最初の単位で、Create・Update・Delete・Like・EmojiReact・Announce・Undo の全 type を許可する (引用は、引用フィールドを持つ Create(Note))。Delete は署名時に deletion marker (`object_id / profile_id / link_id / deleted_at`、冪等) を記録する。共通の検証: 64KiB 以下の JSON オブジェクト、`actor` とトークンの claim の一致、`id` が `https://{emumet}/objects/{link_id}/{local-id}` で `link_id` が claim と一致し、すべての Activity で `local-id` が URL-safe な単一のセグメント、type の許可リスト。Create・Update は、`object.id` が同じ link の名前空間に属し、`attributedTo` が `actor` と一致すること。内容の意味は検証しない (ADR 0003)。要求は `{body, inboxes, scheme?}` で、`profile_actor` と `link_id` は持たない。宛先は文法と方針だけを検査し (I/O なし。DNS は解決しない)、`https` のみ・canonical な形・IP リテラルと `localhost` の拒否。Profile の domain block に当たる host は `inbox_not_allowed` (ただし Delete と Undo は常に署名)。Emumet 自身の host は許可。宛先ごとのコードは `inbox_invalid`、`inbox_not_allowed`、`scheme_not_supported`、`signing_unavailable` (細部は Q13・Q14 を正とする)。→ Q13b で body は UTF-8 の JSON テキストを JSON 文字列として運び、UTF-8 に再エンコードしたバイト列で digest/署名すること、上限を圧縮前 1 MiB (gzip 任意、解凍後に適用) に決定。従来の 64KiB は置換 |
| D86 | エラーの形は RFC 9457、再試行の分類表 | エラーは `application/problem+json` で、機械判定用の拡張メンバー `code` を持つ。適用範囲は、署名 API に加え、Emumet の API 全体 (`/api/v1` を含む)。互換は持たない。shuttlepub-frontends の BFF のエラー処理の修正を含める。再試行の分類表は、Q15 の本文と訂正を参照 (422 `too_many_inboxes` を含む。Q15・Q16)。所有者の停止の詳細は外に出さず、`profile_unavailable` に一本化する。停止中の投稿は、解除後も配送しない | Q15 | 確定 (実装時の確認あり) |
| D87 | バッチ・SLO・認可の照合の方式・レート制限 | 最初の単位からバッチに対応する (上限は設定値で、暫定 20 件。超過は 422 + `code: too_many_inboxes`)。SLO は p99 100ms、エラー率 0.1% 未満を、要求あたりで測る (分子は 5xx と宛先ごとの `signing_unavailable`。4xx と 429 は分子に含めない)。認可の照合は、非同期の projection と反映済みの revision を読み、差分のイベントだけ読み足して追いつく (不足は fail closed)。署名 API、S1 の送信許可、link の登録・解除・移管の全件再構成の経路をすべて置き換え、性質テストで一致を担保する。前提: 先行単位「イベントストアの revision 整合性の修正」。レート制限は、署名 1 件 (宛先 1 つ) を 1 単位とするトークンバケット (link 単位と全体の 2 段) で、状態は既存の post-relay の PostgreSQL 共有バケットを再利用する。バッチは宛先数ぶんを一括で消費し (DB の更新は 1 要求につき 1 回)、足りなければ要求全体を 429 `rate_limited` + `Retry-After` で拒否する。暫定値は、全体が 1,000 署名/秒/コア (Q20b。aws-lc-rs を前提に維持する)、link 単位が持続 100 署名/秒・バースト 1,000 署名 (Q17。単位は署名数で、コア当たりかどうかは記録にない)。共有バケットへの値の設定方法と最終値は、負荷試験で決める (Q17・Q20)。ロックの天井の推定値は D90 を参照。上限 (20) を下げる変更は互換を壊す変更 (D80。確定済み。細部は Q16・Q17 を正とする) | Q16、Q16b、Q17 | 確定 (暫定値は負荷試験で確定) |
| D88 | 監査と、署名した Activity の台帳 | 成功は (link, 1 時間, Activity type) ごとの集計だけを残す (署名ごとの行は残さない。台帳を除く)。拒否は集計に加え、セキュリティ上意味のあるものだけ本文なしの事象行を link ごとの上限付きで残す。集計は数秒ごとにまとめて書く (最善努力)。deletion marker は署名の前に同期で書き、期限なし。**署名した Activity の台帳**: Activity 1 件につき 1 行 (activity_id、type、link_id、profile_id、本文の digest (SHA-256)、最初に署名した時刻、宛先数)。本文は残さない。要求ごとに `ON CONFLICT` で upsert し、同期で書く (失敗したら署名を拒否して `signing_unavailable`)。宛先数は累計。D64 の「件数比例の行を残さない」からの意図した逸脱。台帳の保管は、既定 90 日 (設定値。開いている通報が参照する行は通報が閉じるまで)。Account や投稿を削除したあとも、保管期間内は証拠として残す。この点は、プライバシーの説明に記載する。集計と事象行は 30 日 (D64 に揃える)。読み出しは運営者用コマンド (細部は Q18・Q19 を正とする) | Q18、Q20 | 確定 (実装時の確認あり) |
| D89 | K2 との境界、実装の順序、暗号実装 | Profile 鍵の更新・失効の操作 (K2) は別単位とし、署名 API は契約 5 点を持つ: (1) `scheme` に合う失効していない鍵を選び、`key_id` は鍵の行の値 (決め打ちしない)、(2) 失効した鍵は使わない (毎回 DB で active の key id を決める)、(3) 復号済みの鍵は Profile 鍵のキャッシュ (`PreparedSigner`、有界、TTL) に持ち、KDF は署名の経路で回さない、(4) 有効な鍵がなければ宛先ごとに `signing_unavailable`、(5) 発行済みの署名は `valid_until` で自然に失効する。**K2 の範囲を、instance 鍵だけでなく Profile 鍵の更新・失効にも広げる**。K2 の詳細は、別の grill (session `key-lifecycle`) で決める。実装の順序は、先行単位「イベントストアの revision 整合性の修正」と「K2」(互いに独立なので並行) → 署名 API。署名に使う暗号実装は aws-lc-rs に移行する (最速、blinding、ML-DSA に対応。rsa crate には RUSTSEC-2023-0071 (Marvin))。既存の `sign_as_profile` (毎回 KDF) の置き換えをどの単位に置くかは K2 の grill (`key-lifecycle`) で決める (Q19)。暗号実装の移行の範囲は、K2 の grill (`key-lifecycle`) と署名 API の単位で決める (Q20b) (→ 2026-11-29 の key-lifecycle の訂正を参照: `sign_as_profile` の置き換えは K2 に置く (D92)。暗号実装 (aws-lc-rs) の移行は RSA の処理の全部 (D100)。順序の K2 は K2 本体を指す (D92)) | Q19、Q20b | 確定 (未決あり。上の注記の 2 点は解決済み) |
| D90 | 検証 (受け入れ) と計測 | 測定の項目は「測定してから値を決める」ゲートに置く。単位の完了条件は、自動テスト (Host の導出の fixture、全 type の fixture、ShuttlePub のモックとの適合テスト、方式追加の適合テスト、性質テスト、失効と壊れた鍵の挙動) と、負荷試験での SLO の達成 (暫定値を確定して記録に反映する)。RFC 9421 の digest と、Misskey・Sharkey・Akkoma の受信対応は、本番公開前の QA (D41)。object プロキシは別単位 (D79 の前提条件 5)。計測は 3 回 (今のマイクロベンチ、revision 整合性の単位での p99 比較、署名 API の完了時の負荷試験)。マイクロベンチの参考値 (Ryzen 9 7900、1 コア固定): RSA-2048 の署名 p50 は rsa 0.9.10 が 1.40ms、ring 0.17.14 が 0.50ms、aws-lc-rs 1.18.0 が 0.21ms。本番の SLO の認定ではない。共有バケットのグローバル行のロックによる天井 (約 1,200〜2,000 tx/s は、実測したロック保持時間 0.5〜0.8ms からの推定値。同時実行・ロック競合は未計測。バケット行を更新する DB トランザクションの毎秒の数で、署名/秒の設定値とは別の量) への対策は、当面先送りする。再検討の契機は、負荷試験か運用の監視 (429 率、バケットのロック待ち) で天井に近づいたと分かったとき | Q20、Q20c | 確定 (計測は後続) |
| D91 | unlink・停止の後も、Delete と Undo は署名する | link の解除後、および Profile や所有者の停止・BAN 中でも、Delete と Undo だけは署名する。対象はトークンの claim の `link_id` の名前空間 (`/objects/{link_id}/…`) 内の object に限る (actor 自体の Delete は受け付けない)。トークンが検証に通り、link が存在し、`link_id` が一致することを照合する (active かどうかは問わない)。レート制限 (D87) を適用し、台帳 (D88) に記録する。deletion marker (D85) は、署名した Delete の対象にだけ書く (Undo は台帳とレート制限の対象だが marker は書かない。Q21 の整合のための注記)。運営切断の後は client が削除されて refresh できず、残っている access token の有効期間 (1h) が上限。`link_inactive` と `profile_unavailable` の拒否は、Create・Update・Like・EmojiReact・Announce に限る。D81 の「unlink で署名は止まる」への例外 | Q21 | 確定 (実装時の確認あり) |

**追記 (Q25)**: Account の Deactivated 後も、link の名前空間内の object に対する Delete・Undo は D91 と同じ条件で署名する。Q22 で保存した `client_id`・origin の一致も照合する。actor 自体の Delete は拒否し、レート制限・台帳記録を行い、Delete の場合だけ marker を付ける。送信義務は新設しない (送信するかは ShuttlePub が決める)。→ Q22・Q25 を参照。

**追記 (Q22)**: link 作成時に Hydra client の `metadata.origin` と `client_id` を link の行に保存する。署名時は JWT の `link_id` で link を引き、JWT の `client_id` と保存した `client_id`・origin を照合する (毎回 Hydra には問い合わせない)。client 削除後の Delete・Undo も保存値を使う。保存された origin は post-relay の転送先と object プロキシの上流にも使う。

## 実装時の確認事項 (記録にあるもの。未決のまま持ち越す)

各回答の「実装時の確認事項」から、横断的なものを再掲する。

- トークン・同意: remembered consent (link の同意は remember=false)、並行 refresh の競合、JWKS の初回取得、コード未交換の link の扱い、
  同意画面 (emumet-web) の変更範囲。
- 署名・検証: JSON の重複キー、`object.type` の範囲、EmojiReact と Like の shape (Misskey 互換)、sharedInbox の host とのずれ、
  URL の長さの上限とポートの範囲。
- 運用: ShuttlePub 側のタイムアウトと SLO、Profile 鍵のキャッシュの上限・TTL、台帳の保管 90 日の行数、拒否の事象行の上限、
  集計の書き込み間隔と取りこぼしの許容、構造化ログにトークン・本文を出さないこと。
- D91 の持ち越し 2 点 (推奨の扱い): (1) Delete と Undo でも origin の一致を照合する (ただし、運営切断で client が削除された後の origin の
  引き方は未決)、(2) 「停止・BAN 中」に Account の Deactivated を含める。
  → **解決: Q22**。origin は link 作成時に保存した `metadata.origin` と `client_id` を使い、JWT の `link_id`・`client_id` と照合する。client 削除後も同じ link の保存値を使う。
  → **解決: Q22・Q25**。持ち越し 1 点目 (client 削除後の origin の引き方) は Q22 で解決し、2 点目 (Account の Deactivated を D91 の例外に含めるか) は Q25 で解決した。

## 今回の決定に含めないもの (未決・保留)

- **写しに commit・checksum を記録する手順** (D78 の判断保留)。D79 の本番公開の宣言までに決める。
- **署名 API 契約の具体的なディレクトリ名** (Q3 では `contracts/` 配下まで決定)。→ **解決: Q24**: 正本は `intents/shuttlepub/contracts/emumet-signing-api/` とし、`README.md` (目的・写しの扱い・関連 Q/D の索引)、`spec.md` (本文)、`fixtures/` (schema・正例/負例・署名ベクトル) を置く。ファイル名・ディレクトリ名に版を付けず、本番公開の宣言 (Q4) で版を付ける。写しに commit・checksum を記録する手順は、引き続き Q4 で保留する。
- **D80 の暫定値** (併存期間・廃止手順) は、本番公開の直前に確定する。上限を下げる変更が互換を壊す変更であることは、確定済み (Q5・Q16)。未確定なのは、暫定 20 件の最終値だけで、負荷試験で決める (Q16・Q20)。
- **`sign_as_profile` の置き換えの帰属** (D89)。K2 の grill (`key-lifecycle`) で決める (Q19)。→ **解決済み** (2026-11-29 の key-lifecycle の Q1): K2 に置く ([D92](2026-11-29-emumet-key-lifecycle.md))。
- **暗号実装 (aws-lc-rs) の移行範囲** (Profile 鍵・instance 鍵・post-relay の外側署名の全部か)。K2 の grill と署名 API の単位で決める (Q20b)。→ **解決済み** (2026-11-29 の key-lifecycle の Q12): RSA の処理 (鍵生成、署名、`PreparedSigner`、検証) の全部を aws-lc-rs に移す ([D100](2026-11-29-emumet-key-lifecycle.md))。
- **body の転送表現** (JSON オブジェクトか base64 か)。json に明示がなく、未決 (関連: Q13・Q15・Q20)。→ 解決: Q13b (外側の要求 JSON の `body` に JSON 文字列として入れる。上限は圧縮前 UTF-8 バイト列で 1 MiB)。
- **K2 の詳細** (複数鍵、scheme ごとの unique、鍵ごとの keyId、旧鍵の公開の重なり、actor 文書の複数鍵の公開、Profile 鍵のキャッシュ)。
  `key-lifecycle` の grill で決める。→ 2026-11-29 に決めた ([D92〜D101](2026-11-29-emumet-key-lifecycle.md))。残った未決は、そちらの「今回の決定に含めないもの」を参照。
- **D91 の持ち越し 1 の、client 削除後の origin の引き方**。
  → **解決: Q22**。origin と `client_id` を link 作成時に保存し、署名時および client 削除後の Delete・Undo でも link の保存値を照合に使う。
- **Q16b の置き換えを、どの実行単位が担当するか** (既存の経路: S1 の送信許可と、link の登録・解除・移管)。→ **解決済み** (Q16c): `event-store-revision-integrity` が担当する (共通の読み手、既存 4 経路の置き換え、ゲートと排他の回帰テスト)。`signing-api` は、新しい署名経路から共通の読み手を使うだけ。
- **Stellar の open registration の設計** (D83 の最終形) と、**転送の許可を `emumet:receive.inbox` に置き換える作業** (別単位)。
- **ShuttlePub 側の導入手順と時期**は、この grill の対象外 (P1-prerelease・Q3・Q6a・Q8)。

## 既存の決定との関係

- **D72** (unstable の印): 署名 API は、本番公開までは版も unstable も付けない (D78)。D72 の「経路に `unstable` を入れる」は、署名 API
  については上書きする。受信側 (Emumet Protocol の受け口) への印の付け方は、D72 のとおり受信の単位で決める (この grill の対象外)。
- **D74** (代理投稿の最小の流れ): (3) 署名を頼む、(4) 返ってきたヘッダと本体を変えずに POST する、署名は保存せず失敗したら (3) からやり直す、は維持する。
  D74 の「代理署名の API (unstable、草案)」と、最小版で削るもの (認証は OAuth を使わず HTTP 署名と静的な許可) は、2026-11-28 時点の記録で、署名 API の契約ではない。
  署名 API の契約としては、認証 (D82)、経路 (D78)、要求の形 (D85。`profile_actor` と `link_id` はトークンの claim が正で、要求に持たない)、
  応答の形 (D84)、エラーの形 (D86。RFC 9457) が、この grill の決定で、D74 の草案と異なる。「link の ID の入手」(D74 で未決だった点) は、トークンの claim に決まった (D82)。
  ShuttlePub 側の導入手順は、この grill の対象外 (上の「今回の決定に含めないもの」)。D75 のモックは、現行の契約 (D78・D82・D84〜D86) を参照する。
- **D71** (転送の契約、link の許可): D71 の許可の細かい区別 (`emumet:sign` など) と参加 link は後続 (D81)。D71 (8) の「解除後も名前空間とプロキシを続ける」は、
  D91 と整合する。一方、D71 (8) の「Tombstone を返すだけで Delete は送らない (解除後は署名を使えないため)」は、もう一律の送信禁止ではない。
  D91 で、解除後も Delete と Undo は署名できるようになり、送るかどうかは ShuttlePub が決める。送信の義務は新設しない。D71 の該当箇所に注記を入れた。
- **D52** (DCR の境界): D83 は D52 のとおり (最終形で、Emumet は検証済みの origin として受け取るだけ)。
- **D61** (契約の正本): D78 は D61 の正本・fixture を残し、snapshot rule だけを上書きする。
- **D64** (30 日の隔離と監査): D88 の台帳は意図した逸脱 (件数比例の行を残す)。集計と事象行は D64 に揃える。D64 の隔離そのものは変えない。
- **D68** (`POST_RELAY_INBOX_ENABLED` 既定オフ): 維持 (D78)。
- **D30** (再試行の間隔): D86 の分類表が使う (初回 30 秒、倍率 2、上限 1 時間、jitter 付き、72 時間で打ち切り)。
- **K2** ([2026-11-21-emumet-p1-open-items.md](2026-11-21-emumet-p1-open-items.md) の「instance 鍵のローテーション・失効の操作」): 範囲を Profile 鍵に広げる (D89)。
  該当箇所に注記を入れた。
- **ADR 0003・0006**: 訂正を、それぞれの末尾に追記した (本文は書き換えていない)。

**追記 (Q26)**: 契約細部 18 項目 (plan-review M1 の 15 項目と、写し・60 秒・spec 言語の 3 項目) は Q26 で確定。詳細は [signing-api.json の Q26](../../emumet/interviews/signing-api.json) を参照。

## 訂正 (2026-12-15): 連携同意フローの決定

決定: [2026-12-15-emumet-link-consent-flow.md](2026-12-15-emumet-link-consent-flow.md) (D102-D111)。この節は D81、D82、D83 への訂正参照で、signing-api.json の記録にはない。上の表と本文は消さず、食い違う行には「→ 2026-12-15 の訂正を参照」を入れた。

- **D81** (署名の許可の根拠): 「有効なホーム link (trust_mode 3)」を、署名の許可 (`emumet:sign`) を持つ active な link に読み替える。署名の許可を決めるのは link の行で、トークンの scope ではない。ただし署名 API は、JWT の `scp` に `emumet:sign` があることも引き続き必須として検証する (spec 2.4・3.1)。link の行の許可と `scp` の検証は別で、どちらかが欠ければ署名は拒否される ([D103](2026-12-15-emumet-link-consent-flow.md))。
- **D82** (認証): トークンの claim に `grant_id` を足し、署名 API は link の行の現在の値と照合する (不一致・欠落は 401)。
  同じ (Profile, client) の active な link は 1 つで、再同意はその link を再利用して `grant_id` を切り替える。「同意 1 回につき link 1 つとトークン 1 組」のうち、link を新設するか再利用するかはこのとおり変わるが、
  トークンは同意ごとに発行する。再同意でも `grant_id` を更新し、成功後の認可コードの交換で新しい access・refresh の対を得る (古い対は署名で 401)。
  「最後の active link を解除したときだけ best-effort で revoke」は解除の規則として維持し、subject は link の `grant_subject`。再同意では (subject, client) の一括失効をしない ([D110](2026-12-15-emumet-link-consent-flow.md))。
- **D83** (client の登録と link の作り方): 同意でだけ作ること、`metadata.origin` が正本、remember=false は維持。
  - 「最初は `trust_mode=3` の束」は、許可の列と非公開の設定に改めた ([D103](2026-12-15-emumet-link-consent-flow.md))。
  - 「同意画面で Profile を選ぶ」の選び方と組織の権限は [D102](2026-12-15-emumet-link-consent-flow.md)、「すでに active なホームを持つ Profile は選択できないか、エラー」は、同じ client の link を再利用して `mode` で扱う ([D104](2026-12-15-emumet-link-consent-flow.md))。
  - 「link の作成と consent の受理を同じ transaction で行う」は、「1 回の DB コミットを確定点とし、その後に accept する。確定後は戻さない」に改めた ([D111](2026-12-15-emumet-link-consent-flow.md))。
  - client の metadata を link に写すことは [D106](2026-12-15-emumet-link-consent-flow.md)。同意の導線は [D109](2026-12-15-emumet-link-consent-flow.md)。
- **組織 Profile の連携と監査**: 連携を操作できるのは Owner と Admin だけ。他の管理者には通知せず、監査だけを残す ([D107](2026-12-15-emumet-link-consent-flow.md))。
