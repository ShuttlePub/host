# 2026-12-15 Emumet の連携管理フロー (D112-D116)

2026-12-15 に確定した決定。[2026-12-15-emumet-link-consent-flow.md](2026-12-15-emumet-link-consent-flow.md) (D102-D111) の続きで、番号を引き継ぐ。
連携同意フロー (フロー A) が link を作る側で、これは作った後の確認・非公開の切り替え・解除・再連携 (フロー B) を決める。

- 出どころ: 連携管理フロー (フロー B) の計画と、その独立審査 (条件付き承認、条件は反映済み)。画面の方針は operator の確認を受けて確定した。
- **この文書は決定だけを記録する**。interview は記録しない。画面のモック・レイアウト・画面の文言も置かない。
- フロー A と共有する基盤 (link の行の列、同意時の snapshot、監査の表、非公開の変更の port、組織の権限の helper) は、フロー A の単位 (`link-consent-server`) が用意する。
  フロー B の単位 (`link-management-server`、`link-management-web`) は、それを使うだけで、migration を重ねない。
- [D71](2026-11-22-shared-inbox-and-link-permissions.md) と [org-accounts](../../emumet/features/org-accounts/overview.md) の訂正はフロー A (D107・D108) が担い、この文書は重ねて変えない。

## 決定

| # | 決定 | 内容 | 状態 |
|---|------|------|------|
| D112 | 管理の入口と再連携 | 管理の入口は Profile 詳細だけ。連携は各サービスから始め、再連携と変更はそのサービスの `connect_url` (なければトップ) を開く。下の D112 | 確定 |
| D113 | 非公開の切り替え | 変えられるのは非公開の受け取りの設定だけ。トークンは変えず、通知もしない。要求されていないオンは拒否する。下の D113 | 確定 |
| D114 | 解除の意味 | 解除は 1 回だけ成立し、既に解除済みなら 409。コレクションは自動で移さない。Hydra の失効は最後の 1 本の解除だけ。下の D114 | 確定 |
| D115 | 管理の権限 | 組織は Owner と Admin だけが変更・解除する。通知はせず監査だけ。停止・BAN 中も操作できる。下の D115 | 確定 |
| D116 | 一覧に出す行と、停止の行 | 解除済みの行は object プロキシが 404 になるまで出す。自動解除も解除済み。運営による切断は予約と表示だけ。下の D116 | 確定 |

### D112 管理の入口と再連携

- 連携の管理の入口は、Profile の詳細だけ。**Emumet の側から連携を始める入口は作らない**。連携は、各サービスが同意フロー (フロー A、D102〜) を始めることで作る。
- **再連携**と**変更** (コレクションの持ち主を変えたいとき) は、Emumet から相手のサービスの `connect_url` (その link に保存した snapshot の値。D106) を開くだけにする。
  `connect_url` がなければ、そのサービスの origin のトップを開く。新しい link は、そのサービスから始まる同意フロー (フロー A) が作る。
  これにより、[shuttlepub-link の overview](../../emumet/features/shuttlepub-link/overview.md) の「relink の手順」の未決 (直し方) は解消する。
- 再連携の導線を出すのは、解除済みの行で、その Profile の連携を管理できる人が見ていて、**同じ client の active な link が同じ Profile にない**ときだけ。
  client_id のない旧い行は、origin で比べる。判定はサーバーが計算する。無効化で自動解除された行も、解除済みと同じ規則で扱う。
- 「変更」の行き先は、詳細を開いているサービス自身の `connect_url` (なければトップ)。「投稿一覧」の参照先は、現在のコレクションの保持サービスの origin。
- 連携の一覧と操作は、サーバーが返す値 (操作できるか、組織での role、再連携の可否、非公開の要求の有無) だけで描き分ける。

### D113 非公開の切り替え

- フロー B で変えられるのは、非公開の受け取りの設定 (`receive_private`。D103) だけ。許可のほかの項目は変えられない。
- **トークン、`grant_id`、Hydra は変えず、相手のサービスにも通知しない**。設定は Emumet 側の link の行にだけあり、次の配送から効く (D103)。
- **オフにしたとき**は、同じ transaction で、その link 宛ての未送信の非公開の本文と未分類の本文を取り消す。後でオンに戻しても、取り消した本文は送らない。
- コレクションを持つ link でも、オフなら非公開は転送しない (D103 の S1)。
- **直近の同意で c2 が要求されなかった link** (`private_requested=false`) と、受け取りの許可を持たない link は、オンにできない。サーバーが拒否する (422)。
  要求されていない link の設定は常にオフ。オンにするには、c2 を要求する再同意が要る (D103・D104)。
