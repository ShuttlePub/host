# Open Clarifications

2026-07-22 stack 時点で packet 化を deferred した事項。`grill` / `clarification` で解消する。

## C1 (解消済み 2026-08-12): media-upload のストレージバックエンド

- 結論: S3 互換 (開発環境は RustFS)。配信は別ドメイン直接配信
  (本番 R2 + カスタムドメイン想定、公開ベース URL は設定差し替え式)。
  アイコン/バナー変更時は Update(Person) をフォロワーへ配送する
- 決定記録・Q/A: [../interview/2026-08-12-c1-c3-grill.md](../interview/2026-08-12-c1-c3-grill.md)
- feature 側決定: [../features/media-upload/decisions.md](../features/media-upload/decisions.md)

## C2 (方向確定 2026-11-18、詳細は実行単位の設計で): post-relay の ShuttlePub 転送プロトコル

- **結論 (2026-11-18)**: 再開条件 (ShuttlePub 本体の構想) を満たしたので方向を確定した。
  専用 API とし、中身は受信した AP の Activity をそのまま渡し、外側に宛先 Profile・
  署名検証の結果・受信時刻などを付ける。転送先はホーム (信頼モード③) と、信頼モード②
  以上の link。サービス間認証は Hydra の間 DCR。envelope の正確な形と、ダイレクトを
  どの link へ転送するかは post-relay / shuttlepub-link の実行単位の設計で決める
- 決定記録: shuttlepub domain の decisions/2026-11-18-service-concept-and-cross-service-p0.md
  (D30・D31・D32)
- **追記 (2026-11-18、D36-D41)**: 「サービス間認証は Hydra の間 DCR」は ShuttlePub → Emumet
  の向きの話。Emumet → ShuttlePub の転送リクエストの認証方式と、Ory の停止中に保証する
  範囲は未決 (候補: Emumet の鍵で署名し ShuttlePub が検証する)。転送の受け口は
  ShuttlePub のリレー用 inbox とは別の専用 API (D39)。P1 で現行の Ory 構成のまま通す (D36)
- 以下は 2026-08 時点の記録

- 背景: inbox で受けた投稿を連携先 ShuttlePub へ転送する方式が未決
- 論点: HTTP webhook / キュー(rikka-mq/Redis) / その他。ShuttlePub 本体側の受け口設計と
  セットで決める必要がある。サービス間認証方式も未決
- 2026-08-12 grill 調査で判明: ShuttlePub 本体 (ShuttlePub/ShuttlePub) は
  2023-04 停止・受け口非存在。本体不在のまま IF だけ確定すると手戻りリスクが高い
- **再開条件: ShuttlePub 本体実装の構想が立った時点で再 grill する**
- 参照: ../features/post-relay/open-questions.md
- **訂正 (2026-12-15、[shuttlepub の D102〜D111](../../shuttlepub/decisions/2026-12-15-emumet-link-consent-flow.md))**: 上の「転送先はホーム (信頼モード③) と、信頼モード②以上の link」と
  「ダイレクトをどの link へ転送するか」は、信頼モードをやめた (D71) 後の許可で置き換えた。受け取り (`emumet:receive.inbox`) を許可した link へ公開の Activity を転送する。
  **ダイレクトとフォロワー限定の投稿は、非公開の設定がオンの link にだけ転送する**。コレクション (旧ホーム) を持っていても、オフなら転送しない (D103 の S1、D108)。
  非公開の設定がオンの link がどこにもなければ、ダイレクトはどこにも届かず、保存もしない。

## C3 (方向確定 2026-11-18、詳細は実行単位の設計で): shuttlepub-link の連携先認証・ multiplicity

- **結論 (2026-11-18)**: link を「ホーム」と「参加」に分ける。参加の link は複数持てる。
  登録は本人が UI の認可確認画面で行う。link ごとに信頼モード (① 署名のみ /
  ② + 受信の転送 / ③ + Profile のコレクション配布) を選び、③ は同時に 1 つ = ホーム。
  認証は Hydra の間 DCR (client_id と origin の対応を Emumet が持つ)
- 決定記録: shuttlepub domain の decisions/2026-11-18-service-concept-and-cross-service-p0.md
  (D31・D32)、ADR 0002 / 0003 の 2026-11-18 追記
