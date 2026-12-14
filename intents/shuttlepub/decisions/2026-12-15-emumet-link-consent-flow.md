# 2026-12-15 Emumet の連携同意フロー (D102-D111)

2026-12-15 に確定した決定。[2026-11-29-emumet-signing-api.md](2026-11-29-emumet-signing-api.md) (D77-D91) の
D82・D83 が決めた「link は OAuth の同意フローでのみ作る」を、実装に入れる形に具体化し、
[2026-11-22-shared-inbox-and-link-permissions.md](2026-11-22-shared-inbox-and-link-permissions.md) (D71) の一部を訂正する。
[2026-11-29-emumet-key-lifecycle.md](2026-11-29-emumet-key-lifecycle.md) (D92-D101) の続きで、番号を引き継ぐ。

- 出どころ: 連携同意フロー (フロー A) の全体計画と、その独立審査 (条件付き承認、条件は反映済み)。画面の方針は operator の確認を受けて確定した。
- **この文書は決定だけを記録する**。interview は記録しない。画面のモック・レイアウト・画面の文言も置かない
  (置き場所は実装の単位と frontends 側)。
- **D105 は欠番**: V0 (Hydra 実機確認) の後に、エラーの分類と、確定済みの同意の続け方の判別方法を足す (下の表の注)。
- フロー B (連携の確認・解除・非公開の切り替え・再連携) の決定は、別のファイルで D112 以降の番号を使う。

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
| D102 | Profile の選び方 | link は同意の中で Profile を選んで作る。組織の Profile は Owner と Admin だけが選べる。下の D102 | 確定 (同じタブで戻る部分は H-b で確定) |
| D103 | 許可と S1 | 非公開の受け取りの正本は link の設定。トークンの scope では変えない。旧 trust_mode=3 は非公開オフで移す。下の D103 | 確定 |
| D104 | 確認を省略する条件と、非公開の選択 | 必須の 3 許可がすべて揃っていれば確認を省略する。下の D104 | 確定 |
| D106 | client の metadata と、link への snapshot | 同意のたびに、client の表示情報と `connect_url` を link に写す。下の D106 | 確定 |
| D107 | 他の管理者には通知しない | 組織 Profile の連携の操作は Owner/Admin。通知はせず、監査だけを残す。下の D107 | 確定 |
| D108 | D71 の訂正 | 非公開の転送先は、コレクションの保持者ではなく、非公開の設定がオンの link。DM がどこにも届かない構成がありうる。下の D108 | 確定 |
| D109 | 同意の導線 A・B・C | 初期選択 (A)、Profile がないときの導線 (B)、期限切れの行き先 (C)。下の D109 | 確定 |
| D110 | 「失効」の意味 | link の `grant_id` を切り替え、署名で拒否する。再同意では Hydra の一括失効をしない。下の D110 | 確定 (Hydra 側の確認は V0) |
| D111 | 確定の方式 (ユーザー決定 1〜3) | 確定点は 1 回の DB コミット。確定後は戻さない。回収できないときの案内。確定前の競合の扱い。下の D111 | 確定 |

D105 (欠番): H-b で、エラーの分類と、確定済みの同意の続け方 (Hydra の状態の判別方法) を、V0 の観測を根拠に追加する。
それまでは、下の D111 の「判別できないときは 5xx、回収できないと判別できたときだけ 410」を契約の基準にする。

### D102 Profile の選び方

- link は、Hydra の同意 (authorization code) の途中で Profile を選んで作る ([D83](2026-11-29-emumet-signing-api.md) のとおり。要求や入力から origin を受け取らない)。
- 並べるもの: 自分の個人 Profile と、自分が同意できる組織の Profile。順序はサーバーが決める
  (個人が先、組織は名前順、グループの中は作成順)。選べない Profile (組織で Member、Profile の停止など) は、選べない理由を付けて含める。
