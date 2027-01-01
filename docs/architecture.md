# アーキテクチャ

## 概要

このアプリは **静的サイト** としてビルドされ、すべてのロジックがブラウザ上で動作します。サーバー API、データベース、認証はありません。Next.js はビルドツール兼フレームワークとして使われ、実行時は単一ページの React アプリです。

```mermaid
flowchart LR
  page[app/page.tsx] --> app[App.tsx]
  app -->|hash empty| dash[Dashboard.tsx]
  app -->|"hash #/b/id"| wb[Whiteboard.tsx]
  dash --> storage[lib/storage.ts]
  wb --> storage
  wb --> itemView[ItemView.tsx]
  wb --> utils[lib/utils.ts]
  storage --> ls[(LocalStorage)]
```

## 静的エクスポート構成

[`next.config.ts`](../next.config.ts) で以下を設定しています。

| 設定                 | 値                                          | 目的                                               |
| -------------------- | ------------------------------------------- | -------------------------------------------------- |
| `output`             | `"export"`                                  | 静的 HTML/JS/CSS を `out/` に出力                  |
| `basePath`           | `process.env.NEXT_PUBLIC_BASE_PATH \|\| ""` | GitHub Pages のサブパス対応                        |
| `trailingSlash`      | `true`                                      | 静的ホスティングでのパス解決を安定化               |
| `images.unoptimized` | `true`                                      | 静的エクスポートでは Image Optimization 不可のため |

GitHub Pages では `.github/workflows/deploy.yml` が `NEXT_PUBLIC_BASE_PATH=/<リポジトリ名>` を設定してビルドします。

## クライアント専用レンダリング

[`app/page.tsx`](../app/page.tsx) は `next/dynamic` で `App` を読み込み、`ssr: false` を指定しています。

```tsx
const App = dynamic(() => import("@/components/App"), { ssr: false });
```

LocalStorage や `window` オブジェクトに依存するため、サーバーサイドレンダリングを無効にしています。ビルド時には空のシェルが生成され、クライアントで React がハイドレートします。

## ルーティング

Next.js の App Router は **単一ルート**（`/`）のみです。ボード間の画面遷移はクライアントサイドの **ハッシュルーティング** で実装しています。

[`components/App.tsx`](../components/App.tsx) の動作:

- `#/b/<boardId>` がマッチ → `Whiteboard` を表示
- ハッシュが空 → `Dashboard` を表示
- `hashchange` イベントで `boardId` を更新

ボードを開く際は `window.location.hash = "/b/<id>"` を設定します（`Dashboard.tsx` の `openBoard`）。

## コンポーネントの責務

### Dashboard

- `listBoards()` でインデックスを取得し、カード一覧を表示
- `createBoard` / `renameBoard` / `deleteBoard` で CRUD
- 各カードに SVG ベースのサムネイルプレビュー（最大 300 アイテム）

### Whiteboard

編集体験の中核コンポーネント（約 1,700 行）。主な責務:

- ボードデータの読み込み・自動保存（400ms デバウンス）
- カメラ（パン・ズーム）の管理と永続化
- ツール別の入力処理（マウス・タッチ・キーボード）
- 選択・移動・リサイズ・複製・削除
- Undo / Redo スタック
- クリップボード（コピー・切り取り・貼り付け）
- ツールバー・ズームコントロール UI

### ItemView

各 `BoardItem` を SVG 要素として描画します。`React.memo` でラップし、不要な再描画を抑制しています。テキスト編集は `Whiteboard` 側の `EditOverlay`（`foreignObject` + `textarea`）が担当します。

## 描画レイヤー

キャンバスはネイティブ **SVG** で構成されています。外部のキャンバスライブラリ（Fabric.js、Konva 等）は使用していません。

- **ワールド座標**: アイテムの `x`, `y` はキャンバス上の論理座標
- **カメラ変換**: `Whiteboard` が SVG ルートに `transform: translate(x, y) scale(z)` を適用
- **座標変換**: 画面座標 ↔ ワールド座標はカメラの `x`, `y`, `z` から逆算

ズーム範囲は `MIN_ZOOM`（0.05）〜 `MAX_ZOOM`（4）です（[`lib/constants.ts`](../lib/constants.ts)）。

## 状態管理

外部の状態管理ライブラリ（Redux、Zustand 等）は使用していません。`Whiteboard` 内で以下のパターンを組み合わせています。

| 手段         | 用途                                                                   |
| ------------ | ---------------------------------------------------------------------- |
| `useState`   | `items`, `camera`, `tool`, `selection`, `editingId` など UI 状態       |
| `useRef`     | ドラッグ中の一時状態、ポインタ追跡、Undo/Redo スタック、クリップボード |
| `useReducer` | `forceRender` — ref のみ更新した場合の強制再描画                       |
| `useMemo`    | `byId`（id → item の Map）のキャッシュ                                 |

### 自動保存

`items` または `meta` が変更されると、400ms デバウンス後に `saveBoard()` を呼び出します。`camera` も同様に `saveCamera()` で永続化します。

### Undo / Redo

`undoStack` / `redoStack` は `useRef` で保持し、`items` のスナップショット（配列のコピー）を積み上げます。変更操作の前に `pushUndo()` で現在状態を保存します。

## 入力処理

`Whiteboard` がマウス・タッチ・キーボードを統合して処理します。

| 入力             | 動作                                                         |
| ---------------- | ------------------------------------------------------------ |
| マウスホイール   | ズーム（Ctrl 押下時はポインタ位置を中心に）                  |
| Space + ドラッグ | キャンバスパン                                               |
| 1 本指タッチ     | 選択ツール時はパン、描画ツール時は描画                       |
| 2 本指タッチ     | パン & ピンチズーム                                          |
| キーボード       | ツール切り替え、Undo/Redo、コピー&ペースト、矢印キーで微移動 |

ツールごとに `pointerdown` / `pointermove` / `pointerup` のハンドラで分岐します。`pointerId` を `Map` で追跡し、マルチタッチに対応しています。

## コネクタのスナップ機構

コネクタ（`ConnectorItem`）は `from` / `to` の 2 端点を持ちます。各端点は `ConnectorEnd` 型で、以下の 2 モードがあります。

- **自由点**: `x`, `y` にワールド座標を直接保持
- **スナップ**: `itemId` + 正規化座標 `nx`, `ny`（0〜1）で対象アイテムの辺上に接続

アイテムが移動・リサイズされても、スナップされた端点は [`getEndPoint()`](../lib/utils.ts) で動的に再計算されます。接続先アイテムが削除されると、端点は自由点に変換されます（`removeItems()`）。

## 既知の設計上の注意点

- **`Whiteboard.tsx` の肥大化**: 入力・状態・UI が 1 ファイルに集約されています。新機能追加時はツール別カスタムフックや reducer への分割を検討してください。
- **静的エクスポートの制約**: API Routes、サーバーコンポーネントでの動的データ取得、Middleware は使用できません。
- **LocalStorage の容量制限**: ブラウザごとに 5〜10 MB 程度の上限があります。大きなボードでは `QuotaExceededError` が発生する可能性があります（`storage.ts` では握りつぶしています）。
