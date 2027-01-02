# 2027-01-02 SNS フロントエンド grill (D150)

2027-01-02 にユーザーが承認した確定事項。D149 の続き。

## 決定

| # | 決定 | 要点 | 状態 |
|---|---|---|---|
| D150 | SNS UI の意図の正本 domain | SNS UI の意図の正本を shuttlepub domain とする。新しい domain は作らない。Emumet の link 同意・連携管理・登録ゲートの正本はそれぞれ Emumet 側に置き、shuttlepub 側では参照する | 確定 (2027-01-02 ユーザー回答) |

## 判断根拠と適用範囲

- SNS 本体、サービス構想、TL の決定と同じ domain に置き、SNS UI の仕様を追いやすくする。
- SNS UI の正本 domain のために新しい domain を作らない。
- Emumet が正本である link 同意・連携管理・登録ゲートの仕様を shuttlepub に複製せず、Emumet 側の正本を参照する。
- この決定は SNS UI の意図の置き場所を定めるものであり、Emumet 側の正本や他 domain の責務を移管しない。

## 過去の記録との関係

- [intent-tree/00-map.md](../intent-tree/00-map.md) にある「SNS UI の正式 domain は未決」は当時の状態を示す記録として残し、この決定への参照を追記する。
- grill の調査一覧と回答は [clarifications/sns-frontend-grill-2027-01-02-open-items.md](../clarifications/sns-frontend-grill-2027-01-02-open-items.md) および [interviews/sns-frontend-grill-2027-01-02.json](../interviews/sns-frontend-grill-2027-01-02.json) に記録した。
