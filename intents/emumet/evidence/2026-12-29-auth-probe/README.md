# AQ-15 単位A 版6 §7 段P — 試験前の判定基準

browser flow を HTTP (Accept: application/json) で操作する。A-C1,4,19,20 に関わる Kratos 側の前提だけを試し、BFF の封印・画面・permit は試さない。前提に反したら停止する。

|項目|前提・試し方・合格条件|
|---|---|
|X-P2'|login・registration・refresh の作成時の csrf cookie と本文 token をメモリに退避。別の HTTP 要求で送信、flow GET で sent_email、誤答後の正答で成功、使用済みへの再提出で確定失敗（4xx、session 発行なし）。csrf の変更有無も比較する。refresh のみ session も渡す。|
|X-A5|未登録 login 送信が確定失敗。コード登録直後および passkey 追加を中断した場合に admin identities の credentials_identifier で正規化アドレスから同一人1件を取得。該当なし照会・送信後に別の登録で先に成立させた場合、元の提出は確定失敗。|
|X-P4|settings で TOTP を設定、lookup を生成・確認後、TOTP を解除。lookup だけが第2段として残る。|
|X-P5|admin で credential 種別と lookup の使用前後の used_at、whoami で種別を読める。初回は whoami も設定済み credential の種別と仮定して停止したが、§6.1「whoamiにX-P1の観測に合う有効な認証の記録を、偽のKratos adminにcredentialの応答を足す」、§2.5「`authentication_methods`を読む」、§2.6「whoamiの項目は`driver/src/kratos.rs`に新しいtraitで足す」に照らすと whoami はセッションの認証手段。両者を分けて観測する。|
|X-P1|code→totp、code→lookup、code refresh で authenticated_at が進み、§2.5 で最新の連なりを判定可能（最新 completed_at が authenticated_at 以下で差1秒以内、code→第2段は900秒以内）。refresh 後の aal2、直前の第1段なしの aal2 refresh、過去の code の残り方、中断前後の whoami で古い認証を新たな充足と誤認しないか確認。|

## 再現

このディレクトリで `bash run.sh /path/to/Emumet`。Docker Compose と Emumet の E3 squash が必要。使い捨て internal network のみ。E3 から設定・schema・Jsonnet を一時展開し、HTTP courier と pre-persist の宛先だけプローブに置換（認証欄はプレースホルダのまま）。courier はメモリ受信、hook は許可。Kratos は --dev、DB は trust・tmpfs。終了時 down -v。出力は値を除いた要点のみ。

## 観測（2026-12-29 JST、時刻は UTC）

Kratos v1.3.1（digest は compose.yml）、PostgreSQL 16、Docker 29.10.1 / Compose 5.8.1。Emumet `43bb2e4` の設定を使用（flow 1h、code 10m、settings / whoami は aal1）。実行時は run.sh 相当を設定の準備と Docker 操作に分けた。最終 `flowc-p-aq15-1798477267` は終了 0。全試行で `down -v --remove-orphans`、最後に `flowc-p-aq15-` のコンテナ（停止含む）・volume・network の一覧がすべて空。以下は [observed.txt](observed.txt) の行番号。`session` は応答直下の同名フィールド有無、`methods` は method と completed_at。`csrf` は cookie 名の略記。

- **X-P2' 合格**（10–72）。登録・login・refresh の順。browser GET 200、初回 POST は **400 でも sent_email**（1040005 / 1010014）、同じ cookie で `GET …/flows?id=…` は 200 sent_email。誤答 POST は 400（4040003 / 4010008）。送信・誤答とも本文 token は作成時と異なるが cookie 再発行なし。元の組で正答 200、使用済みに同じ組で再提出は 400 passed_challenge（4010003 / 4010002）、session なし。cookie は Path=/、HttpOnly、SameSite=Lax、HTTP dev で Secure なし。csrf の Max-Age 31536000、session は成功時 86399。通常の登録・login 成功で csrf も再発行、refresh は session のみ。
- **X-A5 合格**（3–9、73–109）。未登録 login は 400 choose_method / 4000035。`GET /admin/identities?credentials_identifier=…` はコード登録した同一人について passkey 設定を開く前と提出せず中断後（C-63 相当）とも 200・1件・ID 一致。別の正規化アドレスで 0件を確認後、登録を二つ開始し、後発を先に完了（200・照会1件）。先発の正答は 400 passed_challenge / 4000007、session なし。
- **X-P4 合格**（110–131、157–195）。settings POST の TOTP 設定 200 success、lookup 生成 200 show_form、確認 200 success、TOTP 解除 200 success。admin で code と lookup_secret だけになり、新規 login で lookup による aal2 も成功。
- **X-P5 合格**（125–131、164–170、196–202、253–259）。`GET /admin/identities/{id}?include_credential=lookup_secret` は 200。`credentials` のキーで設定種別、`lookup_secret.config.recovery_codes` 12件のうち `used_at` がある件数は 0→1→3。`GET /sessions/whoami` は 200、同じ本人で `authentication_methods` の各 `method` を取得。**`identity.credentials` は存在しない**。TOTP を解除しても設定時の session の履歴には totp が残る。履歴から現在の設定を推定できない。
- **X-P1 合格**（132–156、171–252）。同一 session で code→totp（17:01:16.568878→16.577573）、code→lookup（17:01:17.572095→17.583896）はそれぞれ aal1→aal2、authenticated_at が進んだ。新たな第1段を挟まない `refresh=true&aal=aal2` の lookup も 200、17.598288 に進み、以前の code と lookup が残る。続く code refresh は送信時点で変化なし、提出成功で 18.576246 に進む。**aal2 のまま最新は code**。次の aal2 flow を開いて中断しても変化なし。新しい aal2 refresh で lookup に成功し 18.590681、履歴は code→lookup→lookup→code→lookup。いずれも最新の completed_at は authenticated_at 以下、差 1 秒以内。§2.5 の履歴を使う理由が確認できた。

実測した「第1段のない」は新しい第1段を伴わない aal2 refresh。履歴全体に第1段が一度もない合成 session や 900 秒超の境界、BFF の 409 判定はこの実測の対象外。Kratos 自体は直前の code refresh を強制しないので、§2.3 の送信前判定が必要。
