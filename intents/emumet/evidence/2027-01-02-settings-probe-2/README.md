# フロー C 単位 S — S0b（2027-01-02）

単位 S 第 2 部の計画（版 5）§4、確定制約 S2-C12。E6a-2b の着手前の実証。
実測は [observed.txt](observed.txt)。製品・CI の変更なし。
実行の許可はユーザー回答 `question-67cc26705f0face59897afea479f629e-1`「許可する（推奨）」。

**S0-1T、S0-6、S0-10 は合格。** S0-2 と S0-4T は記録だけ。§4 の「不合格のとき」に当たる項目はない。

使った identity・TOTP の secret・リカバリーコード・session cookie はすべて使い捨てで、
compose を消した時点で無効。ユーザーの指示により伏せずに載せている。

## 手順

S0a（`../2027-01-01-settings-probe/`）の環境と後始末を使う。Bash、Git、Node.js、Docker Compose と
Emumet `7dd4bea5a016e4c1e6b94b62349e7c09eaccad13` の Git オブジェクトが必要
（`ory/kratos` は `1fb0a2e` と同じ）。このディレクトリで次の 1 コマンドを実行する。

```sh
bash ./run.sh /absolute/path/to/Emumet
```

- `-p flowc-s0b-<epoch>-<pid> -f <絶対パス>`、internal network のみ、port 公開なし。
  Kratos v1.3.1 の digest は S0a と同じ（compose.yml）。Postgres は tmpfs、設定は専用 named volume。
- `prepare.mjs` は Git の製品設定に、受け手の宛先と計画 §3.5 の製品案を適用する。
  `settings.after.totp` に保存前（`/auth-settings/hook`、`parse: true`）と
  保存後（`/auth-settings/hook/persisted`、`parse: false`）、`settings.after.lookup_secret` に保存前だけ
  （いずれも `ignore: false`）。jsonnet の本文は `{method, identity_id, session_cookie, flow_id}`。
  製品の passkey の hook は変えていない（この段では使わない）。
  settings は製品のまま（required_aal aal1、privileged 15m）。
- identity はコードで登録した後、改めてコードでログインする（資格情報は `code` だけ）。
  S0-1T・S0-2 で 1 つ、S0-6・S0-4T・S0-10 で 1 つ。
- TOTP のコードはコンテナの中の probe が計算する（D145・改訂 1）。
- 受け手の応答は、403＋`reauth`（4000101）、403＋`other`（4000199）、401、404、204。
  受信中に cookie で whoami を呼び、admin API の totp・lookup_secret を読む。
- stdout が観測値。EXIT で `down -v` し、project ラベルのコンテナ、volume、network が
  0 件であることを確認する。今回は `flowc-s0b-1798867351-4086470`、終了コード 0、全種残存なし。

## 判定

### S0-1T 合格

TOTP の link、TOTP の unlink、lookup の確定の 15 提出すべてで、対象の method の保存前 hook に 1 回到達した。
拒否の 4 通りでは、admin API の資格情報（config と日時を含む）が前後で同じ。

| hook 応答 | Kratos status / message id | link | unlink | 確定 |
|---|---|---|---|---|
| 403 reauth | 400 / 4000101 | なし→なし | totp→totp | なし→なし |
| 403 other | 400 / 4000199 | なし→なし | totp→totp | なし→なし |
| 401 本文なし | 400 / なし | なし→なし | totp→totp | なし→なし |
| 404 本文なし | 400 / なし | なし→なし | totp→totp | なし→なし |
| 204 | 200 / 1050001 | なし→totp | totp→なし | なし→12 個（未使用、表示と同じ集合） |

204 の link と unlink では、保存前の後に保存後 hook が 1 回ずつ来た。

### S0-6 合格

| 項目 | 観測 |
|---|---|
| (1) 本文の一致 | 保存前と保存後の本文は 4 項目だけで、identity・`flow_id`・method（totp）が提出先と一致 |
| (2) cookie | 2 つの本文の cookie は同じで、どちらの whoami も 200、ログインした identity・session |
| (3) 保存後の時点 | 保存後 hook の受信中の admin API に totp がある（保存前の受信中はない） |
| (4) 誤り・拒否 | コードの誤りは hook が 1 回も呼ばれない。保存前の拒否（S0-6 の reauth と、S0-1T の link の 4 通り）では保存後 hook が来ず、totp もない |
| (5) lookup | regenerate は hook 0 回。確定は保存前 hook だけ（製品案は lookup_secret に保存後 hook を設定しない） |

### S0-10 合格

lookup→totp の順に `DELETE /admin/identities/{id}/credentials/{type}` を呼んだ。

| 対象 | status | 本文 |
|---|---|---|
| ある（lookup_secret・totp） | 204 | 空。その後の admin API にその種類がない（`code` は残る） |
| ない | 404 | `message`: `The requested resource could not be found`、`reason`: `You tried to remove a <type> but this user have no <type> set up.` |
| 存在しない identity | 404 | `message`: `Unable to locate the resource`、`reason` なし |

- **「ない」と存在しない identity は、status では区別できず、本文で区別できる**（`message` が違い、`reason` の有無が違う）。
- TOTP の `created_at` はある（`2027-01-02T05:22:38.774203Z`。RFC 3339、link の時刻と一致）。
  `include_credential` を付けない GET でも返る。`include_credential=totp` を付けると、
  `config.totp_url` に secret が入って返る。

## 記録

### S0-2 `lookup_secret_disable`

- node は lookup が登録済みのときに `lookup_secret_reveal` と並んで出る。
- **disable でも保存前 hook が呼ばれる**（method は `lookup_secret`。本文の項目は確定と同じで、本文だけでは区別できない）。
  受信中の admin API には、削除前の lookup がある。
- 403 reauth → 400 / 4000101 で、lookup は残る。204 → 200 / 1050001 で、lookup がなくなる。

### S0-4T node と誤りの応答

| 状態 | totp の node | lookup_secret の node |
|---|---|---|
| 未登録 | `totp_qr`（img、`id`）、`totp_secret_key`（text、`id`。値は `attributes.text.context.secret`）、`totp_code`、`method`=totp | `lookup_secret_regenerate` |
| regenerate の直後 | — | `lookup_secret_codes`（`attributes.text.context.secrets[].context.secret`）、`lookup_secret_confirm` |
| 登録済み | `totp_unlink` | `lookup_secret_reveal`、`lookup_secret_disable`（**`lookup_secret_regenerate` はない**） |

コードの誤り: HTTP 400、`state: show_form`、`totp_code` の node の messages に 4000008
（`ui.messages` はなし）。同じ flow・同じ secret のままで、保存前 hook は呼ばれない。

## 未確認

- 登録済みの状態で `lookup_secret_regenerate` を送れるか（node は出ていない）。S0b の項目外なので試していない。
  計画の作り直し（C-76、SS-6b (3)、ST-5r）はこれを前提にする。
- lookup が登録済みのときの確定（世代の入れ替え）、実製品の許可判定・BFF・CI。
- `observed.txt` の実行は 1 回。反復はしていない。
