## Goal

check「Components and application screens」の `verifyLinks` で、説明ボタンが Space で閉じず、`aria-expanded` が `"true"` のまま失敗する不安定を直す。

## Why This Slice Exists Now

この失敗は F2b（#76、PR #77）の PR だけでなく main でも起きていて、変更と関係なく visual の check を落とす。ユーザー決定 question-149bf05d535260ffc61b9dc00cc19ed8-0「1+3」の (1) により、別の小さな単位として先に直す。

## Current Observed State

CI のログで確かめた失敗（どれも `expectToggles` の最後の、Space の後の `aria-expanded="false"` の確認。5 秒の時間切れで、値は `"true"`）:

| run | attempt | 対象 | ボタン |
|---|---|---|---|
| [53263262230](https://github.com/ShuttlePub/shuttlepub-frontends/actions/runs/53263262230) | 1 | F2b の branch（`fcc897c`） | `confirm-posts` |
| 同 | 2 | 同 | `confirm-delete` |
| [53075310801](https://github.com/ShuttlePub/shuttlepub-frontends/actions/runs/53075310801) | 1 | main（`42cd964`） | `confirm-posts` |

CI のログには、desktop と mobile のどちらで失敗したかが出ていない。

原因の調査（PR #78 の本文。起票の時点の head `7aaaa90`）:

- Chromium 145（Playwright 1.58.2）の desktop は 100 巡成功した。mobile では 13 巡目で、Chromium 159 の mobile でも 44 巡目で、同じ現象が再現した。
- mobile で 2 回続けてタップした直後に Enter → Space と進むと、Space の keydown・keyup は同じボタンに届くのに、click が発生しないことがある。失敗した回は、Space の keyup の時点でボタンが `:active` でなかった。
- 製品の JS を外した空のページでも再現したので、製品の状態の更新が原因ではない。タップの直後にキーボードの操作へ移る試験の進め方で起きる。
- タップの遅れた解除が Space の押下の状態を消す、という Chromium の内部の動きは、観測からの推定。

## Accepted Baseline You May Assume

- 修正は PR #78（branch `fix/visual-verify-links-flaky`、draft）で進行中。変更は試験の 1 ファイルだけで、タッチのときだけ、タップで閉じた後にボタンが `:active` でなくなるのを待ってからキーボードの検査へ進む。
- `verifyLinks` は、PR の変更側だけを検査する（`frontend-visual.yml` の `emumet-verify.ts` の step）。

## Target Repo / Path / Part

Repository: `ShuttlePub/shuttlepub-frontends`

- Target paths: `apps/ui-catalog/visual/screens/emumet-verify.ts`

Target part: `verifyLinks` の `expectToggles`（連携の解除の確認にある説明ボタン `confirm-posts`・`confirm-delete` を、タップとキーボードで開閉する検査）。

## In Scope

- `verifyLinks` の中で、タップの後に続けてキーボードで操作する部分を直し、失敗しないようにする。
- 繰り返しの実行と CI の visual で確かめる。

## Out Of Scope

- 製品（`apps/emumet-web`）の変更。
- `.github/workflows` の変更。
- `verifyLinks` のほかの検査と、ほかの画面の検査の変更。
- F2b（#76）の変更と、visual の check をマージ条件から外す一時措置。

## Standalone Child Issue Contract

`apps/ui-catalog/visual/screens/emumet-verify.ts` の `verifyLinks` を直し、説明ボタンを Space で閉じる検査が、繰り返しても CI の visual でも失敗しないようにする。Space で閉じることの確認は弱めず、固定時間の sleep で隠さない。製品と `.github/workflows` は変えない。

## Acceptance Criteria

- 同じ検査を繰り返しても失敗しない。CI の visual（check「Components and application screens」）でも成功する。
- Space で説明が閉じることの確認を弱めない（Enter で開き、続けて Space で閉じて `aria-expanded="false"` になることを、今と同じように確かめる）。
- 固定時間の sleep で隠さない。
- .github/workflows は変えない。

## Verification

- `emumet-verify.ts` の対象の検査を繰り返し、回数と結果を PR 本文に書く。
- `emumet-verify.ts` 全体、`bun test`、`bunx --no-install tsc --noEmit -p visual/tsconfig.json` を実行する（`apps/ui-catalog`）。
- PR の head で、CI の check がすべて成功することを確かめる。
- `git diff --check` を実行する。

## Related Links

- 修正の PR: [#78](https://github.com/ShuttlePub/shuttlepub-frontends/pull/78)
- 失敗が出た PR: [#77](https://github.com/ShuttlePub/shuttlepub-frontends/pull/77)（F2b、#76）
- ユーザー決定: question-149bf05d535260ffc61b9dc00cc19ed8-0 の (1)（lead 経由）

## Knowledge Maintenance

- Intent placement: 既存の `intents/emumet/features/shuttlepub-link/`。新しい node は作らない。
- ADR candidate: none.
- Diagram candidate: none.
- Docs update: none.
- Closeout writeback expected: no.

## Guide Reachability (G645)

No role-facing surface is added.

## Base Branch Policy

Policy: `direct-main`
Expected PR base branch: `main`

Open all child PRs against `main` directly.
