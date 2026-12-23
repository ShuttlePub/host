## Goal

shuttlepub-frontends の連携同意フロー A (link-consent-web #58 で作った画面) を、ユーザーが承認したモック v9 確定版に**挙動・文言キー・見え方**でそろえます。翻訳表、view、BFF の戻り先の組み立て、画面の見た目と操作、mock、単体試験、visual、実 Kratos の E2E を、その変更に追従させます。決定 D102〜D111・契約 `link-consent-api`・BFF の POST の組み立て・提出 ID・再送・再開の意味は変えません。

## Why This Slice Exists Now

- モック v9 の確定で、選べない理由の 2 種、受け取りの行の操作、結果カードの戻り先、確定済みと障害の再試行、長い名前の扱いが決まりました。
- フロー C (F0・F2a) は、この単位がマージされた main の上に rebase します。早く PR を出すことが大事です。

## Current Observed State

調査基準: shuttlepub-frontends origin/main `8a5cd7976efe168c434067ff2cd325caa7cba2f9` (#68)。host の基準 commit は `8093effe593a29276428b6825d362377495430a9`。子は実装開始時の `main` の 40 桁 SHA を PR に記録し、下の観察が変わっていないか確かめてください (変わっていれば親に戻す)。

- 画面は #58 の実装のまま: 選べない理由が 1 種、受け取りの行は旧来の開閉の作り、戻り先の表記は固定、確定済み・障害の再試行は旧来の見え方。
- 翻訳表は `packages/auth-core/src/link-consent-text.ts` の 1 か所。view は `packages/auth-bun/src/link-consent-view.ts`、BFF は `packages/auth-bun/src/link-consent.ts`。
- **モック**: 親が保持します (host には置かない)。参照先は v9 確定版 sha256 `c728a7ccbba2fca135e3deda57e0fec66448e886a8646af132368d57bc57ca8a` (土台は v7、受け取りの行は B v3)。子は受け取ったモックを正とします。

## Accepted Baseline You May Assume

- 基準の main にある link-consent-web (#58) の実装と、その受入 LW-01〜LW-09・制約 C-04〜C-19 は有効です。
- 親が確定した制約 MX-C1〜C17 に従います (範囲は MX-C1 の列挙だけ)。

## Target Repo / Path / Part

Repository: `ShuttlePub/shuttlepub-frontends`

- Target paths: `packages/auth-core/src/link-consent-text.ts`、`packages/auth-bun/src/link-consent{,-view}.ts` と試験、`apps/emumet-web/bff/emumet/link-consent-mock{,.test}.ts`、`apps/emumet-web/e2e/tests/{expiry,switch-account,consent-roundtrip}.spec.ts`、`apps/emumet-web/e2e/support/world.ts` (`expectOutageBanner` の 1 か所だけ)、`apps/ui-catalog/visual/screens/{cases,consent-cases,features,capture,screens.test,emumet-verify}.ts`、必要なら visual の README

Target part: 連携同意フロー A の画面・文言・試験・visual を、承認済みモック v9 確定版にそろえる。

## In Scope

- 翻訳表のキーの変更と追加 (`includePrivate`・`includePrivateHelp`・`expiredBody`・`backToClient`・`returning`・`failBody`・`restartTitle`・`restartBody`・`committedTitle`・`committedBody`、新規 `includePrivateTerm`・`followersOnly`・`originFallback`・`homeShort`) と、`{place}` を作る `placeText`。
- view: 選べない理由の 2 種 (畳まない行と畳んだ一覧で操作が違う)、全件選べないときの無効な次の段への操作、受け取りの行の作り直し (語を押すと説明が開閉する)、結果カードの戻り先と操作、確定済みと障害の再試行、長い名前の扱い。
- BFF: 結果画面へ渡す client (GET 由来は名前なし、POST 由来はフォームの名前)。行き先は応答の値だけで決める。
- 見た目と操作 (承認済みモック v9 確定版を正とする。スイッチは本体を押しても操作できる、説明は語の位置に追従して示す、障害時の帯の見え方)。
- mock の fixture 4 件 (`reasons`・`reasons-many`・`blocked-many`・`long-name`) と POST の振る舞い `restart-home`。
- bun の単体試験、visual (case・手順・probe・gate)、`emumet-verify` の検査、実 E2E の追従と 1 件の追加。
- title 属性の扱い (E-2: 畳んだ一覧のチップの title だけを外す)。

## Out Of Scope

- 契約の写し (`link-consent-api` の examples)、Emumet のリポジトリ (`login_consent/login.rs` を含む)、依存と lock、フロー B、L-7、U4、Bot 印、通常の同意 (`show_consent`) と booskiff、共有の design-tokens、画面 1〜3 の長いサービス名の手直し (見つけたら報告だけ)。
- 次のファイル・関数は変えない: `apps/emumet-web/index.ts`、`bff/auth-generation.ts`、`link-consent-view.ts` の `switchReturnPath`・`consentReturnTo`・`withReturnTo`、`e2e/run.sh`・`compose.override.yml`・`playwright.config.ts`・`e2e/support/stack.ts`、`world.ts` の identity の helper (`expectOutageBanner` 以外のすべて)。変える必要が出たら、手を止めて親に聞く。
- PR のマージ、`automation pr-transition --transition approved`、closeout、claim の release、write-back は、最終レビューの合格後に親が行う。
- 画面の文言・配置・アイコン・モックを host に保存すること (host には置かない)。

## Standalone Child Issue Contract

この issue の子 PR は、shuttlepub-frontends で、連携同意フロー A の画面を承認済みモック v9 確定版にそろえます。(1) 選べない理由を 2 種に分け、畳まない行と畳んだ一覧で操作を変える。(2) 導線は『Profile を作成』だけにし、戻る操作と無効な次の段への操作は導線に数えない。(3) 受け取りの行は、語を押す・フォーカスすると説明が開き、スイッチは本体でもラベルでも操作できて値が form と POST に反映される。(4) 終わりの画面は戻り先が分かるときだけ戻る導線を出し、行き先は応答の `return_origin`・`redirect_to` だけで決める。(5) 確定済みと障害では再試行だけを出す。(6) 文言を翻訳表の 1 か所で定義し、`{place}` は `placeText` だけで作る。(7) 試験・mock・visual・実 E2E を追従させ、モックの 38 状態を両幅で照合した結果を PR に書く。契約・決定・POST の組み立て・提出 ID・再送・再開の意味、Emumet、フロー B は変えません。

## Acceptance Criteria

- X-1 選べない理由を 2 種に分けて示す。畳まない普通の行では、`org_role` の行は押すと補足 (`ownerAdminOnly`) が開閉し、`profile_unavailable` の行は補足を持たず押せない。畳んだ一覧では理由ごとの件数 (0 件の理由は出さない) を示し、開いた一覧では理由を静的に示す (開閉の操作を持たない)。どの行でも radio は disabled。
- X-2 D109 B: 導線として出すのは『Profile を作成』だけ。前の段へ戻る操作と、押せない次の段への操作は、導線に数えない。選べる Profile がない・全件選べないときも、戻る操作と無効な次の段への操作は出し、`lc-continue` は出さない。
- X-3 D104: 非公開の意味は、本人が求めたとき (押す・キーボードでフォーカスする) に示す。受け取りの行は、語 (`includePrivateTerm`) を押すと説明 (`includePrivateHelp`) が開閉し、Esc・外を押す・もう一度押すで閉じる。スイッチは本体でもラベルでも操作でき、その値が form と BFF の POST に反映される (E3・E6 の確認省略は `include_private:false` のまま。E5 は初期値オフからの選択を反映する)。`requested.private` が偽のときは出さない。
- X-4 終わりの画面 (成功・中止・期限切れ・失敗・やり直し案内) では、戻り先が分かるときだけ戻る導線を出す。行き先は Emumet の応答の `return_origin`・`redirect_to` だけで決め、client 名は表示にだけ使ってエスケープする (C-05)。表記は `backToClient`・`placeText`・`originFallback` で組み立てる。戻り先がなければホームだけの導線 (`homeShort`。aria-label は `home`)。
- X-5 確定済み (`committedTitle`・`committedBody`) と障害 (一覧なし) の画面では、再試行だけを出す。再試行の上流 POST は `consent_challenge` と `resume_token` の 2 キーだけ (C-16)。障害・一覧なしは `outageBanner` を見出しにする。
- X-6 文言は auth-core の翻訳表の 1 か所で定義する。キー: `includePrivate`・`includePrivateHelp`・`includePrivateTerm`・`followersOnly`・`expiredBody`・`backToClient`・`returning`・`failBody`・`restartTitle`・`restartBody`・`committedTitle`・`committedBody`・`originFallback`・`homeShort`。`{place}` は `placeText` だけで作る。試験・visual・E2E は翻訳表と `placeText` から期待値を作り、テンプレートを整形せずに期待値へ渡さない。en の値は親から受け取った承認済みの値に従う (根拠は PR に書く)。
- X-7 モックの 38 状態 (s1 3・s2 11・s3 7・s4 17) すべてに、desktop・mobile の両幅で照合する先 (visual の case か操作の検査) がある。対応表と照合の結果 (一致・例外・実データの違い) は PR に書く。UI の差は、有効になった例外以外は 0 件。説明の矢印の位置は、語の位置に追従する挙動として照合する (照合の基準と結果は親が PR に記録する)。
- X-8 実 Kratos の E2E は phase 1 が 34 件、phase 2 が 3 件で、どちらも skip 0。足した spec (スイッチ本体を押してオフにして許可すると `receive_private` が false で保存される) を含む。visual は consent 47 case・両幅 94 枚、総数 324。
- X-9 境界: 変えてよいのは MX-C1 の列挙のファイルだけ。Emumet のリポジトリ・契約の写し・依存と lock・フロー B・L-7・U4・Bot 印・通常の同意と booskiff・共有の design-tokens は変えない。`world.ts` は `expectOutageBanner` の 1 か所だけ。`cases.ts`・`capture.ts` は追記だけ。

### 例外 (挙動の言葉)

- **E-3 (承認済み)**: スイッチは中央を押しても操作できる (モックの不具合を直したもの。見た目は同じ)。
- **E-1 (ユーザーの回答 a で有効)**: 障害の間は Profile の一覧を操作できず、再試行は同じ提出 ID・同じ本文で送る。
- **E-2 (ユーザーの回答 a で有効)**: 畳んだ一覧のチップの title だけを外し、ほかの title 属性 (DM を含む) は残す。残した要素は hover で title が出る (静止画は同じ)。新しい要素には付けず、代わりの UI も足さない。

## Confirmed Constraints (plan-review 確定。追加も緩和もしない)

| ID | 内容 | 検証 |
|---|---|---|
| MX-C1 | 変えてよいのは Target paths の列挙だけ。契約の写し・Emumet・フロー B・他画面・PureScript・booskiff・依存と lock・L-7・U4・Bot 印は変えない | `git diff --stat` と hunk |
| MX-C2 | 行き先は Emumet の応答の値だけで決める。名前は表示にだけ使い、エスケープする (C-05) | T5・T8 |
| MX-C3 | 提出 ID・本文・hidden・resume の意味を変えない (C-13・C-15・C-16)。E3・E6 は既存どおり `include_private:false`。再開は `consent_challenge` と `resume_token` だけ | LW-05 の既存の試験、再送の既存の試験 |
| MX-C4 | 3 つの文言 (`includePrivate`・`includePrivateTerm`・`includePrivateHelp`) は 1 か所で定義する。`{place}` は `placeText` だけで作る | T10 |
| MX-C5 | 語を押してもスイッチの値は変わらない。スイッチは本体でもラベルでも操作できる。説明の矢印は語の位置に追従する | T4・T11、emumet-verify 5-1〜5-3 |
| MX-C6 | D104・C-04・D109 A を変えない。E5 では確認画面を出す | 既存の試験 |
| MX-C7 | 既存の case id を保つ。main にない fixture・振る舞い・手順・文言は v9 で gate し、gate を守る試験を置く | `screens.test.ts` |
| MX-C8 | 中身のない否定の検査を書かない。実 E2E は skip 0 | grep、CI の report |
| MX-C9 | host には挙動・キー・参照先・検証結果だけを置く。公開のあとと closeout のあとに commit する。未承認の決定は記録しない | host の差分 |
| MX-C10 | title は畳んだ一覧のチップだけ外し、ほかは残す (U-2 a)。新しい要素には付けず、代わりの UI も足さない | T12 |
| MX-C11 | 禁止するのは Out Of Scope の列挙だけ。MX を先にマージする (フロー C はその上に rebase) | 差分の範囲 |
| MX-C12 | 障害の間の一覧は操作できないまま、再送は同じ提出 ID・同じ本文 (E-1) | 再送の既存の試験、E2E の conflict-failure (c) |
| MX-C13 | 障害時の帯の見え方は承認済みモックに合わせる (変えるのはフロー A の範囲だけ)。design-tokens は変えない | emumet-verify 5-6 |
| MX-C14 | 普通の行の `org_role` は押すと補足が開閉する。`profile_unavailable` は補足を持たず押せない。畳んだ一覧の理由は件数 (0 件は出さない) と、開いた一覧の静的な表示 | T1・T2・5-4 |
| MX-C15〜C17 | 結果カードの組み合わせ、照合 (38 状態×両幅)、工程 (Worker 1 人・PR 1 本) | T5〜T9、照合表 |

## Verification

- `bun test` (auth-bun・emumet-web・ui-catalog)、`tsc`、spago のビルドと試験、`purs-tidy`、`git diff --check`。passed の件数を PR に示す (actual output pasted)。
- visual: consent 47 case・両幅 94 枚 (総数 324)。baseline では v9 専用の 13 case (26 枚) だけが skip され、ほかの 34 case (68 枚) は撮れる。gate を守る試験が通る。
- `emumet-verify` の追加項目 (スイッチ・吹き出し・矢印・理由・長い名前・帯) が両幅で通る。
- 実 Kratos の E2E (PR の CI の `emumet-web-link-consent-real-e2e`): phase 1 は 34 件、phase 2 は 3 件で、どちらも skip 0。足した 1 件が report に出る。
- 照合表: モックの 38 状態 × desktop・mobile。branch の 94 枚をローカルで撮って親に渡し、照合の結果 (一致・例外・実データの違い) は親が PR に書く。
- 最終の head で、試験・visual・照合の証跡をそろえる (途中の head の画像や CI の合格は最終の証跡にしない)。

## Related Links

- 決定 D102〜D111 (host `intents/shuttlepub/decisions/2026-12-15-emumet-link-consent-flow.md`)。契約 (host `intents/emumet/contracts/link-consent-api/`)。
- 親の単位: link-consent-web (#58)。この単位は #58 の本文を挙動とキーの名前で改訂します。
- 後続: フロー C の F0・F2a は、この単位のマージ後に rebase します。
- モック: 親が保持します (v9 確定版 sha256 `c728a7ccbba2fca135e3deda57e0fec66448e886a8646af132368d57bc57ca8a`)。

## Knowledge Maintenance

- Intent placement: `shuttlepub-link` の overview。新しい node は不要。
- ADR candidate: なし (決定は変えない)。
- Diagram candidate: なし。
- Docs update: なし (照合表と基準 SHA は PR 本文に記録する)。
- Closeout writeback expected: yes。親が、D109 B の読み方、D104 を満たした形、Bot 印が未対応であること、障害の間の一覧の扱い (最終レビューを通った結果だけ) を書き戻す。

## Guide Reachability (G645)

intent-cli のロール向けの新しい導線は追加しません (no role-facing surface)。

## Base Branch Policy

Policy: `direct-main`
Expected PR base branch: `main`

子 PR は shuttlepub-frontends の `main` に向けて開きます。PR 本文には `Closes #<この issue の番号>` を含め、実装開始時の `main` の 40 桁 SHA を記録してください。

## Additional Required Guidance

- 実装は `ShuttlePub/shuttlepub-frontends` だけで行い、host の packet・intent・queue・runs・契約正本を子リポジトリから編集しないでください。計画や制約に誤りや曖昧さを見つけたら、直さず親に戻してください。
- 宣言外のパスが必要になった場合は、黙って触らず、親に戻してください。記録にない決定を足さず、判断が必要な点は親に戻してください。
- 画面の文言・モックを repo の文書や host に保存しないでください (文言は翻訳表の 1 か所だけ)。
- 契約にない応答の分類を FE で作らないでください。
- intent-cli から AI プロバイダを起動しないでください。ワークフローのラベル遷移は intent-cli で行い、手でラベルを編集しないでください。

## 改訂履歴

- 2026-12-23: 最終レビュー R1 の must (MX-C9: host に保存してよいのは挙動・翻訳キー・参照先・検証結果だけ) に従い、本文から具体的な配置・CSS・DOM・寸法・許容誤差の指定を外した。対象は In Scope の見た目と操作の行、受入 X-3・X-7、制約 MX-C5・C12・C13・C14、受け取りの行の旧来の作りに触れていた箇所 (Current Observed State・In Scope・Standalone Child Issue Contract)、モックの扱い (Current Observed State)。見た目と配置の正は、承認済みモック v9 確定版 (sha256 `c728a7ccbba2fca135e3deda57e0fec66448e886a8646af132368d57bc57ca8a`) とし、本文には置かない。
- 2026-12-23: 最終レビュー R2 の must (MX-C9) に従い、MX-C5 の DOM 構造の指定を「語を押してもスイッチの値は変わらない」に置き換えた。あわせて、同じ基準 (DOM や CSS を知らなくても、利用者の操作と結果だけで説明できるか) で全文を見直し、作業名の「CSS と SCRIPT」を「画面の見た目と操作」、現状の「小さいボタン」を「旧来の見え方」、「ボタン列」を「操作」に言い換えた。承認済みの制約 (MX-C10・E-2 の title、X-4 の aria-label、X-1 の radio の disabled) は変えていない。
- 元の本文の commit: 603b131。改訂前の本文は remote と一致 (sha256 `3f5d7cf810a070e6eb66dfa326a9a5f8e68e932bc62747e3e54bcf7028d1447d`、16994 bytes)。
