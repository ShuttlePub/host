2027-01-02 作成、ユーザー確認済み（question-ae1594916d0ecb4c05c683ae6d286d25-0: このまま進める）、grill 順は推奨順で 1-3 を先に（question-ae1594916d0ecb4c05c683ae6d286d25-1）

# SNS フロントエンドの論点一覧

前回の暫定版に、Emumet の連携同意・連携管理、コミュニティと TL、I12／I13、実装コードの確認結果を加えた一覧です。

**重要な訂正**として、投稿の公開範囲は「未決」ではなく、**5 種類が決定済み**です。現行 UI の 4 択は仮置きです。また、従来の「ホーム link／参加 link」「信頼モード①②③」は後の決定で置き換えられています。

ただし、指定範囲の全ファイル・全回答・全 queue を走査したわけではありません。確認できた事項を全体として再掲し、残った未網羅範囲を末尾に記載します。読み取りのみで、ファイルは変更していません。

## 読み方

- パスは特記がなければ host リポジトリからの相対パスです。`frontends/` は `ShuttlePub/shuttlepub-frontends`、`ShuttlePub/` は `ShuttlePub/ShuttlePub` のローカル clone を指します。
- `I01`～`I17` は Discord 由来の意図 ID で、候補の `D01`～`D17` に対応します。他の決定記録の D 番号とは別体系です。
- **区分**は、未決／後回し／決定済みだが未実装を基本とし、部分完了はその範囲を明記します。
- **Emumet 正本**の「一部」は、Account・Profile・link 等の境界に限ります。「未確認」は正本ではないという断定ではありません。
- 依存欄の `*` は、実装上の正式な blocking dependency ではなく、画面・仕様の聞き取り順としての関連です。

---

## 1. 未決・後回し・決定済み未実装の一覧

### 横断・ログイン・Profile・コミュニティ

