# 2026-12-15 Emumet の連携同意フロー (D102-D111、D121)

2026-12-15 に確定した決定。[2026-11-29-emumet-signing-api.md](2026-11-29-emumet-signing-api.md) (D77-D91) の
D82・D83 が決めた「link は OAuth の同意フローでのみ作る」を、実装に入れる形に具体化し、
[2026-11-22-shared-inbox-and-link-permissions.md](2026-11-22-shared-inbox-and-link-permissions.md) (D71) の一部を訂正する。
[2026-11-29-emumet-key-lifecycle.md](2026-11-29-emumet-key-lifecycle.md) (D92-D101) の続きで、番号を引き継ぐ。

- 出どころ: 連携同意フロー (フロー A) の全体計画と、その独立審査 (条件付き承認、条件は反映済み)。画面の方針は operator の確認を受けて確定した。
- **この文書は決定だけを記録する**。interview は記録しない。画面のモック・レイアウト・画面の文言も置かない
  (置き場所は実装の単位と frontends 側)。
- **D105 は H-b で追加した** (V0 の Hydra 実機確認の後)。エラーの分類と、確定済みの同意の続け方。観測は [evidence](../../emumet/evidence/2026-12-15-hydra-consent-checks.md)。
- フロー B (連携の確認・解除・非公開の切り替え・再連携) の決定は、別のファイルで D112 以降の番号を使う (D112〜D120)。
- **D121 は後から追加した** (RE-04「別のアカウントで続ける」。2026-12-19)。フロー A の補足なので、このファイルに置く。観測は [evidence](../../emumet/evidence/2026-12-19-switch-account-checks.md)。

## 用語

- **必須の 3 許可**: 署名 (`emumet:sign`)、受け取り (`emumet:receive.inbox`)、コレクション (`emumet:forward.outbox`)。
  名前は [D71](2026-11-22-shared-inbox-and-link-permissions.md) の「補足: 許可の名前」の表のとおり。
- **非公開の受け取り**: D71 の c2 (`emumet:receive.inbox.private`)。`to` と `cc` に Public を含まない Activity
  (ダイレクトとフォロワー限定の投稿) を指す。Emumet の link の設定としては「非公開の設定」と呼ぶ。
- **`mode`**: 同じ client の link の有無と、必須の 3 許可の揃い方から決まる同意の種類。`new` (同じ client の link がない)、
  `required` (link はあるが必須の 3 許可が欠けている)、`skip` (必須の 3 許可がすべて揃っている)。

## 決定

| # | 決定 | 内容 | 状態 |
|---|------|------|------|
| D102 | Profile の選び方 | link は同意の中で Profile を選んで作る。組織の Profile は Owner と Admin だけが選べる。下の D102 | 確定 (同じタブの往復の実機観測は U3 で確認) |
| D103 | 許可と S1 | 非公開の受け取りの正本は link の設定。トークンの scope では変えない。旧 trust_mode=3 は非公開オフで移す。下の D103 | 確定 |
| D104 | 確認を省略する条件と、非公開の選択 | 必須の 3 許可がすべて揃っていれば確認を省略する。下の D104 | 確定 |
| D105 | エラーの分類と、確定済みの同意の続け方 | 確定済みの再試行は、verifier 未保存 (`committed`) のときだけ保存内容で accept をやり直し、保存済み (`verified`) のときは保存済みの応答を返す。410 は受付期限切れのときだけ。下の D105 | 確定 (Hydra v2.3.0 の観測。同じタブの観測は U3) |
| D106 | client の metadata と、link への snapshot | 同意のたびに、client の表示情報と `connect_url` を link に写す。下の D106 | 確定 |
| D107 | 他の管理者には通知しない | 組織 Profile の連携の操作は Owner/Admin。通知はせず、監査だけを残す。下の D107 | 確定 |
| D108 | D71 の訂正 | 非公開の転送先は、コレクションの保持者ではなく、非公開の設定がオンの link。DM がどこにも届かない構成がありうる。下の D108 | 確定 |
| D109 | 同意の導線 A・B・C | 初期選択 (A)、Profile がないときの導線 (B)、期限切れの行き先 (C)。下の D109 | 確定 |
| D110 | 「失効」の意味 | link の `grant_id` を切り替え、署名で拒否する。再同意では Hydra の一括失効をしない。下の D110 | 確定 (V0 で確認: consent 単位の Hydra 失効は不可、refresh 後も `grant_id` は保持) |
| D111 | 確定の方式 (ユーザー決定 1〜3) | 確定点は 1 回の DB コミット。確定後は戻さない。回収できないときの案内。確定前の競合の扱い。下の D111 | 確定 |
| D121 | 別のアカウントで続ける (D102・D111 の補足) | 押した時点でログアウトし、別のアカウントで同じ接続元の同意を始め直す。引換券 (1 回限り) で、元の challenge の subject とは別の subject を許す唯一の経路。下の D121 | 確定 (Kratos の logout の実装方針だけ未決。clarifications C6) |


### D102 Profile の選び方

- link は、Hydra の同意 (authorization code) の途中で Profile を選んで作る ([D83](2026-11-29-emumet-signing-api.md) のとおり。要求や入力から origin を受け取らない)。
- 並べるもの: 自分の個人 Profile と、自分が同意できる組織の Profile。順序はサーバーが決める
  (個人が先、組織は名前順、グループの中は作成順)。選べない Profile (組織で Member、Profile の停止など) は、選べない理由を付けて含める。
- **組織の Profile に同意できるのは、その組織の Owner と Admin だけ**。Member は選べない。一覧を出すときと、確定のコミットの両方で確かめる
  (確定のコミットでは、根拠にした membership の変更と直列にする)。この規則は D107 と [org-accounts](../../emumet/features/org-accounts/overview.md) の (3) とも同じ。
- 初期選択と、Profile がないときの導線は D109。
- 確定の前に状況が変わったとき: 保持者が実際に**別の client の link** に移っていた場合だけ `collection_moved`、
  それ以外の不一致 (保持者がいなくなった場合を含む) は `selection_stale` (D111)。
