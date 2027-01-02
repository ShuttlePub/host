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

## 追加: 登録済みの状態からの再発行

計画の作り直し（C-76、SS-6b (3)、ST-5r）の前提を確かめた。同じ許可・同じ compose で、次を実行する。
実測は [observed-reissue.txt](observed-reissue.txt)（各提出の後の whoami を含む）。
この出力は 2 回目の `flowc-s0b-1798868236-51238` のもの。1 回目の `flowc-s0b-1798867960-4185321` は
`authenticated_at` を記録していなかった（ほかの観測は同じ）。どちらも終了コード 0、全種残存なし。

```sh
bash ./run.sh /absolute/path/to/Emumet reissue
```

`probe.py` には `observed.txt` の実行後にこの節を足した（引数なしで動く内容は、ログインの関数を分け、
whoami の失敗を止めずに表示するようにした以外は同じ）。
identity は 1 つで、TOTP は付けずリカバリーコードだけを登録する。受け手の応答はすべて 204。

| 項目 | 観測 |
|---|---|
| (a) 登録済みの新しい flow | node は `lookup_secret_reveal` と `lookup_secret_disable` だけ。reveal を送ると 200、hook なし、`lookup_secret_codes`（現在の 12 個）・`lookup_secret_disable`・**`lookup_secret_regenerate`** が出る。同じ flow で regenerate → confirm が成功する |
| (b) reveal せず、node がないまま regenerate | 200、hook なし、新しい 12 個と `lookup_secret_confirm` が出る。確定前の admin API は旧世代のまま。confirm で保存前 hook が 1 回（method `lookup_secret`）、200 / 1050001。admin API は表示した新しい 12 個と同じ集合になり、旧コードは残らない |
| (c) 別の session | コードで入り直した aal1 の session でも、リカバリーコードで 2 段目を通した aal2 の session でも、新しい flow の node は reveal と disable だけ |
| (d) disable の後 | disable で保存前 hook が 1 回（method `lookup_secret`）、lookup がなくなる。disable の応答の flow にも、その後の新しい flow にも regenerate の node が出て、regenerate → confirm が成功する |

- regenerate の node の有無は、session や AAL ではなく、lookup が登録済みか（と、その flow で reveal したか）で変わる。
- 手順として成り立つのは 3 つ。
  1. regenerate → confirm（node がなくても受け付けられる）。
  2. reveal → regenerate → confirm。
  3. disable → 新しい flow → regenerate → confirm。
- 計画 §3.6 の BFF の許可リスト（reveal と disable は送らない）に収まるのは 1 だけ。
  1 は node にない提出を Kratos v1.3.1 が受け付ける動きに依る。版を上げるときは SS-6b (3) の形で見直す必要がある。

### 確定による session の変化

| 提出 | `authenticator_assurance_level` | `authentication_methods` | `authenticated_at` |
|---|---|---|---|
| `lookup_secret_confirm` | aal1 → aal2（2 回目以降は aal2 のまま） | 末尾に `lookup_secret`（aal2、`completed_at` = 確定の時刻）が毎回 1 件足される | 変わらない |
| regenerate、reveal | 変わらない | 変わらない | 変わらない |
| disable | aal2 のまま | 変わらない（足した記録も残る） | 変わらない |
| （比較）2 段目の login flow（`?aal=aal2`、(c)） | aal1 → aal2 | `lookup_secret` が 1 件足される | 2 段目の時刻に進む |

- 確定で足された記録の `completed_at` は `authenticated_at` より後になる。Emumet の評価は
  `authenticated_at` より後の記録を除く（`application/src/service/auth_assurance.rs` の `chain_of`）ので、
  コードを読む限り、確定の直後の判定は変わらない（実製品では確かめていない）。

## 追加: 確定で aal2 になった session の 2 段目

計画 SS-6b (2)・(5)（作成した session で 2 段目の本人確認）の前提を確かめた。同じ許可・同じ compose。
実測は [observed-second-step.txt](observed-second-step.txt)。`flowc-s0b-1798868439-90686`、終了コード 0、全種残存なし。

```sh
bash ./run.sh /absolute/path/to/Emumet second-step
```

`probe.py` には上の 2 つの実行の後にこの節を足した。identity は 1 つ。コードでログインし、
リカバリーコードを regenerate → confirm（受け手は 204）して session を aal2 にしてから、順に呼ぶ。

| 手順 | 観測 | `authenticated_at` / AAL / `authentication_methods` |
|---|---|---|
| 確定の直後 | — | ログインの時刻のまま / aal2 / code、lookup_secret |
| (1) refresh なしの `?aal=aal2` | **400 `session_already_available`**（reason: `Did you forget to set ?refresh=true?`） | 変わらない |
| (2) コードの `refresh=true` | 200（同じ session） | 進む / aal2 のまま / 末尾に code（aal1）が足される |
| (2) その後の `?aal=aal2` | **400 `session_already_available`**（(1) と同じ本文）。flow ができないので、コードは提出していない | — |

**SS-6b (2) の「作成した session で `?aal=aal2`」は、コードの refresh を挟んでも通らない。**

### 成り立つ手順

`?aal=aal2` を `?refresh=true&aal=aal2` に替える。今回は実行していないが、単位 A の実証
（[2026-12-29-auth-probe](../2026-12-29-auth-probe/README.md) の X-P1、同じ Kratos v1.3.1）で、
aal2 の session からの `refresh=true&aal=aal2` とリカバリーコードが 200 になり、`authenticated_at` が進んだ
（コードの refresh を挟む場合も挟まない場合も通った）。その session は login の 2 段目で aal2 になったもので、
lookup の確定で aal2 になった session では実行していない。

- (2): 作成した session で、`?refresh=true&aal=aal2` にリカバリーコードを 1 個提出する。
  コードの refresh は要らない（最初のコードのログインから 900 秒以内なら、
  `auth_assurance.rs` の `chain_of` はコード＋2 段目と読む。コードを読んだ結果で、実製品では未確認）。
- (5): (4) の session は、確定が拒否された session。拒否の後の AAL は観測していない。
  aal1 の session への `refresh=true&aal=aal2` も観測していない。
  観測済みの経路に寄せるなら、コードで入り直して（新しい aal1 の session）から `?aal=aal2` を使う
  （上の (c) と同じ。(2) もこの形にできる）。

## 未確認

- 確定で aal2 になった session での `refresh=true&aal=aal2`。
- 確定が拒否された後の session の AAL と `authentication_methods`。
- TOTP の link でも session が同じように変わるか。
- 確定の後の Emumet の判定（V・入場）。
- 再発行で保存前 hook が拒否した場合（確定の拒否は S0-1T の初回の作成で確かめた）。
- 使用済みのコードがあるときの reveal の応答、TOTP もある identity での再発行。
- 実製品の許可判定・BFF・CI。
- 実行はそれぞれ 1 回。反復はしていない。