| ID | 論点 | 区分 | 根拠 | 関係画面 | 依存ID | Emumet 正本 |
|---|---|---|---|---|---|---|
| X01 | SNS UI 意図の正式 domain | 未決。候補一覧上は shuttlepub を暫定 primary とする | `intents/shuttlepub/intent-tree/00-map.md:139-150`、`intents/shuttlepub/packets/candidates.md:51-53` | 横断 | — | いいえ |
| X02 | 投稿の公開範囲 | **決定済み・現 UI 未反映**。公開／未収載／フォロワー／ダイレクト／コミュニティ内の 5 種。現 UI の 4 択は仮置き | `intents/shuttlepub/decisions/2026-11-18-service-concept-and-cross-service-p0.md:20-25`、`frontends/apps/shuttlepub-web/README.md:29-31` | 投稿 | X03 | 一部：link 名前空間 |
| X03 | 投稿・TL の実データ接続 | 決定済みだが未実装。仮 SDL の real は `NOT_IMPLEMENTED`、投稿作成は mock でも未実装 | `frontends/apps/shuttlepub-web/README.md:35-42`、`frontends/apps/shuttlepub-web/bff/graphql.test.ts:76-79,148-167` | 投稿、ホーム TL、Local TL、投稿詳細、プロフィール | X04 | 一部：Profile |
| X04 | TL の流れ先 | Local は当該 ShuttlePub 発の投稿、Global は受信した公開投稿と決定。Global の公開範囲判定と外部親投稿取得は未決 | `intents/shuttlepub/decisions/2026-11-22-timeline-routing.md:17-34` | Local TL、Global TL、ホーム TL、スレッド | X03 | いいえ |
| X05 | 通知・検索・ブックマーク画面 | 後回し。現 UI はナビゲーション先のみ | `frontends/apps/shuttlepub-web/README.md:17-24` | 通知、検索、ブックマーク | X03* | 未確認 |
| X06 | SNS ログイン・Profile 選択 | 認証フロー／BFF・ログイン UI は完了記録あり。認証刷新は別途 backlog に記録 | `intents/shuttlepub/product/social-experience.md:91-92`、`intents/emumet/packets/backlog.md:244-250` | ログイン、Profile 切替 | X08 | 一部：認証・Profile |
| X07 | 接続元からの link 同意 | 同意中に Profile を選択。個人 Profile と、同意権限のある組織 Profile を表示し、組織は Owner／Admin のみ選択可。画面・API は部分完了、同意から署名までの通し試験は残る | `intents/shuttlepub/decisions/2026-12-15-emumet-link-consent-flow.md:20-48`、`intents/emumet/packets/backlog.md:363-378` | コミュニティ参加、連携同意 | X06、X08 | **はい**：link 同意 API 契約は Emumet |
| X08 | 連携管理・再連携 | Profile 詳細から確認・解除・非公開切替。新規連携は各サービスから開始。管理フロー B は受け入れ完了記録あり | `intents/shuttlepub/decisions/2026-12-15-emumet-link-management-flow.md:14-30`、`intents/emumet/evidence/2026-12-19-link-management-org-name-web.md:7-11` | Profile 詳細、連携管理、コミュニティ参加 | X07 | **はい**：link の状態・許可 |
| X09 | file／attachment 境界 | 未決 | `intents/shuttlepub/intent-tree/00-map.md:145-150`、`intents/shuttlepub/product/social-experience.md:468-473` | 投稿、メディア | — | いいえ |
| X10 | 複数コミュニティの発見・往来 UI | コンセプトは決定済み。SNS 側の発見・切替・参加導線の具体仕様と実装は今回確認できず | `intents/shuttlepub/product/service-concept.md:25-40`、`frontends/apps/shuttlepub-web/README.md:15-24` | コミュニティ参加、Local TL | X07、X08* | 一部：Profile・link |
| X11 | コミュニティ別の転送要求 | 未決案。管理者が転送を要求するか、参加者が許可するか等 | `intents/shuttlepub/decisions/2026-11-22-timeline-routing.md:35-51` | コミュニティ設定、連携同意、ホーム TL | X07、X10 | 一部：link 許可。古い信頼モード表現は置換済み |
| X12 | 非公開投稿の受け取り | 決定済み。同意時の選択と連携管理での変更を提供。非公開設定がオンの link のみに転送し、どこにも届かない構成もありうる | `intents/shuttlepub/decisions/2026-12-15-emumet-link-consent-flow.md:48-85`、`intents/shuttlepub/decisions/2026-12-15-emumet-link-management-flow.md:30-41` | 連携同意、連携管理、ダイレクト | X07、X08 | **はい**：link 行の設定が正本 |
| X13 | ダイレクト専用画面・通知 | 専用画面と通知で見せる方針は決定。SNS 側の詳細・実装は未確認 | `intents/shuttlepub/decisions/2026-11-20-problem-domain-and-producers.md:46-55` | ダイレクト、通知 | X12、X05* | 一部：非公開転送 |
| X14 | 組織コンテキスト切替 | 後続。連携管理フロー B は個人・組織 role を描き分けるが、切替導線は範囲外 | `intents/shuttlepub/decisions/2026-12-15-emumet-link-management-flow.md:67-75,88-98` | Profile、連携管理 | X06、X08 | 一部：組織 Profile と権限 |
| X15 | 解除済み link と運営切断 | 解除済み行は object proxy が 404 になるまで表示。運営切断の書き込み経路と一覧除外処理は後続 | `intents/shuttlepub/decisions/2026-12-15-emumet-link-management-flow.md:77-98` | 連携管理 | X08 | **はい** |
| X16 | 認証サービス Stellar | domain map は pending。認証刷新は passkey またはメール一時コード等の方針が backlog に記録される | `intents/stellar/intent-tree/00-map.md:1-7`、`intents/emumet/packets/backlog.md:244-250` | ログイン、管理認証 | X06 | 一部 |
| X17 | 外部リレー | 後回し。初期範囲から外す | `intents/shuttlepub/intent-tree/00-map.md:98-106`、`intents/shuttlepub/decisions/2026-11-22-timeline-routing.md:30-34` | Global TL | X04 | いいえ |
| X18 | 別アカウントでの同意 | 決定・実装済み。通常 logout と共通化し実 Kratos E2E を実施。Booskiff 側の同種の懸念は未実測・範囲外 | `intents/emumet/clarifications/open.md:149-154` | 連携同意、ログイン | X07 | **はい**：Emumet 側同意フロー |

**X07 の接続仕様上の前提**：同意の種類は `new`／`required`／`skip`。必須の署名・受け取り・コレクションの 3 許可が揃っていれば確認を省略し、非公開受け取りは別設定です。コレクションを別 client から移す場合は確認に示します（`intents/shuttlepub/decisions/2026-12-15-emumet-link-consent-flow.md:16-34,74-85`）。

### Discord 由来の意図

