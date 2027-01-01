# ホワイトボード

ブラウザだけで動くオンラインホワイトボードアプリです。付箋・図形・テキスト・手書きペン・コネクタ(矢印)を使って、アイデアを自由に整理できます。データはすべてブラウザの LocalStorage に保存されるため、サーバーやアカウントは不要です。

## 主な機能

- **複数ボード管理** — ボードの作成・名前変更・削除、サムネイルプレビュー付き一覧
- **無限キャンバス** — パン / ズーム(マウスホイール、ピンチ操作、ズームバー)
- **付箋** — 9色のカラーバリエーション、ダブルクリック(ダブルタップ)でテキスト編集
- **図形** — 長方形・角丸・楕円・ひし形・三角形・平行四辺形、塗り / 枠線 / ラベル文字
- **テキスト** — 自由配置のテキストボックス
- **ペン** — 滑らかな手書き描画(色・太さ変更可)
- **コネクタ** — 直線 / 矢印 / 双方向矢印。図形や付箋の端にスナップして接続でき、接続先を動かすと追従します
- **編集操作** — 複数選択(範囲選択 / Shift+クリック)、移動、リサイズ、複製、削除、最前面 / 最背面への移動
- **Undo / Redo** — 元に戻す / やり直し(Ctrl+Z / Ctrl+Y)
- **コピー & ペースト** — Ctrl+C / V / X、Ctrl+D で複製
- **モバイル対応** — タッチ操作(1本指で移動 / 描画、2本指でパン & ピンチズーム)、レスポンシブ UI
- **自動保存** — 変更は LocalStorage に自動保存

## キーボードショートカット

| キー                      | 動作                                                       |
| ------------------------- | ---------------------------------------------------------- |
| V / H / S / R / T / P / L | 選択 / 手のひら / 付箋 / 図形 / テキスト / ペン / コネクタ |
| Space + ドラッグ          | キャンバスの移動                                           |
| Ctrl + ホイール           | ズーム                                                     |
| Ctrl + Z / Ctrl + Y       | 元に戻す / やり直す                                        |
| Ctrl + C / V / X / D      | コピー / 貼り付け / 切り取り / 複製                        |
| Ctrl + A                  | すべて選択                                                 |
| Delete / Backspace        | 削除                                                       |
| 矢印キー (+Shift)         | 微移動(大きく移動)                                         |
| ダブルクリック            | テキスト編集                                               |

## 技術スタック

- [Next.js](https://nextjs.org/)(App Router、静的エクスポート)
- React + TypeScript
- SVG ベースの描画(外部の描画ライブラリ不使用)
- データ保存: LocalStorage
- デプロイ: GitHub Pages(GitHub Actions)

## 開発

Node.js 26.15.1 と pnpm 12.30.0（`package.json` の `packageManager` で固定）を使用します。

```bash
corepack enable pnpm  # pnpm が未導入の場合
pnpm install --frozen-lockfile
pnpm run dev
```

<http://localhost:3000> を開きます。

## コード品質

- `pnpm run lint` / `pnpm run lint:fix`: Oxlint（型認識を含む）
- `pnpm run format` / `pnpm run format:check`: Oxfmt
- `pnpm run type-check`: TypeScript
- `pnpm run check`: 上記の静的検査

Next Core Web Vitals と TypeScript のルールは Oxlint の組み込みルールで検査し、外部 ESLint プラグインは使用しません。React の非推奨 API は型認識ルールで検査します。Next.js の相対 URL へのナビゲーション警告はネイティブの `no-restricted-properties` で代替しています（`.assign` と `.href` のプロパティアクセス全般を警告し、`Object.assign` と既存のハッシュルーティングは対象外）。元の Next.js ルールより広く警告するため、外部 URL やナビゲーション以外のアクセスは個別に確認してください。

## ビルド

```bash
pnpm run build
```

`out/` ディレクトリに静的ファイルが生成されます。

## GitHub Pages へのデプロイ

1. GitHub リポジトリの **Settings → Pages** を開く
2. **Source** を **GitHub Actions** に設定する
3. `main` ブランチに push すると `.github/workflows/deploy.yml` が自動でビルド & デプロイします

公開 URL は `https://<ユーザー名>.github.io/<リポジトリ名>/` です(ベースパスはワークフローがリポジトリ名から自動設定します)。

## 注意事項

- データは各ブラウザの LocalStorage にのみ保存されます。別の端末・ブラウザとは共有されません
- ブラウザのサイトデータを消去するとボードも削除されます

## 開発者向けドキュメント

コードの構造・データモデル・テスト手順などは [docs/README.md](docs/README.md) を参照してください。
