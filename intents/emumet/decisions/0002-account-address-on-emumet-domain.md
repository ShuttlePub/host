# 0002: アカウントの住所は Emumet ドメインとし、投稿は ShuttlePub へ転送する

- Status: Accepted (2026-07-22 interview で確認)、Amended 2026-08-24 (AP actor を Profile 単位に明確化)
- Deciders: operator

## Context

ShuttlePub 全体の分散思想では、タイムライン構築は本体サービス(ShuttlePub)が担う。
一方 ActivityPub の仕様上、投稿の配送先はアカウントの住所(inbox URL)に紐づく。
両立させる必要があった。

2026-08-24 に operator のプロダクト vision を確認: Emumet は Google Workspace のような
**サービス横断のアカウント管理基盤**であり、1アカウントが複数の Profile
(複数 SNS ペルソナ等)を持てる。AP 責務は最大限 ShuttlePub に寄せる。

## Decision

- アカウントの住所(acct / Actor URL / inbox)は Emumet のドメインで提供する
- Emumet は受信した投稿系アクティビティを、アカウントごとの連携先 ShuttlePub
  サーバーへ転送する(features/post-relay, features/shuttlepub-link)
- ユーザーは利用する本体サービスを変えても住所・フォロワー関係・署名鍵を維持できる
- **(Amended 2026-08-24) AP 上の actor は Account ではなく Profile 単位とする**
  - 1 Profile = 1 actor。acct / Actor URI / 署名鍵 / 連携リンク / フォロー関係は
    すべて Profile スコープで管理する
  - Account は Workspace 的な管理主体(ログイン・課金・Profile の作成削除)であり、
    AP actor ではない
  - 「維持できる」ものの確定範囲(operator 判断 2026-08-24):
    - 住所、フォロワー関係(**followers / following 両方向**)、署名鍵
    - **投稿コンテンツの可用性は保証しない**(発行元 ShuttlePub の寿命に従う。
      export による移行は将来機能)
  - **1 Profile につき active な content link は1つ**とする(複数同時リンクは
    投稿順序・Update/Delete 所有権・inbox 転送の競合を招く)

## Consequences

- Emumet が連合との境界(プロキシ的役割)になる
- ShuttlePub 本体は ActivityPub の配送・署名を意識せずタイムライン構築に集中できる
- 転送プロトコルは未決定(post-relay の open question)
- (Amended 2026-08-24) 現行実装の「account = actor」モデルは、Profile モデルへの
  移行対象となる(即時 rework ではなく、投稿系機能の実装時に合わせて段階移行)
- (Amended 2026-08-24) フォロワー関係を Profile 単位で Emumet が永続保持する必要が
  あるため、フォロワーグラフの権威は Emumet に置く(ap-federation 参照)

## Amended 2026-11-18: ホーム / 参加の link と信頼モード

shuttlepub domain の decisions/2026-11-18-service-concept-and-cross-service-p0.md
(D23・D26・D31) による追記。上の本文は当時の記録として残す。

- サービス群のコンセプトを「1 つのアカウントで、たくさんの小さなタイムライン
  (1 ShuttlePub = 1 コミュニティ) を渡り歩ける」と定めた。これに合わせ、
  「1 Profile につき active な content link は 1 つ」を次のように読み替える:
  - link を「ホームの link」と「参加の link」に分ける。参加の link は複数持てる。
    登録は本人が UI の認可確認画面で行う
  - link ごとに信頼モードを選ぶ: ① 署名のみ / ② ① + 受信の転送 /
    ③ ② + Profile のコレクション配布
  - ③ を持てるのは同時に 1 つで、それがホーム。上で 1 つに限った理由
    (投稿順序・Update/Delete 所有権・inbox 転送の競合) のうち、コレクションの配布元は
    ③ が 1 つであることで守る。投稿の Update/Delete 所有権は link ごとの名前空間で分かれる
  - ② は複数の link が持てる。ダイレクトなどをどの link へ転送するかは
    shuttlepub-link の設計で決める
- Consequences の「Emumet が連合との境界 (プロキシ的役割) になる」は、
  object / コレクションの GET の透過プロキシ (ADR 0003) と受信の転送を指すものとして読む。
  投稿の配送とリレーは ShuttlePub の責務 (shuttlepub D12-D14・D27)。
- 「転送プロトコルは未決定」は、専用 API (中身は AP の Activity そのまま) に決めた
  (shuttlepub D30、C2)。

## Links

- [features/post-relay](../features/post-relay/overview.md)
- [interview 2026-07-22](../interview/2026-07-22-initial-shaping.md)

## Amended 2026-11-22: link の許可を分ける

shuttlepub domain の decisions/2026-11-22-shared-inbox-and-link-permissions.md (D71) による追記。

- 上の 2026-11-18 追記の信頼モード ①②③ (段階) をやめ、署名・受け取り (外部の Activity の転送)・
  コレクション (outbox の参照先とダイレクトの転送先) を別々の許可にする。コレクションは Profile ごとに
  1 つの ShuttlePub だけが持てる。「ホームの link」「参加の link」という言い方はやめる。
- link を解除しても、ID の名前空間と透過プロキシは続ける (止めるのは署名と転送)。
- Emumet は Shared Inbox を公開し、Profile ごとの inbox も残す。
- (→ 2026-12-15 の訂正を参照: [D108](../../shuttlepub/decisions/2026-12-15-emumet-link-consent-flow.md)。上の「コレクション (outbox の参照先とダイレクトの転送先)」のうち、ダイレクトの転送先は
  コレクションではなく、非公開の設定がオンの link に改めた。ダイレクトがどこにも届かない構成がありうる。)