- **組織の Profile に同意できるのは、その組織の Owner と Admin だけ**。Member は選べない。一覧を出すときと、確定のコミットの両方で確かめる
  (確定のコミットでは、根拠にした membership の変更と直列にする)。この規則は D107 と [org-accounts](../../emumet/features/org-accounts/overview.md) の (3) とも同じ。
- 初期選択と、Profile がないときの導線は D109。
- 確定の前に状況が変わったとき: 保持者が実際に**別の client の link** に移っていた場合だけ `collection_moved`、
  それ以外の不一致 (保持者がいなくなった場合を含む) は `selection_stale` (D111)。
- Profile を作ってから同じタブで同意に戻る部分 (戻り先の検査、challenge の有効期間、ログインを挟む場合) は、V0-B の実機確認の後に H-b で確定する。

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

- **コレクション (d) の役割から、ダイレクトの転送先を外す**。コレクションは outbox の参照先だけ。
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
- [D82](2026-11-29-emumet-signing-api.md) の「その (subject, client) の最後の active link を解除したときだけ best-effort で revoke」は、**解除の規則として変えない**。
  subject は、その link の同意の付与者 (`grant_subject`) とする。

### D111 確定の方式 (ユーザー決定 1〜3)

- **決定 1 (確定点)**: 業務の変更 (link の作成か再利用、`grant_id` の切り替え、コレクションの移動、非公開の設定、監査) は、
  challenge ごとに **1 回の DB コミット**だけで確定する。Hydra への accept は、そのコミットの後に、保存した内容だけで行う。
  **確定した後は戻さない**。Hydra が止まって接続元がトークンを受け取れなくても、旧トークンは拒否されたままで、移動・取り消し・監査は戻さない。
  確定後に別のサービスがコレクションを移すのは競合ではなく後続の移動で、accept は続ける。
  D83 の「link の作成と consent の受理を同じ transaction で行う」は、この形に改める。
- **決定 2 (受け取り直せないとき)**: 確定済みで、Hydra の verifier を回収できないと判別できたとき (期限切れを含む) は、
  業務の変更を戻さず、接続元から同意をやり直す必要があることを本人に案内する (410 `consent_restart_required`)。
  Hydra の停止・時間切れ・判別できない応答・accept の結果が不明なときは、これにせず、再試行できる障害として扱う (5xx)。
  成否が不明のまま accept を送り直さない。
- **決定 3 (競合)**: 確定の前の競合 (保持者が別の client に移った、権限を失った、Profile が使えない、比較値の不一致) は、
  Hydra に何も送らず、challenge を消費せず、その操作の応答で扱う。`collection_moved` だけが、専用の知らせと一覧の取り直しと未選択に戻す動きを伴う。
  それ以外の比較の不一致 (`selection_stale`) と障害は、その知らせを出さない。再試行で新しい challenge を取り直して、業務の変更をやり直すことはしない。
- 同じ提出の再送は同じ結果を返し、選び直しは新しい提出になる。確定済みの challenge は、次の 2 つの経路でだけ続けられる。
  - **確定した提出の再送**: 同じ提出 ID と同じ本文で送り直す (BFF やブラウザの再送、再試行)。
  - **同じ subject の再開** (`resume_token`): 確定した提出を持たない画面 (別タブ・再読み込みや、別の選択で確定済みを知らされた画面) から続ける。
  どちらも確定時の選択と `mode` を保存した内容で accept を続けるだけで、業務の変更は繰り返しない。
  確定済みの challenge への、未記録の別の提出は、何も変えず、新しい選択ではなく確定済みを知らせる応答になる (再開の情報を増やすだけ)。
  通信の細部は契約 (`intents/emumet/contracts/link-consent-api/`、H-b で新設) が担う。

## 今回の決定に含めないもの

- D105 (エラーの分類と、確定済みの同意の続け方の判別方法): V0 の後に H-b で足す。
- 同じタブで Profile を作って戻る動き: V0-B の観測の後に H-b で確定する (D102)。
- 署名 API の契約 (`emumet-signing-api` の spec と fixtures) の改訂: H-b。`grant_id` の照合と古い grant の case を足す。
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
