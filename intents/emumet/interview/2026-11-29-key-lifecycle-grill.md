# Interview: key-lifecycle grill (2026-11-29)

chat-first の grill セッションで記録。CLI セッション記録:
`intents/emumet/interviews/key-lifecycle.json` (Q1〜Q16、Q16b)。
この文書は、人が読むための整理である。**正は json の回答 (補足の節を含む)**。食い違いがあれば json が正。
各回答の細部 (手順の各段階、調査結果、ソースの行番号、ユーザーとのやり取り、暫定値) は、ここには写さず、json を読む。

対象: 鍵の更新・失効 (K2)。署名 API の grill ([2026-11-29-signing-api-grill.md](2026-11-29-signing-api-grill.md)) で、
K2 の範囲を Profile 鍵にも広げ、詳細をこの grill で決めることにした (D89)。

この grill で決めたことは、[2026-11-29-emumet-key-lifecycle.md](../../shuttlepub/decisions/2026-11-29-emumet-key-lifecycle.md) (D92〜D101) にまとめた。
計測と PoC の証跡は、[evidence/key-lifecycle/](../evidence/key-lifecycle/README.md)。

## 質問ごとの回答 (要約)

### Q1: K2 の範囲と作業単位の切り方

A. K2 は、鍵の内部処理 (`sign_as_profile` の置き換えを含む)、相手への伝達 (Update(Person) の配送、失効中の actor 文書の扱い、Profile 配送の 401 の扱いの見直し)、
instance 鍵の運用操作をまとめて扱う。署名 API は K2 の成果を使うだけ。→ D92

### Q2: 鍵の状態モデル

A. Profile 鍵も、instance 鍵と同じく active / retired / revoked と revision で管理する。active は (所有者, scheme) ごとに 1 本まで。
AP 上では、active と retired は actor 文書に載せ、revoked は載せない。→ D93

### Q3: keyId の付け方

A. 鍵ごとに不透明な keyId `{actor}#key-{opaque}` を付け、再利用しない (`key_id_uri` に UNIQUE)。既存の `#main-key` は最初の鍵の keyId として残す。→ D93

### Q4: actor 文書での鍵の公開形式

A. `publicKey` は active な RSA 鍵 1 本の単一オブジェクト。retired の鍵と RSA 以外の鍵は `assertionMethod` (FEP-521a Multikey)。
Emumet の受信側は、相手の `publicKey` が単体でも配列でも解決できるように直す。相手の実装名による出し分けは採らない。→ D94
(instance actor の形式は Q16 で区別された。)

### Q5: ローテーションの手順

A' (ロック型). 署名をロック → actor 文書を切り替えて、旧鍵で署名した Update(Person) を配送 → 宛先の 2xx か打ち切りまで待つ → 新しい鍵を active、旧鍵を retired →
保持期間のあとに revoked。値 (2 分・30 分・7 日) は暫定。当初の推奨 A (即時に切り替える案) から、ユーザーの指摘で A' に改めた経緯は json に書いた。→ D95

### Q6: 鍵変更時の Update(Person) の配送先

B. フォロワーとフォロー先だけ。署名 API で届けた先は、宛先を記録せず、配送先にも加えない。残るリスク (フォロワーがいない Misskey 系・GoToSocial) は受け入れる。→ D95

### Q7: 鍵の操作を誰がどこから行うか

C. emumet-web の `/admin` から、admin (`administrate`) だけが行う。CLI は採らない。Profile の持ち主に開くかは、運用開始後に判断する。→ D97

### Q8: 鍵操作の誤操作・不正操作を防ぐ措置

B. プレビューと確認トークン、対象の手入力、理由の必須化と監査、間隔の制限 (暫定 24 時間)、実施後の通知に加え、直前の再ログイン (暫定 5 分) と admin の MFA (AAL2)。
MFA の基盤が先に必要になる。認証刷新はユーザーの意向 (パスワードレスと 2FA)。→ D97

### Q9: 鍵の漏えい・侵害への備え

A. 即時失効の専用経路は作らない。全鍵の一括ローテーションと、マスターパスワードの再設定を道具として用意する。→ D98

### Q10: 鍵がない状態・無効な状態の扱いと自動修復

active な鍵を持たない Profile は自動修復する (instance 鍵には広げない)。鍵の行があっても復号できない状態は自動修復しない (A)。鍵ごとに、どの版のマスターパスワードで暗号化したかを記録する。→ D98

### Q11: Emumet 自身の Profile 配送での 401 の扱い

A. 401 だけを再送可能に分類し、回数を少なくする (暫定 3 回)。ほかの 4xx は永続失敗のまま。→ D99

### Q12: aws-lc-rs へ移す範囲

A. RSA の処理は、すべて aws-lc-rs (1.18.1 以降、非 FIPS) に移し、本番の依存から `rsa` crate を外す。保存形式は PKCS#8、公開鍵は SPKI。→ D100

### Q13: 鍵の方式と長さ

B (RSA-3072). Profile 鍵と instance 鍵の両方。PoC は Mastodon v4.6.2 と Iceshrimp v2026.5.1 で成功した。Misskey と GoToSocial は実機で未確認。→ D100
計測と PoC の証跡は、[evidence/key-lifecycle/](../evidence/key-lifecycle/README.md) (json の Q13 に保存先を追記した)。

### Q14: 受信側 (相手の鍵) の扱い

A. K2 の範囲に入れない。受信側で相手の actor や鍵を取得する経路を、まとめて 1 つの単位にする。キャッシュの置き場所は、その単位の中で決める。→ D101

### Q15: K2 の完了条件

A (2 段に分ける). K2 本体 (自動テスト、E2E、計測、インシデント対応の手順書、運営向けの管理 API) と、K2 運営画面 (鍵管理画面と、admin の MFA (AAL2) の必須化)。
D79 の前提 (6) は、両方の完了と読む。署名 API は、K2 本体が完了すれば着手できる。→ D92

### Q16: instance 鍵のローテーション手順

A (事前公開型). 新しい鍵を `publicKey` の配列に加えて公開 → キャッシュが切れるまで待つ → 切り替え → 保持期間のあとに revoked。ロックは使わない。
post-relay の契約に、知らない keyId を受け取ったら instance actor 文書を取り直す、を加える。Q4 の単一オブジェクトの決定は Profile actor に限る。→ D94、D96

### Q16b: instance 鍵の取り直しの担当と、15 分・7 日の決め直し

A. ShuttlePub 側の取り直しの実装と細則は、ShuttlePub repo の別単位で扱う。K2 本体の完了条件は Emumet 側の挙動まで。15 分・7 日の決め直しは、K2 本体の完了に含めず、ShuttlePub の受け口ができた後に行う。→ D96

## 未決として残したもの

決定記録の「今回の決定に含めないもの」を参照: [2026-11-29-emumet-key-lifecycle.md](../../shuttlepub/decisions/2026-11-29-emumet-key-lifecycle.md)。

## この grill の範囲で、まだしていないこと

- 追加の質問が無いかの再点検 (rediscovery)。
- packet・issue の作成。
