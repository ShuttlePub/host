# key-lifecycle-k2 Implementation Packet

## Goal

Profile 鍵と instance 鍵の更新・失効の状態を、署名・actor 文書・配送・運営操作で一致させる (K2 本体)。鍵テーブルだけでなく、既存 `sign_as_profile` の置き換え、運営向け管理 API、自動テスト、連合 E2E、計測、インシデント対応手順書までを引き渡す。後続の署名 API はこの鍵選択と署名不可の契約を使うだけで、復号・ローテーションを再実装しない (K-Q1・Q15、S-Q19)。

## Why

入れ替えた鍵を相手に伝えられないと、ローテーションも失効も機能しない (K-Q1)。署名 API は K2 本体の後 (D89)。この単位は `event-store-revision-integrity` と互いに独立で並行してよい (`dependencies: []`)。本番公開の宣言の前提 (D79 の 6) は K2 本体と K2 運営画面の両方の完了。

`K-Q…` は host の `intents/emumet/interviews/key-lifecycle.json`、`S-Q…` は `signing-api.json` の回答を指す。D 番号の文書は索引で、細部は JSON の該当回答が正本。記録にない決定は足さず、足す場合は「推奨 (記録にない)」と付ける。

## Scope

データ・処理・エラー契約。以下は担当面であって PR 内の実装順ではない (Profile と instance それぞれの鍵切替の順は K-Q5・Q16 の仕様)。

1. **鍵モデル・署名 (K-Q2・Q3)**: active/retired/revoked、(所有者, scheme) ごとの active 最大 1 本、`{actor}#key-{opaque}` の一意・非再利用、最初の既存 `#main-key` を保持。署名は DB の active 鍵で選び、`PreparedSigner` は有界・TTL、keyId と鍵の revision で無効化 (鍵の revision は revision 整合性の `stream_revision` とは別)。
2. **Profile のロック型 (K-Q5・Q6、D95)**: 署名ロック (503 `signing_unavailable`＋`Retry-After`)、通常の Profile 配送キュー停止 (post-relay などは含めない)、旧鍵署名の Update(Person) をフォロワー・フォロー先だけに配送、2xx か打切りを待って余裕 (暫定 2 分)、ロック上限 (暫定 30 分)、新 active・旧 retired を同一 transaction、保持 (暫定 7 日) 後 revoked。actor 文書は `publicKey` に owner 付き単一 RSA、旧鍵・非 RSA は `assertionMethod`、revoked は非公開、有効鍵なしは 404 (410 にしない)。
3. **instance の事前公開型 (K-Q16)**: 新鍵を `publicKey` 配列に先に公開 (署名しない) → 待ち (暫定 15 分) → 署名鍵を切替・旧鍵 retired → 保持 (暫定 7 日) 後 revoked。ロックなし、post-relay を止めない。Q7・Q8 の単体の運営操作 (対象 instance) でも Q9 の全鍵一括ローテーションでも、instance 鍵にはこの手順を使う (K-Q16 の規則)。既存の RSA-2048 の active 鍵を持つ環境も、この切替を通じて RSA-3072 に到達させる (起動時の自動再生成は足さない)。
4. **暗号移行 (K-Q12・Q13)**: RSA を aws-lc-rs 1.18.1 以降・非 FIPS に全面移行し、本番依存から `rsa` を外す。RSA-3072、SPKI、PKCS#8 は即時暗号化。読めない既存形式は変換せず移行手順で一度だけ作り直す (通常運用の復号失敗の**自動**での作り直しは許可しない。手動の復旧経路は 5 に)。`Rsa2048*` と `algorithm` ラベルの表記を鍵長に合わせる。方式と鍵長を替えられる下地 (K-Q13): (所有者, scheme) ごとの鍵、`assertionMethod`、署名経路での scheme の指定 (未指定は既定)、鍵長のパラメータ化。新しい scheme (署名方式) の追加と、後続の署名 API の endpoint (代理署名) は作らない。K2 の運営向けの管理 API (K-Q15 の 5・K2-12) は範囲内。
5. **自己修復・再暗号化 (K-Q10)**: 欠損のみ Profile で自動生成 (system 監査、admin 通知、Update(Person) なし)。復号不能は自動修復せず `signing_unavailable` と admin 警告。マスターパスワードの版を鍵ごとに記録し、中断後の再開が可能。手動の復旧 (K-Q10): パスワード喪失・控えなしは全鍵一括ローテーション、破損は運営者による対象鍵の作り直し (どちらも Update(Person) は送れず、相手側の回復は保証できない)。禁止するのは自動での作り直しだけ。
6. **401 の再送 (K-Q11)**: 401 を新たに再送対象に加える。408・429 を含む 401 以外の現行分類は変えない (基準観測: `delivery_policy.rs:71-74`)。
7. **受信の `publicKey` 配列解決 (K-Q4)**。
8. **運営向け管理 API (K-Q7〜Q10)**: `administrate` 限定。プレビューと確認トークン、識別子の手入力、理由、直前再認証 (`max_age`・`auth_time`)、操作者付き監査、間隔制限 (暫定 24 時間)、全 admin 通知。全鍵一括ローテーションとマスターパスワード再設定は間隔制限だけ例外。対象が instance の単体の操作と、全鍵一括ローテーションの instance 鍵の部分は、3 の事前公開型 (K-Q16)。
9. **テスト・E2E・計測・手順書 (K-Q15)**: AC K2-01〜13。

