# emumet-signing-api 契約

Emumet が Profile の署名者として、ShuttlePub に代わって配送先 POST に必要な HTTP ヘッダ (HTTP Signature を含む) を返す API の契約。
**この directory が正本**。ShuttlePub のモックと Emumet の実装は、同じ fixture を通る適合試験を持つ (Q3)。

## 規範と構成

| ファイル | 内容 |
|---|---|
| [spec.md](spec.md) | 契約の本文 (**英語。唯一の規範本文**)。この README や fixture は規範ではない。第二の規範訳は作らない (Q26-18) |
| [fixtures/](fixtures/README.md) | schema、ケース、署名ベクトル、公開鍵、試験用 JWT、検証 script。英語の README に形式と実行方法がある |
| README.md (このファイル) | 日本語の案内。目的、写しの扱い、決定 (Q/D) と本文・fixture の対応表だけを持つ |

ファイル名・directory 名・経路・本文には版を付けない。版付けと互換性維持は、運営者が host に本番公開の宣言を commit したときに始まる (P1-prerelease、Q4)。

## 写しの扱い (Q26-16)

- 正本は host。子 repo の issue は、適合試験に必要な `spec.md` と `fixtures/` を**同じ内容で、同じ階層に並べて**取り込む。写しの側だけを編集しない。変更は正本に入れてから反映する。
- 本番公開を宣言するまでは、版、snapshot manifest、写し元の commit や checksum を記録する手順を設けない (Q4 の保留を維持)。
- 取り込み単位だけで通常検証が完走する (`fixtures/tools/run.sh`)。host の外部資料は要らない。

## 検証

```sh
fixtures/tools/run.sh               # nix shell (nixpkgs 619c39f...) で一括実行。初回のみネットワークが要る
fixtures/tools/run.sh --mutations   # fixture を変えると検査が落ちることの確認
```

`spec.md` と `fixtures/` だけの一時 directory では単体モード、この directory (README と interview の記録がある host) では host 受け入れモードで動く。
host 受け入れモードでは、下の対応表と interview の回答 ID 43 個、Q26 の 18 項、全体 14 code・宛先別 4 code の突き合わせも行う。

この検証が確かめるのは契約と fixture の整合までで、署名サービスの実装、同意フロー E2E、ShuttlePub モックとの適合、負荷試験、本番前 QA の完了ではない (Q20、Q23。spec.md 10 章)。

## 未決の点

記録にまだ決定がない点は、`spec.md` 11 章 (Open items) に列挙してある。残っているのは O-05、O-06、O-07、O-09、O-11、O-12、O-13。fixture はそれらに固定の期待値を置かない。
O-01、O-02、O-03、O-04、O-08、O-10、O-14、O-15 は grill で決まり (Q27〜Q34)、11 章から外して本文と fixture に反映した。番号は再利用しない。

## 決定との対応表

出典は `intents/emumet/interviews/signing-api.json` (P0・P1・Q1〜Q34。訂正・追記を含む) と、決定の索引 D77〜D91 (`intents/shuttlepub/decisions/2026-11-29-emumet-signing-api.md`)、鍵の更新・失効の決定 (`intents/shuttlepub/decisions/2026-11-29-emumet-key-lifecycle.md`、D92〜、interview は `key-lifecycle.json`)。
`Q26-n` は Q26 の項番で、新しい interview ID ではない。章は spec.md の章番号。検証欄は `case:<fixture のケース ID>`、`doc` (本文のみ)、`later:` (後続の担当試験)、`excluded:` (対象外とその理由)。