| ID | 論点 | 区分 | 根拠 | 関係画面 | 依存ID | Emumet 正本 |
|---|---|---|---|---|---|---|
| I01 | 前後の文脈閲覧 | 未決：取得・ページング・失敗・複数回リポスト等 | `intents/shuttlepub/product/social-experience.md:28-59` | 投稿詳細 | I06 の履歴取得部分 | いいえ |
| I02 | 画像利用許諾 | 未決：固定処理の競合、独自許諾の形式・連合表現等 | 同 `:60-77` | 投稿、画像詳細、管理 | X09、I11* | いいえ。画像 metadata は Booskiff |
| I03 | 常用絵文字・反応 | 決定済みだが実保存・端末間同期は未実装。UI は mock 受け入れ済み | 同 `:78-92` | TL、投稿詳細、Profile 設定 | X03* | いいえ。保存先は ShuttlePub |
| I04 | 投稿検索 | 契約済みだが実検索は後続。大文字小文字等も未決 | 同 `:95-111` | 検索 | I08 | いいえ |
| I05 | 閲覧履歴 | 未決：保存先・API、具体 UI、競合・オフライン等 | 同 `:113-131` | 履歴、設定、投稿詳細 | X03*、I04* | 未確認 |
| I06 | リモート履歴・関係・操作 | 未決：対応版、取得・操作契約の検証 | 同 `:133-144` | プロフィール、投稿詳細 | X03* | 一部：identity |
| I07 | 投稿編集・変更連合 | 未決：添付変更の相互運用・具体モデル等。投票・公開範囲変更は初回外 | 同 `:145-163` | 投稿編集、通知 | X09、I10、I11 | いいえ |
| I08 | 個人ドメイン制御 | UI／Emumet 側は完了。ShuttlePub の投稿抑制・反応拒否は後続 | 同 `:248-274` | TL、投稿詳細、プロフィール、設定 | X03* | **一部**：個人 domain controls |
| I09 | リモート絵文字再利用 | API 契約済みだが取得・キャッシュ・連合処理は未実装 | 同 `:276-280` | TL、投稿詳細 | I03 | 未確認 |
| I10 | センシティブ分類 | 未決：外部分類の写像・指定なし内容等 | 同 `:282-297` | 投稿、画像、閲覧設定 | I11* | いいえ |
| I11 | 画像タグ・分類 | 未決：共通管理画面、再利用初期値、管理者訂正等 | 同 `:304-324` | 投稿、画像管理 | X09、I10 | いいえ。metadata は Booskiff |
| I12 | 内容に応じた案内 | 未決：ルール設定 UI、権限、照合方式、誤判定救済、リンク・版管理、再試行回数・API | 同 `:325-335` | 投稿、編集、検索、管理 | I04* | 未確認 |
| I13 | 投稿ごとの反応許可 | 未決：返信兼引用の分類、共有保存・同期、関係判定、拒否表示、非対応 peer・連合契約 | 同 `:337-409` | 投稿、投稿詳細、設定 | I08* | 未確認 |
| I14 | 横断モデレーション証跡 | 調査・未決：担当、開示、保持、技術的・法的成立性 | 同 `:411-423` | モデレーション管理 | I07* | 未決：共同調査 |
| I15 | 登録保護のヘルプ配置 | ヘルプ配置は未決。D15 全体の統合受け入れは完了 | `intents/emumet/features/registration-readiness-gate/acceptance.md:6-20` | 登録、管理設定 | — | **はい** |
| I16 | タグ通報・トレンド抑制 | 未決：集計範囲、期限上限、認可、通知等。自動抑制は後続 | `intents/shuttlepub/product/social-experience.md:440-450` | トレンド、タグ通報、管理 | — | 未確認 |
| I17 | 再共有内容の照合 | 未決：比較情報・寿命、状態 UI・API 等 | 同 `:452-466` | TL、投稿詳細 | I07 | 未確認 |

---

## 2. Discord 由来 17 意図の状態と優先順位

### 共通の優先順位

- 正規の prioritization interview では、**小さく独立し、1 repo で完結しやすい単位を優先**し、D03／D15／D08 を例示しています（`intents/shuttlepub/interviews/discord-feature-prioritization-2026-11-09.json:4-8`）。
- SNS UI 基盤の後に D03 等を作り、D15 と D03／D08 のサーバー側を先に進め、backend を待たず UI を進める方針が記録されています（同 `:11-18`）。
- これらは**17 件の固定順位ではなく**、個別の着手順と queue 登録は別途決めると明記されています（`intents/shuttlepub/packets/candidates.md:39-49`）。