- 同じ値への変更は、何も書かずに成功する (監査も増やさない)。

### D114 解除の意味

- **解除の遷移は 1 回だけ**: active から解除済みになる要求だけが成功する。**既に解除済み** (本人の解除、運営による切断、アカウントの無効化による自動解除を含む) への解除は 409 `link_already_unlinked` で、何も書かない
  (以前の「解除済みへの解除も 204」の扱いを改める)。権限がない (403)、対象がない (404)、一時的な失敗 (503) は区別し、失敗したのに成功を返さない。
- **解除の効果**: 署名と転送が止まる。ただし Delete と Undo の署名は、解除後も [D91](2026-11-29-emumet-signing-api.md) の条件で維持する。link の行・`client_id`・origin と、ID の名前空間は残す ([D71](2026-11-22-shared-inbox-and-link-permissions.md) の (8)、D91)。
  世代の更新と未送信の取り消しは、解除と同じ transaction (既存の動き)。
- **コレクションは自動で移さない** (D108)。保持者を解除すると保持者がいなくなり、outbox は空になる。
  その保持者を前提に進んでいた同意の確定前の操作は、`selection_stale` になる (D102・D111)。
- **Hydra の失効** ([D82](2026-11-29-emumet-signing-api.md) と署名 API の spec 2.5 のとおり、best effort):
  - 失効の組は、操作した管理者ではなく、link の同意の付与者 `grant_subject` と `client_id` の組。
  - 失効させるのは、**その組の active な link を 1 本から 0 本にした解除だけ**。最後の 1 本でなければ失効させない。解除済みの旧い行の解除でも失効させない。
  - 同じ組の link が別の Profile にあり、並行して解除されても、失効の呼び出しは合わせて 1 回。
  - 解除と、同じ組の再連携 (新しい付与) が重なっても、**後から作られた付与は失効させない**。
  - 失効の呼び出しは、コミットの後に、業務の transaction の外で行う。失敗しても解除は成功にする (ログに残す)。**失効は画面に出さない**。
  - 判定と順序付けを SQL やロックでどう実現するか、consent 単位の Hydra の失効 (D110・V0) を使うかどうかは、実装の単位で決める
    (同意側の協力が要る方式になる場合は、フロー A の担当と調整する)。
- **受け入れ済みの帰結**: 最後の link を解除して失効させると、解除済みの link の Delete と Undo を相手のサービスが署名できる期間は、すでに発行された access token の期限
  (現行の dev 設定は 1 時間) までに限られる。

### D115 管理の権限

- **個人の Profile**: 所有者だけが、非公開の変更と解除ができる。
- **組織の Profile**: active なメンバーは連携の一覧を見られる。非公開の変更と解除ができるのは **Owner と Admin だけ**。Member は見るだけ。
  Admin は Owner が作った link も変更・解除できる。他の管理者には通知せず、監査だけを残す (D107)。
- 権限は、操作のたびに、同じ transaction の中で membership を読み直して判定する (組織の role の変更・状態の変更・除籍とは直列にする。D102 と同じ方式の helper)。
- **Profile の停止・所有者の BAN 中も、一覧・非公開の変更・解除を受け付ける** (署名の可否とは別。[D86](2026-11-29-emumet-signing-api.md) で停止と BAN は `profile_unavailable` に一本化されている)。
- 組織コンテキストの切り替えの導線はフロー B では作らない (後続のフローで扱う)。画面は、サーバーが返す値で、個人・Owner/Admin・Member を描き分けるだけ。
- 監査は、解除 (`link_unlinked`) と非公開の変更 (`link_private_changed`) を、行為者と role とともに記録する (D107)。

### D116 一覧に出す行と、停止の行

- **連携中の行**と**停止の行**は、常に一覧に出す。
- **解除済みの行** (本人の解除 `owner`、アカウントの無効化による自動解除 `account_deactivated`) は、その link の object プロキシが 404 になるまで出す。
  object プロキシ (`object-proxy`) が実装されるまでは、**無期限**に出す。どの行を出すかは 1 つの関数で決め、`object-proxy` の単位が後でその関数を更新する (404 になった link を外す)。
  [2026-08-25 の記録](../../emumet/clarifications/open.md) (本人の解除ではプロキシを継続し、運営による切断では即座に遮断) の表示側は、この関数で決める。
