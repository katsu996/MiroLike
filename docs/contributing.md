# コントリビューションガイド

## 開発の流れ

1. リポジトリをフォークする
2. 機能ブランチを作成する（例: `feature/add-image-item`）
3. 変更を加える
4. 以下をローカルで確認する
   - `pnpm run build` — ビルドが通ること
   - `pnpm run lint` — ESLint で Next.js と TypeScript のルールを確認する
   - `Whiteboard.tsx` を変更した場合: E2E スモークテスト（[development.md](./development.md) 参照）
5. プルリクエストを作成する

## コーディング規約

- **既存コードに合わせる** — 命名、インデント、ファイル構成は周辺コードと統一する
- **TypeScript strict** — `any` の使用は避け、型を明示する
- **外部ライブラリの追加は最小限に** — このプロジェクトは依存関係を意図的に少なく保っています
- **コメント** — 自明なコードには不要。非自明なビジネスロジックや技術的な制約のみ記載する
- **1 ファイルの肥大化に注意** — 特に `Whiteboard.tsx` は既に大きいため、新機能は可能な限り `lib/` やサブコンポーネントに切り出す

## コミット・PR

- コミットメッセージは日本語・英語どちらでも可
- 変更の **理由** を簡潔に記載する（「what」より「why」）
- PR には変更内容の概要と、手動で確認した項目を記載する

## 新しい BoardItem 型を追加する場合

新しいキャンバス要素（例: 画像、表など）を追加する際のチェックリスト:

- [ ] [`lib/types.ts`](../lib/types.ts) — 新しいインターフェースを定義し、`BoardItem` 共用体に追加
- [ ] [`lib/constants.ts`](../lib/constants.ts) — 必要ならデフォルト値を `DEFAULTS` に追加
- [ ] [`components/ItemView.tsx`](../components/ItemView.tsx) — SVG 描画の `switch` 分岐を追加
- [ ] [`components/Whiteboard.tsx`](../components/Whiteboard.tsx) — ツール追加、作成・編集・選択・リサイズロジック
- [ ] [`components/Dashboard.tsx`](../components/Dashboard.tsx) — サムネイルプレビューの `switch` 分岐を追加
- [ ] [`lib/utils.ts`](../lib/utils.ts) — `getItemBounds`, `translateItem`, `scaleItem`, `cloneWithNewIds`, `removeItems` の各 `switch` に分岐を追加
- [ ] [`scripts/smoke-test.mjs`](../scripts/smoke-test.mjs) — 新タイプの作成・永続化をテストに追加（推奨）

## 既知の制約

| 制約              | 理由                                                               |
| ----------------- | ------------------------------------------------------------------ |
| サーバー不要      | 静的エクスポートのみ。バックエンド API は使用不可                  |
| LocalStorage のみ | データはブラウザ内に保存。クラウド同期・マルチデバイス共有は未対応 |
| API Routes 不可   | `output: "export"` のため Next.js API Routes は使えない            |
| SSR 不可          | LocalStorage / DOM 依存のためクライアント専用                      |
| ライセンス未設定  | リポジトリに LICENSE ファイルは存在しない                          |

## 質問・議論

Issue や PR のコメントで気軽に質問してください。
