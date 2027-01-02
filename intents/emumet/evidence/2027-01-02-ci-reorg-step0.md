# 2027-01-02 CI 再編 受入単位 ① 工程 0: GitHub の現状 (gh api の読み取り)

Emumet の CI 再編の受入単位 ① を始める前に、`ShuttlePub/Emumet` の設定を `gh api` の GET だけで確かめた記録。
設定の変更と GitHub への書き込みはしていない。

- 生の JSON: host の `.ci-audit-emumet/unit1/step0/` (git の除外対象。ローカルだけで、commit も公開もしない)。
- 対象の Emumet `origin/main`: `13f1711169ad6eb7fee12b7ef4ae94d3f1666991`。

## 結果

| 項目 | 結果 |
|---|---|
| 公開範囲・既定 branch | public・`main` |
| main の branch 保護・必須 check | なし (保護の API は 404 `Branch not protected`) |
| main に効く rules | `[]` |
| rulesets (repo) | tag 向けの `Protect release tags v*` だけ |
| rulesets (org) | 取得不能 (404。token に `admin:org` scope がない。scope は足していない) |
| `has_issues` | `true` |
| `allow_auto_merge` | `false` |
| Actions | 有効、`allowed_actions=all`、`sha_pinning_required=false` |
| workflow の既定の権限 | `read`、PR の承認は不可 |
| `fix/signin` branch | 存在しない (404) |
| org の plan | Free (同時実行の上限 20 は lead の回答による。API では上限は取れない) |
| Actions の cache | 12 件・11,067,130,472 bytes (記録だけ) |

- workflow (API の一覧、すべて active): Auth mail、Container、E2E Tests、Home links lifecycle DB、Key lifecycle、Rust、
  Post relay storage DB、Release probe、Release、`scratch-r4`。`scratch-r4` のファイルは main にない
  (取消の記録にある branch `scratch-r4-expr-check` の run の名残)。
- main の workflow の `concurrency:`: `container-ci.yml` (PR ごと、`cancel-in-progress: true`) と
  `release.yml` (ref ごと、`false`) だけ。

## 過去の取消・timed_out の run (参考。判定には使わない)

- `status=timed_out` の run: 0 件。
- `status=cancelled` の run: 37 件。全 attempt の job は 149 件で、conclusion は success 87、cancelled 45、skipped 14、failure 3。
- 取消・失敗の job で最も長いものは 408 秒。job の `timeout-minutes` に達したとみられる job はないため、
  **timeout が `cancelled` と `timed_out` のどちらで報告されるかは、この記録からは確かめられない**。

## ① の判断

- 必須 check がないので、check の名前の変更や skip で PR が止まることはない。
- issue は使える。失敗記録の `issues: write` は job の `permissions` で与える (既定は `read`)。
- `fix/signin` はないので、① の ①-2 で `e2e.yml` の trigger から外す。
- 工程 0 の時点で lead に相談する項目はない。