- **Profile を作ってから同じタブで同意に戻る部分** (H-b で確定):
  - 戻り先 (`return_to`) は、同意の URL (`consent_challenge` を持つもの) だけを許す。それ以外は受け付けない。
    challenge の文字種は `A-Z a-z 0-9 _ - =` で、長さに固定値を使わない (V0-H9 の観測は 1,388〜1,416 文字。上限は未検証)。検査の細部は U2 の契約で決める。
  - Profile の作成画面は `return_to` を受け取り、ログインを挟んでも引き継ぐ (ログイン後の戻り先を `/` 固定にしない)。
  - challenge の有効期間は実測で約 30 分 (D105)。往復はこの間に収める。過ぎれば D109 の C (期限切れ)。
  - **未観測 (U3 で確認する前提)**: 本物の BFF・Emumet・Kratos・emumet-web を通した同じタブの往復 (V0-B の B1・B2・B3・B5。往復後も challenge が有効か、CSRF の cookie が残るか、別アカウントへの切り替えで別の subject の challenge が出るか、拒否後に接続元へ戻るか) は
    V0 では観測できなかった。Hydra 単体の観測を、同じタブの往復が成り立つ証拠として扱わない。U3 の結果が上の前提に合わなければ、この項を決め直す。

### D103 許可と S1

- **link の許可**: 必須の 3 許可と、非公開の受け取りの設定を、link の行に別々の許可として持つ。[D56](2026-11-21-emumet-p1-open-items.md) の
  信頼モードと「③ は Profile ごとに 1 つ」の DB 制約を、これに置き換える (D71 の「未決: link の許可の持ち方」の答え)。
  同じ Profile の同じ client の active な link は 1 つ。コレクションを持つ active な link は、Profile ごとに 1 つ。
- **S1 (非公開の転送)**: `to` と `cc` に Public がない Activity (D71 の c2 の範囲。ダイレクトとフォロワー限定の投稿) は、
  **非公開の設定がオンの link にだけ**転送する。コレクションを持っていても、オフなら転送しない。オンの link がどこにもなければ、どこにも届かない。
  転送しないものは保存しない。
- **非公開の設定の正本は link の行**。同意のときに保存し、フロー B で変えられる (トークンも `grant_id` も変えず、相手にも通知しない)。
  トークンの scope は許可の正本ではない。**scope の c2 は設定の値で変えず、client が要求したとおりに付与する**。許可の正本は link の行で、署名 API も転送の振り分けも、許可の有無は link の行で決める。
  ただし署名 API は、署名の要求で JWT の `scp` に `emumet:sign` があることも引き続き必須として検証する (署名 API の契約、spec 2.4・3.1)。
  これは link の行の許可とは別の検証で、どちらかが欠ければ署名は拒否される。非公開の設定は署名の検証に使わない。ダイレクトの転送の振り分けは scope を見ず、link の行だけを見る。
  - 同意のときに保存する値: client が c2 を要求していなければオフ。`skip` では保存値のまま (入力があっても無視し、オフをオンにしない)。`new` と `required` では本人の選択。
  - フロー B で変えられるのは、**直近の同意で c2 が要求された link** のオンとオフだけ。要求されていない link は常にオフで、オンにしようとするとサーバーが拒否する。
- **受付の後の配送でも効かせる**: 転送先の link の非公開の設定がオフで、本文が非公開なら、転送の対象にしない。
  すでに受け付けた本文を分類できないときは、非公開として扱う。設定をオフにしたときは、その link 宛ての未送信の非公開・未分類の本文を取り消し、後でオンに戻しても送らない。
  送るかどうかは送信時の link の行で決めるので、トークンを変えなくても次の配送から効く。
- **旧 trust_mode=3 の link の移行**: 署名・受け取り・コレクションを許可し、非公開の設定はオフ、c2 の要求はなし (`private_requested=false`) で移す
  (解除済みの行も消さずに埋める)。移行の前から未送信の非公開・未分類の本文も取り消す。
  **既存の利用者は、c2 を要求する再同意で本人がオンを選ぶまで、ダイレクト (非公開) を受け取れなくなる場合がある**
  (旧設計ではコレクションを持つ link にダイレクトが届いていたため)。公開の転送は止まらない。

### D104 確認を省略する条件と、非公開の選択

- **確認を省略する条件**: 同じ client の active な link が、必須の 3 許可をすべて持っていれば `skip` (確認を出さずに同意を通す)。欠けていれば `required` (確認する)。
  同じ client の link がなければ `new`。**非公開の設定は判定に使わない** (c2 が要求されていて保存値がオフでも `skip`。非公開の変更は B で行う)。
  判定は 1 つの関数で行い、必須の 3 許可だけを見る。
- **コレクションの移動**: 欠けているのがコレクションで、他の client の link が持っているときは、確認に「そこから移す」ことを示す。
  誰も持っていなければ通常の必須の許可として付け直す。client_id のない旧い link が保持している場合も、旧 link から移す (旧 link は再利用しない)。
- **保持者の解除**: コレクションを持つ link が解除されても、他の link へ自動では移さない。outbox は空になる (D108 を参照。解除の扱い自体はフロー B)。
- **非公開の選択**: client が c2 を要求したときだけ、非公開を受け取るかの選択を本人に求める。client が要求しなければ求めない。
  初期値は、`new` ではオン、`required` では保存値。`skip` では確認を出さないので選択も求めず、保存値のまま。
  選択を求めるときは、ここでの「非公開」が、ダイレクトとフォロワー限定の投稿を指すことを本人に説明する。

### D105 エラーの分類と、確定済みの同意の続け方

根拠は V0 の Hydra v2.3.0 での実機観測 ([evidence](../../emumet/evidence/2026-12-15-hydra-consent-checks.md))。観測したことだけを根拠にする。

**観測した事実 (要約)**

