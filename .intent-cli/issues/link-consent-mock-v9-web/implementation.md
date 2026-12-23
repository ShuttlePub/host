# link-consent-mock-v9-web Implementation Packet

## Goal

shuttlepub-frontends の連携同意フロー A (link-consent-web #58 で作った画面) を、承認済みのモック v9 確定版に挙動・文言キー・見え方でそろえる。翻訳表、view、BFF の戻り先の組み立て、CSS と SCRIPT、mock、単体試験、visual、実 E2E を追従させる。

## Why

モック v9 の確定で、選べない理由の 2 種、受け取りの行の操作、結果カードの戻り先、確定済みと障害の再試行、長い名前の扱いが決まった。実装を先に合わせないと、フロー C (F0・F2a) がその上に rebase できない。

## Scope

- 翻訳表のキーの変更と追加、`placeText`。view (選べない理由、受け取りの行、結果カード、再試行)、BFF の client の渡し方、CSS・SCRIPT。
- mock の fixture と POST の振る舞い、bun の単体試験、visual (case・手順・probe・gate)、emumet-verify の検査、実 E2E の追従と 1 件の追加。

## Out of scope

- 契約の写し、Emumet のリポジトリ、依存と lock、フロー B、L-7、U4、Bot 印、通常の同意と booskiff、共有の design-tokens。MX-C1 の列挙の外のファイル。
- PR のマージと closeout、claim の release、write-back は最終レビューの合格後に別に行う。

## Verification

github-body.md の Verification のとおり (bun test、tsc、spago、purs-tidy、visual、実 E2E の件数と skip 0、照合表、`git diff --check`)。

## Knowledge Maintenance (G461, optional)

- Intent placement: intents/emumet/features/shuttlepub-link/overview.md。新しい node は不要。
- ADR candidate: なし (決定は変えない)。
- Diagram candidate: なし。
- Docs update: なし (PR 本文に記録)。
- Closeout learning: D109 B の読み方、D104 を満たした形、Bot 印が未対応であること。write_back_required: true。
- Guide reachability (G645): no_role_facing_surface: true。
