# 2026-11-29 Emumet の鍵の更新・失効 K2 (D92-D101)

2026-11-29 の grill (session `key-lifecycle`) で確定した決定。
[2026-11-29-emumet-signing-api.md](2026-11-29-emumet-signing-api.md) (D77-D91) の続きで、番号を引き継ぐ。

- 正: `intents/emumet/interviews/key-lifecycle.json` (質問 ID ごとの回答。訂正・補足を含む)。この文書は、そこから決定だけを
  番号付きで抜き出したもので、**記録にない決定は足していない**。食い違いがあれば json が正。
  **本記録は索引であり、細部は key-lifecycle.json の該当回答を正とする** (手順の各段階、規則、理由、調査結果、暫定値の扱いなど)。
- 人が読む整理: [intents/emumet/interview/2026-11-29-key-lifecycle-grill.md](../../emumet/interview/2026-11-29-key-lifecycle-grill.md)
- 証跡 (Q13 の計測と PoC): [intents/emumet/evidence/key-lifecycle/](../../emumet/evidence/key-lifecycle/README.md)
- 対象: Profile 鍵と instance 鍵の更新・失効 (K2)。署名 API の grill で、K2 の詳細を `key-lifecycle` の grill で決めることにした (D89)。

## 決定

| # | 決定 | 要点 | 質問 ID | 状態 |
|---|------|------|---------|------|
| D92 | K2 の範囲と、2 段の構成 | K2 は、鍵の内部処理 (鍵モデル、ローテーション、失効、復号済み鍵のキャッシュとその無効化、`sign_as_profile` の置き換え)、相手への伝達 (Update(Person) の配送、失効中の actor 文書の扱い、Profile 配送の 401 の扱い)、instance 鍵の運用操作をまとめて扱う。署名 API は K2 の成果を使うだけ。完了条件は 2 段で、**K2 本体** (自動テスト、E2E、計測、インシデント対応の手順書、運営向けの管理 API) と、**K2 運営画面** (emumet-web の鍵管理画面と、admin の MFA (AAL2) の必須化。`auth-renewal-mfa` の完了後) | Q1、Q15 | 確定 |
| D93 | 鍵の状態と keyId | Profile 鍵も instance 鍵と同じく active / retired / revoked と revision で管理し、(所有者, scheme) ごとに active は 1 本まで。keyId は鍵ごとに `{actor}#key-{opaque}` で、再利用しない (`key_id_uri` に UNIQUE)。既存の `#main-key` は最初の鍵の keyId として残す | Q2、Q3 | 確定 |
| D94 | actor 文書での鍵の公開形式 | **Profile actor**: `publicKey` は active な RSA 鍵 1 本の単一オブジェクト。retired の鍵と RSA 以外の鍵は `assertionMethod` (FEP-521a Multikey)。Emumet の受信側は、相手の `publicKey` が単体でも配列でも解決できるように直す (K2 の範囲)。**instance actor**: `publicKey` の配列を続ける (post-relay の契約がすでに配列と keyId による選択を求めている)。実装名による出し分けは採らない | Q4、Q16 | 確定 |
| D95 | Profile 鍵のローテーション (ロック型) | 署名をロック (503 `signing_unavailable` と `Retry-After`、Emumet 自身の Profile 配送キューも止める。対象は Profile 配送キューで、post-relay などは含めない) → actor 文書を新しい形に切り替え、旧鍵で署名した Update(Person) を配送 → 宛先の 2xx か配送の打ち切りまで待つ (余裕と上限あり) → 新しい鍵を active、旧鍵を retired にして解除 → retired の保持期間のあとに revoked。Update(Person) の配送先は、フォロワーとフォロー先だけ | Q5、Q6 | 確定 (値は暫定) |
| D96 | instance 鍵のローテーション (事前公開型) | 新しい鍵を `publicKey` の配列に加えて公開 (署名には使わない) → ShuttlePub の鍵キャッシュが切れるまで待つ → 署名に使う鍵を切り替え、旧鍵を retired → 保持期間のあとに revoked。ロックは使わず、post-relay の配送は止めない。post-relay の契約に、知らない keyId を受け取ったら instance actor 文書を取り直す、を追加する (ShuttlePub 側にも実装する。→ Q16b: ShuttlePub 側の取り直しの実装と細則は、ShuttlePub repo の別単位で扱う。K2 本体の完了条件は Emumet 側の挙動までで、15 分・7 日の決め直しは含めない) | Q16 | 確定 (値は暫定) |
| D97 | 鍵操作の担い手と、防止措置 | emumet-web の `/admin` から、admin (`administrate`) だけが行う。CLI は採らない。防止措置は、プレビューと確認トークン、対象の手入力、理由の必須化と監査、間隔の制限、実施後の通知、直前の再ログイン、admin の MFA。Profile の持ち主に開くかは、運用開始後に判断する (backlog の候補) | Q7、Q8 | 確定 (値は暫定。MFA は認証刷新が前提) |
| D98 | 緊急失効の経路は作らない。復旧の道具と、自己修復 | 即時失効の専用経路は作らない。代わりに、全鍵の一括ローテーションと、マスターパスワードの再設定を道具として用意し、インシデント対応の手順書に位置づける。active な鍵を持たない Profile は自動で修復する (instance 鍵には広げない)。鍵の行があっても復号できない状態は、自動修復しない (署名は `signing_unavailable`、admin に警告)。鍵ごとに、どの版のマスターパスワードで暗号化したかを記録する。起動時の `ensure_profile_signing_keys` は、この自己修復に置き換える | Q9、Q10 | 確定 |
| D99 | Emumet 自身の Profile 配送での 401 | 401 だけを再送可能に分類し、回数を少なくする。ほかの 4xx は永続失敗のまま (→ Q11 の訂正を参照: 現状の記述の訂正。基準版 Emumet `439f747` の `delivery_policy.rs:71-74` で、408 と 429 はすでに再送対象。決定は、401 を新たに加え、401 以外の分類は現行のまま変えない) | Q11 | 確定 (値は暫定) |
| D100 | 暗号実装と鍵長 | RSA の処理 (鍵生成、署名、`PreparedSigner`、検証) はすべて aws-lc-rs (1.18.1 以降、非 FIPS) に移し、本番の依存から `rsa` crate を外す。保存形式は PKCS#8、公開鍵は SPKI で出す。Profile 鍵と instance 鍵は RSA-3072。方式と長さを替えられる下地を作る | Q12、Q13 | 確定 (Misskey・GoToSocial は実機で未確認) |
| D101 | 受信側 (相手の鍵) は K2 の範囲外 | 受信側で相手の actor や鍵を取得する経路 (リモート GET への署名、相手鍵のキャッシュ、検証失敗時の取り直し、Update(Person) の取り込み) は、K2 に含めず、別の 1 つの単位にする。K2 とは独立で、並行して進められる。キャッシュの置き場所は、その単位の中で決める | Q14 | 確定 (置き場所は未決) |