- **運営による切断** (`unlink_reason='operator'`) の行は、一覧に残し、変更・解除などの操作はできない。値は予約だけで、**書き込む経路はフロー A・B のどちらの範囲でもなく**、後続の運営向けの単位が作る
  (client の削除と object の 404 化もそこで合わせて行う)。そのため、当面の実データに停止の行は出ない。
  フロー B は、読み取りと表示だけを実装する。
- 一覧の API は、解除済みの行にも非公開などの許可を返す。Hydra を呼ばず、link に保存した snapshot (D106) だけを使う。

## 今回の決定に含めないもの

- 組織コンテキストの切り替えの導線 (後続のフロー)。
- `unlink_reason='operator'` を書き込む処理 (運営向けの切断の操作)。
- `object-proxy` 本体と、404 になった link を一覧から外す処理 (`object-proxy` の完了条件の候補に記録した)。
- 同意画面での見え方のプレビューを emumet-web に実装すること。
- ドメインの移管の通知、Hydra の失効の画面表示。
- 非公開以外の許可の変更、Emumet の側からの連携の入口。
- 署名 API 本体、`api-error-problem-json` (API 全体の problem+json 化)。
- フロー B の実環境 E2E (範囲外。API の試験と BFF・画面の試験で確かめる)。

## 過去の決定との関係

- **D71 の (8)・D91**: 解除後も名前空間とプロキシ、Delete と Undo の署名は維持 (D114・D116)。
- **D82**: Hydra の revoke を最後の active link の解除だけにする規則は維持し、判定の組を `grant_subject` と `client_id` に定めた (D114)。
- **D102〜D111 (フロー A)**: link の行の列、snapshot、監査の表、非公開の変更の port、組織の権限の helper を使う。D107 の通知なしと監査は同じ。
- **backlog**: `link-management-server`、`link-management-web` を追加し、運営向けの切断を候補に、`object-proxy` の完了条件の候補に一覧からの除外を足した
  ([backlog](../../emumet/packets/backlog.md))。

## 実装からの追記 (link-management-server、Emumet PR #135)

