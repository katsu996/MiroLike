# 開発者向けドキュメント

このリポジトリは **Next.js 16 + React 19** で構築されたブラウザ完結型ホワイトボードアプリです。静的エクスポートで GitHub Pages にデプロイし、データは LocalStorage に保存されます。外部の描画ライブラリや状態管理ライブラリは使用していません。

## ドキュメント一覧

| ドキュメント                         | 内容                                                           |
| ------------------------------------ | -------------------------------------------------------------- |
| [architecture.md](./architecture.md) | アーキテクチャ、ルーティング、状態管理、描画・入力の仕組み     |
| [data-model.md](./data-model.md)     | 型定義、LocalStorage スキーマ、ユーティリティ関数              |
| [development.md](./development.md)   | 環境構築、ビルド、E2E テスト、デプロイ、環境変数               |
| [contributing.md](./contributing.md) | コントリビューション手順、コーディング規約、拡張チェックリスト |

### 推奨する読む順序

1. このページで全体像とディレクトリ構成を把握する
2. [architecture.md](./architecture.md) で画面遷移とコンポーネントの責務を理解する
3. [data-model.md](./data-model.md) でドメインモデルと永続化を確認する
4. [development.md](./development.md) でローカル開発環境を立ち上げる
5. 変更を加える場合は [contributing.md](./contributing.md) を参照する

## ディレクトリ構成

```
miro/
├── app/                    # Next.js App Router
│   ├── layout.tsx          # ルートレイアウト、メタデータ
│   ├── page.tsx            # エントリページ（クライアント専用 dynamic import）
│   ├── globals.css         # グローバルスタイル
│   └── icon.svg            # ファビコン
├── components/             # React コンポーネント
│   ├── App.tsx             # ハッシュルーティング、画面切り替え
│   ├── Dashboard.tsx       # ボード一覧・作成・削除・プレビュー
│   ├── Whiteboard.tsx      # 編集 UI・入力・履歴の中核
│   ├── ItemView.tsx        # 各 BoardItem の SVG 描画
│   └── Icons.tsx           # SVG アイコン群
├── lib/                    # ドメインロジック
│   ├── types.ts            # 型定義
│   ├── storage.ts          # LocalStorage CRUD
│   ├── utils.ts            # 幾何・変換ユーティリティ
│   └── constants.ts        # 色・ズーム範囲・デフォルト値
├── scripts/
│   └── smoke-test.mjs      # Playwright による E2E スモークテスト
├── .github/workflows/
│   └── deploy.yml          # GitHub Pages デプロイ CI
├── next.config.ts          # 静的エクスポート設定
├── tsconfig.json           # TypeScript 設定（@/* パスエイリアス）
└── package.json
```

## 主要エントリポイント

| ファイル                    | 役割                                                                 |
| --------------------------- | -------------------------------------------------------------------- |
| `app/page.tsx`              | `dynamic(..., { ssr: false })` で `App` をクライアント専用に読み込む |
| `components/App.tsx`        | ハッシュ `#/b/<id>` を解析し、Dashboard / Whiteboard を切り替える    |
| `components/Dashboard.tsx`  | ボード一覧の表示、作成・名前変更・削除、サムネイルプレビュー         |
| `components/Whiteboard.tsx` | ツール選択、キャンバス操作、Undo/Redo、自動保存など編集の中核        |
| `components/ItemView.tsx`   | 各 `BoardItem` タイプの SVG 描画（`memo` で最適化）                  |
| `lib/storage.ts`            | LocalStorage へのボード・インデックス・カメラ位置の読み書き          |
| `lib/types.ts`              | `BoardItem`、`Camera`、`Tool` などのドメインモデル                   |
| `lib/utils.ts`              | バウンディングボックス計算、移動・スケール、コネクタ解決など         |

エンドユーザー向けの機能説明・キーボードショートカットは [README.md](../README.md) を参照してください。