## 暫定値

暫定値は、json の各回答に書かれている。値の扱いは 3 つに分かれる。
- **K2 本体の完了条件に含める計測** (Q15): 2 分、30 分、7 日、24 時間、3 回。計測して、暫定値を決め直す。
- **Q16 の値**: 15 分と 7 日。Q16 に従い、実装時に計測して決め直す。→ Q16b: ShuttlePub の受け口ができた後に、その単位か連合 E2E で決め直す。K2 本体の完了には含めない。本番公開の前に一度、両側がそろった状態で切り替えを確認する。
- **「暫定値」とだけ書かれているもの**: Q8 の再認証 5 分と、Q14 のキャッシュ TTL 7 日。

## 今回の決定に含めないもの (未決・保留)

- **ShuttlePub 側の取り直しを、どの単位が担当するか。15 分・7 日の決め直しを K2 本体の完了条件に含めるか** (D96)。→ **解決済み** (Q16b): ShuttlePub 側の実装と細則は、ShuttlePub repo の別単位で扱う (置き場所は ShuttlePub 側の backlog で決める)。K2 本体の完了条件は Emumet 側の挙動まで。15 分・7 日の決め直しは、K2 本体の完了に含めない。
- **Profile の持ち主による鍵ローテーション**: 判断は運用開始後 (Q7)。
- **相手鍵のキャッシュの置き場所** (メモリ、Redis/Valkey、DB)。D101 の単位の中で決める (Q14)。
- **Misskey と GoToSocial での 3072 の受理**: 実機で未確認。連合 E2E で確認する (Q13)。
- **一括ローテーションと、ロックの扱い**: 配送が止まる時間は、実装時に測って決める (Q9)。
- **復号できない鍵の回復で、相手側が回復するかどうか**: 旧鍵で署名できないので Update(Person) を送れず、実装しだい (Q10)。
- **ローテーション後の Mastodon の tombstone への影響**: E2E で確かめる (Q15)。signing-api の D85 の deletion marker との関係を含む。
- **実装時に確認する点**: 既存の鍵の保存形式、DB の `algorithm` ラベルと型名 `Rsa2048*` の改名 (Q12、Q13)。
- **作業単位の分け方**: packet 化のときに決める (Q8)。この記録は単位の名前を決めない。

