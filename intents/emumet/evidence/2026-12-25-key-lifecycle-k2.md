# 2026-12-25 key-lifecycle-k2 (フロー C E1: 鍵エンジン・運用) closeout evidence

2027-01-02 に、E1 の結果をまとめて書き戻したもの。決定を足すものではない。決定への対応は
[フロー C の決定](../../shuttlepub/decisions/2026-12-19-emumet-key-admin-auth-flow.md) の「追記: 2027-01-02 の E1 の実装結果」、
署名経路は [ADR 0003](../decisions/0003-delegated-signing.md) の「Amended 2027-01-02」を見る。

## 出どころ

- Emumet issue #140、PR #141 (head `537cc0830077e89e053fdb349ae2bd9adf193521`、squash `83bb4781f16f2e89f799d7ebc9cd81af322ae96c`、2026-12-25 マージ)。host の closeout は `594fe1b`。
- 最終レビュー: R3 で承認 (reviewer run `run-01map6dkvfyhw19n38b9w89mya`、head `fb643fd`)。その後に main を取り込んだ head が `537cc08`。
- CI: `537cc08` の check は 24 件すべて成功 (ほかに codecov 2 件も成功)。Key lifecycle workflow は run 51788642462。
- M-a・M-b の数値は、PR #141 の本文と Emumet `application/src/key_ops/capacity.rs` の注記から写した。連合 E2E と 5b は、run 51788642462 の artifact (JSON) を 2027-01-02 に読んで確かめた。
- M-b の生の JSON は PR に載っておらず、ここにもない。

## 試験

- 必須試験 (`key-ops-db`): 207 件すべて成功。
- R1 のレビュー指摘で、境界の競合の試験 X11・X12・X15・X16 と T6 を足した。PR 本文の「X15・X16 は個別の試験なし」は、この追加より前の記述。
- レビューで任意のまま残った専用試験: 再暗号化の PL-e、RB1、X31。

## 連合 E2E (K2-09)

同じ Profile で K0 → K1 (通常) → K2 (即時) → K3 (一括。instance を含む) と切り替え、相手の DB の keyId と公開鍵 (SPKI、3072 bit) の一致、切替後の Follow と Create の成功を確かめた。

| 相手 | 結果 | 条件 |
|---|---|---|
| Mastodon v4.6.2 | 段 1〜7 すべて成功 | K2・K3 の前に、相手の DB の取得時刻 (`accounts.last_webfingered_at`) を 2 日前に書き換えた (証跡の `peer_actor_marked_stale: true`) |
| Iceshrimp v2026.5.1 | 段 1〜5・7 すべて成功 (段 6 は Mastodon だけ) | 書き換えなし |

- 書き換えない場合、Mastodon では即時 (K2) の後に新しい鍵で署名した配送が 401 になり、相手の DB に新しい鍵が入らなかった (**観測**)。Mastodon が、取得から 1 日以内のアクターを取り直さないためと見ている (**推測**。ソースの読み取りだけ)。
- 認証の移行後の通し直し (IT-6): E3 の PR #148 (head `79ba456`、run 52308832764) で、メールのコードでログインする helper を使い、両方とも同じ段がすべて成功した。
- その後、切替後の投稿が Mastodon に現れず試験が失敗することがあった。再フォローが終わる前に投稿したためと見て (**推測**)、再フォローを待つよう試験だけを直した (PR #162、squash `7dd3db1`)。

### Delete と tombstone (段 6)

- 即時ローテーションの後、新しい鍵 (K2) で署名した Note の `Delete` (object は `Tombstone`) を Mastodon に送った。
- 相手の DB で、投稿は削除済みか行なしになり、`tombstones` に行ができた (`status_deleted_or_absent: true`、`tombstone_row: true`)。
- 送信は試験の補助コードによる。署名 API と deletion marker (D85) はまだないので、それを通した確認ではない。

## 資源の採否 (M-a)

環境: Docker (`cpus: 8`、`mem_limit: 6g`)、Ryzen 9 7900、release build。

| 同時処理数 c | 結果 |
|---|---|
| 1 | 6 回とも合格 |
| 2 | 6 回中 3 回が遅れの基準を超えて不合格。c=2 の対照そのものも不安定だった |
| 4 | 合格 |
| 8 | 不合格 |

- 採用値: U = 1 (1 から連続して合格した最大の c)、E = 96 MiB (実測の最大 64.1 MiB × 1.25 を 16 MiB 単位に切り上げ)。
- c=2 だけが不合格なので環境の揺らぎを疑っているが、原因は特定していない。U = 1 で進めることと、測り直しを後の課題にすることは、ユーザー回答 `question-1fdfd77bf48743c56883fcf1387a491f-0`。

## 運用計測 (M-b)

記録だけで、確定値・既定値は変えない (D148)。同じ資源の Docker で、Postgres 16、test-mode の server 1 つ、loopback の mock を使い、1 回だけ実行した (5055 秒)。120 Profile (バッチ 50・50・20) と instance を、通常の一括でローテーションした。同時処理数は 1。

| 項目 | 結果 |
|---|---|
| 一括の全体 | 4378 秒。対象 121 件すべてが切替済み |
| ロックから切替まで | バッチ 1・2 は各 1920 秒 (上限 30 分 + 余裕 2 分を使い切った)、バッチ 3 は 502 秒 |
| instance の事前公開 | 900 秒 |
| Profile ごとの配送の停止 | p50 2004 秒、p95 2023 秒、最大 2028 秒 (120 件すべてで計測) |
| 通常配送の遅れ: 対照 | p50 1.0 秒、p95 2.0 秒 |
| 通常配送の遅れ: 一括中・ロックしていない Profile | p50 1.5 秒、p95 153.5 秒、最大 1928 秒 |
| 通常配送の遅れ: 一括中・ロック中の Profile | p50 1014 秒、p95 1831 秒 |
| メモリ | RSS の最大 97.6 MB (5 秒ごとの標本)、VmHWM 156.4 MB |

バッチ 1・2 が上限まで続いたのは、503 や timeout を返す受け手を混ぜ、配送を終えられない Profile を作ったため。

## 契約の写しと適合 (K2-13)

- (5a) Emumet の写しを host `e3654ab54dc4357806f6f2791717a03f5d671b3d` から作り直した。65 ファイルすべてが一致 (2027-01-02 に、Emumet main `7dd3db1` の写しと sha256 を比べて確認)。
- (5b) 実際の外側署名と公開鍵の適合試験は成功 (run 51788642462、`failed_check: null`)。

## 確かめていないこと

- Misskey と GoToSocial が RSA-3072 の鍵を受け入れるか。連合 E2E の相手は Mastodon と Iceshrimp だけ。
- c=2 が不合格になった原因。
- 取得時刻を書き換えない Mastodon で、即時ローテーションの後に配送が回復するまでの時間。
- `nix develop` での release build。Docker の同じ toolchain (1.97.0) の `cargo build --release` で代えた。
