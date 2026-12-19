# moderation — design decisions

> See [overview.md](overview.md) for goals and [../../decisions/](../../decisions/) for cross-domain ADRs.

## Decisions

### D1: InstanceRole 割当・剥奪の認可は Keto `administrate` permit (admins のみ) — 2026-08-21

- Context: moderation-role-assignment (issue #45 / PR #48)。Admin が任意アカウントへ
  InstanceRole (Admin/Moderator) を付与・剥奪する admin REST API
  (`PUT/DELETE /api/v1/admin/accounts/{account_id}/roles/{role}`) を新設した。
- Decision: 認可には Keto Instance namespace に新設した `administrate` permit を使う。
  `moderate` permit (admins + moderators 包含) とは分離し、admins のみに限定する。
  書き込みは既存 `PermissionWriter` (KetoClient) 経由で `Instance:singleton` の
  関係タプルを作成/削除する (冪等: 再付与 409 / 未付与剥奪 404 は Ok 吸収)。
- Rationale: ロール割当はモデレーション操作より強い権限であり、Moderator に
  開放すべきではない。permit 分離により Keto 側で宣言的に表現できる。

### D2: Admin ロックアウト防止は「自己剥奪拒否」で代替する — 2026-08-21

- Context: 最後の Admin が剥奪されるとインスタンス管理不能になる。
- Decision: last-admin カウントによる剥奪防止は実装せず、操作者自身の Admin
  ロール剥奪を use case 層で `KernelError::Rejected` として拒否する
  (自分の Moderator 剥奪は許可)。
- Rationale: カウント方式は Keto 側の関係タプル走査が必要で複雑。
  自己剥奪拒否で通常経路のロックアウトは防げる。複数 Admin 同士の相互剥奪で
  全滅する経路は残るが、運用上のリスクとして許容する (issue #45 Out Of Scope 明記)。

### D3: reactivate は status を非リセットとする — 2026-08-22

- Context: account-unban-reactivate (issue #49 / PR #50)。deactivated アカウントの
  復帰 (reactivate) で status をどう扱うか。
- Decision: reactivate は deactivated 前の status を維持し、リセットしない。
  Banned + deactivated のアカウントは reactivate で Banned に戻る。
  ban の解除は unban で行う。
- Rationale: deactivation (ユーザー自身の退会) と ban (モデレーション操作) は
  独立した状態遷移であり、復帰操作がモデレーション状態を暗黙に解除すべきではない。
### D4: AccountReport (通報) 横断設計 — 2026-08-23

- Context: moderation-account-report (backlog #10)。Ratcap admin-moderation と
  横断で grill 実施 (interview/2026-08-23-moderation-account-report-grill.md、
  CLI セッション interviews/moderation-account-report.json Q1-Q10)。
- Decision:
  - 通報対象はローカルアカウントのみ。リモート通報・AP Flag 連合は将来の
    ホストモデレーション feature で別途設計。
  - 状態モデルは open / resolved / dismissed の3状態 + close_reason 必須。
    通報は作成後 immutable (docs 案の account_report_updated は廃止)。
  - カテゴリは列挙 (spam / harassment / other) 必須 + comment (other 時のみ必須)。
  - 作成は認証済みローカルユーザー全員。重複通報は許可 (rate limit は将来対処)。
    通報者本人向け一覧・状態開示は初期スコープ外。
  - ハンドリング (一覧・状態遷移) の認可は既存 `instance_moderate` permit 流用
    (Admin + Moderator)。Keto 変更なし。
  - 永続化は ES aggregate + tailing projector (ADR 0006 パターン)。
    イベントは account_report_created / account_report_closed
    (resolution 分類 + close_reason)。
- Rationale: モデレーターの「未対応キューを捌く」ワークフローを中核に据え、
  監査証跡 (誰がいつどう判断したか) を ES で自然に残す。投稿通報・リモート通報・
  通報者への開示はいずれも要件未整備のため将来論点として分離した。
- Ratcap 側の対応決定 (admin-moderation 拡張): /admin ルート新設に管理機能集約
  (/admin/reports キュー + 詳細 + 停止/BAN UI 移動)、通報作成はアカウント詳細の
  ボタンから、ナビに未対応件数バッジ (GraphQL 件数クエリ)。
  実装順序は Emumet 先行・マージ後に Ratcap publish。
- **訂正 (2026-12-19)**: moderator の通報キュー (未対応キューと詳細) の画面は
  `/admin` の外に置く。具体的なパスは moderation 側で後から決める
  (例: `/moderation/reports`)。`/admin` は `/admin/reports` を含む全体を admin
  以外には 404 にする ([ShuttlePub のフロー C D125](../../../shuttlepub/decisions/2026-12-19-emumet-key-admin-auth-flow.md))。
  根拠: ユーザー回答 question-378e7c91a25fa3629bf3747da2e9334e-0
  (lane question-2038b61d5ce39a85c3b06042cf467e8d-1)。通報 API
  (`GET /api/v1/admin/reports`、resolve、dismiss) と `instance_moderate`
  による Admin/Moderator の認可は変更しない。

### D4 続報: warned resolution の追加 — 2026-09-03

- Context: moderation-warning-event (issue #59 / PR #60)。警告という軽い制裁で
  通報を解決する経路が D4 当初の resolution 分類に無かった。
- Decision:
  - 専用エンドポイントは新設せず、既存 `POST /api/v1/admin/reports/{id}/resolve`
    を拡張する。request に optional `resolution` フィールドを追加し、
    `resolution="warned"` で警告経路 (warn use case) へ分岐、close_reason は従来通り。
  - 警告は対象アカウント aggregate に `AccountEvent::Warned { reason, warned_at }`
    (event_name `warned`) として記録する。D4 の「通報は作成後 immutable」とは
    冲突しない (通報ではなくアカウント側の制裁イベントとして分離)。
  - 警告履歴は `GET /api/v1/admin/accounts/{account_id}/warnings` で参照。
    専用テーブルは設けず、account イベントストアから `event_name='warned'` を
    導出する (read model port `find_warnings` → `AccountWarning { reason, warned_at }`)。
  - ReportProjection の reports read model も resolution として `warned` を記録する。
- Rationale: 警告は通報クローズ判断の一分類であり resolve の拡張で表現できる。
  専用 EP は URL 空間と認可経路を二重化するだけで利点がない。履歴を ES イベントから
  導出する形は ADR 0006 パターンに沿い、スキーマ追加なしで監査証跡を保持できる。
