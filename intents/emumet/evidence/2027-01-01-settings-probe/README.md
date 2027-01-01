# フロー C 単位 S — S0a（2027-01-01）

E6a-1 版 4 §4、確定制約 S1-C7。実測は [observed.txt](observed.txt)。
製品・CI の変更なし。S0-1P、S0-1J、S0-5 は合格。§4 の停止条件には該当しない。
他の 3 項目は観測のみ。S-L5・S-L8 や後続実装の承認を代替しない。

## 手順

段 P（`../2026-12-29-auth-probe/`）の compose、起動・後始末、Python の
メール受信・ブラウザー flow を転用。Bash、Git、Node.js、Docker Compose と
Emumet `3f202a0bdf207498b911f764232dbac6e9eb3850` の Git オブジェクトが必要。
このディレクトリで次の 1 コマンドを実行する。

```sh
bash ./run.sh /absolute/path/to/Emumet
```

- `-p flowc-s0-<epoch>-<pid> -f <絶対パス>`、internal network のみ、port 公開なし。
  Kratos v1.3.1 の digest は段 P と同じ（compose.yml）。Postgres は tmpfs、
  設定は専用 named volume。`prepare.mjs` は Git から取得した製品設定に
  受け手の宛先・使い捨て Bearer・settings hook を適用する。出力に一時秘密を含むので
  単独実行せず、run.sh 内から初期化コンテナの標準入力にだけ渡す。
- DB と courier は共通、サービスごとに別 identity をコード登録。
  `kratos` は製品案の `settings-hook-passkey.jsonnet` と `parse:true`、privileged 15m。
  `observe` は前後の比較用 `observe.jsonnet` と `parse:true` → `parse:false`（両方 ignore:false）。
  `short` のみ privileged を 1m に短縮。いずれも required_aal は aal1。
- 毎回新しい settings flow を使う。D15 と同方式のソフトウェア認証器
  （ES256 公開鍵、none attestation、UP・UV あり）で追加し、削除は node の値をそのまま提出。
  受け手は単一の Authorization を照合し、受信中に whoami と admin API を照会する。
  Cookie・Bearer・認証コード・生の応答は出力しない。記録した ID は使い捨て認証器の
  credential ID のみ。message id は本文・ui・node の messages から集計した。
- stdout が観測値、stderr が Docker の進捗と後始末。EXIT で `down -v` し、
  project ラベルのコンテナ、volume、network が 0 件であることを確認。
  今回は `flowc-s0-1798793417-61528`、終了コード 0、全種残存なし。

## 判定

**S0-1P 合格**。全 8 提出で保存前 hook に各 1 回到達。受信中の credential 数は
毎回提出前と同じ。拒否時は数だけでなく admin の `id` と `added_at` も不変。

| hook 応答 | Kratos status / message id（追加・削除共通） | 追加 前→後 | 削除 前→後 |
|---|---|---|---|
| 403 reauth（4000101） | 400 / 4000101 | 0→0 | 1→1 |
| 401 本文なし | 400 / なし | 0→0 | 1→1 |
| 404 本文なし | 400 / なし | 0→0 | 1→1 |
| 204 | 200 / 1050001 | 0→1 | 1→0 |

**S0-1J 合格**。8/8 で本文は `identity_id`, `method`（passkey）, `session_cookie` のみ。
その cookie だけで whoami 200。identity は本文・登録結果と一致し、session ID も登録結果と一致。

**S0-5 合格**。`include_credential=passkey` の `config.credentials[].id` は
標準 Base64 `+/8y3dOxbi9kLCugAm3Xkw==`。デコードした 16 バイトを padding なしの
base64url にすると `-_8y3dOxbi9kLCugAm3Xkw` で `rawId` と一致。
reader ではこの変換が必要。`added_at` は `2027-01-01T08:50:23Z`（RFC 3339）。

## 観測

- **S0-4P**：`passkey_register_trigger`, `passkey_settings_register`, `passkey_create_data`。
  登録済みならさらに `passkey_remove` が並び、値 `fbff32ddd3b16e2f642c2ba0026dd793`
  は同じ ID の小文字 16 進。
- **S0-3**：1m の設定で、期限内に作った flow で `authenticated_at` から
  63.000079 秒後に追加を提出。Kratos 403、`error.id=session_refresh_required`、
  message id なし、hook 0 回、0→0。
- **S0-9**：追加で前後とも `identity_id`, `method`, `session_cookie`, `flow_id`,
  `session_id`, `request_cookies_present` を観測用に投影。`ctx.flow.id` は提出先と一致。
  `ctx.session.id` は取得できず（投影は null）。`request_cookies` は存在し、cookie から
  whoami 200、同一 identity・session。保存後 hook 204 では 0→1、Kratos 200 / 1050001。
  次の追加で保存後 hook が 500 を返すと、同じ flow で計 3 回届き、毎回 admin は既に 2 件。
  **Kratos 400 / message id なしでも 1→2 と保存済み**。保存前拒否とは異なる。
  この観測は第 2 部の材料であり、本段の製品案には保存後 hook はない。

未確認：保存後 hook と privileged 切れの削除、任意の S0b（TOTP 等）、
実製品の許可判定・BFF・CI。実測は S0a のみであり、計画は変更していない。