| ID | 内容 | 章 | 検証 |
|---|---|---|---|
| P0-backcompat | 開発中は後方互換を考えない。旧 Account 署名経路を残さない | §1 | doc |
| P1-prerelease | 本番公開まで版なし・unstable なし。正本と fixture だけ残す | §1 | doc, case:no-version, case:copy-unit |
| Q1 | link を署名の根拠にする (origin 一致、link active、Profile と所有者の状態)、通常の署名はホーム link (trust_mode 3) に限る | §3 | case:state-active-create, case:state-unlinked-create, case:state-profile-suspended-create, case:state-non-home-link-create |
| Q2 | link 問い合わせ API | — | excluded:Q8 で取消。ShuttlePub は token の claim から link_id を知るので、問い合わせ API は作らない |
| Q3 | 契約の正本は host の contracts 配下。モックと実装は同じ fixture を通る | §1 | doc, case:copy-unit |
| Q4 | 本番公開の宣言と、その前提条件 6 つ | §1 | doc |
| Q5 | 公開後の互換規則 (壊す変更、壊さない変更、暫定の併存期間と廃止手順) | §1 | doc |
| Q6a | 呼び出し元の認証は Hydra OAuth の同意 (authorization code) と Bearer・TLS | §2 | doc, case:wire-endpoint-ok, case:wire-no-authorization |
| Q6b | Date 窓・重複拒否 (リプレイ対策) | — | excluded:Q6a の Bearer/TLS 採用で前提が消え質問ごと削除。結論 (呼出し要求に Date 窓も重複拒否も置かない) は spec.md 2.5 |
| Q7 | link 単位の JWT。署名時に JWKS で検証し、毎回 DB と照合 | §2, §3 | case:jwt-valid-string-aud, case:jwt-expired, case:jwt-bad-signature |
| Q8 | link_id は access token の claim から知る | §2 | case:jwt-valid-string-aud, case:consent-claims |
| Q9 | token の寿命・refresh・失効。停止・BAN は保留、Deactivated は復活しない | §2, §3 | doc, case:state-deactivated-create, case:state-owner-banned-create |
| Q10 | client の登録 (暫定は運営者、最終形は Stellar) | §2 | doc |
| Q11 | link は同意フローでのみ作る (旧作成 POST を廃止) | §2 | doc |
| Q12 | 署名方式は当面 Cavage rsa-sha256 だけ。方式を差し替えられる契約 | §4, §6 | case:scheme-omitted, case:signature-vectors |
| Q12b | 応答の形 (inbox、scheme、key_id、valid_until、headers) と要求の scheme | §4, §6 | case:scheme-unknown-one-inbox, case:bytes-vector-basic, case:dispatch-before-valid-until |
| Q13 | 許可する Activity の 7 type、共通検証、引用、marker | §5 | case:act-create-note, case:act-like, case:act-emoji-react, case:act-delete-tombstone, case:act-undo-embedded, case:act-type-follow, case:act-undo-embedded-undo |
| Q13b | body は JSON 文字列で運ぶ。内側 1 MiB。UTF-8 にできない入力は 400 | §4 | case:size-inner-exactly-limit, case:size-inner-limit-plus-one, case:body-bytes, case:wire-body-not-encodable |
| Q14 | inbox の文法と domain block (DNS は引かない) | §6 | case:inbox-default-port-omitted, case:inbox-domain-block-create, case:inbox-domain-block-delete-exempt |
| Q15 | RFC 9457 の problem、全体と宛先別の code、再試行の分類 | §7 | case:problem-invalid-token, case:problem-rate-limited, case:receiver-unknown-code-4xx, case:schedule-backoff-base |
| Q16 | バッチ (暫定上限 20)、SLO の測り方 | §4, §9 | case:batch-limit-20, case:batch-over-limit-21 |
| Q16b | 認可状態は projection と差分で読み、確定できなければ fail closed | §3 | case:auth-state-unknown |
| Q16c | 既存経路の置き換えは event-store-revision-integrity の担当 | §3 | doc, later:event-store-revision-integrity の共通読み手と既存 4 経路の回帰試験 |
| Q17 | 共有バケット (link と全体の 2 段) | §8 | case:charge-insufficient-link, case:charge-exact-fit, case:charge-insufficient-both-link-longer, case:charge-insufficient-both-global-longer |
| Q18 | 監査、署名した Activity の台帳、保管期間 | §8 | case:charge-mixed, case:ledger-repeat-request, case:fault-ledger-write-failure, case:cleanup-delete-all-problems-no-marker |
| Q19 | 鍵の選び方と K2 との境界 | §8 | case:key-active-non-main, case:key-retired-skipped, case:key-none-active, case:key-undecryptable |
| Q20 | 受け入れ項目の振り分け (fixture は完了条件、測定は負荷試験) | §10 | doc, case:inbox-punycode-port-query, case:signature-vectors, later:負荷試験・ShuttlePub モック適合・本番前 QA |
| Q20b | 暗号実装は aws-lc-rs (非 FIPS、1.18.1 以上) | §8 | doc, case:ephemeral-interoperability |
| Q20c | 共有バケットのロックの天井 (推定値) は先送り | §9 | doc |
| Q21 | unlink・停止・BAN 後も Delete と Undo だけは署名する | §3 | case:state-unlinked-delete, case:state-unlinked-undo, case:cleanup-delete-writes-marker, case:cleanup-undo-no-marker |
| Q22 | origin は link に保存して照合する。ドメイン移転 | §3 | case:origin-client-mismatch, case:origin-after-transfer-same-link-id, later:移転 API・well-known の形式 (未決) |
| Q23 | 署名 API は試験用 JWT で単体完了。通し試験は link-consent-flow | §10 | doc, case:consent-claims, later:link-consent-flow の E2E |
| Q24 | ディレクトリ名と構成 (README・spec.md・fixtures/) | §1 | doc, case:copy-unit |
| Q25 | Account の Deactivated 後も Delete と Undo を署名する | §3 | case:state-deactivated-delete, case:state-deactivated-undo |
| Q26-1 | 経路 `POST /internal/emumet/sign`、Bearer、要求に ID を入れない | §2 | case:wire-endpoint-ok |
| Q26-2 | 返すヘッダ (Content-Type、Date、Digest、Signature)。Host は返さない | §6 | case:signature-vectors, case:bytes-vector-basic |
| Q26-3 | 宛先別 problem の status と、HTTP 200 の中に入ること | §7 | case:batch-all-problems-still-200, case:key-none-active, case:problem-destination-inbox-invalid |
| Q26-4 | problem の type URI と本文のアンカー | §7 | case:problem-anchor-invalid-request, case:problem-anchor-signing-unavailable |
| Q26-5 | results の順序・長さ、完全一致の重複は 422 duplicate_inbox | §4, §6 | case:batch-mixed-order, case:batch-duplicate-exact, case:batch-different-query-kept |
| Q26-6 | 認可状態が確定できないときは 503 と Retry-After | §3 | case:auth-state-unknown, case:auth-state-inactive |
| Q26-7 | JWT の iss・aud・scp・ext の claim と、同意側の発行 | §2 | case:jwt-valid-array-aud, case:jwt-aud-wrong-path, case:jwt-scope-partial, case:consent-claims, case:jwt-ext-missing, case:jwt-scp-string, case:jwt-scp-mixed-types |
| Q26-8 | Activity の最小形 (引用、Like、EmojiReact、Delete、Undo) | §5 | case:act-create-quote-several, case:act-shape-emoji-empty-content, case:act-undo-embedded |
| Q26-9 | Delete と Undo の対象は名前空間内。外と actor 自体は 422 (解釈が割れる入力は O-05 で未決) | §3, §5 | case:cleanup-unlinked-delete-other-namespace, case:cleanup-no-ledger-history-needed, case:cleanup-delete-dot-segment-escape, case:cleanup-undo-embedded-dot-segment-escape |
| Q26-10 | local-id の文法 (入力表記で判定) | §5 | case:local-id-empty, case:local-id-percent-unreserved, case:local-id-all-allowed-characters |
| Q26-11 | inbox URL の細部 (末尾ドット、:443、空 path、query、punycode) | §6 | case:inbox-explicit-default-port, case:inbox-trailing-dot, case:inbox-punycode-port-query |
| Q26-12 | 外側 8,388,608 bytes (受信と展開後)、内側 1,048,576 bytes | §4 | case:size-outer-limit-plus-one, case:size-gzip-expanded-limit-plus-one, case:size-gzip-received-limit-plus-one |
| Q26-13 | バケットと台帳の計数、Retry-After の丸め | §8 | case:charge-mixed, case:charge-all-failed, case:charge-insufficient-global-rounds-up, case:charge-insufficient-both-global-longer |
| Q26-14 | origin の照合は保存した client_id と JWT の client_id | §3 | case:origin-client-mismatch, case:origin-info-corrupt, case:origin-http-origin-ignored |
| Q26-15 | 試験鍵 (秘密鍵を置かない。固定ベクトルと一時鍵の 2 本立て) | §6, §8 | case:signature-vectors, case:ephemeral-interoperability, case:fixed-public-only |
| Q26-16 | 子 repo への写し | §1 | case:copy-unit |
| Q26-17 | valid_until は Date + 60 秒 (確定) | §6 | case:dispatch-before-valid-until, case:dispatch-at-valid-until, case:dispatch-after-valid-until |
| Q26-18 | spec.md は英語のみが規範。README は日本語の案内 | §1 | case:normative-language |
| Q27 | body bytes が JSON として読めない、または JSON でもオブジェクトでないときは 400 `invalid_request`。422 `activity_invalid` は読めた Activity が §5 に反する場合だけ (旧 O-01) | §4, §7 | case:wire-body-not-json, case:wire-body-not-object, case:wire-body-empty-text, case:wire-body-truncated-json, case:wire-body-trailing-garbage, case:wire-body-json-null, case:wire-body-json-string, case:wire-body-json-number, case:wire-body-json-boolean, case:wire-body-empty-object |
| Q28 | UTF-8 にできない body (対になっていないサロゲートの escape) も 400 `invalid_request`。新しい code は作らず、置換文字も使わない (旧 O-08) | §4, §7 | case:wire-body-not-encodable, case:wire-body-not-encodable-low-surrogate, case:wire-body-not-encodable-reversed-pair |
| Q29 | `valid_until` は Emumet が常に `Z` で書く。受け手は `Z` と `+00:00` を時刻として読む。試験では Emumet の出力を文字列の完全一致で確かめる (旧 O-02) | §6 | case:dispatch-valid-until-spellings, case:dispatch-valid-until-z-minute-carry, case:dispatch-valid-until-z-year-carry, case:signature-vectors |
| Q30 | Delete と Undo で、認可状態が確定したうえで link の行がない場合は 403 `link_inactive`。署名しない (旧 O-03) | §3, §7 | case:state-link-missing-create, case:state-link-missing-delete, case:state-link-missing-undo |
| Q31 | 要求単位の検査後に台帳または Delete marker の書き込みが失敗して 503 になっても、消費したバケットは返さない (旧 O-04) | §8 | case:fault-ledger-write-failure, case:fault-ledger-write-failure-three-destinations, case:fault-marker-write-failure, case:fault-marker-write-failure-two-destinations |
| Q32 | 引用 property (`quote`、`quoteUrl`、`quoteUri`、`_misskey_quote`) は Note に置き、絶対 HTTPS URL の検査は Note 上だけ。Activity 上の同名 property は検査せず通す (旧 O-10) | §5 | case:act-create-quote-quote, case:act-create-quote-several, case:act-update-quote-note, case:act-quote-on-activity-not-inspected, case:act-quote-on-activity-not-string, case:act-quote-on-like-not-inspected, case:act-shape-quote-http, case:act-shape-quote-update-http, case:act-shape-quote-misskey-relative, case:act-shape-quote-quoteurl-not-string, case:act-shape-quote-on-note-with-valid-on-activity |
| Q33 | ホームでない link (`trust_mode` が 3 以外) での通常の投稿は 403 `link_inactive`。新しい code は作らない (旧 O-14) | §3, §7 | case:state-non-home-link-create, case:state-non-home-link-update, case:state-non-home-link-like, case:state-non-home-link-emojireact, case:state-non-home-link-announce |
| Q34 | ホームでない link でも Delete と Undo は署名する。判断は Q21 の条件と §5.4 の名前空間だけ (旧 O-15) | §3, §5 | case:state-non-home-link-delete, case:state-non-home-link-undo, case:state-non-home-link-unlinked-delete, case:state-non-home-link-unlinked-undo, case:state-non-home-link-delete-other-namespace |
