# データモデルと永続化

## 型定義

ドメインモデルは [`lib/types.ts`](../lib/types.ts) に定義されています。

### 基本型

| 型       | フィールド                  | 説明                           |
| -------- | --------------------------- | ------------------------------ |
| `Point`  | `x`, `y`                    | 2D 座標                        |
| `Bounds` | `x`, `y`, `width`, `height` | 矩形の境界                     |
| `Camera` | `x`, `y`, `z`               | カメラ位置（`z` はズーム倍率） |

### BoardItem（判別共用体）

キャンバス上の要素は `BoardItem` 型で表現されます。`type` フィールドで判別します。

| type        | インターフェース | 主なフィールド                                                          |
| ----------- | ---------------- | ----------------------------------------------------------------------- |
| `sticky`    | `StickyItem`     | `x, y, width, height, text, fill, fontSize`                             |
| `shape`     | `ShapeItem`      | `x, y, width, height, shape, text, fill, stroke, strokeWidth, fontSize` |
| `text`      | `TextItem`       | `x, y, width, height, text, color, fontSize`                            |
| `pen`       | `PenItem`        | `x, y, width, height, points[], stroke, strokeWidth`                    |
| `connector` | `ConnectorItem`  | `from, to, stroke, strokeWidth, arrow`                                  |

すべてのアイテムは一意の `id: string` を持ちます（`uid()` で生成）。

### ShapeKind

図形の種類: `rect` | `round` | `ellipse` | `diamond` | `triangle` | `parallelogram`

### Arrowhead

コネクタの矢印: `none` | `end` | `both`

### ConnectorEnd

コネクタの端点:

```typescript
interface ConnectorEnd {
  x: number;
  y: number;
  itemId?: string; // スナップ先アイテムの ID
  nx?: number; // アイテム内の正規化 X（0〜1）
  ny?: number; // アイテム内の正規化 Y（0〜1）
}
```

`itemId` が設定されている場合、実際の座標は `getEndPoint()` でアイテムのバウンディングボックスから算出されます。

### BoardMeta / BoardData

| 型          | フィールド                         | 説明             |
| ----------- | ---------------------------------- | ---------------- |
| `BoardMeta` | `id, name, createdAt, updatedAt`   | ボードのメタ情報 |
| `BoardData` | `BoardMeta` + `items: BoardItem[]` | ボード本体       |

### Tool

編集ツール: `select` | `hand` | `sticky` | `shape` | `text` | `pen` | `connector`

## 座標系

### 矩形系アイテム（sticky, shape, text）

`x`, `y` は左上隅のワールド座標、`width`, `height` はサイズです。

### ペン（pen）

- **確定後**: `x`, `y` がバウンディングボックスの左上、`points[]` は `(x, y)` からの相対座標
- **描画中**: `x`, `y` は 0 で、`points[]` は絶対座標（型コメント参照）

### コネクタ（connector）

`from` / `to` の `ConnectorEnd` で端点を定義します。スナップ時は `itemId` + `(nx, ny)` で対象アイテムの辺上の位置を表現します。

## LocalStorage スキーマ

[`lib/storage.ts`](../lib/storage.ts) が永続化を担当します。

| キー                        | 型            | 説明                                               |
| --------------------------- | ------------- | -------------------------------------------------- |
| `whiteboard.index.v1`       | `BoardMeta[]` | 全ボードのインデックス（`updatedAt` 降順でソート） |
| `whiteboard.board.v1.<id>`  | `BoardData`   | 個別ボードのデータ（メタ + アイテム配列）          |
| `whiteboard.camera.v1.<id>` | `Camera`      | ボードごとのカメラ位置・ズーム                     |

### バージョンサフィックス `.v1`

キー名に `.v1` を付与しています。将来スキーマを変更する場合は `.v2` キーを導入し、読み込み時にマイグレーションを行う想定です。現時点ではマイグレーション処理は未実装です。