- **追記 (2026-11-18、D36-D41)**: client_id と origin の対応表の担当 (Emumet か Stellar か)
  は未決に戻した。link の説明は当面「Profile のアタッチ先」で揃え、ShuttlePub の
  ドメインが変わる場合は新しいサーバーとして扱う (D40)
- 以下は 2026-08 時点の記録

- 背景: docs の StellarAccount 定義(access_token/refresh_token)を踏襲するか未決。
  ShuttlePub 本体側の実装状況の確認が必要
- 論点: 認証方式、1アカウントの連携先は 1 つか複数か、登録主体は誰か
- 2026-08-12 grill 調査で判明: docs 定義は実装で踏襲されておらず、Emumet の
  auth_hosts/auth_accounts (access_token カラムなし) は Hydra 認証クライアント
  管理として稼働中。C2 と同じく本体設計前提のため deferred
- **再開条件: ShuttlePub 本体実装の構想が立った時点で再 grill する (C2 と同時)**
- 参照: ../features/shuttlepub-link/open-questions.md
- **訂正 (2026-12-15、[shuttlepub の D102〜D111](../../shuttlepub/decisions/2026-12-15-emumet-link-consent-flow.md))**: 上の「link を『ホーム』と『参加』に分ける」「信頼モード ①②③」「③ は同時に 1 つ = ホーム」は、
  D71 で信頼モードをやめた後の形に置き換えた。link は client ごとに 1 つ (同じ Profile の同じ client の active な link は 1 つ) で、
  許可は署名・受け取り・コレクションの 3 つ (必須) と、非公開の受け取りの設定 (D103)。コレクションを持てるのは Profile ごとに 1 つの link だけ。
  client_id と origin の対応表は、暫定は Hydra の client の `metadata.origin` が正本 (D83。最終形は Stellar が持つ)。link の登録は、同意の中で Profile を選ぶ形 (D102)。

## C4 (解消済み 2026-08-12): Emumet REST API (/api/v1) の Mastodon API 互換方針

- 結論: (a) で確定。`/api/v1` は Emumet 固有 API であり、Mastodon クライアント API
  互換は Non-goal。互換レイヤ分離(b)・現行ルート改修(c)は行わない。
  オペレーターの本来の関心は REST クライアント API ではなく ActivityPub 連合の
  相互運用性であり、そちらは実 Mastodon サーバーとの E2E(S7-S9)が CI で
  常時検証済みであることを実調査で確認した
