# nvim-memo-web

`nb` で管理しているメモリポジトリ（`ttsymzn/nvim-memo`）を、ブラウザから Neovim（LazyVim）風に編集する Web アプリ。
サーバーなしの静的サイトで、GitHub API を直接使って読み書きする。

## 開発

```bash
npm install
npm run dev      # http://localhost:5173/?mock でモックリポジトリを使って動かせる
npm test
npm run build
```

`?mock` を付けると GitHub に接続せず、メモリ上のリポジトリで動く。devtools から
`__mock.externalWrite('example.md', 'text')` でターミナル側からの push を再現できる。
クリップボードもメモリ上の偽物になり、`__clipboard.text = '…'` で他アプリでのコピーを再現できる。
`?mock&latency=300` で GitHub への1リクエストごとに 300ms の遅延を入れられる（保存速度の確認用）。

## 接続

1. GitHub → Settings → Developer settings → Fine-grained tokens → Generate new token
2. Repository access: Only select repositories → `nvim-memo`
3. Permissions → Repository permissions → Contents: **Read and write**
4. アプリのログイン画面に token を貼る（ブラウザの IndexedDB にだけ保存。`:Logout` で削除）

## デプロイ

`main` に push すると GitHub Actions で GitHub Pages に公開される。
初回だけ、リポジトリの Settings → Pages → Source を **GitHub Actions** にする。

## スマホのホーム画面に追加

PWA 対応（`public/manifest.json`・`public/sw.js`・`public/icons/`）なので、公開した URL をスマホで開いてホーム画面に追加すると、
アイコンから全画面のアプリとして起動できる。

- iPhone（Safari）: 共有ボタン → **ホーム画面に追加**
- Android（Chrome）: メニュー → **ホーム画面に追加** / **アプリをインストール**

アイコンの元絵は `public/icons/icon.svg`。

## 操作（M1 時点）

Vim キーバインドの詳しい説明は [docs/vim-bindings.md](docs/vim-bindings.md) を参照。

| キー / コマンド | 動作 |
|---|---|
| `:w` / `<C-s>` | 保存（`[nb] Edit:` / `[nb] Add:` で 1 コミット。新規なら `.index` にも追記） |
| `:q` `:q!` `:wq` `:x` `:qa` `:wa` | 閉じる・保存 |
| `:ASToggle` / `:AutoSave on` / `:AutoSave off` | 自動保存の切り替え（既定はオン。`:AutoSave` だけで現在の状態を表示） |
| `:e <name>` | 開く / 新規（拡張子省略時は `.md`）。引数なしで再読み込み、`:e!` で変更を破棄 |
| `:new` / `<Space>fn` | タイムスタンプ名の新規メモ |
| `:bn` `:bp` `:bd` `:ls` / `H` `L` `<Space>bd` | バッファ操作 |
| `y` `d` `c` `x` / `p` `P` | OS のクリップボードと連携（Neovim の `clipboard=unnamedplus` 相当）。`"a` などのレジスタ指定時は従来どおり |
| `<Space><Space>` / `<Space>ff` / `:Dashboard` | メモ一覧（M2 で fuzzy picker に置き換え予定） |
| `<Space>cp` / `:MarkdownPreviewToggle` | 画面を分割して Markdown プレビューを表示 / 非表示（`:MarkdownPreview` / `:MarkdownPreviewStop` も可） |
| `<C-w>w` / `<Space>ww`、`<C-w>c` / `<Space>wd` | エディタ ↔ プレビューの移動、プレビューを閉じる（詳しくは [docs](docs/vim-bindings.md#9-markdown-プレビュー本アプリ独自)） |
| `:Delete [name]`（`:Delete!` で確認なし） | メモを削除（`[nb] Delete:` で 1 コミット。`.index` からも消す）。名前を省くと、エディタでは今のメモ、ダッシュボードでは選択中のメモ |
| `:Sync` | リモートを取り込み |
| `:Logout` | token を削除 |

ダッシュボード: `j`/`k` 移動、`Enter` 開く、`/` 全メモを検索、`n` 新規、`dd` 削除（`y` で確定）、`r` 同期、`:` コマンド、`q` 戻る。

`/` の検索はファイル名（拡張子を除く）と本文が対象で、大文字小文字を区別しない。スペース区切りで AND 検索。
入力中は `↑`/`↓`（`Ctrl+P`/`Ctrl+N`）で選択、`Enter` で一致箇所にカーソルを置いて開く、`Esc` で解除。

保存は「後勝ち」。リモートが先に進んでいたら、その上に自分の内容を載せ直して push する。
既存メモの編集は Contents API で1リクエスト、新規メモ（`.index` 更新込み）は Git Data API で3リクエスト。
手元のスナップショットが古くて失敗したときだけ、ブランチを取り直して再試行する。

### 自動保存

保存し忘れたままブラウザを閉じてもメモが消えないように、2 段構えで守る。

1. **ブラウザ内への退避（常に有効）**: 編集するたびに（0.5 秒後）未保存の内容を IndexedDB に退避する。
   タブを閉じる・裏に回るときは待たずにすぐ退避する。オフラインでも効く。
   次に開いたとき、退避した内容がリモートと違えばバッファとして開き直して「復元しました」と表示する。
2. **GitHub への自動保存（`:ASToggle` で切り替え）**: 変更のあるバッファを 30 秒ごとに `:w` と同じく 1 コミットで保存する。
   タブを閉じる・裏に回るときにも保存を試みる。オフライン中は何もしない（退避だけ）。

編集中にリモート（ターミナル側）でも同じメモが変更されたとき、また復元した内容の元になった版がリモートと違うときは、
上書きしないように自動保存を止める（W12 の警告）。`:w` で上書き、`:e!` でリモートの内容に戻すと再開する。

## 構成

| ファイル | 役割 |
|---|---|
| `src/transport.ts` | git 操作のインターフェース |
| `src/github.ts` | GitHub REST（Git Data API）+ GraphQL（blob 一括取得） |
| `src/mock.ts` | メモリ上のリポジトリ（`?mock` とテスト用） |
| `src/repo.ts` | スナップショットのキャッシュ、保存とリトライ |
| `src/drafts.ts` | 未保存の編集内容のブラウザ内退避（自動保存の復元用） |
| `src/nb.ts` | nb の流儀（ファイル名、`.index`） |
| `src/app.ts` | バッファ、Ex コマンド、ダッシュボード、ステータスライン |
| `src/editor.ts` `src/theme.ts` | CodeMirror + vim、tokyonight |
| `src/preview.ts` | Markdown プレビューの描画（marked、表示前に DOMPurify で無害化） |
