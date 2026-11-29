# key-lifecycle grill の証跡 (2026-11-29)

grill session `key-lifecycle` ([key-lifecycle.json](../../interviews/key-lifecycle.json)) の **Q13** (鍵の方式と長さ) の判断材料にした、ベンチマークの報告と PoC の証跡。
元は grill 中の一時ディレクトリ (`$TMPDIR/keysize-bench/results/REPORT.md`、`$TMPDIR/poc-evidence/`) にあり、一時ディレクトリは消えるので、要点のテキストだけをここに保存した。
**判断の正は key-lifecycle.json の Q13 の回答**。ここは、その根拠として残す資料で、決定を足すものではない。

- 決定の索引: [2026-11-29-emumet-key-lifecycle.md](../../../shuttlepub/decisions/2026-11-29-emumet-key-lifecycle.md) (D100)。
- この置き場所 (`intents/emumet/evidence/`) は、この保存のために新設した。host に既存の証跡の置き場所の慣習は見つからなかった。

## 内容

### `keysize-bench/REPORT.md`

RSA 鍵長 (2048 / 3072 / 4096) の署名・検証・鍵生成の計測と、そこからの見積もりの報告 (原文のまま)。

- **計測値**は、報告の「1. 計測結果」と「0. 計測環境」。Ryzen 9 7900、専用機ではない (他の負荷が常時 約 35%)。aws-lc-rs 1.19.0 を主計測とし、1.18.0 と比較した。
- **推定値**は、報告の「2. 限界ユーザー数の見積もり」(同時投稿者数、DB の上限、一括ローテーションの所要時間)。計測値ではなく、報告の「4. 計測の限界」にある前提に基づく。
  特に、DB の共有バケット行ロックの上限 (1,200〜2,000 署名要求/秒) は signing-api の Q20c の推定で、この報告では再計測していない。
- 省略したもの: 生データ `results/*.tsv` (約 140KB)、ベンチのソース (`src/main.rs`、`src/stats.rs`)、`Cargo.lock`、`target/`。保存先は一時ディレクトリで、消えている。

### `poc-rsa3072/`

Emumet の e2e (origin/main `439f747` の worktree) で、Profile 鍵の生成だけを RSA-3072 に変えた PoC。相手は Mastodon v4.6.2 と Iceshrimp v2026.5.1。

| ファイル | 内容 |
|---|---|
| `poc-rsa3072.patch` | PoC の差分 (`driver/src/crypto/rsa.rs` の鍵長を 3072 に変える 1 箇所) |
| `poc-mastodon-evidence.txt`、`poc-iceshrimp-evidence.txt` | PoC (3072) の相手側 DB に取り込まれた Emumet の鍵が 3072 ビットであることと、actor 文書の公開鍵 (SPKI) が 3072 ビットであることの確認結果 |
| `base-mastodon-evidence.txt`、`base-iceshrimp-evidence.txt` | 対照 (2048、PoC 前の構成) の同じ確認結果 |
| `poc-mastodon-result.txt`、`poc-iceshrimp-result.txt` | PoC の e2e テストの結果行 (4 件とも成功) |
| `base-mastodon-result.txt`、`base-iceshrimp-result.txt` | 対照の e2e テストの結果行 |
| `actor-mastodon.json`、`actor-iceshrimp.json` | PoC 時の Emumet の actor 文書 (公開鍵だけを含む) |
| `evidence.sh` | 採取時の参考資料 (再実行を想定していない)。`*-evidence.txt` と `actor-*.json` を作ったスクリプトで、出力先は一時ディレクトリの絶対パスのまま |

- `*-result.txt` は、テストログの結果行だけを抜き出したもの。ログの本文には、テスト用アカウントの認証情報が含まれるので、`test … ...` の行の後続のログは省略した (置き換えた旨を行内に書いた)。
- 省略したもの: サーバー・コンテナ・ビルドのログ全体 (`*-server*.log` は合計 約 110MB、`*-container.log`、`*-web.log`、`*-sidekiq.log`、`build1.log`、`server1.log`)。
- 観察した点 (原因は未調査): 対照の 2 つの `base-*-evidence.txt` は、どちらも Mastodon 側と Iceshrimp 側の確認を両方含み、それぞれ一部の確認が失敗している。
  - `base-mastodon-evidence.txt`: actor 文書の公開鍵 (`Emumet actor publicKeyPem`) は 2048 ビットとして読めている。失敗したのは、末尾の Iceshrimp の DB の鍵 (`user_publickey.keyPem`) の読み取り。
  - `base-iceshrimp-evidence.txt`: actor 文書の公開鍵の読み取りが失敗している。Iceshrimp の DB の鍵は 2048 ビットとして読めている。
- PoC の限界は、Q13 の回答に書いたとおり: 相手 actor の鍵は test-mode で注入している。Misskey と GoToSocial は実機で未確認 (連合 E2E で確認する項目)。