- 未処理の consent request は、管理 API で何度でも GET できる。受付の有効期間は約 30 分 (生成から 1,799 秒で 200、1,801 秒で 401 `request_unauthorized`)。期限切れの後は GET も PUT も 401。
- GET の応答は、未処理・accept 直後・verifier 使用後・コード交換後のどれでも 200 で同じ本文、`redirect_to` なし。
  **管理 API の GET では、未処理と処理済みを判別できない**。
- 同じ内容の PUT accept は、処理済みでも 200 で、毎回**別の** verifier を返す (旧い verifier を返す再取得ではない)。
  - (a) 元の verifier が未使用: 新しい verifier で認可コードを得られる。元の verifier は、以後使うと `access_denied` (使用済み)。
  - (b) 元の verifier が使用済み: 新しい verifier は接続元に `access_denied` で戻る。しかし、すでに発行された access token と refresh token は有効のまま。
- 未知の challenge は 404。Hydra 停止中は HTTP 応答なし (接続拒否)。タイムアウト・DB 障害・応答だけを失う障害は観測していない。
- 同じ認可コードの再交換は 400 `invalid_grant` で、先の access token と refresh token を失効させる (接続元側の振る舞い。Emumet は関与しない)。

**決定**

1. **確定前の分類** (Hydra の consent request の GET)。200 は続行。401 `request_unauthorized` (期限切れ) と 404 (未知) は 410 `consent_expired`
   (`return_origin` は、その challenge を GET で確かめたときに記録した client の登録 origin。記録がなければ null。D109 の C)。
   停止・タイムアウト・その他の応答は 5xx (再試行できる障害)。
2. **確定済みで verifier を保存していない (`committed`) ときの続け方**: Hydra の状態を判別せず、**常に保存した内容で accept をやり直して**接続元へ戻す。
   確定直後の最初の accept、確定した提出の再送、`resume_token` での再開を、同じ扱いにする (D111 の決定 2 と同じ、業務の変更は繰り返さない)。
   - Hydra が 200 を返した: その応答の `redirect_to` を、空のときに 1 回だけ保存して `verified` にし、200 `{redirect_to, mode}` を返す。
   - Hydra が 401 `request_unauthorized` (受付期限切れ): 410 `consent_restart_required`。業務の変更は戻さない。**410 はこのときだけ**。
   - それ以外 (Hydra 停止・応答なし・タイムアウト・5xx・ここに挙げない他の応答): 5xx。行は `committed` のまま。
   - 同じ challenge への accept は同時に 1 つだけ (取れなければ 409 `consent_in_progress`)。送るのは保存した内容だけで、選択が違う accept を送ることはしない。
3. **`verified` のとき**: 保存済みの `{redirect_to, mode}` を返す (上書きしない)。
4. **確定前の判定** (409 `collection_moved`・`selection_stale`、403、422 `profile_unavailable`) は Hydra に何も送らない。記録と再送の順は契約 (link-consent-api) のとおり (D111)。
5. **確定前の発行条件の検査** (V0-H7): access token とともに refresh token を出すには、**client の登録に `refresh_token` の grant type、今回の要求に `offline_access`、accept での `offline_access` の付与**の 3 つがすべて必要。
   登録と要求のどちらかを満たさない要求は、確定の前に `invalid_scope` で reject し、link・旧 grant・業務状態を変えない (accept の付与は Emumet が要求どおりに決める)。
   Hydra は要求していない audience も管理 API の accept で付与できてしまうので、付与を要求より広げない検査 (署名用の audience を要求していない要求は `invalid_request`) は、Emumet が確定の前に行う。
6. **既知の副作用 (受け入れる)**: 上の 2 で、元の verifier がすでに使用済みだったときに限り、新しい verifier は接続元へ `access_denied` として届く (V0 の (b))。
   ただし、接続元がすでに受け取ったトークンと連携は有効のままで、Emumet 側の状態も変わらない。この稀な場合の表示は接続元の実装による。この副作用を、まだトークンを得ていない (元の verifier を使っていない) 場合の確実な回復と引き換えに受け入れる。
   Emumet は Hydra の状態から (a) と (b) を見分けられないので、見分けない。
7. **順序の逆転 (V0-H11)**: 別の challenge A・B で確定順と accept の到着順が逆でも、Hydra 単体では後発の access・refresh と兄弟の link の refresh が残る (合成した順序の観測)。
   Emumet の DB 確定と署名 API を含む組み合わせは未検証で、U1 の故障注入と U4 で確かめる。

**この決定に含めないもの**: Hydra のタイムアウト・応答失いの細かい分類 (観測していない)。上の「それ以外は 5xx」に従う。

### D106 client の metadata と、link への snapshot

- client は [D83](2026-11-29-emumet-signing-api.md) のとおり運営者が Hydra に登録し、`metadata.origin` が正本 (暫定)。
  同意と管理で使う表示の情報は、client の表示名、アイコン、公式かどうかの印、`connect_url` (そのサービスの連携を始める入口。任意) で、client の metadata から得る。
- **link への snapshot**: 同意の確定のたびに (`skip` を含む)、Hydra で確かめた client の現在の値で、link に次を上書きする。
  `connect_url`、client の表示名、公式の印、今回の要求に c2 があったか (`private_requested`)。client が後で削除されても、link の値は残る。
  旧 link は `connect_url` と表示名が null、公式の印と `private_requested` が false。
- 連携の一覧 (フロー B) は、この snapshot だけを使い、Hydra を呼ばない。
- `connect_url` は、**登録済みの origin と同じ origin の HTTPS のときだけ**保存し、欠落・不適合なら null にする (別のサイトへ本人を誘導させないため)。検査の細部 (URL の正規化など) は契約 (H-b) で確定する。
- 同意で保存する `client_id` と origin は、[D83](2026-11-29-emumet-signing-api.md) の追記 (Q22) のとおり。

### D107 他の管理者には通知しない