担当境界: ShuttlePub 側の取り直し (K-Q16b)、運営画面・MFA、相手鍵の取得 (K-Q14) は含まない。契約の写し (`docs/contracts/`) は host のスナップショットで手で編集しない。

## Out of scope

- emumet-web の `/admin` 画面、MFA (AAL2)・認証刷新、所有者向け操作、鍵管理 CLI、即時失効の専用経路、署名 API の endpoint (後続の署名 API 単位。K2 の運営向けの管理 API (K-Q15 の 5・K2-12) は範囲内)。
- 相手 actor の署名付き GET・相手鍵のキャッシュ・検証失敗時の再取得・受信 Update(Person) の取込み (K-Q14)。
- ShuttlePub 側の instance actor 文書の取り直し (ShuttlePub repo の別単位、K-Q16b)。15 分・7 日の決め直しは K2 本体の完了条件に含めない。
- host 状態の編集。

## Verification

- DB 試験は `DATABASE_URL` を設定し skip 0 件を示す。application・server の DB 試験は既定の CI で走らないため、専用 job を `.github/workflows/` に置く。
- 依存グラフ、連合 E2E、計測は別々に提示し、実行できなかった項目は合格に数えない。
- `cargo fmt --check`、`cargo clippy`、`cargo test`、`git diff --check`。

## 未確認・未決 (UNRESOLVED)

- 管理 API が検証する access token に `auth_time` が載るか (供給元・値)。`server/src/auth.rs:54-62` の `AuthClaims` は iss・sub・aud・exp だけで `auth_time` を取り込んでいない。載らない・確認できないなら危険な操作を許可せず親に戻す。MFA の延期を再認証の延期に読み替えない。
- マスターパスワード再設定の入力方法 (記録にない)。
- 既存鍵の保存形式、`algorithm`・`Rsa2048*` の表記、旧鍵で署名できない場合の相手側の回復。
- 既存の RSA-2048 の instance 鍵 (K2-13 の (7)): `application/src/instance_identity.rs:88-114,403-440` で、既存の identity があれば active 鍵を検証して再利用し (`ensure_instance_identity` :419-421、鍵は生成しない)、`select_active_key` は `Rsa2048` 以外を `UnsupportedAlgorithm` で拒否する (:111-113)。検証を RSA-3072 に固定するだけでは、既存の正常な 2048 鍵の環境が起動を拒否される経路になる (コードを読んだ結論で、実行による観測ではない)。起動時の自動再生成や、記録にない移行順序は足さない。
- Misskey・GoToSocial の RSA-3072 受理 (実機未確認)。
- authorized fetch が必要な相手との連合試験に別単位が必要か。
- 契約の写し (K2-13): Emumet の写しは host `b068e16` (v1 rev 3) で、RSA-3072 (D100) と未知 keyId の取り直し (D96) の追記を含まない。基準にする host commit は v1.md に追記が入っている最新の `e3654ab54dc4357806f6f2791717a03f5d671b3d` (v1.md・schema・constants・fixtures は host main と同一)。受け渡し: 子は host を編集せず、host の checkout を読み取り専用で参照して `docs/contracts/` へ写し直し (C0 `emumet-p1-relay-contract` と同じ。snapshot.json の host_commit と sha256 を更新し `cmp` で一致を示す)、host の checkout を読めない場合は写しを手で作らず停止して親に戻す (親が該当 commit のファイルを渡す)。再 snapshot (5a) と、Emumet の実際の外側署名・公開鍵の新契約への適合試験 (5b) は別の証跡。古い写しのまま既存の試験が通っても K2-13 の証拠にならない。fixture 一式の再生成は必須にしない (fixture 鍵は RSA-2048 の公開鍵のままで、既存の `key_index_is_consistent` 試験が前提にしている)。

## Knowledge Maintenance (G461)

- Intent placement: 鍵運用の intent node が未整備 (`new_intent_needed: true`: closeout 後に親が node の新設か既存 node への統合かを判断する、という意味)。ADR 0003 は参照先・書き戻し先の候補。
- ADR candidate: ADR 0003 の「署名要求ごとの KDF 復号は採用しない」と K2 の実装結果の整合の追記 (親が closeout 時に)。決定は D92〜D101 に記録済み。
- Diagram candidate: なし。
- Docs update: インシデント対応の手順書の新設、`docs/instance-identity.md` の更新、契約の写しの再 snapshot。
- Closeout learning: `write_back_required: true`。E2E・計測・暫定値の結論・未確認事項を決定索引・backlog・契約正本へ。
- Guide reachability (G645): `no_role_facing_surface: true`。運営向けの手順書 (K2-11) は `docs/` で引き渡し、これを不要にする指定ではない。
