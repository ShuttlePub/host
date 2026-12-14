# 2026-12-15 Hydra consent の実機確認 (V0-A) の記録

連携同意フロー (フロー A) の決定 [D105](../../shuttlepub/decisions/2026-12-15-emumet-link-consent-flow.md) と、署名 API の契約 (`emumet-signing-api` の 2.3・2.4・2.5) の根拠。
**観測した事実**と**そこからの推測・限界**を分けて書く。生の記録 (JSON Lines) は host には置かない (実行環境の一時ディレクトリにあった。challenge・コード・JWT は伏せてある)。

## 対象と方法

- Hydra **v2.3.0** (git hash `ee8c339d…`)。Emumet `origin/main` の compose と `ory/hydra/hydra.yml` を一時コピーに展開した専用の Compose 環境。製品の設定 (TTL を含む) は変えていない。
- 合成データだけを使い、public な PKCE client が `authorization_code` の流れを一巡する (login の accept → consent の GET・PUT accept → 認可コードの PKCE 交換 → refresh)。リダイレクトは追わない。
- 実環境の資格情報は使っていない。観測後に専用のコンテナ・volume・network は 0 件にした。host・Emumet・frontends のリポジトリは変更していない。

## 観測した事実 (V0-H)

| 項目 | 観測 |
|---|---|
| H1 再取得 | 未処理の challenge を accept の前に 2 回 GET: 200・200。`redirect_to` なし |
| H2 有効期間 | 生成から 1,799.063 秒で GET 200、1,801.006 秒で 401 `request_unauthorized` ("The consent request has expired")。期限切れの challenge への PUT も 401。作成時刻が整数秒なので、境界は約 30 分 (厳密なミリ秒は未測定)。599・601・899・901・1,199・1,201・1,799 秒の GET はすべて 200 |
| H3 状態ごとの応答 | 未処理・accept 直後・verifier 使用後・コード交換後の GET は、すべて 200・同一の本文・`redirect_to` なし。PUT はすべて 200 で `redirect_to` あり。期限切れは GET・PUT とも 401 `request_unauthorized`。未知の文字列・別種類 (login) の challenge は GET・PUT とも 404。Hydra 停止中は HTTP 応答なし (接続拒否) |
| H4 同じ内容の再 PUT | 毎回 200 で**別の** verifier を返す (逐次・並行とも)。違う内容 P/Q の二重 PUT も 200・200 で URL は異なる (試験のみ。本番では送らない)。元の verifier が**未使用**のとき、再 PUT の新 verifier で認可コード 200 → 交換 200。以後の元の verifier は 303 `access_denied` ("The consent verifier has already been used")。元の verifier を**使用済み**で再 PUT すると、200 の新 verifier は 303 `access_denied` で、2 組目のトークンは得られない。ただし 1 組目の access token は introspection 200 (active)、元の refresh も 200 のまま。`ext.grant_id` は維持 |
| H4 認可コードの再交換 | 別の challenge で、同じ認可コードの 2 回目の交換は 400 `invalid_grant`。その後、初回の access token は active=false、初回の refresh も 400。consent verifier の二重受理とは別の事象 |
| H6 consent 単位の失効 | v2.3.0 と一致する hash の handler の失効 route は `DELETE /admin/oauth2/auth/sessions/consent` の `subject`+`client`、または `subject`+`all=true` だけ。consent の ID だけを指定する負例は 400 `invalid_request` ("Query parameter 'subject' is not defined")。同じ subject・client の合成 consent 3 件は、一覧 GET で 3 件、すべて refresh 可。広い範囲の失効 route は実行していない |
| H7 client・要求 | consent request の GET は `subject`・`request_url`・`requested_scope`・`requested_access_token_audience` と、client の `client_id`・`client_name`・`logo_uri`・`metadata.origin`・`metadata.connect_url` を返す。refresh token の発行は、(1) client の登録が `refresh_token` の grant type を許す、(2) 今回の要求に `offline_access`、(3) accept で `offline_access` を付与、の**3 つがすべて**のときだけ。登録は許すが要求がない → refresh なし。要求はあるが accept で付与しない → refresh なし。登録が `refresh_token` を許さないが要求あり → refresh なし。登録が scope を許さない → authorize が 303 `invalid_scope` で challenge は作られない。要求していない audience も、管理 API の PUT で付与すれば token の `aud` に付く (200)。要求した audience を付与から除くと `aud` は空 (200)。登録していない audience の要求は authorize が 303 `invalid_request` で challenge なし |
| H8 refresh 後の claim | `session.access_token.ext.grant_id` を付けた accept の後、コード交換 200、refresh 200。更新された access token (JWT) の `ext.grant_id` は同じ値 |
| H9 challenge の形 | 22 件の長さは 1,388・1,396・1,404・1,408・1,412・1,416 文字 (ASCII)。出現した文字は `A-Z a-z 0-9 _ - =` |
| H11 順序の逆転 | 合成した確定順 A→B・accept 順 B→A。B のコードと refresh、A のコードと refresh はすべて 200 で、`ext.grant_id` はそれぞれの値。A の後でも B の access は introspection で active。先に作った兄弟 S の refresh も 200 で `ext.grant_id` を保持 |

## 推測と限界

- GET の応答は 4 つの状態で完全に同じなので、**GET から未処理と処理済みを判別したとはいえない**。PUT が 200 でも、返した verifier で認可コードを得られるとは限らない (上の H4 の使用済みの場合)。
- 停止の観測は接続層だけ。タイムアウト・DB 障害・応答だけを失う障害は、この試験では区別していない。
- 期限切れ (401) と未知 (404) は、観測した条件で区別できた。
- H6: ソースにない経路が無いことを証明したわけではない。確認できたのは、consent 単位で旧 consent だけを失効させる公開 route が見つからないことまで。
- H9: 長さの上限と文字集合の網羅性は未検証。
- H11: Hydra 単体には Emumet の link の DB・署名 API・組織の link がない。**実際の確定処理と署名 API を含む組み合わせは未検証**。

## 観測できなかったもの (V0-B。U3 で確認する)

同じタブの往復 (本物の BFF・Emumet・Kratos・emumet-web とブラウザを通すもの) は、実行環境が用意できず**観測していない**。Hydra 単体の cookie・コード交換の結果を、同じタブの往復が成り立つ証拠として扱わない。

| 項目 | 状態 |
|---|---|
| B1 emumet-web で Profile を作成して保存した同意の URL に戻ったとき、challenge の GET がまだ有効か | 未観測 |
| B2 寄り道の後も CSRF cookie が残り、accept と認可コードの交換が成り立つか | 未観測 |
| B3 logout・別アカウントでのログイン・`prompt=login` での再開で、別の subject の challenge が出るか | 未観測 |
| B5 拒否した後に接続元へ戻るか | 未観測 |

作成した Profile が一覧に出ること、完成した画面での自動復帰・一覧の更新・別アカウントへの切り替え、期限切れの行き先 (C) も、U3 の担当。

## 決定への反映

- D105: エラーの分類、確定済みの再試行 (常に保存内容で accept をやり直す。410 は受付期限切れのときだけ)、発行条件の検査、既知の副作用 (H1〜H4・H7・H11)。
- D110: consent 単位の Hydra 失効は使わない (H6)。refresh 後も `grant_id` は残る (H8)。
- D102: 同じタブの往復は U3 で確認する前提 (V0-B)。challenge の文字種と、期限の目安 (H2・H9)。
- 署名 API の契約 2.3・2.4・2.5 と、同意 API の契約 (link-consent-api)。