| 意図 | 方式・実装状態・未確定点 |
|---|---|
| I01 文脈閲覧 | 開いた投稿・リポストを起点に前後をたどり、リモート公開履歴も取得可能な範囲で補完。取得契約・ページング等は検証待ち（`intents/shuttlepub/product/social-experience.md:28-59`）。 |
| I02 画像利用許諾 | file 共通、初期「未指定」、初回共有時固定。公開後の選び直しは初回外。管理者独自の選択肢追加は初回から採用し、形式等が未決（同 `:60-77`）。 |
| I03 常用絵文字 | ピッカー・設定 UI は合意済み、mock 受け入れ済み。実保存と同期は未実装（同 `:78-92`）。 |
| I04 作者指定検索 | 取得済み・閲覧可能な自鯖／他鯖投稿を対象。検索契約はマージ済みだが実検索は後続（同 `:95-111`）。 |
| I05 閲覧履歴 | 初回に記録するか選択し Profile 単位で共有。フィルター・削除方式は採用済み、保存・UI 詳細は未決（同 `:113-131`）。 |
| I06 リモート閲覧・操作 | Mastodon・Misskey 両方を初回対応目標。対応版と取得／操作契約は検証待ち（同 `:133-144`）。 |
| I07 投稿編集 | 本文・CW・センシティブ・添付を含む方向。添付の連合互換性は検証待ち。投票・公開範囲の変更は初回外（同 `:145-163`）。 |
| I08 ドメイン mute／block | Emumet 側と UI は完了。投稿抑制・受理拒否の実処理は ShuttlePub 側の後続（同 `:248-274`）。 |
| I09 他鯖絵文字 | 既存反応チップからの利用等を採用。契約のみで取得・キャッシュ等は未実装（同 `:276-280`）。 |
| I10 センシティブ分類 | 本文・画像別、分類ごとの表示設定等を採用。外部からの指定の扱いに設計課題（同 `:282-297`）。 |
| I11 画像タグ | 通常タグ・分類、補完、連合等の方向を採用。管理・反映詳細は設計待ち（同 `:304-324`）。 |
| I12 内容に応じた案内 | 初回は本文・CW・検索語に対し、案内または確認後に続行可能。画像解析と閲覧時案内は後続。障害時は数回再試行後に案内なしで続行し管理側へ記録。回数や照合等は未決（同 `:325-335`）。 |
| I13 反応許可 | 個別指定と関係条件は OR。対象外向けに返信・引用・リポスト・リアクションの 4 トグル。前回設定は投稿種別・Profile ごとに共有。連合契約や競合等は未決。保存名簿・課金案は初回外（同 `:337-409`）。 |
| I14 モデレーション証跡 | 事案ごとの指定担当者への開示を含む調査候補。担当・保持・成立性は未決（同 `:411-423`）。 |
| I15 登録防御 | **全 unit・統合受け入れ完了**。古い候補本文の未完了記述は履歴で、ヘルプ配置は未決（`intents/emumet/features/registration-readiness-gate/acceptance.md:6-20`）。 |
| I16 タグ通報 | 初回は人手審査・期限付きトレンド除外。自動抑制は後続、候補は queue 未登録（`intents/shuttlepub/product/social-experience.md:440-450`）。 |
| I17 再共有内容照合 | 比較対象と確認不能時の扱い等を採用。比較契約・状態 UI 等は検証待ち（同 `:452-466`）。 |

---

## 3. SNS UI の意図の正本 domain

| 候補 | 確認できる事実 |
|---|---|
| **shuttlepub** | SNS UI の primary domain は暫定で shuttlepub。実装先は `ShuttlePub/shuttlepub-frontends`（`intents/shuttlepub/packets/candidates.md:51-53`）。 |
| **ratcap** | Emumet Web の domain で、同じモノレポを target とする。SNS UI の正式 domain は未決のため、現時点では shuttlepub から参照し、仕様を複製しない（`intents/ratcap/intent-tree/00-map.md:3-11,59-67`）。 |
| **新 domain** | 正式 domain は未決だが、**新 domain を正式候補として記録した根拠は今回未確認**。grill で提示する提案としては区別できる。 |
| **emumet** | Account／Profile・link・登録ゲート等には Emumet 側の正本がある。SNS UI 全体の正本という決定は未確認（`intents/emumet/features/registration-readiness-gate/overview.md:15-20`、`intents/emumet/contracts/link-consent-api/README.md:18-27`）。 |

---

## 4. grill の推奨順