- 組織の Profile の連携の作成 (同意)・解除・非公開の変更ができるのは、その組織の **Owner と Admin だけ**。Member は連携を見るだけ。
  Admin は Owner が作った link も扱える。判定は、操作のたびに membership を読み直して行う。
- 他の管理者には**通知しない**。代わりに、監査を残す。監査は、同意 (`link_consented`)、解除 (`link_unlinked`)、非公開の変更 (`link_private_changed`) の 3 種類で、
  link、Profile、行為者、行為者の組織の role (個人の Profile では null)、変更の前後の値、時刻を、業務の変更と同じ transaction で記録する。再送や拒否では増やさない。

### D108 D71 の訂正

[D71](2026-11-22-shared-inbox-and-link-permissions.md) の次の点を訂正する。D71 の本文は消さず、該当箇所から D108 へ参照する。

- **コレクション (d) の役割から、ダイレクトの転送先を外す**。コレクションは outbox などの参照先であり、DM の転送先ではない。
  D71 の (6) と、補足 c2 の「d が受けるダイレクトの転送は d 自身の役割」、名前の表の d の内容、D26 と D55 の行
  (「ダイレクトの転送先は d を持つサーバー」) は、次のとおり読み替える。
  **ダイレクトとフォロワー限定の投稿の転送先は、非公開の設定がオンの link** (D103 の S1)。コレクションを持つかどうかは関係しない。
  「d は c2 を前提にしない」は変わらない (コレクションだけを持つ link はありうる)。
- **ダイレクトがどこにも届かない構成がありうる**: 非公開の設定がオンの link がどこにもなければ、ダイレクトは転送先がなく、保存もしない。
- **コレクションを持つ link の解除では、他の link へ自動で移さない**。保持者がいない状態になり、outbox は空になる。
- D71 の「未決: link の許可の持ち方」は D103 で解消した。

### D109 同意の導線 A・B・C

- **A 初期選択**: サーバーが返した順序で、先頭の選べる Profile を初期選択にする。`collection_moved` の後は未選択にする。
- **B Profile がないとき**: Profile が 1 件もないときと、全件が選べないときは、Profile を作成する導線だけを出す (他の導線は足さない)。
- **C 期限切れ**: その challenge について Emumet が確かめた client の、登録済みの origin がある場合だけ、接続元に戻る導線を出す。
  なければ Emumet のホームに戻る導線だけにする。戻り先にブラウザが送った値は使わない。

### D110 「失効」の意味

署名 API を呼べる古いトークンを無効にすることを、次のように定める ([D82](2026-11-29-emumet-signing-api.md) の補足)。

- link の行に、同意ごとの不透明な値 `grant_id` を持つ。同意の accept のときに `session.access_token` の claim へ `grant_id` を足す
  (refresh で得たトークンにも同じ値が付くことは V0 で確かめる)。非公開の設定はトークンに入れない。
- 署名 API は、`ext.grant_id` がないか、link の行の現在の値と違えば、どの type でも 401 `invalid_token` にする。
- **失効とは、link の `grant_id` を新しい値に切り替えること**。以後、期限内の古い access token と、古い grant の refresh で得た access token は、署名で 401 になる。
- 再同意では、Hydra の (subject, client) 単位の一括失効をしない (同じ subject・client の兄弟 Profile の link と、組織の link を別の管理者が再同意した場合の前回の付与者の他の link を巻き込まない)。
  古い refresh の交換が Hydra で成功しても、得た access token は署名で拒否される。consent ごとの Hydra の失効が、その旧 consent だけに効くと実機で分かった場合に限り、併用する。
  できなくても一括失効には戻さない。
- 切り替え (確定のコミット) は、新しいトークンの組を得られる時点より前に行う。
- **V0 の結果 (Hydra v2.3.0)**: 管理 API の失効は (subject, client) 単位か subject 単位だけで、consent 単位に旧 consent だけを失効させる手段はない。
  したがって再同意では Hydra での失効を行わず、`grant_id` の照合だけで旧トークンを拒否する (併用の条件は成り立たない)。
  refresh で得た access token にも、accept で付けた `ext.grant_id` が残る。
- [D82](2026-11-29-emumet-signing-api.md) の「その (subject, client) の最後の active link を解除したときだけ best-effort で revoke」は、**解除の規則として変えない**。
  subject は、その link の同意の付与者 (`grant_subject`) とする。

### D111 確定の方式 (ユーザー決定 1〜3)

- **決定 1 (確定点)**: 業務の変更 (link の作成か再利用、`grant_id` の切り替え、コレクションの移動、非公開の設定、監査) は、
  challenge ごとに **1 回の DB コミット**だけで確定する。Hydra への accept は、そのコミットの後に、保存した内容だけで行う。
  **確定した後は戻さない**。Hydra が止まって接続元がトークンを受け取れなくても、旧トークンは拒否されたままで、移動・取り消し・監査は戻さない。
  確定後に別のサービスがコレクションを移すのは競合ではなく後続の移動で、accept は続ける。
  D83 の「link の作成と consent の受理を同じ transaction で行う」は、この形に改める。
- **決定 2 (受け取り直せないとき)**: 確定済みで、Hydra の受付が期限切れ (V0 で判別できると確認できたのはこれだけ) のとき、
  業務の変更を戻さず、接続元から同意をやり直す必要があることを本人に案内する (410 `consent_restart_required`)。
  Hydra の停止・時間切れ・その他の応答は、これにせず、再試行できる障害として扱う (5xx)。
  再試行は、確定済みで返せる verifier をまだ保存していない (`committed`) ときだけ、Hydra の状態を判別せず、常に保存した内容で accept をやり直す
  (D105。判別できない状態で「成否が不明のまま送り直さない」とする当初の案は、V0 の結果で改めた)。verifier を保存済み (`verified`) のときは、Hydra を呼ばず、保存済みの `{redirect_to, mode}` を返す。