### ストレージ API

| 関数                     | 説明                               |
| ------------------------ | ---------------------------------- |
| `listBoards()`           | インデックスを取得（更新日時降順） |
| `loadBoard(id)`          | ボードデータを読み込み             |
| `saveBoard(board)`       | ボードを保存し、インデックスを更新 |
| `createBoard(name)`      | 新規ボードを作成・保存             |
| `renameBoard(id, name)`  | ボード名を変更                     |
| `deleteBoard(id)`        | ボードとカメラデータを削除         |
| `loadCamera(id)`         | カメラ位置を読み込み               |
| `saveCamera(id, camera)` | カメラ位置を保存                   |

`read()` / `write()` は `window` が未定義の場合（SSR 時）や JSON パースエラー時に安全に `null` を返します。書き込み失敗（容量超過等）は握りつぶします。

## 定数

[`lib/constants.ts`](../lib/constants.ts) に UI で使用する定数を集約しています。

| 定数                    | 内容                                                   |
| ----------------------- | ------------------------------------------------------ |
| `FILL_COLORS`           | 付箋・図形の塗り色（10色、パステル系）                 |
| `STROKE_COLORS`         | 線・テキスト・コネクタの色（8色）                      |
| `STROKE_WIDTHS`         | 線の太さ `[2, 4, 8]`                                   |
| `FONT_SIZES`            | フォントサイズ `[10, 12, ..., 128]`                    |
| `SHAPE_KINDS`           | 図形の種類一覧                                         |
| `ARROWHEADS`            | 矢印の種類一覧                                         |
| `MIN_ZOOM` / `MAX_ZOOM` | ズーム範囲 `0.05` 〜 `4`                               |
| `DEFAULTS`              | 各ツールのデフォルト値（色、サイズ、フォントサイズ等） |

## ユーティリティ関数

[`lib/utils.ts`](../lib/utils.ts) の主要関数:

| 関数                                 | 用途                                            |
| ------------------------------------ | ----------------------------------------------- |
| `uid()`                              | ランダムな一意 ID を生成                        |
| `clamp(v, min, max)`                 | 値を範囲内に制限                                |
| `dist(a, b)`                         | 2 点間の距離                                    |
| `midpoint(a, b)`                     | 2 点の中点                                      |
| `normalizeRect(a, b)`                | 2 点から正規化された矩形を生成                  |
| `boundsUnion(a, b)`                  | 2 つの矩形の結合                                |
| `boundsIntersect(a, b)`              | 矩形の交差判定                                  |
| `pointInBounds(p, b, pad)`           | 点が矩形内にあるか判定                          |
| `getEndPoint(end, byId)`             | コネクタ端点のワールド座標を解決                |
| `getItemBounds(item, byId)`          | アイテムのバウンディングボックスを取得          |
| `getItemsBounds(items, byId)`        | 複数アイテムの結合バウンディングボックス        |
| `penPath(points)`                    | ペンストロークの滑らかな SVG パスを生成         |
| `arrowHeadPath(tip, from, size)`     | 矢印の三角形パスを生成                          |
| `translateItem(item, dx, dy)`        | アイテムを平行移動                              |
| `scaleItem(item, ob, nb)`            | アイテムを矩形内でスケール                      |
| `cloneWithNewIds(src, byId, offset)` | ID を振り直して複製（コネクタの接続も再マップ） |
| `removeItems(items, removed, byId)`  | アイテムを削除（コネクタ端点を自由点に変換）    |

### コネクタ関連の注意

- `translateItem`: スナップされた端点（`itemId` あり）は移動しない。自由点のみ `dx`, `dy` で移動
- `scaleItem`: スナップされた端点はスケールしない
- `cloneWithNewIds`: セット内のコネクタは新 ID に再マップ。セット外への接続は自由点に変換
- `removeItems`: 削除されたアイテムにスナップしていた端点は、その時点のワールド座標を保持する自由点に変換
