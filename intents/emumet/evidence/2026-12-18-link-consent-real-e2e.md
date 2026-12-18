# 2026-12-18 link-consent-real-e2e (U3) の実測

出どころ: shuttlepub-frontends PR #63 (issue #62、squash `35c356dce1b088667f117cf7963824fc0d4e88b7`)、CI run [50352546191](https://github.com/ShuttlePub/shuttlepub-frontends/actions/runs/50352546191)。Hydra v2.3.0、Emumet `7467e9a`。実 E2E はローカルでは動かさず CI で実行した。challenge・token 等の秘密値は記録しない。

## 観測した事実

- **同じ challenge の再 GET**: 処理前の challenge を Emumet 経由で続けて取得し、どちらも 200。Profile 作成 (`/accounts/new`) と SPA ログインを挟み、同じタブで同じ consent URL に戻った後も GET は 200。作成した Profile が一覧に現れ、同意が成功し token の対を得た。cookie の値自体は記録していない。
- **受付 TTL**: `TTL_LOGIN_CONSENT_REQUEST=20s` の phase 2 で、最後の GET 200 は開始から 19.167 秒、最初の 401 は 20.170 秒。短縮設定の実効値を確認した。phase 1 の 5 分設定での長い待ちは測っていない。
- **確定前の期限切れ**: TTL 後の POST は 410 `consent_expired`。画面には「期限切れです」の案内、登録 origin への戻りリンクとホームが出た。未知 challenge の GET は 404 の後 410 となり、戻り先は出ずホームだけだった。
- **確定後の受付期限切れ**: 確定 (`committed`) 後、accept が届かず TTL を越えて再試行すると 410 `consent_restart_required`。接続元から同意をやり直す案内と origin へのリンクが出た。再試行の帯にはならず、link は active、監査は 1 件、attempt は `committed` のまま残った。
- **拒否**: 接続元の callback に `error=consent_denied` が届き、link は作られなかった。
- **E9**: `offline_access` なしは `invalid_scope`、署名用 audience なしは `invalid_request` として接続元へ戻った。BFF は 400 に Emumet が返した `redirect_to` がある場合だけ 302 する。
- **CI**: run 50352546191 は head `d4fa59adbbd43ed73ea281efe0701b6e4214d355` で success。phase 1 は 14 件、phase 2 は 3 件 pass、skip 0・flaky 0。artifact に HTML report、BFF/Emumet/Hydra の logs、`measurements.jsonl`、fault-proxy の記録がある。
- ローカルでの実行手順・必要な道具・期待値は PR #63 の「利用者の環境での実行手順 (RE-06)」に記録されている。実 E2E 自体は CI のみで、ローカル実行はしていない。

## 未達・限界

- 「別のアカウントでログイン」の切替導線は未達で、後続 unit に引き継ぐ。SPA セッションありでは同じ challenge・同じアカウントへ戻った。別 subject で元の challenge を使うと 403 `not_permitted` となり、別 subject の内容は出なかった。接続元から `prompt=login` で新しい challenge を始めた場合は、ログイン中 subject の Profile が出た。
- 同じブラウザで同じ client の二重認可をした先行フローは、最初の CI 実行で Hydra の CSRF 不一致により `request_forbidden` で失敗した。`selection_stale` は別ブラウザで確認し、この PR では CSRF 不一致を解消していない。
- 5 分 TTL の境界、ブラウザ cookie の値・内部状態、CI 外の環境での再現は未測定。

この結果に基づく D102〜D111 の追記は [決定記録](../../shuttlepub/decisions/2026-12-15-emumet-link-consent-flow.md#実装からの追記-link-consent-real-e2e-shuttlepub-frontends-pr-63) を参照。