- 決定記録: [../decisions/0005-rest-api-is-emumet-specific.md](../decisions/0005-rest-api-is-emumet-specific.md)
- 経緯・Q/A: [../interview/2026-08-12-c4-rest-api-mastodon-compat.md](../interview/2026-08-12-c4-rest-api-mastodon-compat.md)
- フォローアップ: Mastodon 実機 E2E の Undo(Follow) カバレッジ追加を
  packet backlog に登録(`mastodon-e2e-undo-coverage`) → **完了**
  (issue #46 / PR #47 マージ 2026-08-20。S10 双方向 Undo(Follow) を追加)

## C5 (解消済み 2026-08-29): 組織アカウント / Profile 共同管理の構想確定

- 結論: **組織 Account モデルで確定**。Profile : Account = N:1 を維持。
  メンバーロール3段階、スイッチ式認証、誰でも作成可 (複数可)、
  Profile 移管 (2段階フロー、移管時の参照ファイルコピー)、
  現行モデレーション + Warning イベント新設。
  Ratcap への波及は API 契約のみ確定し UI 設計は Ratcap grill に引き継ぎ
- 決定記録: [../features/org-accounts/overview.md](../features/org-accounts/overview.md)、
  [../interview/2026-08-29-org-accounts-grill.md](../interview/2026-08-29-org-accounts-grill.md)
  (Q1-Q11、CLI セッション記録: ../interviews/org-accounts.json)

## C9 (解消済み 2026-12-23): 本人確認の手段と、直前 15 分の確認記録

- 重要な操作の前に本人確認を求め、直前 15 分以内に確認済みなら省く (D126)。D129〜D131 の設定変更と心当たりの操作も、本人確認の後に行う。
- 手段はモック C-42〜C-45 のとおり。passkey、またはメールのコードと 2 段階認証を使う。2 段階認証のない一般ユーザーはメールのコードだけを使う。
- 確認時刻の正本は Kratos session の `authenticated_at` とし、BFF と Hydra に別の記録を持たない。C-47 の初回登録許可記録は通常の本人確認に使わない (D144)。
- 決定記録: [フロー C D143-D144](../../shuttlepub/decisions/2026-12-19-emumet-key-admin-auth-flow.md)。
- 根拠: ユーザー回答 (2026-12-23、`question-50e7d2147020661e038fce3ac09fd765-0` / `-1`)。

## C11 (解消済み 2026-12-19): モデレーターの通報キューの置き場所

- 結論: moderator の通報キュー (未対応キューと詳細) は `/admin` の外に置く。
  具体的なパスは moderation 側で後から決める (例: `/moderation/reports`)。
  `/admin` は `/admin/reports` を含む全体を admin 以外には 404 にする (フロー C D125)。
- 根拠: ユーザー回答 question-378e7c91a25fa3629bf3747da2e9334e-0
  (lane question-2038b61d5ce39a85c3b06042cf467e8d-1)。
  通報 API と `instance_moderate` による Admin/Moderator の認可は変更しない。
- 決定記録: [moderation の決定](../features/moderation/decisions.md)、
  [フロー C D125](../../shuttlepub/decisions/2026-12-19-emumet-key-admin-auth-flow.md)

## C13 (未決 2026-12-19): 通知の宛先と送り先

- 決定済み: 鍵操作の通知はメールと webhook で送る (D124)。
- 未決: 通知の宛先 (旧 Q8 は「admin 全員」)、webhook の送り先の設定の場所、通知の内容。

## C14 (解消済み 2026-12-23): 確定値を計測で決め直すか

- 確定値 (50 件・待つ上限 30 分・打ち切り後 2 分・旧鍵の約 1 日) は決め直さない (D122、D148)。本人確認の 15 分も D126 の確定値とする。
- 署名 401 が続いたときの再送 3 回と、instance 鍵事前公開の 15 分は既定の設定値とする。運用計測 M-b は記録のみで、確定値を変更するためのものではない。
- 同じ対象のローテーション間隔 24 時間 (Q8) と相手鍵のキャッシュ TTL 7 日 (Q14) は、この回答では扱わず、別途の決定に委ねる。
- 決定記録: [フロー C D148](../../shuttlepub/decisions/2026-12-19-emumet-key-admin-auth-flow.md)。
- 根拠: ユーザー回答 (2026-12-23、`question-a6c0e5124998e1a9cab9173e16615e06-3`)。

## Recently Resolved

- 2026-12-23 — C15: 「すぐ失効」を選んだ後の未着の知らせ
  - Decision: (2026-12-23 lane 再開時に lead から確定事項として伝達。前 lane のユーザー回答) すぐに新しい鍵へ切り替えて旧鍵を失効させた後も、未着宛先への新しい鍵の知らせの配信を続ける (フロー C D135)。
- 2026-12-19 — C7: passkey でログインしたときに 2 段目を省く仕組み
  - Decision: (ユーザー回答 2026-12-19、question-cd44eba6f2ee1f6fbac5dd6d7648bfa1-0) 案 A で進める。Kratos は v1.3.1 のままにする。2 段目を省く判定は Emumet の 1 か所で、Kratos のセッションの `authentication_methods` だけから行う (フロー C の D128 の追記)。
  - 経緯: 調べた事実。v26.4.28 は OEL 向けの版で、OSS には「次の OSS リリースに含まれる」と告知されている。OSS の最新は v26.2.0 で、`passkey.config.aal2` は入っていない。
  - 残した手順: 次の OSS リリースで `passkey.config.aal2: if_user_verified` が出たら、B に移る手順 (D128 の追記) に従う。
  - 追記 (ユーザー回答 2026-12-23、`question-a076464ace02631b96ee1a39cb571a37-1`): 判定場所は Emumet の 1 か所 (C7-A) のまま、今回の認証時刻と初回登録に限った許可記録を入力に加える。許可記録は通常の設定変更や重要操作前の本人確認には使わない (フロー C D137)。
- 2026-12-19 — C8: 「すべての端末をログアウト」の実装範囲
  - Decision: (ユーザー回答 2026-12-19、question-dc83ab290f8ee2a7a37fc61d447eb31c-0) C-59 では、今使っている端末を残し、ほかの端末をすべてログアウトする。C-84 (メール変更の取り消し) では、すべての端末をログアウトする。どちらも、Kratos のセッションに加えて、その人の Hydra の token とログインセッションも失効させる (フロー C の D131 の追記)。
  - 実装詳細 (ユーザー回答 2026-12-23、`question-a076464ace02631b96ee1a39cb571a37-4` 以降の一連の回答): Hydra login session などの端末ログイン ID を失効リストで管理し、API・BFF で照合できない token も拒否する。端末別記録、refresh token の revoke、Postgres 正本、interval worker による期限切れ行の掃除を C-59・C-84 の両方に適用する (フロー C D140)。
- 2026-12-19 — C10: 登録前のメール確認の所在
  - Decision: (ユーザー回答 2026-12-19、question-dc83ab290f8ee2a7a37fc61d447eb31c-1) C10-1 で進める。まずメールのコードで identity を作り、続けて settings で passkey を足す。登録を守る既存の検査は after.code の hook に移し、Emumet 独自の email_proof は廃止する。Kratos の recovery フローは無効にする (フロー C の D127 の追記)。
- 2026-12-19 — C12: 緊急用 CLI の範囲 (マスターパスワードの再設定を含む)
  - Decision: (ユーザー回答 2026-12-19、question-dc83ab290f8ee2a7a37fc61d447eb31c-2) 緊急用 CLI の範囲は、一括ローテーションとすぐ失効を起動すること、指定した admin の 2 段目を消すこと。server のサブコマンドとして作り、docs/emergency-cli.md にだけ書く。マスターパスワードの再設定では、画面は鍵を新しいパスワードで暗号化し直すだけにし、secret ファイルの差し替えは運用者が行う (フロー C の D122・D125 の追記)。
  - 未完了: resume token が失効する件は、フロー A の lane と調整する。
- 2026-12-19 — C11: モデレーターの通報キューの置き場所
  - Decision: (ユーザー回答 2026-12-19、question-378e7c91a25fa3629bf3747da2e9334e-0。
    lane question-2038b61d5ce39a85c3b06042cf467e8d-1) moderator の通報キュー画面は
    `/admin` の外に置き、具体的なパスは moderation 側で後から決める。
    `/admin` は `/admin/reports` を含め、admin 以外 (moderator を含む) に 404 を返す
    (フロー C D125)。通報 API の `instance_moderate` 認可は変更しない。
- 2026-12-23 — C9: 本人確認の手段と確認時刻
  - Decision: (ユーザー回答 2026-12-23、`question-50e7d2147020661e038fce3ac09fd765-0` / `-1`) 手段は C-42〜C-45 のとおり。確認時刻の正本は Kratos session の `authenticated_at` で、BFF・Hydra に別の記録を持たない。C-47 の初回登録許可記録は通常の本人確認には使わない (フロー C D143-D144)。
- 2026-12-23 — C14: 確定値と運用計測
  - Decision: (ユーザー回答 2026-12-23、`question-a6c0e5124998e1a9cab9173e16615e06-3`) 確定値は決め直さず、署名 401 再送 3 回・instance 鍵事前公開 15 分は既定値とする。運用計測 M-b は記録のみ (フロー C D148)。
- 2026-12-19 — C6: 別のアカウントで続ける (D121) での Kratos の logout の実装方針
  - Decision: (ユーザーの決定 2026-12-19、question-4d43a76055c76aa190fef601ecf12d9b-0「選択肢 2: 通常のログアウトもあわせて直す」) Kratos の logout を 1 つの正しい実装 (emumet-web の `bff/logout.ts` の `logoutKratos`) にして、切替 (Kratos の失効を確かめられないときは、Set-Cookie も Hydra の revoke も行わない。Kratos 側で失効済みなのに確認だけが失敗した場合、その失効は取り消せない) と通常の `/auth/logout` (best-effort。応答は変えない) の両方で使う。通常のログアウトの後は、同じ Kratos のログインを使う画面もログインし直しになる。
  - 経緯: 事前実測 (P0-5、[evidence](../evidence/2026-12-19-switch-account-checks.md)) で、今の `/auth/logout` は Kratos の logout の URL を cookie なしで叩くため Kratos の session を失効させず (whoami は 9 回中 9 回 200)、flow の取得と logout の URL の両方に cookie を付けると 303 で whoami は 401 になる。D121 の「押した時点でログアウト」は切替の後に whoami が 401 になることを前提にする。
  - 範囲: U8 (`link-consent-switch-account-web`) の logout の実装と受入だけ (U8 の packet に反映済み: C-A16、B-L・LO)。D121・契約・E11・U7A (Emumet) は影響しない。booskiff-web の `/auth/logout` に同じ形の欠陥のおそれがある (未実測、範囲外。U8 の PR と報告に書き、直すかは別にユーザーが判断する)。
  - 実装結果: U8 (shuttlepub-frontends PR #67、squash `209281b2469917e1d0237656b0452ea2bd8093b8`) で `bff/logout.ts` の `logoutKratos` を切替と通常の `/auth/logout` に共用した。実 Kratos E2E の LO-1〜LO-3 と CI が pass。詳細は [U8 closeout evidence](../evidence/2026-12-19-link-consent-switch-account-web.md)。L-7 は未実測・範囲外のまま。
  - MX の影響確認: shuttlepub-frontends PR #70 は logout 経路を変更せず、C6 の実装・決定はそのまま。対象 PR と検証の記録は [MX closeout evidence](../evidence/2026-12-24-link-consent-mock-v9-web.md)。

- 2026-12-15 — 解除済みの link を連携の一覧にいつまで出すか (表示期限)
  - Decision: (2026-12-15 の連携管理フローの計画と審査で確定。[shuttlepub の D116](../../shuttlepub/decisions/2026-12-15-emumet-link-management-flow.md)) 解除済みの行 (本人の解除、アカウントの無効化による自動解除) は、その link の object プロキシが 404 になるまで出す。`object-proxy` が実装されるまでは無期限。出す行は 1 つの関数で決め、`object-proxy` の単位が後で更新する。

- 2026-12-15 — 運営による切断 (`unlink_reason='operator'`) の表示
  - Decision: (2026-12-15 の連携管理フローの計画と審査で確定。[shuttlepub の D116](../../shuttlepub/decisions/2026-12-15-emumet-link-management-flow.md)) 一覧に残し、操作はできない。値は予約だけで、書き込む経路はフロー A・B のどちらの範囲でもなく、後続の運営向けの単位 (backlog の「運営向け link 切断」) が作る。2026-08-25 の遮断ルール (運営切断は即時遮断) の表示側はこの決定に従う。

- 2026-08-25T14:11:06Z — unlink 後の旧 namespace (`/objects/<link-id>/...`) のプロキシ継続条件・遮断ルール
  - Decision: (operator 確定 2026-08-25) **A で確定**: ユーザー主体 unlink → read-only プロキシ無期限継続 (upstream 応答する限り。7日連続到達不能で 502 化 → 30日後に 404)。 運営切断(abuse/規約違反) → 即時遮断(全 object 404)。 削除済み object は unlink 理由に関わらず Tombstone/410 を upstream より優先 (現行 requirements 通り)。link 管理に unlink reason の記録を追加する。

- 2026-08-25T14:11:06Z — 署名 API の SLO(レイテンシ・エラー率)と backpressure 設計。Emumet 障害時の最大許容停止時間
  - Decision: (operator 確定 2026-08-25) **A で確定**: SLO p99 100ms・エラー率 0.1% 未満。 過負荷時は Emumet が 429 + Retry-After を返し、ShuttlePub は queue backoff で応じる (Emumet 内に要求キューを持たない)。レート制限は profile(link)単位 + 全体上限の2段。 Emumet 最大許容停止時間 72h(ShuttlePub 側 durable queue 保持 72h と整合)。

- 2026-08-25T14:10:57Z — 内向き転送(Emumet → ShuttlePub)が失敗した場合の再送間隔・保管期間の具体値
  - Decision: (operator 確定 2026-08-25) **A で確定**: 指数 backoff (初回30s、倍率2、上限1h、jitter 付き)。72h で再試行打ち切り、 dead-letter 相当の監査記録へ移行。監査記録は 30日保管。
