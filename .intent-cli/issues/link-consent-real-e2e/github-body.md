## Goal

shuttlepub-frontends に、**本物の BFF・Emumet・Hydra v2.3.0・Kratos を通した連携同意の往復の試験 (実 E2E)** を作ります。対象は次の 4 つです。(1) 通常の同意 (接続元から認可要求 → ログイン → Profile の選択 → 確認 → 同意 → 接続元がトークンを得る)。(2) 競合と障害の区別 (確定前の競合、応答の喪失、確定後の障害、確定済みの再開)。(3) Profile を作成して、同じタブで同意に戻る動き (V0-B。同じ challenge で再 GET できるか、実効 TTL、期限切れのときの案内)。(4) 「別のアカウントでログイン」のアイコンの往復 (U2 が「SPA ログインのときだけ同意に戻る」と報告した点の確認)。

あわせて、契約と食い違う BFF の処理を直します (**E9**: GET の 400 応答に `redirect_to` があれば BFF はそこへ遷移し、接続元へ OAuth エラーとして戻る。無ければ失敗画面。U2 の修正で、この単位に含める)。

通信の細部と応答の分類は host の契約 `intents/emumet/contracts/link-consent-api/` (README は `308cc17` 以降) が正で、決定は `intents/shuttlepub/decisions/2026-12-15-emumet-link-consent-flow.md` (D102〜D111 と実装からの追記) です。この本文は範囲・完了条件を示し、契約と決定を複製しません (食い違いは契約と決定が正)。

## Why This Slice Exists Now