出どころ: [Emumet PR #135](https://github.com/ShuttlePub/Emumet/pull/135) (U5、issue #133、squash `7467e9a`、closeout host `9118c6a`) の実装と R2 の検証。D112〜D116 の決定本文は変更しない。

### 解除・失効・同意確定の直列化 (D114、CB-05)

- Hydra v2.3.0 の管理 API では、個別の consent だけを失効させられない (D110／V0-H6)。U5 は操作した管理者ではなく `(grant_subject, client_id)` の組を使う。解除の transaction 内で組ごとの PostgreSQL advisory lock を取り、active link が 1 本から 0 本になる解除だけを失効候補とする。
- 解除の commit 後、業務とは別の transaction で同じ組の lock を取り、active link がないことを再確認してから、lock を保持したまま Hydra に失効を依頼する。U1 の同意確定側にも、stale 判定の後、link を作成・更新する前に同じ lock を取る処理を追加した。先に再連携が commit していれば失効をスキップし、失効処理が先なら同意確定は lock の解放後になる。実 Hydra の試験 case45–47 で両順序における後発 grant の refresh を確認した。
- 同意確定と解除の pair lock 待機の予算は 3.5 秒。待機側が `Timeout` になった場合は書き込まず、再試行可能な 503 `temporarily_unavailable` を返す (解除では `Retry-After: 1`)。`lm08` は本番と同じ transaction manager でこの経路を確認した。外側の 5 秒予算が先に切れる場合もあり、この場合の U5 解除は 500 で、すべての待機失敗が 503 になるわけではない。
- 失効は best effort であり、失効処理の lock 待ちや Hydra 呼び出しが失敗してもログに残し、成立した解除の 204 は変えない。Emumet 側の Hydra クライアントの 10 秒 timeout 後も Hydra が処理を続けている場合、その処理は lock 解放後にも残り得る。R2 はこの残余を確認事項として区別しており、試験で Hydra 側の遅延処理終了まで保証したわけではない。

### 管理 API と一覧 (D113〜D116)

- 組織の所属は認証済み `AuthAccountId` に紐づく Account から引き、`sub` の一致だけでは権限を与えない。変更・解除では U1 の `FOR SHARE` を再利用して membership を transaction 内で確認する。`lm09` は別 issuer の同じ `sub` では GET・PATCH・DELETE を拒否し、正規 Admin の権限は維持することを確認した。
- DELETE は実際に解除した要求だけ 204、解除済みや停止の行は書き込まず 409 `link_already_unlinked`。PATCH で非公開をオンにするには `private_requested` と受け取り許可が両方必要で、不足なら 422 `private_not_requested`。オフ時の未送信の非公開・未分類の取消には U1 の port を使う。
- 一覧の表示対象は `kernel::link_management::is_listed` に集約した。現状は解除済みも含めて一覧に残り、`object-proxy` で 404 になった解除済みの行を外す際はこの関数を更新する。active と停止の行を残す D116 の扱いは変えない。

## モック B v3 との照合からの追記 (D112・D115 の補足)

出どころ: `link-management-web` (U6、[frontends PR #61](https://github.com/ShuttlePub/shuttlepub-frontends/pull/61)) のモック B v3 との照合で出た差異 D3 と、それに対するユーザー判断 (組織名の表示は実施する)。決定自体は変えず、番号は付けない。D112〜D116 は変更しない。

- **API**: 連携の一覧 API (`GET /api/v1/profiles/{id}/links`) の `viewer` に `org_name` を足す。組織の Profile のときは組織名、個人の Profile のときは null。
  値は Profile を持つ組織 Account の name で、同意 API の組織グループの `org_name` および `/api/v1/me/organizations` の `name` と同じ値。
  `org_role` と同じ transaction・同じ条件で読み、null になる条件も `org_role` と同じ (`org_name` が null であることと `org_role` が null であることは一致する)。契約の正本は Emumet の `openapi.json` と `docs/home-links.md`。
- **画面の判断**: 組織の Profile では連携の一覧と詳細に組織名を表示し、個人の Profile では表示しない。D112 の「サーバーが返す値だけで描き分ける」の値に組織名が加わる。
  具体的な配置 (アイコン・組織名・役割の並び、連携日との位置関係) はこの決定に書かない。`link-management-org-name-web` の受入条件と、その PR の照合資料 (照合表・比較画像) に残す。
- **単位**: `link-management-org-name-server` (Emumet) と `link-management-org-name-web` (shuttlepub-frontends)。後者は `link-management-web` (U6) と前者のマージ後に着手する。フロー B の受入は、後者の完了まで終わらない ([backlog](../../emumet/packets/backlog.md))。

### 実装結果 (U7B、2026-12-19)

決定の範囲は変えず、U7B の実装結果を記録する。Emumet PR #137 (issue #136) は squash `765d7320afe789ab9f4c153941108870f08205b8` でマージされた。`viewer.org_name` と `openapi.json`・`docs/home-links.md` の契約更新を含み、受入結果は [U7B の evidence](../../emumet/evidence/2026-12-19-link-management-org-name-server.md) に記録した。U9 は未完了であり、フロー B の受入はまだ完了していない。

### 実装結果 (U6、2026-12-19)

決定の範囲は変えず、U6 の実装結果を記録する。shuttlepub-frontends PR #61 (issue #59、head `ca470b5a632ceb538bcf5113a2ad73c600d47f48`) は squash `b8e296d6285641462f2f906b6c8adef06de265fc` でマージされた。画面・BFF・mock・visual と U5 の API に追従した producer pin 更新を含む。受入結果とレビュー・CI の証跡は [U6 の evidence](../../emumet/evidence/2026-12-19-link-management-web.md) に記録した。U6 は完了したが、U9 は未完了であり、確定制約 C-B9 によりフロー B 全体の受入はまだ完了していない。

### 実装結果 (U9、2026-12-19)

決定の範囲は変えず、U9 の実装結果を記録する。shuttlepub-frontends PR #65 (issue #64、head `e47b56519da947b4d6640f5cbe9d82f3f2ecedc8`) は squash `4efa0fd5d672ac70ed3dbc0dc66430c9a3ee1aff` でマージされた。最終レビュー R1 は合格、GitHub CI 7 件はすべて成功し、PR 本文の OW-1〜OW-6 の受入結果では差異 D3 がモック B v3 との照合で解消した。受入結果は [U9 の evidence](../../emumet/evidence/2026-12-19-link-management-org-name-web.md) に記録した。確定制約 C-B9 により、この U9 closeout をもってフロー B 全体の受入が完了した。