- **決定 3 (競合)**: 確定の前の競合 (保持者が別の client に移った、権限を失った、Profile が使えない、比較値の不一致) は、
  Hydra に何も送らず、challenge を消費せず、その操作の応答で扱う。`collection_moved` だけが、専用の知らせと一覧の取り直しと未選択に戻す動きを伴う。
  それ以外の比較の不一致 (`selection_stale`) と障害は、その知らせを出さない。再試行で新しい challenge を取り直して、業務の変更をやり直すことはしない。
- 同じ提出の再送は同じ結果を返し、選び直しは新しい提出になる。確定済みの challenge は、次の 2 つの経路でだけ続けられる。
  - **確定した提出の再送**: 同じ提出 ID と同じ本文で送り直す (BFF やブラウザの再送、再試行)。
  - **同じ subject の再開** (`resume_token`): 確定した提出を持たない画面 (別タブ・再読み込みや、別の選択で確定済みを知らされた画面) から続ける。
  どちらも確定時の選択と `mode` を保存した内容で accept を続けるだけで、業務の変更は繰り返しない。
  確定済みの challenge への、未記録の別の提出は、何も変えず、新しい選択ではなく確定済みを知らせる応答になる (再開の情報を増やすだけ)。
- **subject の一致は共通の前提**: 確定した提出の再送、`resume_token` での再開、未記録の別の提出のいずれも、Hydra で確かめた subject が今のセッションと一致することが前提。
  一致しなければ、記録済みの提出や確定内容の有無を問わず 403 `not_permitted` で、確定内容も `resume_token` も含めず、何も書かず、accept も送らない。
  `resume_token` は、subject が一致するときにだけ発行する。
- 通信の細部は契約 ([`intents/emumet/contracts/link-consent-api/`](../../emumet/contracts/link-consent-api/README.md)) が担う。

### D121 別のアカウントで続ける (D102・D111 の補足)

- 根拠: ユーザーの決定 (2026-12-19、question-3a7f86c784fdca3e70530ca7d72cb5d9-0、選択肢 1「押した時点でログアウト」)、U3 の実測 ([U3 evidence](../../emumet/evidence/2026-12-18-link-consent-real-e2e.md))、事前実測 P0 ([evidence](../../emumet/evidence/2026-12-19-switch-account-checks.md))。
- 目的: 同意の途中で「別のアカウントでログイン」を選んだ利用者が、別の subject (B) で、同じ接続元の同じ要求 (state・PKCE・nonce は元のまま) の同意を続けられるようにする。
  Hydra の consent request は subject に結び付くので、元の challenge X は B では続けられない (D111 の subject の一致は変えない)。B のための新しい challenge Y を、同じ認可要求から取り直す。

**挙動**

1. **押す**: 次の 2 つが揃ったときだけ、同じ応答でログアウトし (Kratos の session、token の失効、emumet-web の session・認証世代・認可の途中状態の削除)、引換券の cookie を設定して、ログインへ進む。ログイン後の戻り先は元の同意の URL。それ以外 (券の発行が 200 でない、Kratos の logout が成功しない) は cookie を変えず、今と同じ遷移。
   - Emumet が引換券を発行した (200)。
   - Kratos の logout が成功した。
2. **B でログインする**: 既存の流れで X の同意の URL に戻る。X は B では 403。BFF が引換を頼むのは、GET が 403 で、券の cookie の `ref` が X と一致したときだけ。
   Emumet は、B が A と違う有効なセッションで、券が有効で、X が未確定なら、券を消費し、Hydra から取り直した X の `request_url` の `prompt` を `login` だけにした URL を返す。BFF は検査してその URL に進む。接続元の同じ要求が B の challenge Y として続く。
3. **A に戻る**: 引換より前なら、A で X をそのまま続けられる。A の照合に障害が起きても券は消費しない。
4. **引換済みの X は終了状態**: A が開くと 410 (期限切れ)、B や未認証は 403。選択 POST は R1 に従う。確定と引換は、先に commit した方だけが成り立つ。押した時点より前の選択 POST をすべて無効にすることは保証しない。
5. **失敗**: B でログインした後の X の最初の GET の通信失敗・5xx (券の cookie が有効で `ref` が一致するとき)、引換だけの失敗は、どちらも既存の連携同意の失敗画面で、B のまま。再読み込みで Y に進めるのは消費前の失敗だけ。callback の失敗は既存の `/login?error` の扱い。
6. **旧セッションの復活を防ぐ**: 押す前に始まった A の OAuth の callback の要求も、作られた後に届く応答も、refresh の書き戻しも、A として認証されない。遅れた応答が B の session を上書きしたら、B はログインし直し。
7. **例外**: 引換は、subject の一致を前提とする D111 の唯一の例外。返すのは URL だけで、Profile・確定内容・`resume_token` は返さない。
8. 画面・文言・新しい画面は増やさない (承認済みのものを変えない)。

**設計の要点** (正本は契約 [link-consent-api](../../emumet/contracts/link-consent-api/README.md) の「別のアカウントでの続け方 (D121)」と [E11](../../emumet/contracts/link-consent-api/examples/E11.json))