- 依存はすべてマージ済みです。U1 `link-consent-server` (Emumet PR #134、squash `71c54c3`)、U2 `link-consent-web` (この repo の PR #60、squash `00b0caa`)、U5 `link-management-server` (Emumet PR #135、squash `7467e9a`。同意の確定側の pair lock を含む)。サーバーと画面の両方が揃ったので、本物の経路で確かめられます。
- mock と、Hydra 単体の観測 (V0) では、同じタブの往復 (V0-B の B1・B2・B3・B5) と、本物の経路での競合・障害の区別を証明できません。D102 は「U3 で確認する前提」として未観測のまま残しており、この単位が閉じます。V0-B はこの単位に移すと決定済みです。
- 署名までの通し (`link-consent-signing-e2e`) は、署名 API (`signing-api`) の後です。この単位は、同意の往復までを扱います。

## Current Observed State

調査基準: shuttlepub-frontends origin/main `00b0caa`、Emumet origin/main `7467e9a`。子は実装開始時の両 `main` の 40 桁 SHA を PR に記録し、下の観察が変わっていないか確かめてください (変わっていれば親に戻す)。

- **E9 の食い違い**: `packages/auth-bun/src/link-consent.ts` の `renderLinkGetResponse` (150 行付近) は、GET が 400 または 403 のとき、常に失敗画面を出します。契約 (README の発行条件、E9) は、Emumet が reject を Hydra に送り、成功したときだけ 400 の problem+json と Hydra の `redirect_to` を返し (reject が届かない・失敗したときは 5xx で `redirect_to` なし)、BFF は 400 応答に `redirect_to` があればそこへ遷移し、なければ失敗画面を出すとします。subject の照合に失敗した 403 は reject も `redirect_to` もなく、失敗画面です。
- **BFF の同意**: link 用の GET・POST、提出 ID、再開 (`resume_token`)、再試行の帯、Kratos のセッション cookie の転送、別アカウントのアイコン (whoami で今のアカウントを表示) は U2 で入っています。mock ではなく本物の Emumet に向けた往復は未実施です。
- **同じタブの往復**: emumet-web の `/accounts/new` は `return_to` (同意の URL だけを許す) を受け取り、ログインを挟んでも引き継ぎます (U2)。本物の経路で、戻ったときに challenge が有効か、CSRF の cookie が残るか、accept と認可コードの交換が成り立つかは未観測です (D102、V0-B)。
- **Hydra 単体の実測 (V0)**: 未処理の challenge の再 GET は 200、生成後 約 30 分 (1,799 秒は 200、1,801 秒は 401) で期限切れ。期限切れと未知は区別できます。同じタブの往復は観測できていません。
- **既存の実 E2E の基盤**: `apps/shuttlepub-web/e2e/` (`compose.yml` が Hydra v2.3.0・Kratos v1.3.1・Postgres・実 Emumet のイメージ・BFF を起動し、`Emumet.Containerfile` と `e2e/emumet-revision` で Emumet のリビジョンを固定、`scripts/e2e-real.sh`、Playwright)、`apps/booskiff-web/e2e/real/` (Hydra・Kratos の設定と seed)。`e2e/emumet-revision` は `ef82462` で、U1・U5 を含みません。`.github/workflows/e2e.yml` の実 E2E は、Emumet を取得するトークンが無いときは skip を明示する流儀です。Emumet 側にも `e2e/post-relay/compose.yml` があります。
- **client の登録**: link の同意は、Hydra の client (`skip_consent=false`、`metadata.origin` 必須、`metadata.connect_url` は任意、grant は authorization_code と refresh_token) を前提にします (U1)。

## Accepted Baseline You May Assume

- 決定 D102〜D111 と契約 `link-consent-api` (E1〜E10) は確定済みです。D102 の同じタブの往復は、この単位で確認する前提です。**結果が前提に合わなければ、直さず親に戻します** (親が D102 を決め直します)。
- Emumet 側の同意 API (U1) と、非公開・組織・解除の管理 (U5) はマージ済みで、この単位は変更しません。
- BFF と画面 (U2) は、E9 の修正を除き、この単位で変更しません。

## Target Repo / Path / Part

Repository: `ShuttlePub/shuttlepub-frontends`

- Target paths: `packages/auth-bun/` (E9 の修正と単体試験)、`apps/emumet-web/` と既存の実 E2E の基盤 (`apps/shuttlepub-web/e2e/`、`apps/booskiff-web/e2e/real/` と同じ流儀。置き場所は PR に書く)、`.github/workflows/`。

Target part: 本物の BFF・Emumet・Hydra v2.3.0・Kratos を通す連携同意の実 E2E (通常・競合と障害・同じタブで戻る・別アカウント・拒否・期限切れ) と V0-B の実測、E9 の修正。

## In Scope

- 実 E2E: 通常の同意 (new と skip)、GET と POST の間の状態の変化による分類 (`collection_moved`・`selection_stale`)、契約 E10 の (a)〜(d)、確定の後に別のサービスがコレクションを移す後続の移動、障害の後の再試行。
- 同じタブの往復 (V0-B): 作成して戻る、再 GET の可否、CSRF の cookie、accept と認可コードの交換、作成した Profile が一覧に出る、実効 TTL の実測、期限切れの案内 (C と `consent_restart_required`)。
- 別アカウントのアイコンの往復と、別の subject のセッションへの確定内容・`resume_token` の非公開 (403)。拒否して接続元に戻る。
- E9 の修正と、`packages/auth-bun` の単体試験・実 E2E。
- 既存の実 E2E の基盤の再利用、Emumet のリビジョンの固定の更新 (U1・U5 を含む commit)。
- 実行環境で動かせない部分の、利用者の環境で実行できる手順 (PR に書く)。

## Out Of Scope

- 署名 API との通し (`link-consent-signing-e2e`)。新しい画面、新しい機能。
- フロー B (連携の管理: 一覧・解除・非公開の切り替え・再連携) の画面とサーバー。
- 通常の同意 (`show_consent`) と booskiff の変更。BFF から Hydra を直接呼ぶこと。
- 契約・決定・Emumet の挙動の修正 (問題を見つけたら、直さず PR と親への報告に書く)。
- 画面の文言とモックを host に保存すること (host には置かない)。

## Standalone Child Issue Contract

この issue の子 PR は、shuttlepub-frontends で、(1) 本物の BFF・Emumet (U1・U5 を含む commit)・Hydra v2.3.0・Kratos を通した実 E2E で、通常の同意 (new と skip)、競合と障害の区別 (契約 E10 の (a)〜(d)、後続の移動)、Profile を作って同じタブで同意に戻る動き、別のアカウントでログインするアイコンの往復、拒否、期限切れが、契約と決定どおりに動くこと、(2) 同じタブの往復 (V0-B) の実測 (再 GET の可否、実効 TTL、CSRF の cookie の残り、accept と認可コードの交換、期限切れの案内、「SPA ログインのときだけ同意に戻る」の実際の範囲) が PR に記録されていること、(3) E9 (GET の 400 応答に `redirect_to` があれば BFF がそこへ遷移し、なければ失敗画面を出す。遷移先は Emumet が返した値だけ) が契約どおりに直り、単体試験と実 E2E で確かめられていること、(4) 実行環境で動かせなかった部分があれば、代わりの手段を作らず、利用者の環境で実行できる手順が PR にあり、未実行が合格に数えられていないことを示します。署名までの通し、新しい画面、新しい機能は含みません。

## Acceptance Criteria

- RE-01 通常の同意 (実経路): 本物の BFF・Emumet・Hydra v2.3.0・Kratos を通して、接続元の client (`metadata.origin` 付きで登録した Hydra の client) の認可要求から、ログイン、Profile の選択、確認、同意、接続元への戻り (認可コードの交換でトークンを得る) まで通る。実際の GET の応答から BFF が作った POST で成功する。`new` (確認あり) と、同じ client の再同意で必須 3 許可が揃う `skip` (確認を出さない成功) の両方を通す。GET と POST の間に状態を変えると、契約の分類どおりになる (保持者が別の client に移ったら `collection_moved`、それ以外の比較の不一致は `selection_stale`)。
- RE-02 競合と障害の区別 (D105・D111、契約 E10 の (a)〜(d)): (a) 確定前の競合は、一覧の取り直し → 未選択 → `collection_moved` の帯 → 選び直して client がトークンの対を得る。`selection_stale` では帯を出さず Profile 選択に戻る。(b) 提出 A の 409 の応答喪失 (試験用の中継で応答を捨てる) → 保持者が戻る → A の再送はなお元の 409 で業務変更なし → 選び直した提出 B は成功 → B の確定後に A を再送しても元の 409。(c) 確定後の障害は、確定の後に Hydra を止めて再試行の帯を出し (Hydra の停止は 5xx で、`consent_restart_required` にしない)、復旧後の再試行で成功する。(d) 確定済みの challenge を別のタブで開き、`resume_token` で成功する。確定の後に別のサービスがコレクションを移しても成功する (後続の移動)。どの場合も、移動と監査は 1 回だけ (Emumet の状態で確かめる)。
- RE-03 Profile を作って同じタブで同意に戻る (V0-B、D102): 同意の画面から emumet-web に移り (未ログインならログインを含む)、Profile を作成して、同じタブで同意に戻る。B1: 戻ったとき、同じ challenge の GET がまだ有効か (再 GET の可否)。B2: 寄り道の後も CSRF の cookie が残り、accept と認可コードの交換が成り立つか。作成した Profile が同意の一覧に出る。実効 TTL (challenge の期限) を実測して値を記録し、期限切れ (C) のときの案内 (接続元に戻る導線は `return_origin` があるときだけ、なければ Emumet のホームだけ) と、確定済みで受付期限切れのときの「接続元から同意をやり直す」の案内 (410 `consent_restart_required` のときだけ) が出るかを確かめる。期限切れの確かめに製品の TTL 設定は変えず、試験用の短い TTL の設定を使う場合は試験の設定だけで行い、その旨を PR に書く。
- RE-04 別のアカウント・拒否 (V0-B の B3・B5): 同意画面の「別のアカウントでログイン」のアイコンから、logout → ログインで別のアカウント → 別の subject の新しい challenge が出る往復を確かめる。U2 は「SPA ログインのときだけ同意に戻る」と報告している。実際にどの経路のログインで同意に戻り、どの経路で戻らないかを実測して PR に書く (実測が契約・決定と合わない場合は、直さず親に戻す)。別の subject のセッションで元の challenge の確定内容と `resume_token` が渡らないこと (403) を確かめる。拒否したら client に自動で戻る (B5)。
- RE-05 E9 の修正 (U2 の修正をこの PR に含める): GET の 400 応答 (発行条件を満たさない要求。登録は refresh を許すが今回の要求に `offline_access` がない、署名用 audience を要求していない) に Emumet が返した `redirect_to` があれば、BFF はそこへ遷移する (接続元へ OAuth エラーとして戻る)。`redirect_to` が無いとき、または検査に通らないときは失敗画面を出す。遷移先は Emumet が返した値だけで、ブラウザが送った値・BFF が作った値は使わない。403 は `redirect_to` の有無によらず失敗画面。`packages/auth-bun/src/link-consent.ts` の単体試験 (`redirect_to` あり・なし・検査に通らない値・403) と、実 E2E (接続元が `error=invalid_scope` などで戻る) の両方で確かめる。
- RE-06 実行できない部分: 既存の実 E2E の基盤を再利用し、新しい基盤は必要な差分だけにする。実行環境で動かせない部分 (例: コンテナのイメージのビルド、ブラウザ) が出たときは、代わりの手段を作らず、利用者の環境で実行できる手順 (コマンド、前提、期待する結果) を用意して PR に書き、未実行を合格に数えない。Emumet のリビジョンの固定 (`e2e/emumet-revision`) は、U1・U5 を含む commit (`7467e9a` 以降) に更新する。
- RE-07 境界: 署名 API との通し (`link-consent-signing-e2e`)、新しい画面、新しい機能は作らない。通常の `show_consent` と booskiff の挙動は変えない。契約・決定・Emumet の挙動に問題を見つけたら、直さず PR と親への報告に書く。
- RE-08 検証: `bun test`、`tsc`、spago のビルドと試験 (既存の回帰)、E9 の単体試験、実 E2E の結果 (実行したもの、実行できなかったもの、実測値)、CI がすべて pass。

## Confirmed Constraints (plan-review 確定。追加も緩和もしない)

| ID | 内容 | 検証 |
|---|---|---|
| C-05 | 同タブの `return_to` は検査済みの同意の URL だけ。期限切れの戻り先は当該 challenge に結び付いた登録 origin (`return_origin`) だけで、なければホームだけ | 実 E2E の期限切れ、負例 |
| C-06 | 通常の `show_consent` と booskiff の挙動を変えない | 既存の回帰試験 |
| C-08 | 承認範囲を増やさない。新しい画面・機能を作らない | レビュー |
| C-11 | 発行条件を満たさない要求 (E9) は、旧 grant・業務状態を変えず reject される。BFF は Emumet が返した `redirect_to` へ遷移する | RE-05 |
| C-13 | 確定前の競合では challenge を消費しない。`collection_moved` だけが専用の帯・取り直し・未選択。`selection_stale` と障害ではその知らせを出さない。「再試行」で新しい challenge を取り直して業務変更をやり直さない | RE-02 (a)(c) |
| C-15 | 選択画面ごとに新しい提出 ID。同じ提出の再送は同じ ID・本文で元の結果。選び直しは新しい ID | RE-02 (b) |
| C-16 | 再開は `resume_token` で行い、表示名から Profile を推定しない。別の subject には何も渡さない。成功時は確定時の `mode` を使う | RE-02 (d)、RE-04 |
| C-17 | `consent_restart_required` は 410 のときだけ。Hydra の停止・不明は 5xx で再試行の帯。成否不明のまま accept を送り直さない | RE-02 (c)、RE-03 |
| C-18 | 工程: U1・U2・U5 のマージ後。ラベル遷移は intent-cli のみ。署名込みの通しは `link-consent-signing-e2e` | PR とマージの証跡 |
| C-19 | 同じ Hydra の挙動の観測は V0-B、完成した作成・復帰・切り替え・拒否・やり直しの導線は、この単位で本物の経路で確かめる | RE-03、RE-04 |

## Verification

- `bun test` (packages/auth-bun、apps/emumet-web の BFF)、`tsc`、spago のビルドと試験、`git diff --check`。E9 の単体試験と、既存の回帰 (`link-consent`、`show_consent`、booskiff) を **skip 0 件**で通し、passed の件数を示してください (actual output pasted)。
- **実 E2E**: RE-01〜RE-05 の各項目について、実行したコマンド、受入ごとの実際の結果 (pass と fail の件数と、確かめた状態: Emumet の link・監査の件数、接続元が得たトークンの有無、最終の URL)、実測値 (再 GET の可否、実効 TTL、CSRF の cookie の残り、別アカウントで同意に戻る経路) を PR に示します。
- **Hydra の実測値**: 再 GET の可否と、challenge の実効 TTL (秒) を PR に表で書きます。観測と推測を分けます。
- **未実行の扱い**: 実行環境で動かせなかった部分は、利用者の環境で実行できる手順 (コマンド、前提、期待する結果) を PR に書き、未実行を合格に数えません。署名までの通しは範囲外で、数えません。
- **CI**: PR の最新の head に対するすべての check が pass であること (別の SHA の結果を使わない。既知のフレークの再実行は、その旨を書く)。

## Related Links

この本文だけで範囲と完了条件が分かるように要点を再掲しています。次は由来の追跡用の host の記録です (読み取り専用で参照してください)。

- 決定 D102〜D111 と実装からの追記 (host `intents/shuttlepub/decisions/2026-12-15-emumet-link-consent-flow.md`)。契約の正本 (host `intents/emumet/contracts/link-consent-api/` の `README.md` と `examples/E1〜E10.json`)。Hydra v2.3.0 の実機観測 (host `intents/emumet/evidence/2026-12-15-hydra-consent-checks.md`)。
- 依存 (マージ済み): U1 Emumet PR #134 (`71c54c3`)、U2 この repo の PR #60 (`00b0caa`)、U5 Emumet PR #135 (`7467e9a`)。
- 後続: `link-consent-signing-e2e` (U4。`signing-api`、U1〜U3 の後)。host の `intents/emumet/packets/backlog.md` の `link-consent-flow` の節。

## Knowledge Maintenance

- Intent placement: `shuttlepub-link` の overview。新しい node は不要。
- ADR candidate: なし。
- Diagram candidate: なし。
- Docs update: なし (実行手順は PR 本文と、置き場所の README)。
- Closeout writeback expected: yes。親が、同じタブの往復 (V0-B) の実測と、E9 の修正の結果を、決定と evidence に書き戻す。D102 の未観測の項目を決め直す必要があるかを判断する。

## Guide Reachability (G645)

intent-cli のロール向けの新しい導線は追加しません (no role-facing surface)。

## Base Branch Policy

Policy: `direct-main`
Expected PR base branch: `main`

子 PR は shuttlepub-frontends の `main` に向けて開きます。PR 本文には `Closes #<この issue の番号>` を含め、実装開始時の `main` の 40 桁 SHA (shuttlepub-frontends と Emumet) を記録してください。

## Additional Required Guidance

- 実装は `ShuttlePub/shuttlepub-frontends` だけで行い、host の packet・intent・queue・runs・契約正本を子リポジトリから編集しないでください。契約や決定に誤りや曖昧さを見つけたら、直さず親に戻してください。
- 宣言外のパスが必要になった場合は、黙って触らず、親に戻してください。記録にない決定を足さず、仕様で決まらない判断は推測で埋めず、親に戻してください。
- 実行環境で動かせない部分を、mock の成功や Hydra 単体の観測で代用しないでください。代わりの手段を作らず、利用者の環境で実行できる手順を用意して報告してください。
- 契約にない応答の分類を FE で作らないでください。`mode`・`collection`・`private_initial` を FE で再計算しないでください。
- 製品の Hydra・Emumet の設定 (TTL を含む) を変えないでください。試験の設定は試験の基盤の中だけで行い、PR に書いてください。
- intent-cli から AI プロバイダを起動しないでください。ワークフローのラベル遷移は intent-cli で行い、手でラベルを編集しないでください。
