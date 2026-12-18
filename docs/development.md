# 開発・テスト・デプロイ

## 前提環境

| 項目 | バージョン |
|------|-----------|
| Node.js | 24.24.0（[mise.toml](../mise.toml) と CI で固定） |
| パッケージマネージャ | npm |

## セットアップ

```bash
npm ci
```

## npm スクリプト

[`package.json`](../package.json) で定義されているコマンド:

| コマンド | 説明 |
|---------|------|
| `npm run dev` | 開発サーバーを起動（`http://localhost:3000`） |
| `npm run build` | 本番ビルド。`out/` に静的ファイルを生成 |
| `npm run start` | `next start`（静的エクスポート構成では通常未使用） |
| `npm run lint` | `next lint` でコードを検査 |
| `npm run test:e2e` | Playwright スモークテストを実行 |

### 開発サーバー

```bash
npm run dev
```

ブラウザで `http://localhost:3000` を開きます。ホットリロードが有効です。

### 本番ビルド

```bash
npm run build
```

`out/` ディレクトリに静的 HTML/JS/CSS が生成されます。ローカルで確認する場合:

```bash
# Python 3
python -m http.server 8080 -d out

# または npx
npx serve out
```

## E2E スモークテスト

[`scripts/smoke-test.mjs`](../scripts/smoke-test.mjs) が Playwright による E2E テストです。README には記載がないため、ここで手順を詳述します。

### 手順

1. 本番ビルドを実行する

```bash
npm run build
```

2. `out/` を静的配信する（別ターミナル）

```bash
python -m http.server 8080 -d out
```

3. テストを実行する

```bash
npm run test:e2e
```

### テスト内容

スモークテストは以下を自動検証します:

- ダッシュボードの表示とボード作成
- 付箋・図形・テキスト・ペン・コネクタの配置
- 選択・移動・Undo/Redo
- ズームコントロール
- LocalStorage への永続化とリロード後の復元
- ボード名変更とダッシュボードへの戻り
- モバイルビューポートでのタッチ操作・ピンチズーム

### 出力

- スクリーンショットは `shots/` ディレクトリに保存されます（`.gitignore` 対象）
- 成功時: `SMOKE TEST PASSED` と表示
- 失敗時: エラー内容を表示して `exit 1`

### 環境変数

| 変数 | デフォルト | 説明 |
|------|-----------|------|
| `SMOKE_BASE_URL` | `http://localhost:8080` | テスト対象のベース URL |

別ポートで配信している場合:

```bash
SMOKE_BASE_URL=http://localhost:3000 npm run test:e2e
```

## 環境変数

| 変数 | 設定場所 | 説明 |
|------|---------|------|
| `NEXT_PUBLIC_BASE_PATH` | ビルド時 | GitHub Pages 用のベースパス。例: `/miro` |
| `SMOKE_BASE_URL` | E2E 実行時 | テスト対象 URL |

`NEXT_PUBLIC_BASE_PATH` は [`next.config.ts`](../next.config.ts) で読み込まれ、`basePath` として設定されます。ローカル開発時は未設定（空文字）で問題ありません。

## GitHub Pages デプロイ

[`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml) が `main` ブランチへの push 時に自動デプロイします。

### フロー

1. **Checkout** — リポジトリを取得
2. **Setup Node.js 24.24.0** — `npm ci` で依存関係をインストール
3. **Build** — `NEXT_PUBLIC_BASE_PATH=/<リポジトリ名>` を設定して `npm run build`
4. **Upload artifact** — `out/` を GitHub Pages アーティファクトとしてアップロード
5. **Deploy** — `deploy-pages` アクションで公開

### 初回設定

1. GitHub リポジトリの **Settings → Pages** を開く
2. **Source** を **GitHub Actions** に設定する
3. `main` に push すると自動デプロイされる

公開 URL: `https://<ユーザー名>.github.io/<リポジトリ名>/`

## CI の現状

| 項目 | 状態 |
|------|------|
| ビルド & デプロイ | CI で実行 |
| lint | CI 未実行（手動で `npm run lint`） |
| E2E テスト | CI 未実行（手動で上記手順が必要） |

PR 前にはローカルで `npm run build` と `npm run lint` の実行を推奨します。`Whiteboard.tsx` を変更した場合は E2E テストも実行してください。

## TypeScript 設定

[`tsconfig.json`](../tsconfig.json):

- `strict: true` — 厳格な型チェック
- パスエイリアス: `@/*` → プロジェクトルート（例: `@/lib/types`）

## スタイリング

- グローバルスタイル: [`app/globals.css`](../app/globals.css)
- コンポーネント固有: インライン `style` 属性
- CSS-in-JS ライブラリ（styled-components、Emotion 等）は不使用

新しいスタイルを追加する際は、既存の `globals.css` のクラス命名（`.tool-btn`, `.icon-btn`, `.board-canvas` 等）に合わせてください。