- **状態**: challenge ごとに 未発行・発行済み・引換済み (終了)・確定済み (終了)。発行・再発行・引換・確定は、同じ challenge の同じ advisory lock を、同じ transaction の中で取る。取れなければ 409 `consent_in_progress` で、券は無効にしない。Kratos・Hydra・URL の導出はロックの外で済ませ、ロックを持つ間は DB だけを扱う。
- **消費**: 条件付きの UPDATE が 1 行のときだけ。発行の upsert は引換済みを上書きしない。DB の時刻で期限を判定する。
- **R1 との関係**: R1 の 1〜5 と新しい 5′ (引換済み) は、同じスナップショットで判定する。記録済みの拒否 (409・403・422 `profile_unavailable`) と確定済みが、引換済みに優先する。
- **応答の優先順位**: 契約の表 R (発行 T1〜T9、引換 X1〜X9、GET の G2、選択 POST の 5′)。別の subject を許すのは、元と違う有効なセッションを引換 API 自身が確かめた引換だけ。
- **URL の検査**: Emumet は `HYDRA_ISSUER_URL` の origin と path、BFF は `HYDRA_PUBLIC_URL` の origin と path で、`/oauth2/auth` と**完全に一致**することを確かめる。BFF はさらに `prompt` がちょうど `login` だけで、fragment と userinfo がないことを確かめる。除外できる範囲は契約のとおり (形・origin・path・scheme・`client_id` は発行のとき 422 でログアウト前に除外。2 つの設定の不一致は引換の後に分かるので、失敗画面で終わる)。
- **設定の前提**: Emumet の `HYDRA_ISSUER_URL` と BFF の `HYDRA_PUBLIC_URL` が、同じ公開 endpoint を指すこと。
- **DB**: `link_consent_challenges` に 4 列 (券の digest・期限・使用時刻・元の subject) を足す。GET の記録 (`record_challenge`) は券の列に触れない。

**認証世代 (emumet-web の実モードだけ) で保証すること・しないこと**

- 保証する: セッションに、`/auth/login` の成功でだけ発行する世代を持たせ、cookie の世代と一致したときだけ有効とする。callback は一致する世代を引き継ぐだけ。refresh・GraphQL は書かない。これで、押す前に始まった A の callback の要求・応答・refresh の書き戻しは A として認証されない。
- 保証しない: 切替の前に始まった Kratos のログイン POST の応答が押した後に届く場合。押した時点より前の選択 POST をすべて無効にすること。二重に押して後の券が cookie に残らなかった場合 (409 で失敗画面になり、接続元からやり直す)。Emumet と BFF の Hydra の URL の設定の不一致 (配備の誤り)。確定と引換を別のブラウザで同時に行う場合 (片方だけが成り立つ)。

**P0 の結論 (SPA の `prompt`)**: `prompt` なしでは Hydra のログインの記憶で SPA だけが A に戻る。`prompt=login` ならすべて B。**採用 2**: 実装 (U8) で、emumet-web の SPA の oauth/start にいつも `prompt=login` を付ける。接続元の再認可 (引換が返す URL) も、いつも `prompt=login`。

**既知の制限 (L-2)**: `id_token_hint`・`login_hint` が付く認可要求は、`prompt=login` に替えても元の subject を指すおそれがある。今の client にはこれを使うものがない。使う client が出てきたら、改めて判断する。

**未決**: Kratos の logout を、cookie を付けて成否を判定する実装にする範囲 (切替だけにするか、通常のログアウトも直すか)。P0-5 の実測で、今の BFF の `/auth/logout` は Kratos の session を失効させないと分かった。[clarifications の C6](../../emumet/clarifications/open.md)。D121 の挙動 (押した時点でログアウト) は変わらない。

## 今回の決定に含めないもの

- 同じタブで Profile を作って戻る動きの実機観測 (V0-B): 未観測で、U3 で確認する (D102)。
- フロー B の決定: 別ファイル。
- 非公開の受け取りを持つ link が複数あるときの見せ方、複数の link へのダイレクト転送 (`post-relay-receive-scope`)、他の管理者への通知。

## 過去の決定との関係

- **D71**: D108 で訂正した (上のとおり)。許可の名前の表と、b・c・c2・d の呼び方は維持。
- **D26・D55**: 「ダイレクトの転送先は d を持つサーバー」を D108 で改めた (D71 の「過去の決定との関係」の該当行に注記)。元の記録は [D26](2026-11-18-service-concept-and-cross-service-p0.md)、[D55・D56](2026-11-21-emumet-p1-open-items.md)。
- **D56**: 信頼モードと DB 制約を D103 の許可の列に置き換えた。
- **D81**: 署名の許可の根拠は `profile_links` のまま。「有効なホーム link (trust_mode 3)」は、署名の許可 (`emumet:sign`) を持つ active な link と読み替える (D103)。
- **D82**: claim に `grant_id` を足す。再同意は同じ client の link を再利用する (D104)。失効の意味は D110。
- **D83**: link を同意でだけ作ること、remember=false、`metadata.origin` が正本は維持。「最初は trust_mode=3 の束」は D103、
  「同じ transaction で link を作り consent を受理」は D111 の決定 1、「すでに active なホームを持つ Profile は選択できないか、エラー」は D102・D104
  (同じ client の link があれば再利用し、`mode` で扱う) に改めた。
- **ADR 0002・0003**: 該当箇所に、これらの決定への訂正参照を入れた
  ([ADR 0002](../../emumet/decisions/0002-account-address-on-emumet-domain.md)、[ADR 0003](../../emumet/decisions/0003-delegated-signing.md)、
  [service-concept](../product/service-concept.md))。
- **org-accounts の (3)**: Member は連携を見るだけ (D107)。[org-accounts](../../emumet/features/org-accounts/overview.md) に追記した。
- **その他の訂正参照**: [shuttlepub-link の requirements](../../emumet/features/shuttlepub-link/requirements.md)、[shuttlepub-link の overview](../../emumet/features/shuttlepub-link/overview.md)、
  [clarifications の C2・C3](../../emumet/clarifications/open.md)、[backlog の `link-consent-flow`](../../emumet/packets/backlog.md)、
  [ratcap oauth2-consent の D5](../../ratcap/features/oauth2-consent/decisions.md) (mock では link の同意の fixture を描画する。D10 は変えない)。

## 実装からの追記 (link-consent-web、frontends PR #60)

