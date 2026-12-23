# key-lifecycle-k2 Implementation Packet (E1 鍵エンジン・運用)

## Goal

フロー C の実装単位 E1。Profile 鍵と instance 鍵の鍵エンジンと運用 (状態・世代・排他、署名可否の判定と cache、ローテーション・即時の失効・一括・作り直し、配送の許可と件数、マスターパスワードの版と再暗号化・紛失の宣言・縮退起動・自己修復、RSA の aws-lc-rs 移行、先行実証・計測・連合 E2E・運用手順書) を実装する。後続の `signing-api` はこの単位の署名可否の判定と契約を使うだけで、復号・ローテーションを再実装しない。

## Why

署名・actor 文書・配送・運用の状態が一致しなければ、ローテーションも失効も漏えい対策にならない。決定 D122〜D149 が一括 50 件・30 分・2 分・約 1 日、即時の失効、作り直し、縮退起動、資源の枠を決めた。`signing-api` の依存は `event-store-revision-integrity` (#131) とこの単位で、管理 API (E2) は待たない。本番公開の宣言の前提 (D79 の 6) は、K2 本体 (この単位と E2) と K2 運営画面の両方の完了。

## Scope

github-body.md の In Scope と Stages (S1〜S6) のとおり。計画は 4 部で、E1-0 共通契約、E1-R ローテーションと配送 (K2-02・06・13 (1)〜(4)・14〜16)、E1-P パスワードと復旧 (K2-04・05・11・17)、E1-V 実証・計測・適合性 (K2-07〜10・18、K2-13 (5a)(5b)、IT-6)。AC は K2-01〜K2-11・K2-13〜K2-18 と E1-X。

## Out of scope

- E2 `key-lifecycle-k2-admin-api` に移す部分: `/api/v1/admin/keys…`、確認 token、画面向けの進捗の API、通知の送信、K2-12、K2-13 (6)、C-33 の webhook のタブ、直前再認証。E2 はこの packet では作らない (後で別に作る)。
- 緊急用 CLI (E7a)、鍵管理画面 (F5)、認証基盤・admin の本人確認、新しい署名方式、署名 API の endpoint (`signing-api`)、相手鍵の取得 (Q14)、ShuttlePub 側の取り直し (Q16b)、既存 administrate API の認可 (Q8)。
- PR のマージと closeout、claim の release は別に行う。

## Verification

github-body.md の Verification のとおり (`key-ops-db` の名前ごとの `--exact` 実行と ignored 0、環境固有の実証・E2E は区分した別の証跡、新設 CI の非公開の方式、依存グラフ、`cargo fmt --check`・`cargo clippy`・`cargo test`・`git diff --check`)。

## 未確認・未決 (UNRESOLVED)

- M-a (RSA-3072 の資源の採否) は未実測。c=1 が不合格・計測不能なら S2 以降を止めて親に戻す。値 (U・E) は報告の値を出典付きの定数にする。
- P-1・P-2・P-5 (版の trigger、③ による許可の直列化、CAS) は S1 で実証するまで未確認。不成立なら方式の差替え (E1-0 の変更) として親に戻す。
- D7 (宛先 0 件のときのロックの起算点。推奨は成立から 2 分後) は E1-R が確定する。
- 承認モック v11 の原本は計画の作成者から読めなかった (審査の記述に従った)。複数の操作や復旧による終了の表示は E2・F5 が整合させる。
- Misskey・GoToSocial の RSA-3072 の受理は実機未確認。

## 改訂履歴

- 2026-12-23: 未公開だった旧 `key-lifecycle-k2` (K2 本体の全体。調査基準 `439f747`) を E1 の範囲に書き直した。管理 API・確認 token・通知の送信・K2-12・K2-13 (6) を E2 `key-lifecycle-k2-admin-api` に移し、K2-14〜K2-18 と段 S1〜S6 を足した。「7 日」を約 1 日 (D148) に、「MFA (AAL2)」を「/admin の 2 段階認証」に改め、未リリースのため旧 `#main-key` の保持・読めない既存形式の再生成・RSA-2048 の instance 鍵の移行 (K2-13 (7)) を外した。dependencies は空のまま。

## Knowledge Maintenance (G461)

- Intent placement: 鍵運用の intent node が未整備 (`new_intent_needed: true`: closeout 後に親が node の新設か既存 node への統合かを判断する)。ADR 0003 は参照先・書き戻し先の候補。
- ADR candidate: ADR 0003 の「署名要求ごとの KDF 復号は採用しない」と、実装結果 (`sign_as_profile` の置き換え、cache、縮退) の整合の追記 (親が closeout 時に)。
- Diagram candidate: なし。
- Docs update: 運用手順書の新設、`docs/instance-identity.md` の更新、契約の写しの再 snapshot。
- Closeout learning: `write_back_required: true`。M-a・M-b の測定結果、連合 E2E の結果、Misskey・GoToSocial の未確認事項を決定・backlog・鍵運用の intent へ。
- Guide reachability (G645): `no_role_facing_surface: true`。運用手順書 (K2-11) は `docs/` で引き渡し、これを不要にする指定ではない。