## 既存の決定との関係

- **D89** (signing-api): 未決だった 2 点は、この grill で解決した。`sign_as_profile` の置き換えの帰属は **K2** (D92、Q1)。暗号実装 (aws-lc-rs) の移行の範囲は **RSA の処理の全部** (D100、Q12)。
  D89 の実装の順序「revision 整合性 ∥ K2 → 署名 API」の K2 は、**K2 本体**を指す (D92、Q15)。
- **D79** (本番公開の宣言の前提条件 (6)): 「K2 (Profile 鍵を含む) の完成」は、**K2 本体と K2 運営画面の両方の完了**と読む (D92、Q15)。
- **D85** (署名時の deletion marker): ローテーション後の Mastodon の tombstone との関係を、K2 の E2E で確かめる (Q15)。変更はしていない。
- **D84** (署名方式と応答の形): 「鍵は Profile ごとに複数持てる前提」と、`key_id` が鍵の行の値であることは、D93 と整合する (Q3)。
- **D71・D74** (link と代理投稿): 変更しない。
- **post-relay の契約** (`intents/shuttlepub/contracts/emumet-post-relay/`): 外側署名の鍵長 (RSA-2048) は、instance 鍵を RSA-3072 にするので直す (D100)。
  instance actor の `publicKey` 配列と keyId による選択は、契約のとおり (D94)。知らない keyId の取り直しは、新しく加える (D96)。
- **ADR 0003**: 「鍵運用モデル」(復号鍵のキャッシュ) の置き換えは、K2 の範囲に含まれる (D92)。
- **`profile-actor-identity.md`**: key id が `{actor id}#main-key` である点は、最初の鍵だけが `#main-key` で、以降の鍵は `#key-{opaque}` (D93)。
- **`profile-federation-in-place-reset.md`**: 起動時の `ensure_profile_signing_keys` (切り替え時の一回限りの生成の名残) は、自己修復に置き換える (D98、Q10)。

## 2026-12-19 の訂正 (フロー C の確定。優先関係)

[2026-12-19-emumet-key-admin-auth-flow.md](2026-12-19-emumet-key-admin-auth-flow.md) (D122-D132) が、この文書の次の記述を改める。上の本文は書き換えていない。食い違うときは、2026-12-19 の決定が優先する。

- 「保持期間（暫定 7 日）」(Profile 鍵と instance 鍵、暫定値の節を含む): 約 1 日 (D122)。
- D97 の「CLI は採らない」: 緊急用の CLI は、ドキュメントにだけ書く (D125)。「直前の再ログイン（暫定 5 分）」: 直前 15 分以内に確認済みなら本人確認を省く (D126)。「admin の MFA (AAL2)」: 製品要件の 2 段階認証として書く (D125、D132)。
- D98 の「即時失効の専用経路は作らない」: 「すぐ失効」と、作り直したときの即時失効を加える (D123)。復旧の道具と自己修復は維持する。
- D92 の K2 運営画面: /admin の全画面で 2 段階認証を必須にする (D125)。依存 (`auth-renewal-mfa` の後) は変えない。
- [key-lifecycle.json](../../emumet/interviews/key-lifecycle.json) の Q5・Q7・Q8・Q9・Q15・Q16 の回答にも同じ優先関係が及ぶ。json は履歴として残し、書き換えない。

## 2027-01-02 の追記 (E1 の実装結果)

上の「今回の決定に含めないもの」のうち、E1 (Emumet PR #141) で結果が出たもの。上の本文は書き換えていない。
詳細は [フロー C の決定の追記](2026-12-19-emumet-key-admin-auth-flow.md) と [evidence](../../emumet/evidence/2026-12-25-key-lifecycle-k2.md)。

- **一括ローテーションで配送が止まる時間** (Q9): 計測した (M-b)。
- **ローテーション後の Mastodon の tombstone** (Q15): 新しい鍵で署名した Delete が受け入れられ、tombstone ができた。D85 は変えていない。
- **`#main-key`** (D93): 残していない。最初の鍵も `#key-{opaque}`。
- **Misskey と GoToSocial での RSA-3072 の受理** (Q13): 未確認のまま。連合 E2E の相手は Mastodon と Iceshrimp だけだった。