出どころ: 単位 `link-consent-web` (issue #58、PR #60 squash `00b0caa`)。下は PR #60 の差分と説明、および契約 `intents/emumet/contracts/link-consent-api/` にある事実だけを書く。D102〜D111 は変えない。

### return_to の検査 (D102 の細部)

- 戻り先は同意の URL だけを許す。検査の正規表現は `^/oauth2/consent\?consent_challenge=[A-Za-z0-9_=-]+$` で、`packages/auth-core` の `CONSENT_RETURN_TO_PATTERN` と emumet-web の `ReturnTo.purs` が同じ式を持つ。PR の説明では「V0-H9 の実測が出るまでの暫定」とされている。
- challenge の長さには固定値を置かない。Hydra の実測は 1,388〜1,416 文字で、上限は未検証。
- challenge に `=` を含むときは、内側の同意の URL を生のまま検査に通してから、外側の `return_to` の値だけをエンコードする。検査は緩めない。検査に通らない challenge では `return_to` を付けない。
- 未ログインの作成導線: ログインを挟むときは、ログイン後の戻り先を作成画面 (`/accounts/new?return_to=…`) にし、作成が成功したあとにだけ同意へ戻る。ログイン後の戻り先を `/` に固定しない。
- 同意の URL でない値、別の origin、文字種に反する値は受け付けない。

### 契約の例の写し (D102・D105 の参照先)

- 置き場所: `packages/auth-bun/contract/link-consent-api/examples/E1.json` 〜 `E10.json` (frontends)。host の `intents/emumet/contracts/link-consent-api/examples/` の逐語の写しで、10 件とも blob が host と一致する。
- 契約の例 E6 の POST は `skip` でも `include_private: true` を含む。契約の README のとおり、サーバーは `skip` でこの値を無視し保存値のまま扱う (D103)。BFF は `skip` のとき `include_private` を送らない。

### モックとの照合の差異

- モックとの照合で出た差異は、画面の表記や状態の見え方など UI 仕様にあたるため、この文書には書かない。記録は frontends の PR #60 の説明と visual の撮影結果に残す。

## 実装からの追記 (link-consent-server、Emumet PR #134)

出どころ: 単位 `link-consent-server` (U1、issue #132、PR #134 squash `71c54c3`、closeout host `122991d`)。下は PR #134 の差分と説明、および契約 `intents/emumet/contracts/link-consent-api/` (host `308cc17`) にある事実だけを書く。D102〜D111 は変えない。

### 公開・非公開の判定 (D103 の読み方)

- 判定は Activity 自身の `to`・`cc` だけで行う。Activity 自身の `to`・`cc` に Public が確認できた本文だけを公開 (`audience_private = false`) とする。埋め込みの object の宛先は見ない。
- 宛先がない本文、埋め込みの object だけが Public の本文、その他の読める本文は非公開 (`audience_private = true`) とする。読めない本文 (解析不能、`raw_body` の欠落) は `NULL` とし、非公開として扱う。
- 受付、移行 (SQL)、送信の許可、自動再試行、手動再送は同じ判定を使う。配送は「公開、または `perm_receive_private` を持つ link」のときだけ行う。

### 同意 API の accept (D105・D111)

- 410 `consent_restart_required` にするのは Hydra の `401 request_unauthorized` のときだけ。他の 401 は 5xx とする。
- 同じ challenge の accept は、所有者トークン付きの lease で排他する。lease は 20 秒。失効した lease を別の処理が取ったあとは、古い保持者が保存も解放もできない。
- accept の timeout は Emumet 側で 10 秒 (`ACCEPT_TIMEOUT`)。Hydra の I/O の間は DB 接続を保持しない。Hydra 自身の既定の timeout は未確認。
- 実 Hydra v2.3.0 の E2E では、遅延プロキシ (14 秒) に対して 10.1 秒で 502 になり、再送で 200 になった。
- V0 では観測していなかった応答喪失と遅延は、接続層のプロキシで模擬して確認した。Hydra 自身の内部の挙動を観測したものではない。結果: accept を Hydra が受理して応答だけ失われた場合 (verifier 未保存)、再送で実 Hydra が同じ accept に 200 を返した。確定後・accept 前、verifier 保存後・応答前にプロセスを落とした場合も、再起動後の再送は保存済みの内容と同じ応答になり、accept は増えなかった。D105 の規則は変えない。

### 確定の直列化 (D102・D111)

- 確定の照合から commit までは、組織の membership を `FOR SHARE` で直列化する。確定前に降格・status 変更・除籍が確定していれば `not_permitted` となり、link・監査・attempt は作られない。確認のあとに変更が始まった場合は、変更が待たされ、確定が先に成功し、変更はそのあとに適用される。
- `collection_moved` は、表示時の保持者の client と現在の保持者の client が異なり、かつ別の client が保持しているときだけ。同じ client の別の link への変更は `selection_stale` とする。
- 確定済みの照合は、attempt と submission を 1 つのスナップショットで読む。

### E9 の GET の順序 (契約の README)

- 順序は、Kratos whoami の identity ID と Hydra の subject の照合、発行条件 (E9) の判定、Hydra への reject の順。照合に失敗したときは 403 `not_permitted` とし、reject も `redirect_to` も返さない。
- reject が Hydra で成功したときに限り、400 problem+json と Hydra の `redirect_to` を返す。reject が Hydra に届かない、または失敗したときは 5xx とし、`redirect_to` は返さない。

### 移行 (D103)

- 旧 `trust_mode=3` の行は、署名・受け取り・コレクションの 3 許可を残し、`perm_receive_private=false`、`private_requested=false` で移す。解除済みの行も埋める。移行の前から未送信の非公開・未分類の本文は取り消す。
- 本番環境がないため、実環境の旧 link の件数と分類の件数は記録しない (lead 判断)。移行の前後比較は旧スキーマの試験 DB で assert している。試験 DB の旧 link は 3 件 (active 1、解除済み 2)。移行後は active の公開本文だけが残り、非公開と未分類の本文は取り消された。

## 実装からの追記 (link-consent-real-e2e、shuttlepub-frontends PR #63)

出どころ: U3、issue #62、PR #63 (squash `35c356dce1b088667f117cf7963824fc0d4e88b7`、host closeout `3dca7cbe3b3ad7a1080d94bc1f63b670a54213ff`)。CI run [50352546191](https://github.com/ShuttlePub/shuttlepub-frontends/actions/runs/50352546191) の実測と PR の報告を記録する。D102〜D111 の決定本文は変更しない。測定の詳細と未確認範囲は [U3 evidence](../../emumet/evidence/2026-12-18-link-consent-real-e2e.md)。

### 同じタブの往復と受付期限 (D102・D105)

- Hydra v2.3.0・Emumet `7467e9a` の実 E2E で、処理前の同じ challenge を Emumet 経由で再 GET すると 200。Profile 作成のため `/accounts/new` へ移り、SPA ログイン後に同じタブで同じ consent URL に戻っても GET は 200。新しい Profile が一覧に現れ、同意が成功して token の対を得た。cookie の値そのものは記録していない。
- `TTL_LOGIN_CONSENT_REQUEST=20s` の試験設定では、最後の GET 200 は開始から 19.167 秒、最初の 401 は 20.170 秒。5 分に設定した phase 1 の長い待ちは測っていない。確定前の期限後 POST は 410 `consent_expired`。
- 確定 (`committed`) 後、accept が届かず TTL を越えて再試行した場合は 410 `consent_restart_required`。link は active、監査は 1 件、attempt は `committed` のまま残った。

### 拒否・E9 と未完了の経路

- 拒否の callback は `error=consent_denied` で戻り、link は作られない。E9 では `offline_access` がない場合は `invalid_scope`、署名用 audience がない場合は `invalid_request` で接続元へ戻る。BFF は 400 応答に含まれる `redirect_to` の場合だけ 302 する。
- 「別のアカウントでログイン」の切替導線は未達で、後続 unit に引き継ぐ。別 subject で元の challenge を使うと 403 `not_permitted` になり、別 subject の内容は出ない。接続元から `prompt=login` で新しい challenge を始める経路では、新しい challenge とログイン中 subject の Profile が確認された。この導線は [D121](#d121-別のアカウントで続ける-d102d111-の補足) で決めた。
- 同じブラウザで同じ client の 2 つ目の認可を行った先行フローは、Hydra の CSRF 不一致により `request_forbidden` で失敗した (最初の CI 実行)。`selection_stale` の試験は別ブラウザで行われ、この PR では対処していない。

## 実装からの追記 (link-consent-switch-account-server、Emumet PR #139)

出どころ: U7A (issue #138、PR #139 head `fd541095377406b53e58ca27db7f3dc496109fa3`、squash `8a3e4dd55439c0848751bd880ff6f42e1d93b507`、host closeout `d47e475a0607a4ffd127e5536b9ec59d5ab5b0d6`)。D121 の決定本文は変更しない。R2 は合格 (R1 の must 5 件は解消、新しい must なし)、PR の CI 22 checks はすべて success。受入の報告と非ブロッキングの観察は [U7A closeout evidence](../../emumet/evidence/2026-12-19-link-consent-switch-account-server.md) に記録した。

U7A の closeout 時点では U8 は別の実行単位で未完了だったため、その時点では RE-04 とフロー A 全体を完了扱いにしなかった。U8 の closeout は下記に別記する。

## 実装からの追記 (link-consent-switch-account-web、shuttlepub-frontends PR #67)

出どころ: U8 (issue #66、PR #67 head `821fa98da9289bb79959bd8ddb5228e131a94eb7`、squash `209281b2469917e1d0237656b0452ea2bd8093b8`、host closeout `1ddb184651b4c6a245f94dbe16518f1cb35e1535`)。D121 の決定本文と契約 E11 は変更しない。

最終レビュー R2 (reviewer run `run-01ma6xv7nqstajcy1e213mzm0w`) は合格。R1 の must 3 件はすべて解消し、新しい must はなかった。merge 前の CI は 7 job すべて pass。visual job は変更と無関係な揺れで一度失敗した後の再実行で pass した。受入の要約と非ブロッキングの観察は [U8 closeout evidence](../../emumet/evidence/2026-12-19-link-consent-switch-account-web.md) に記録する。

U8 の実 Kratos・Hydra・Emumet・BFF E2E は phase 1 が 33 passed、expiry の phase 2 が 3 passed、skipped 0。Kratos の既存 `/auth/logout` の session 失効欠陥は、`logoutKratos` を切替と通常ログアウトで共用する実装で修正し、LO-1〜LO-3 と切替受入で確認した。

U8 の完了により RE-04 は完了扱いとする。フロー A 全体は U4 (`link-consent-signing-e2e`) が未完了のため、引き続き進行中。booskiff-web の同型欠陥の疑い (L-7) は shuttlepub-frontends PR #68 (squash `8a5cd7976efe168c434067ff2cd325caa7cba2f9`、2026-12-23) の実 Kratos 回帰試験で whoami 401・active 0 件を確認して解消済み。SW-F3a-1 の登録時刻検査の誤検知可能性は未解決の観察として残す。

## 実装からの追記 (link-consent-mock-v9-web、shuttlepub-frontends PR #70)

出どころ: MX (`link-consent-mock-v9-web`、issue #69、PR #70 head `99242654b3bae9267151cf65d51ef7b0a65ed5a7`、squash `e8e2bd3c09db09b6d0fad5c56879f0cd19e06661`、host closeout `9efcb5ccfd322e7ca464bb63f4d31583bcbaadcb`)。D121 と契約 E11 は変更しない。

R3 (reviewer run `run-01mahtp7vdr0rkc0mvt6pkw20z`) は上記 head で合格。merge 前の CI 8 checks はすべて pass。実 Kratos E2E は phase 1 が 34 passed、expiry phase 2 が 3 passed、skip 0。受入と検証の詳細は [MX closeout evidence](../../emumet/evidence/2026-12-24-link-consent-mock-v9-web.md) に記録する。

この単位は D121 の switch-ticket 発行・引換と契約 E11 を変更していない。U4 (`link-consent-signing-e2e`) は未完了のままで、signing-api (#131) とフロー C E1 を待つ。signing-api の依存欄は変更しない。