以下は**調査結果からの提案**であり、記録済みの固定優先順位ではありません。

1. **正本 domain と既存決定の境界** — X01。以後の回答の記録先と、Emumet 正本を複製せず参照する境界を先に決める。
2. **Profile・連携・コミュニティ往来** — X06～X08、X10～X12、X14。既存の同意／管理の決定を前提に、SNS 側の発見・参加開始・切替導線を聞く。旧「ホーム／参加 link」モデルを再前提にしない。
3. **投稿・TL・公開範囲** — X02～X04、X13、X17。決定済みの 5 種と Local／Global の流れ先を前提に、画面上の選択・未決境界を聞く。
4. **閲覧・検索・履歴** — I06 の履歴取得部分 → I01 → I04／I05。I01 は I06 全体ではなく、履歴取得部分を依存とする。
5. **反応と利用者制御** — I03／I09、I08、I13。反応 UI と block／mute、投稿者側許可の同時表示・操作を整合させる。
6. **画像・編集・再共有** — X09、I02／I11、I10、I07、I17。file 境界と分類を先に整理し、編集や再共有時の扱いを聞く。
7. **案内・管理** — I12、I16、I14、I15 の残課題。I15 は完了済みのため仕様を再決定せず、ヘルプ配置など残課題に絞る。

---

## 5. 実装状況の要約

- `frontends/apps/shuttlepub-web` は SNS メイン UI のアプリで、PureScript + Flame SSR／hydration、Bun BFF、固定取込 OpenAPI を持ちます（`frontends/README.md:5-17`、`frontends/apps/shuttlepub-web/README.md:1-10`）。
- ホームの TL タブ、投稿詳細、ユーザー、設定の基本レイアウトがあります。通知・検索・ブックマークはナビゲーション先のみです（同 README `:15-24`）。
- 投稿・TL の real 接続は未実装で、投稿作成は mock でも `NOT_IMPLEMENTED`。README 以外にも、それを検証するテストがあります（同 README `:35-42`、`frontends/apps/shuttlepub-web/bff/graphql.test.ts:76-79,148-167`）。
- クイックリアクションは mock UI があり、実 backend 保存は未実装。API 契約上の 501 が未実装として伝播するテストがあります（`intents/shuttlepub/product/social-experience.md:91-92`、`frontends/apps/shuttlepub-web/bff/quick-reaction.test.ts:181-204,248-267`）。
- mute／block 設定 UI と Emumet 接続はありますが、投稿表示抑制・反応拒否の実適用は ShuttlePub 側の後続です（`frontends/apps/shuttlepub-web/README.md:44-50,72-88`）。
- コミュニティを複数往来することはサービスコンセプトとして確定していますが、確認した SNS アプリの画面一覧には**コミュニティ発見・参加・切替画面の記載はありません**。コード全体を機能単位で検証していないため、「存在しない」とまでは断定しません（`intents/shuttlepub/product/service-concept.md:25-40`、`frontends/apps/shuttlepub-web/README.md:15-24`）。
- Emumet 側の link 同意 UI・実環境往復、連携管理フロー B には完了記録があります。一方、**同意から署名までの通し試験を含む link-consent-flow 全体は進行中**と backlog に記録されています（`intents/emumet/packets/backlog.md:363-378,388-392`、`intents/emumet/evidence/2026-12-19-link-management-org-name-web.md:7-11`）。
- ShuttlePub 側では `/api/v1` の契約のみの endpoint が未実装を返す実装・テストが確認できます。旧開発用 reaction route の存在を、新 API の実装完了とは扱えません（`ShuttlePub/server/src/api_v1.rs:100-110`、`ShuttlePub/server/tests/quick_reaction.rs:905-920`）。

## 残った未網羅・未確認

- 4 interview の**全回答**と `intents/shuttlepub/decisions/**` の全件照合は未完了。今回は優先順位 interview の該当回答、主要な正規化資料、画面に直接効く決定を確認しました。
- `.intent-cli/` の関連 queue／packet 全件と、各実装の現在の branch・GitHub 状態の横断照合は未実施。完了・進行中は引用した記録の範囲です。
- `intents/emumet/**` の全 Profile／ログイン関連決定、特に認証刷新後の SNS 側への適用計画は未網羅。
- `shuttlepub-web` の全画面・全 TODO を実行・操作しての検証は未実施。コミュニティ往来 UI の不在は断定していません。
- I07・I13 等の長い仕様の全分岐、および ShuttlePub 側 API・docs の網羅的調査は未完了。
