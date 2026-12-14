# signing-api Implementation Packet

`Q…` は host の `intents/emumet/interviews/signing-api.json`、`spec N` は契約 `intents/shuttlepub/contracts/emumet-signing-api/spec.md` の章。追記・訂正を含む JSON と `spec.md` が正本で、D 番号の文書は索引。食い違いは JSON (契約の文言は `spec.md`) が正。記録にない決定は足さず、足す場合は「推奨 (記録にない)」と明記する。

## Goal

ShuttlePub が Profile として配送するための署名 API `POST /internal/emumet/sign` を実装する。本文 (Activity) と宛先 inbox の一覧を受け、宛先ごとに送信用ヘッダ (`Date`・`Digest`・`Content-Type`・`Signature`) を返す。Emumet は宛先に接続しない。範囲: JWT の検証と毎回の DB 照合による認可、Activity と inbox の検査、Cavage rsa-sha256 の署名、RFC 9457 のエラー、共有バケット、署名した Activity の台帳、deletion marker、監査、旧 Account 署名の 410 ルートの削除、契約 (host 正本) の写しと適合試験、負荷試験での暫定値の確定、運用文書。

## Why

- ShuttlePub は Profile の秘密鍵を持たず、配送のたびに Emumet へ署名を頼む (ADR 0003、D74)。基準版の Emumet にその API はない。
- 契約の正本は完成している (基準 host commit `f3df42f`)。旧 O-01〜O-15 は Q27〜Q46 で決定済みで、`spec.md` 11 章に open item はない。契約本文と fixtures の決定済みの期待値に従い、食い違いがあれば親に戻す。
- 着手は `event-store-revision-integrity` (Emumet #131) と `key-lifecycle-k2` の merge 後 (D89、Q19)。前者が認可状態の共通の読み手を、後者が鍵モデル・署名経路・`PreparedSigner`・署名不可の契約を作る。この単位は使うだけで再実装しない。`dependencies` に 2 件を列挙し、公開もその 2 件が main に入ってから。
- `link-consent-flow` とは依存関係がなく並行 (Q23)。この単位はテスト用 JWT で単体完了とし、本物の同意から署名までの通し試験は `link-consent-flow` の完了条件。

## Scope

1. **着手条件と計測の証跡 (SA-01)**: 実装開始時の main の SHA、先行単位の成果 (K2 の鍵選択を認可の DB 照合と同じ接続で呼べること) の確認、Q20 の計測の合意 (3 回) のうち実施済みのマイクロベンチと revision 整合性単位の p99 比較の証跡の引用。
2. **契約の写しと適合試験 (SA-02)**: `spec.md` と `fixtures/` を `docs/contracts/emumet-signing-api/` に同じ内容で並べて取り込み (manifest なし)、Emumet の実装が fixtures の cases を実際に通ること。
3. **認証 (SA-03)**: 署名専用の JWT 検証 (`iss`・`aud`・`scp`・`ext.link_id`・`ext.profile_actor`)。既存の本人用の認証層とは別。
4. **認可 (SA-04)**: link 行の毎回の照合、保存済み `client_id` との一致、`ext.grant_id` と保存済み `grant_id` の照合、署名の許可 (`permissions.sign`)、状態の表、Delete・Undo の例外、共通の読み手による fail closed、署名 API 側の性質テスト (projection と差分の判定が全件再構成の判定と一致する。Q16b・Q20 項目 12)。
5. **要求・Activity・inbox (SA-05)**、**署名と応答 (SA-06)**、**problem と再試行の分類 (SA-07)**。
6. **共有バケット (SA-08)**、**台帳・marker・監査 (SA-09)**、**鍵の契約 (SA-10)**。
7. **旧経路の削除と記述の訂正 (SA-11)**、**負荷試験 (計測の合意の 3 回目) と暫定値の確定 (SA-12)**、**運用文書 (SA-13)**。

担当境界 (interview 記録の外の割当。lane の質問 question-9dcd58f9048177e3bf29b162ea6ce626-0〜3 への回答で、後続で記録化予定): `profile_links` への `client_id` 列の追加と保存は `link-consent-flow` で、この単位は読むだけ。契約の写しの置き場は `docs/contracts/emumet-signing-api/`。モック側の適合試験は ShuttlePub repo の別単位。ドメイン移転・運営者の一括移行は含めない。

## Out of scope

- 同意フローによる link の作成と JWT の発行 (`link-consent-flow`)、旧 link 作成 API の削除、`POST_RELAY_ALLOWED_ORIGINS` の用途の変更。
- object プロキシ (`object-proxy`。この単位は marker を書くだけ)、Emumet の API 全体の RFC 9457 化 (`api-error-problem-json`)。
- ドメイン移転・運営者の一括移行 (`link-origin-migration` (仮) などの別単位の候補。中身は決めない)、承認付き引用 (FEP-044f、`quote-authorization` (仮))、新しい署名方式の追加、Misskey・Sharkey・Akkoma の受信対応の確認 (本番公開前の QA)。
- ShuttlePub 側のモックと呼び出しの実装、モック側の適合試験。
- host 状態 (packet・intent・ADR・契約正本・queue) の編集。

## Verification

- DB を使う試験は `DATABASE_URL` を設定し、passed 件数・failed 0・ignored 0 を示す。application・server の DB 試験は専用 job (skip 0 件を検査) で CI に載せる。
- 契約の写しは `diff -r` で host の基準 commit と同一を示し、写しの単体で `fixtures/tools/run.sh` (`--mutations` も) が失敗 0。適合試験は check 単位で、対象にした check と対象外にした check (送り手側の規則) を case の ID と件数で別々に列挙する (problem-body は trigger_case を実装に通し、title/detail の文言と sender.action は要求しない)。
- 署名ベクトルの導出一致、一時鍵での OpenSSL と aws-lc-rs の相互検証。認可の表の全行と署名 API 側の性質テスト。負荷試験の条件と値。
- 同意フローの通し試験・ShuttlePub モックの適合・連合 E2E・本番公開前の QA は範囲外で、合格に数えない。
- `cargo fmt --check`、`cargo clippy`、`cargo test`、`git diff --check`。

## 未確認・未決 (UNRESOLVED)

- 契約 11 章 O-01〜O-15: 決定済み (Q27〜Q46。spec 11 章は open item なし)。契約本文と fixtures の決定済みの期待値に従い、食い違う点が見つかったら親に戻す。
- 開いている通報が参照する台帳の行を保持する例外の参照の表現 (Q18): 記録にない。決まるまで期限切れの削除を有効にしない (推奨・記録にない)。
- 計測の割当 (Q20 末尾の合意: ① 実施済みのマイクロベンチ、② revision 整合性単位の p99 比較、③ 署名 API の負荷試験) に合意にない追加の再測定を足す場合は推奨 (記録にない)。fixture の状態を実装に写す方法 ((a) 実 DB への INSERT の試験と (b) 固定 fixture を通す試験用の状態注入) は推奨 (記録にない)。新経路を `openapi.json` に載せるか、JWKS の初回取得が失敗するときの応答 (Q9 の確認 2)、拒否の事象行の link ごとの上限と行の大きさ・集計の書き込み間隔 (Q18)、domain block を inbox の host で判定する近似 (Q14)、`profile_links` の列が先に `main` に無い場合の試験の用意の仕方。
- SLO に届かない場合の逃げ道 (バッチの上限を下げる、台帳の書き込みを 1 要求 1 文にまとめる。台帳の非同期化は不可) は、そのときユーザーに確認する (Q20)。

## Knowledge Maintenance (G461)

- Intent placement: 署名 API の intent node が未整備 (`new_intent_needed: true`: closeout 後に親が node の新設か既存 node (shuttlepub-link、post-relay) への統合かを判断する)。ADR 0003 は参照先・書き戻し先の候補。
- ADR candidate: ADR 0003 と署名 API の実装結果 (台帳、marker、署名経路、`PreparedSigner` の利用) の整合の追記 (親が closeout 時に)。決定は D77〜D91 に記録済み。
- Diagram candidate: なし。
- Docs update: 署名 API の運用文書の新設、契約の写しの取り込み、`docs/contracts/README.md` の説明の調整。
- Closeout learning: `write_back_required: true`。確定した暫定値、SLO の達成状況、旧 O-01〜O-15 (決定済み) の実装での確認結果、実装時の確認結果を、決定索引・backlog・契約正本の 11 章・ADR 0003 へ。
- Guide reachability (G645): `no_role_facing_surface: true`。運営者用コマンドは Emumet の運用文書で引き渡す。
